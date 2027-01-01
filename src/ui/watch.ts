import { floating, pageScale } from './floating.ts'
import type { Role } from '../content/catalog.ts'
import { config } from '../content/config.ts'
import { describe } from '../content/describe.ts'
import { t } from '../i18n/text.ts'
import { draw } from '../rendering/arena.ts'
import { pickCell, touchFighter } from '../rendering/hex.ts'
import { body } from '../rendering/sprites.ts'
import { totals, type Battle, type BattleEvent, type Unit } from '../simulation/model.ts'
import { scores, type Metric } from '../simulation/report.ts'
import { HP, HZ, type Side } from '../simulation/rules.ts'

export const el=(id:string)=>document.getElementById(id)!
export const input=(id:string)=>el(id) as HTMLInputElement
export function node(tag:string,text='',cls='') {
  const n=document.createElement(tag)
  n.textContent=text
  n.className=cls
  return n
}
export function icon(role:Role,side:Side='left') {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=42
  const ctx=canvas.getContext('2d')!
  ctx.setTransform(1,0,0,1,21,25)
  body(ctx,role,side,'idle',input('colorHelp').checked)
  return canvas
}
export const fmt=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2})
const name=(u:Unit)=>t('fighter',{role:t(u.role),n:u.id})
const sideClass=(s:Side)=>s==='left'?'west':'east'

