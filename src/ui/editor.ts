import { download,picker } from './files.ts'
import { lineupFile,readFile,type Lineup } from '../debug/files.ts'
import { t } from '../i18n/text.ts'
import { describe } from '../content/describe.ts'
import { starters } from '../content/catalog.ts'
import { pickCell } from '../rendering/hex.ts'
import { config } from '../content/config.ts'
import { columns, deploymentCapacity } from '../simulation/hex.ts'
import { type Scene,type Spawn } from '../simulation/model.ts'
import { adjust,relocate,fitScene } from '../debug/editor.ts'
import { scenes as options } from '../debug/scenes.ts'

const originalWidth=columns
type Preset=keyof typeof options
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T

export function editor(canvas:HTMLCanvasElement,change:(s:Scene)=>void,showCard:(role:typeof starters[number])=>void) {
  const preset=get<HTMLSelectElement>('scenario')
  const seed=get<HTMLInputElement>('seed')
  const setup=get<HTMLFieldSetElement>('setup')
  let scene=structuredClone(options.hexRoster)
  let active:string|null='hexRoster'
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
    return {scene:structuredClone(scene),width:columns,name:name.value.trim()||t('custom')+' '+(saved.size+1)}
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
    get('tip').textContent=t('editHint')
    const capacity=deploymentCapacity()
    for(const side of ['left','right'] as const) {
      const container=get(side+'Team')
      const team=scene.roster.filter(p=>p.side===side)
      get(side+'Size').textContent=t('size',{count:team.length,max:capacity})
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
          button.disabled=delta===1?team.length>=capacity:!amount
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
  const point=(e:PointerEvent)=>pickCell(canvas.getBoundingClientRect(),e.clientX,e.clientY)
  canvas.onpointerdown=e=>{
    if(setup.disabled || held || !e.isPrimary) return
    const tile=point(e)
    held=scene.roster.find(p=>p.x===tile?.x&&p.y===tile.y)
    if(held) canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointerup=e=>{
    const u=held,tile=point(e)
    held=undefined
    if(!setup.disabled && u && tile && relocate(scene,u,tile)) {
      active=null
      update()
    }
  }
  canvas.onlostpointercapture=()=>{held=undefined}
  preset.onchange=()=>load(preset.value as Preset)
  get('newSeed').onclick=()=>{
    const n=crypto.getRandomValues(new Uint32Array(1))[0]
    scene.seed=n===scene.seed?(n+1)>>>0:n
    update()
  }
  seed.onchange=()=>{
    if(seed.value && seed.validity.valid) scene.seed=seed.valueAsNumber
    update()
  }
  load('hexRoster')
  return (oldWidth:number)=>{
    // Rebuild named presets from their original points to avoid resize drift.
    const seedValue=scene.seed
    scene=active?fitted(active):fitScene(scene,oldWidth)
    scene.seed=seedValue
    held=undefined
    update()
  }
}
