import { download,picker } from './files.ts'
import { readFile,settingsFile,type Scope } from '../debug/files.ts'
import { type Role } from '../content/catalog.ts'
import { gridWidths,columns,rowCount } from '../simulation/hex.ts'
import { timing } from '../content/config.ts'
import { describe } from '../content/describe.ts'
import { roles,defaults,applySettings,arenaControls,unitControls,validNumber,validMana,prepare,castSteps,type Control } from '../debug/balance.ts'
import { t, type Key } from '../i18n/text.ts'
import { body } from '../rendering/sprites.ts'
import { HZ } from '../simulation/rules.ts'

type Page=Role|'arenaCard'
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const categories:Record<Role,Key>={
  swordsman:'unitBasic',great_axe_warrior:'unitBasic',shield_guard:'unitTank',
  archer:'unitRanged',mage:'unitRanged',healer:'unitSupport',summoner:'unitSupport',
  assassin:'unitBurst',summoned_swordsman:'unitSummoned'
}

function portrait(canvas:HTMLCanvasElement,page:Page) {
  const ctx=canvas.getContext('2d')!
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,canvas.width,canvas.height)
  canvas.classList.toggle('sky',page==='arenaCard')
  if(page==='arenaCard') return
  const zoom=canvas.width/42
  ctx.setTransform(zoom,0,0,zoom,canvas.width/2,canvas.height*.60)
  body(ctx,page,'left','idle',false)
}