export function spectator(onInspect:()=>void) {
  const world=el('world')
  const canvas=el('arena') as HTMLCanvasElement
  const ctx=canvas.getContext('2d')!
  let b:Battle, events:BattleEvent[]=[]
  let chosen=0, group='', hover=-1, lastSort=-1, lastHUD=-1
  let teamKey='',defaultCard=false
  const active=(u:Unit)=>u.id===chosen || group===u.side+u.role
  const pointers=new Map<number,{x:number,y:number}>()
  let scale=1,x=0,y=0,drag=false
  function transform() {
    const maxX=world.clientWidth*(scale-1)/2, maxY=world.clientHeight*(scale-1)/2
    x=Math.max(-maxX,Math.min(maxX,x)); y=Math.max(-maxY,Math.min(maxY,y))
    world.style.transform=scale===1?'':'translate('+x+'px,'+y+'px) scale('+scale+')'
    el('fitView').hidden=scale===1
  }
  // The CSS box always fits all artwork. Only the camera may crop the edges.
  const openingZoom=1.14
  function center(zoom:number) {scale=zoom;x=y=0;transform()}
  el('fitView').onclick=()=>center(1)
  window.addEventListener('resize',()=>{if(scale>1) transform()})
  world.onwheel=e=>{
    if(!e.deltaY || (scale===1 && e.deltaY>0)) return
    e.preventDefault()
    scale=Math.max(1,Math.min(2.8,scale-e.deltaY*.002))
    transform()
  }
  function choose(id=0,type='') {
    defaultCard=false
    chosen=id;group=type
    lastHUD=-1
    el('game').classList.toggle('infoOpen',!!(id||type))
    drawFrame(true)
    if(id || type) onInspect()
  }
  el('unselect').onclick=()=>choose()
  function cycle(direction:number) {
    // IDs are stable within a side, even when a summon joins later.
    const order=(['left','right'] as const).flatMap(side=>b.units.filter(u=>u.side===side))
    const index=order.findIndex(active)
    for(let i=1;i<=order.length;i++) {
      const u=order[(index+i*direction+order.length)%order.length]
      if(u.hp) return choose(u.id)
    }
  }
  el('prevFighter').onclick=()=>cycle(-1)
  el('nextFighter').onclick=()=>cycle(1)
  world.onpointerdown=e=>{
    world.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    drag=pointers.size>1
  }
  const cellAt=(e:PointerEvent)=>pickCell(canvas.getBoundingClientRect(),e.clientX,e.clientY)?.id??-1
  world.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p) {
      if(b.step) return
      const next=cellAt(e)
      if(hover!==next) {hover=next;drawFrame()}
      return
    }
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(!drag && Math.hypot(dx,dy)<5) return
    drag=true
    const other=[...pointers.values()].find(v=>v!==p)
    if(other) {
      const dist=Math.hypot(p.x-other.x,p.y-other.y)
      scale=Math.max(1,Math.min(2.8,scale*Math.hypot(e.clientX-other.x,e.clientY-other.y)/Math.max(1,dist)))
    } else { x+=dx/pageScale();y+=dy/pageScale() }
    p.x=e.clientX;p.y=e.clientY
    transform()
  }
  world.onpointercancel=e=>{pointers.delete(e.pointerId);drag=true}
  world.onpointerleave=()=>{if(hover>=0){hover=-1;drawFrame()}}
  world.onpointerup=e=>{
    const p=pointers.get(e.pointerId)
    pointers.delete(e.pointerId)
    if(!p || drag || Math.hypot(p.x-e.clientX,p.y-e.clientY)>=5) return
    const cell=cellAt(e)
    const id=e.pointerType==='touch'?touchFighter(b,canvas.getBoundingClientRect(),e.clientX,e.clientY)
      :b.units.find(u=>u.hp && b.hex.cell[u.id]===cell)?.id??0
    choose(chosen===id?0:id)
  }
  function hud() {
    const assist=input('colorHelp').checked
    const live=b.units.filter(u=>u.hp)
    const key=String(assist)+'/'+live.map(u=>u.id).join()
    for(const side of ['left','right'] as const) {
      const {hp,max,fraction,shield,count,summons}=totals(b,side)
      el(side+'Life').classList.toggle('lastFighter',count+summons===1 && !b.result)
      el(side+'Life').textContent=t('alive',{n:count+summons})+' · '+t('health',{hp:Math.ceil(hp),max})+
        (shield?' · '+t('shields',{n:Math.ceil(shield)}):'')
      el(side+'Track').style.transform='scaleX('+fraction+')'
      if(key===teamKey) continue
      const roles=live.filter(u=>u.side===side).map(u=>u.role)
      el(side+'Types').replaceChildren(...[...new Set(roles)].map(role=>{
        const n=roles.filter(r=>r===role).length
        const button=node('button')
        button.title=t('typeCount',{role:t(role),count:n})+' · '+describe(config[role])
        button.setAttribute('aria-label',button.title)
        button.append(icon(role,side),node('b','×'+n))
        button.onclick=()=>choose(0,group===side+role?'':side+role)
        return button
      }))
    }
    const delta=totals(b,'left').fraction-totals(b,'right').fraction
    el('leftTrack').classList.toggle('ahead',b.step>0 && delta>0)
    el('rightTrack').classList.toggle('ahead',b.step>0 && delta<0)
    teamKey=key
  }
  // Keep every field in place, including stats not applicable to this role.
  const labels=['cardHp','cardShield','cardDps','statAttack','statRate','statDefense','cardSpeed',
    'cardRange','cardCrit','cardMana','cardRecovery','cardTarget'] as const
  const values=labels.map(key=>{
    const label=node('dt',t(key)), value=node('dd')
    if(key==='cardDps') label.title=t('dpsHint')
    el('combatStats').append(label,value)
    return value
  })
  let cardKey=''
  function inspect() {
    const u=defaultCard?b.units[0]:b.units.find(active)
    const instance=defaultCard || !!chosen
    el('unselect').hidden=el('fighterCard').hidden=!u
    const open=el('openInfo') as HTMLButtonElement
    open.disabled=!u
    if(!u) {cardKey='';return}
    const c=config[u.role], mana=c.mana, empty=t('hexEmpty')
    const key=[instance,chosen,u.side,u.role,input('colorHelp').checked].join('/')
    if(key!==cardKey) {
      cardKey=key
      el('fighterCard').className=sideClass(u.side)
      el('fighterIcon').replaceChildren(icon(u.role,u.side))
      el('cardSide').textContent=t(u.side)
      el('lineageText').textContent=instance && u.owner?t('summonedBy',{id:u.owner}):t('racePlaceholder')
      el('cardName').textContent=instance?name(u):t(u.role)
      el('abilityText').textContent=describe(c)||empty
      el('inspection').scrollTop=0
    }
    const target=b.units[u.target-1]
    const regen=mana?.perAttack?t('gainPerHit',{n:mana.perAttack}):
      mana?.perSecond?t('gainPerSecond',{n:mana.perSecond}):empty
    const fields=[
      instance && !u.hp?t('unitOut'):fmt(instance?u.hp/HP:c.health)+' / '+fmt(c.health),
      fmt(instance?u.shield/HP:c.shield??0),fmt(c.attack*c.rate),fmt(c.attack),fmt(c.rate),
      fmt(c.defense),fmt(c.speed),fmt(c.range),fmt(100*(c.critical?.chance??0))+'%',
      mana?(instance?u.mana:mana.initial)+' / '+mana.max:empty,regen,
      instance && u.hp && target?.hp?name(target):empty
    ]
    fields.forEach((text,i)=>{
      if(values[i].textContent!==text) values[i].textContent=values[i].title=text
    })
  }
  const panel=el('damageWindow'),list=el('damageList'),toggle=el('showDamage')
  const fitPanel=floating(panel,el('damageTitle'),el('resizeDamage'))
  const rows=new Map<number,{row:HTMLElement,bar:HTMLElement,value:HTMLElement}>()
  const tabs={damage:el('statDamage'),healing:el('statHealing'),taken:el('statTaken')}
  let metric:Metric='damage'
  function setMetric(next:Metric) {
    metric=next
    for(const [key,button] of Object.entries(tabs)) button.setAttribute('aria-pressed',String(key===metric))
    lastSort=-1
  }
  for(const key of Object.keys(tabs) as Metric[]) tabs[key].onclick=()=>{
    setMetric(key)
    damage()
    list.scrollTop=0
    rows.get(chosen)?.row.scrollIntoView?.({block:'nearest'})
  }
  let lastAssist=false
  function closeDamage() {
    panel.hidden=true
    toggle.setAttribute('aria-expanded','false')
  }
  toggle.onclick=()=>{
    if(!panel.hidden) return closeDamage()
    panel.hidden=false
    toggle.setAttribute('aria-expanded','true')
    lastSort=-1
    damage()
    fitPanel()
  }
  el('closeDamage').onclick=closeDamage
  panel.onkeydown=e=>{
    if(e.key==='Escape') {closeDamage();toggle.focus()}
  }
  function damage() {
    if(panel.hidden) return
    const second=Math.floor(b.step/HZ),assist=input('colorHelp').checked
    const data=scores(b,metric)
    if(assist!==lastAssist) {rows.clear();lastAssist=assist}
    if(second!==lastSort || rows.size!==b.units.length || b.result) {
      lastSort=second
      const ranked=data.sort((a,b)=>b.total-a.total).map(({u})=>{
        const existing=rows.get(u.id)
        if(existing) return existing.row
        const row=node('button','',sideClass(u.side))
        const meter=node('span','','meter'),bar=node('i'),value=node('b')
        meter.append(bar,value)
        row.append(icon(u.role,u.side),node('span',name(u)),meter)
        row.onclick=()=>choose(u.id===chosen?0:u.id)
        rows.set(u.id,{row,bar,value})
        return row
      })
      if(ranked.some((row,i)=>list.children[i]!==row)) list.replaceChildren(...ranked)
    }
    const peak=Math.max(0,...data.map(s=>s.total))
    for(const {u,own,total} of data) {
      const {row,bar,value}=rows.get(u.id)!
      const split=total>own
      const cut=(split?100*own/total:100)+'%'
      bar.style.background=split
        ?'linear-gradient(to right,currentColor '+cut+',transparent '+cut+'),repeating-linear-gradient(120deg,#ffffff80 0 2px,transparent 2px 4px),currentColor'
        :''
      const detail=split?' · '+t('statSplit',{own:fmt(own),summons:fmt(total-own)}):''
      value.textContent=fmt(Math.round(total))
      row.title=t(u.side)+' · '+name(u)+detail
      row.setAttribute('aria-label',row.title+' · '+value.textContent)
      bar.style.width=(peak?100*total/peak:0)+'%'
      row.classList.toggle('out',!u.hp)
      row.setAttribute('aria-pressed',String(u.id===chosen))
    }
  }
  function drawFrame(force=false) {
    const assist=input('colorHelp').checked, reduced=input('lowMotion').checked
    const highlighted=b.units.filter(active).map(u=>u.id)
    draw(ctx,b,events,input('showBars').checked,false,false,reduced,assist,
      input('lowFx').checked,input('showNumbers').checked,
      chosen?b.hex.cell[chosen]:hover,highlighted,input('clearGrid').checked)
    world.classList.toggle('storm',!!b.clock && b.step>=b.clock.overtime && !b.result)
    el('game').classList.toggle('assist',assist)
    el('game').classList.toggle('noMotion',reduced)
    if(force || lastHUD<0 || b.result || b.step-lastHUD>=5) {
      hud();inspect();damage()
      lastHUD=b.step
    }
  }
  for(const id of ['clearGrid','lowMotion','showBars','lowFx','showNumbers','colorHelp'])
    input(id).onchange=()=>drawFrame(true)
  el('openInfo').onclick=()=>el('game').classList.toggle('infoOpen')
  function ranks(open?:boolean) {
    const visible=el('game').classList.toggle('ranksOpen',open)
    el('openRanks').setAttribute('aria-expanded',String(visible))
  }
  el('openRanks').onclick=()=>ranks()
  return {
    inspectFirst:()=>choose(1),
    replayFrame(state:Battle,fx:BattleEvent[],seek=false) {
      b=state;events=fx
      if(seek) {
        lastSort=lastHUD=-1
        rows.clear()
        if(chosen>b.units.length) {chosen=0;el('game').classList.toggle('infoOpen',false)}
      }
      drawFrame(seek)
    },
    closeDamage,
    reset(preview=false,firstRound=false){
      setMetric('damage')
      defaultCard=preview
      chosen=0;group='';hover=-1;teamKey='';lastSort=lastHUD=-1;events=[]
      rows.clear()
      list.replaceChildren()
      list.scrollTop=0
      pointers.clear()
      center(firstRound?openingZoom:preview?Math.min(scale,openingZoom):1)
      el('game').classList.toggle('infoOpen',false)
      if(firstRound || !preview) ranks(false)
    },
    frame(state:Battle,fx:BattleEvent[]) {b=state;events=fx;drawFrame()}
  }
}
