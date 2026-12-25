import { download,picker } from './files.ts'
import { lineupFile,readFile,type Lineup } from '../debug/files.ts'
import { t } from '../i18n/text.ts'
import { describe } from '../content/describe.ts'
import { starters } from '../content/catalog.ts'
import { toField } from '../rendering/viewport.ts'
import { config, teamLimit, field } from '../content/config.ts'
import { type Scene, type Spawn } from '../simulation/model.ts'
import { type Point, distance } from '../simulation/geometry.ts'
import { adjust, relocate, fitScene } from '../debug/editor.ts'
import { scenes, review, spotlights, legion, largeBattle, evergreenPair } from '../debug/scenes.ts'

const originalWidth=field.width
const options={
  largeBattle:largeBattle(),legion:legion(),evergreenPair,
  ...spotlights,reviewA:review(6),reviewB:review(1),...scenes
}
type Preset=keyof typeof options
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T

export function editor(canvas:HTMLCanvasElement,change:(s:Scene)=>void,showCard:(role:typeof starters[number])=>void) {
  const preset=get<HTMLSelectElement>('scenario')
  const seed=get<HTMLInputElement>('seed')
  const setup=get<HTMLFieldSetElement>('setup')
  let scene=structuredClone(options.reviewA)
  let active:string|null='reviewA'
  const saved=new Map<string,Lineup>()
  const name=get<HTMLInputElement>('lineupName')
  const status=get('lineupStatus')
  let held:Spawn|undefined
  for(const [id,s] of Object.entries(options)) {
    const l=s.roster.filter(p=>p.side==='left').length
    const size=l+'v'+(s.roster.length-l)
    preset.add(new Option(t('presetName',{size,name:t(id as Preset)}),id))
  }
  const custom=new Option(t('custom'),'custom')
  custom.disabled=true
  preset.add(custom)

  function fitted(id:string) {
    const data=saved.get(id)
    return data?fitScene(data.scene,data.width):fitScene(options[id as Preset],originalWidth)
  }
  function load(id:string) {
    try { scene=fitted(id) }
    catch(e) {
      if(!(e instanceof RangeError)) throw e
      preset.value=active??'custom'
      status.textContent=t('tooDense')
      return
    }
    held=undefined
    active=id
    name.value=saved.get(id)?.name??''
    update()
  }
  function snapshot():Lineup {
    return {scene:structuredClone(scene),width:field.width,name:name.value.trim()||t('custom')+' '+(saved.size+1)}
  }
  function save(data:Lineup) {
    const next=fitScene(data.scene,data.width)
    const id='preset'+(saved.size+1)
    const left=data.scene.roster.filter(p=>p.side==='left').length
    const size=left+'v'+(data.scene.roster.length-left)
    saved.set(id,data)
    preset.add(new Option(t('presetName',{name:data.name,size}),id))
    name.value=data.name
    held=undefined
    active=id
    scene=next
    update()
    status.textContent=t('saved')
  }
  get('saveLineup').onclick=()=>save(snapshot())
  get('exportLineup').onclick=()=>download('lineup',lineupFile(snapshot()))
  get('importLineup').onclick=()=>get('lineupFile').click()
  picker('lineupFile',status,text=>{if(!setup.disabled) save(readFile(text))})
  get('clear').onclick=()=>{
    scene={seed:scene.seed,roster:[]}
    held=undefined
    active=null
    name.value=''
    update()
  }
  function update() {
    status.textContent=''
    seed.value=String(scene.seed)
    preset.value=active??'custom'
    for(const id of ['reviewA','reviewB']) get(id).setAttribute('aria-pressed',String(id===active))
    const hints:Partial<Record<Preset,'reviewHint'|'dashHint'|'sustainHint'|'axeHint'|'evergreenHint'|'largeHint'>>={
      largeBattle:'largeHint',evergreenPair:'evergreenHint',reviewA:'reviewHint',reviewB:'reviewHint',backline:'dashHint',sustain:'sustainHint',axeDuel:'axeHint'
    }
    get('tip').textContent=t((active && hints[active as Preset])||'editHint')
    for(const side of ['left','right'] as const) {
      const container=get(side+'Team')
      const team=scene.roster.filter(p=>p.side===side)
      get(side+'Size').textContent=t('size',{count:team.length,max:teamLimit})
      container.replaceChildren()
      for(const role of starters) {
        const row=document.createElement('div')
        const c=config[role]
        const description=role==='great_axe_warrior' && c.weapon.kind==='sweep'
          ? t('axeStats',{arc:Math.round(c.weapon.arc*180/Math.PI),speed:c.speed}):describe(c)
        row.title=t('details',{name:t(role),hp:c.health,attack:c.attack,defense:c.defense})+' '+description
        const title=document.createElement('button')
        title.className='cardLink'
        title.onclick=()=>showCard(role)
        title.setAttribute('aria-label',t('openCard',{name:t(role)}))
        title.textContent=t(role)
        const amount=team.filter(p=>p.role===role).length
        const count=document.createElement('b')
        count.textContent=String(amount)
        row.classList.toggle('present',!!amount)
        const buttons=([-1,1] as const).map(delta=>{
          const button=document.createElement('button')
          button.textContent=delta===1?'+':'−'
          button.setAttribute('aria-label',t(delta===1?'add':'remove',{name:t(role)}))
          button.disabled=delta===1?team.length>=teamLimit:!amount
          button.onclick=()=>{
            if(!adjust(scene,side,role,delta)) {
              status.textContent=t('tooDense')
              return
            }
            active=null
            update()
          }
          return button
        })
        row.append(title,buttons[0],count,buttons[1])
        container.append(row)
      }
    }
    change(scene)
  }
  function point(e:PointerEvent):Point {
    return toField(canvas.getBoundingClientRect(),e.clientX,e.clientY)
  }
  canvas.onpointerdown=e=>{
    if(setup.disabled || held || !e.isPrimary) return
    const pos=point(e)
    held=scene.roster.filter(p=>distance(pos,p)<=config[p.role].radius+.12)
      .sort((a,b)=>distance(pos,a)-distance(pos,b))[0]
    if(held) canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(held && e.isPrimary && !setup.disabled && relocate(scene,held,point(e))) {
      active=null
      preset.value='custom'
      change(scene)
    }
  }
  canvas.onlostpointercapture=()=>{if(held){held=undefined;update()}}
  preset.onchange=()=>load(preset.value as Preset)
  get('reviewA').onclick=()=>load('reviewA')
  get('reviewB').onclick=()=>load('reviewB')
  get('newSeed').onclick=()=>{
    const n=crypto.getRandomValues(new Uint32Array(1))[0]
    scene.seed=n===scene.seed?(n+1)>>>0:n
    update()
  }
  seed.onchange=()=>{
    if(seed.value && seed.validity.valid) scene.seed=seed.valueAsNumber
    update()
  }
  load('largeBattle')
  return (oldWidth:number)=>{
    // Rebuild named presets from their original points to avoid resize drift.
    const seedValue=scene.seed
    scene=active?fitted(active):fitScene(scene,oldWidth)
    scene.seed=seedValue
    held=undefined
    update()
  }
}