export function settings(pause:()=>void,restart:(oldWidth:number)=>void) {
  const dialog=get<HTMLDialogElement>('balance')
  const quick=get<HTMLInputElement>('quickActions')
  const tabs=new Map<Page,HTMLButtonElement>()
  let current:Page='arenaCard'
  let applied=structuredClone(defaults)
  let draft=structuredClone(defaults)
  const invalid=new Map<Key,Control>()
  const size=()=>draft.arena.width+' × '+rowCount(draft.arena.width)

  function preview() {
    const arena=current==='arenaCard'
    const a=draft.arena
    const facts:string[]=[]
    if(current==='arenaCard') {
      get('category').textContent=t('arenaSub')
      get('roleTitle').textContent=t('arenaName')
      get('summary').textContent=t('arenaText')
      facts.push(t('mapSize',{size:size()}),t('modelScale',{percent:+(2000/a.width).toFixed(1)}),
        t('stormLength',{time:Math.max(0,a.endAt-a.stormAt)}))
    } else {
      const c=draft.units[current]
      prepare(current,c,draft.quickActions)
      const {windup,active}=timing(c)
      const m=c.mana
      if(m && !m.perSecond) facts.push(m.perAttack
        ?t('manaCount',{count:Math.ceil(m.max/m.perAttack)}):t('manaNone'))
      const secs=(steps:number)=>(steps/HZ).toFixed(3).replace(/0$/,'')
      get('category').textContent=t(categories[current])
      get('roleTitle').textContent=t(current)
      get('summary').textContent=describe(c)
      facts.push(t('windupTime',{time:secs(windup)}),t('activeTime',{time:secs(active)}),
        t('recoveryTime',{time:((HZ/c.rate-windup-active)/HZ).toFixed(3)}),
        t('attackCycle',{time:(1/c.rate).toFixed(3)}))
      if(m) facts.push(t('castTime',{time:secs(castSteps(draft.quickActions))}))
    }
    get('facts').replaceChildren(...facts.map(text=>{
      const chip=document.createElement('span')
      chip.textContent=text
      return chip
    }))
    const bad=invalid.values().next().value
    const timeError=a.stormAt>=a.endAt
    const manaError=roles.some(r=>!validMana(draft.units[r]))
    const reachError=roles.some(r=>draft.units[r].range>(draft.units[r].reach??Infinity))
    const warning=get('warning')
    warning.classList.toggle('invalid',!!bad||timeError||reachError||manaError)
    warning.textContent=bad?t('invalidValue',{name:t(bad.label),min:bad.min,max:bad.max,step:bad.step})
      :timeError?t('invalidTimes'):reachError?t('invalidReach'):manaError?t('manaError'):t('scope')
    get<HTMLButtonElement>('exportConfig').disabled=!!bad||timeError||reachError||manaError
    get<HTMLButtonElement>('applyTune').disabled=!!bad||timeError||reachError||manaError
    get('statHeading').textContent=t(arena?'rulesHeading':'basicStats')
  }

  function input(field:Control) {
    // A ground area includes its center. Settings v4 stores the distance
    // from that center, like the simulation, so only convert at the UI.
    const f:Control=field.label==='spellRadius'||field.label==='shotBlast'
      ? {...field,min:field.min+1,max:field.max+1,value:field.value+1,set:n=>field.set(n-1)}
      : field
    const label=document.createElement('label')
    label.textContent=t(f.label)
    if(f.label==='arenaWidth') {
      const select=document.createElement('select')
      select.id='edit-'+f.label
      for(const width of gridWidths) select.add(new Option(width+' × '+rowCount(width),String(width)))
      select.value=String(f.value)
      select.onchange=()=>{f.set(Number(select.value));preview()}
      label.append(select)
      return label
    }
    const control=document.createElement('input')
    control.type='number'
    control.id='edit-'+f.label
    control.min=String(f.min)
    if(f.max!==Number.MAX_SAFE_INTEGER) control.max=String(f.max)
    // Keep v4 fractional values editable, but nudge ordinary whole stats by 1.
    const whole=f.label==='statDefense'||f.label==='statAttack'
    const inputStep=(n:number)=>String(whole&&Number.isInteger(n)?1:f.step)
    control.step=inputStep(f.value)
    control.required=true
    control.value=String(f.value)
    control.oninput=()=>{
      const n=control.valueAsNumber
      control.step=inputStep(n)
      if(validNumber(f,n)) {
        invalid.delete(f.label)
        f.set(n)
      } else invalid.set(f.label,f)
      control.setAttribute('aria-invalid',String(invalid.has(f.label)))
      preview()
    }
    label.append(control)
    return label
  }

  quick.onchange=()=>{draft.quickActions=quick.checked;preview()}

  function show(page:Page) {
    quick.checked=draft.quickActions
    current=page
    get('reachHelp').hidden=page==='arenaCard'||draft.units[page].reach===undefined
    get('closeIn').hidden=page!=='great_axe_warrior'
    invalid.clear()
    for(const [id,button] of tabs) button.setAttribute('aria-pressed',String(id===page))
    portrait(get<HTMLCanvasElement>('portrait'),page)
    const fields=page==='arenaCard'?arenaControls(draft):unitControls(draft.units[page])
    get('baseFields').replaceChildren(...fields.slice(0,7).map(input))
    get('skillFields').replaceChildren(...fields.slice(7).map(input))
    get('abilityHeading').hidden=fields.length<=7
    preview()
  }

  for(const page of ['arenaCard',...roles] as const) {
    const button=document.createElement('button')
    const icon=document.createElement('canvas')
    icon.width=icon.height=84
    icon.setAttribute('aria-hidden','true')
    portrait(icon,page)
    const name=document.createElement('span')
    name.textContent=t(page)
    button.append(icon,name)
    button.onclick=()=>{
      if(!invalid.size && (current==='arenaCard'||validMana(draft.units[current]) && draft.units[current].range<=(draft.units[current].reach??Infinity))) show(page)
      else get<HTMLFormElement>('settings').reportValidity()
    }
    get('unitTabs').append(button)
    tabs.set(page,button)
  }
  function open(page:Page) {
    pause()
    get('configStatus').textContent=''
    draft=structuredClone(applied)
    show(page)
    dialog.showModal()
    tabs.get(page)?.scrollIntoView?.({block:'nearest',inline:'nearest'})
  }
  get('tune').onclick=()=>open('arenaCard')
  get('cancelTune').onclick=()=>dialog.close()
  get('restoreOne').onclick=()=>{
    if(current==='arenaCard') draft.arena=structuredClone(defaults.arena)
    else draft.units[current]=structuredClone(defaults.units[current])
    show(current)
  }
  get('restoreAll').onclick=()=>{draft=structuredClone(defaults);show(current)}
  get('closeIn').onclick=()=>{
    Object.assign(draft.units.great_axe_warrior,{range:1,reach:2})
    show(current)
  }
  get('exportConfig').onclick=()=>{
    const kind=get<HTMLSelectElement>('scope').value as Scope
    download(kind,settingsFile(draft,kind))
  }
  get('importConfig').onclick=()=>get('configFile').click()
  picker('configFile',get('configStatus'),text=>{
    if(!dialog.open) return
    draft=readFile(text,draft)
    show(current)
    get('configStatus').textContent=t('loaded')
  })
  function apply() {
    if(get<HTMLButtonElement>('applyTune').disabled) return
    const previous=columns
    applySettings(draft)
    try { restart(previous) }
    catch(e) {
      applySettings(applied)
      if(!(e instanceof RangeError)) throw e
      get('configStatus').textContent=t('tooDense')
      return
    }
    applied=structuredClone(draft)
    const status=get('customRules')
    status.hidden=JSON.stringify(settingsFile(applied,'settings'))===JSON.stringify(settingsFile(defaults,'settings'))
    status.textContent=t('customRules',{size:size(),storm:draft.arena.stormAt,limit:draft.arena.endAt})
    dialog.close()
  }
  get('applyTune').onclick=apply
  get('settings').onsubmit=e=>{e.preventDefault();apply()}
  return Object.assign(open,{restore:()=>applySettings(applied),snapshot:()=>structuredClone(applied)})
}
