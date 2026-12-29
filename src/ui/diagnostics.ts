import { config } from '../content/config.ts'
import { describe } from '../content/describe.ts'
import { cooldown, Inspection, matches, type Entry, type Stat } from '../debug/inspect.ts'
import { t, type Key } from '../i18n/text.ts'
import { cells } from '../simulation/hex.ts'
import type { Battle, Unit } from '../simulation/model.ts'
import { HZ, HP } from '../simulation/rules.ts'
import { floating } from './floating.ts'
import { el, fmt, input, node } from './watch.ts'

const kinds={
  start:'dbgStart',cancel:'dbgCancel',attack:'dbgAttack',hit:'dbgHit',break:'dbgBreak',death:'dbgDeath',
  evergreen:'dbgEvergreen',regen:'dbgRegen',heal:'dbgHeal',summon:'dbgSummon',blocked:'dbgBlocked',
  dash:'dbgDash',meteor:'dbgMeteor',blast:'dbgBlast',power_arrow:'dbgArrow',miss:'dbgMiss',
  overtime:'overtime',finish:'dbgFinish'
} as const satisfies Record<Entry['kind'],Key>
const metrics={damage:'damageShort',healing:'healingShort',taken:'takenShort',dps:'dbgDps',hps:'dbgHps',
  survival:'dbgLife',firstAttack:'dbgFirst'} as const satisfies Record<Stat,Key>
const phases={idle:'dbgIdle',windup:'dbgWindup',active:'dbgActive',cast:'dbgCast',recover:'dbgRecover'} as const
const fighter=(u:Unit)=>t('fighter',{role:t(u.role),n:u.id})
const location=(n:number)=>[cells[n].col+1,cells[n].row+1].join(', ')
const ms=(n:number)=>t('dbgMs',{ms:n.toFixed(3)})
const time=(n:number)=>t('hexSeconds',{seconds:n.toFixed(3)})
const select=(id:string)=>el(id) as HTMLSelectElement
const pageSize=40

function eventRow(e:Entry) {
  const row=node('div','','dbgEntry')
  const stamp=node('span',time(e.step/HZ))
  stamp.title=t('dbgEventStep',{n:e.step})
  let text=t(kinds[e.kind])
  if(e.kind==='finish') text+=' · '+t(e.result)
  else if(e.kind!=='overtime') {
    if(e.kind==='attack' && e.value===2) text=t('dbgCritical')
    text='#'+e.source+' '+text+(e.target?' → #'+e.target:'')
    if(e.value && e.kind!=='attack') text+=' · '+fmt(e.value)
    row.title='('+fmt(e.x)+', '+fmt(e.y)+')'
  }
  row.append(stamp,node('span',text))
  return row
}

export function diagnostics(read:()=>Battle,render:()=>void) {
  const toggle=el('labDebug'),panel=el('debugWindow'),content=el('dbgContent')
  const fit=floating(panel,el('dbgTitle'),el('dbgResize'),250)
  panel.hidden=true
  const unit=select('dbgUnit'),actor=select('dbgActor'),kind=select('dbgKind'),metric=select('dbgMetric')
  const moves=input('dbgMove'),hits=input('dbgReach')
  const tabs={dbgInspect:'dbgInfo',dbgStats:'dbgRanks',dbgEvents:'dbgLog'}
  type Tab=keyof typeof tabs
  let tab:Tab='dbgInspect',stats=new Inspection(),count=-1,last=-1
  let filtered:Entry[]=[],offset=0,end=0,shown=-1
  const empty=t('hexEmpty')
  const labels=['dbgState','dbgCell','dbgXY','dbgTo','dbgReserved','cardTarget','dbgCooldown',
    'cardHp','cardShield','cardMana','statAttack','statDefense','statRate','cardRange','cardSpeed','cardCrit'] as const
  const fields=labels.map(key=>{
    const dd=node('dd')
    el('dbgFields').append(node('dt',t(key)),dd)
    return dd
  })
  kind.add(new Option(t('dbgTypes'),''))
  for(const [id,key] of Object.entries(kinds)) kind.add(new Option(t(key),id))
  for(const [id,key] of Object.entries(metrics)) metric.add(new Option(t(key),id))
  metric.value='damage'
  function refresh() {last=-1;render()}
  function switchTab(next:Tab) {
    tab=next
    for(const [id,body] of Object.entries(tabs)) {
      el(body).hidden=tab!==id
      el(id).setAttribute('aria-pressed',String(tab===id))
    }
    content.scrollTop=0
    refresh()
  }
  function open(value:boolean) {
    panel.hidden=!value
    toggle.setAttribute('aria-expanded',String(value))
    if(value) {
      if(panel.style.left) fit()
      switchTab(tab)
    }
    else refresh()
  }
  toggle.onclick=()=>open(panel.hidden)
  el('dbgClose').onclick=()=>open(false)
  panel.onkeydown=e=>{if(e.key==='Escape'){open(false);toggle.focus()}}
  for(const key of Object.keys(tabs) as Tab[]) el(key).onclick=()=>switchTab(key)
  unit.onchange=metric.onchange=moves.onchange=hits.onchange=refresh
  input('dbgStep').oninput=refresh
  function clearLog() {filtered=[];offset=end=0;shown=-1}
  actor.onchange=kind.onchange=()=>{clearLog();content.scrollTop=0;refresh()}
  el('dbgOlder').onclick=()=>{end=(end||filtered.length)-pageSize;shown=-1;refresh()}
  el('dbgNewer').onclick=()=>{end=end+pageSize>=filtered.length?0:end+pageSize;shown=-1;refresh()}

  function roster(b:Battle) {
    if(count===b.units.length) return
    if(count<0) {
      unit.replaceChildren()
      actor.replaceChildren(new Option(t('dbgAll'),'0'))
      actor.value='0'
      count=0
    }
    for(const u of b.units.slice(count)) {
      const text=t(u.side)+' · '+fighter(u)
      for(const box of [unit,actor]) box.add(new Option(text,String(u.id)))
    }
    if(!count) unit.value=b.units.length?'1':''
    count=b.units.length
  }

  function inspect(b:Battle) {
    const u=b.units[Number(unit.value)-1]
    el('dbgFields').hidden=!u
    el('dbgGuide').hidden=!moves.checked || !u
    el('dbgShape').hidden=!hits.checked || !u
    const n=input('dbgStep')
    n.max=String(Math.max(1,b.step))
    const cost=stats.costs[(n.value?Number(n.value):b.step)-1]
    el('dbgReadout').textContent=cost===undefined?empty:ms(cost)
    el('dbgMean').textContent=t('dbgMean',{avg:(stats.elapsed/(b.step||1)).toFixed(3),peak:stats.peak.toFixed(3)})
    if(!u) {el('dbgSkill').textContent=t('dbgNoUnits');return}
    const c=config[u.role],walk=u.hp?b.hex.travel[u.id]:undefined,at=b.hex.cell[u.id]
    const target=b.units[u.target-1],ticks=cooldown(u)
    el('dbgShape').textContent=t(c.weapon.kind==='shot'?'dbgShot':'dbgMelee')
    const values=[
      t(!u.hp?'dbgDone':walk?'dbgTravel':phases[u.phase]),location(at),fmt(u.x)+', '+fmt(u.y),
      walk?location(walk.to):empty,walk && at!==walk.to?location(walk.to):empty,
      u.hp && target?.hp?fighter(target):empty,
      u.hp?t('dbgTicks',{n:ticks,s:(ticks/HZ).toFixed(3)}):empty,
      fmt(u.hp/HP)+' / '+c.health,fmt(u.shield/HP),c.mana?u.mana+' / '+c.mana.max:empty,
      fmt(c.attack),fmt(c.defense),fmt(c.rate),fmt(c.range),fmt(c.speed),fmt(100*(c.critical?.chance??0))+'%'
    ]
    fields.forEach((field,i)=>{if(field.textContent!==values[i]) field.textContent=values[i]})
    el('dbgSkill').textContent=(u.owner?t('summonedBy',{id:u.owner})+' · ':'')+describe(c)
  }
  function choose(id:number) {
    if(!id) return
    roster(read())
    unit.value=String(id)
    if(panel.hidden) {tab='dbgInspect';open(true)}
    else switchTab('dbgInspect')
  }
  const board=el('dbgBoard')
  function rankRow(u:Unit) {
    const row=node('button','',u.side==='left'?'west':'east')
    const bar=node('span'),meter=node('i'),amount=node('b')
    bar.append(meter)
    row.append(node('span',fighter(u)),bar,amount)
    row.onclick=()=>choose(u.id)
    board.append(row)
    return {row,meter,amount}
  }
  const ranking:ReturnType<typeof rankRow>[]=[]
  function rank(b:Battle) {
    const stat=metric.value as Stat,rows=stats.rank(b,stat)
    const seconds=stat==='survival'||stat==='firstAttack'
    const peak=Math.max(0,...rows.map(r=>r.value??0))
    el('dbgRankNote').textContent=stat==='survival'?'':t(stat==='firstAttack'?'dbgFirstNote':
      stat==='dps'||stat==='hps'?'dbgRateNote':'dbgLegend')
    rows.forEach(({u,value,share},i)=>{
      const {row,meter,amount}=ranking[u.id]??=rankRow(u)
      row.style.order=String(i)
      meter.style.width=(peak?100*(value??0)/peak:0)+'%'
      meter.style.background=share<1?'linear-gradient(to right,currentColor '+100*share+'%,transparent '+100*share+'%),repeating-linear-gradient(120deg,#ffffff80 0 2px,transparent 2px 4px),currentColor':''
      row.title=t(u.side)+' · '+fighter(u)+(share<1 && value!==null?' · '+t('statSplit',{own:fmt(share*value),summons:fmt((1-share)*value)}):'')
      row.classList.toggle('fallen',!u.hp)
      amount.textContent=value===null?empty:seconds?time(value):fmt(value)
    })
  }
  function events(b:Battle) {
    const log=b.report!.events
    while(offset<log.length) {
      const e=log[offset++]
      if(matches(e,Number(actor.value),kind.value)) filtered.push(e)
    }
    const to=end||filtered.length,from=Math.max(0,to-pageSize)
    input('dbgOlder').disabled=!from
    input('dbgNewer').disabled=to===filtered.length
    el('dbgPage').textContent=to?t('dbgPage',{a:from+1,b:to,n:filtered.length}):t('dbgEmpty')
    if(shown===to) return
    shown=to
    el('dbgEntries').replaceChildren(...filtered.slice(from,to).reverse().map(eventRow))
  }
  return {
    reset() {
      stats=new Inspection();count=last=-1;clearLog()
      ranking.length=0;board.replaceChildren()
      input('dbgStep').value='';kind.value=''
      content.scrollTop=0
    },
    advance:(b:Battle)=>stats.advance(b),
    choose,
    overlay() {
      if(panel.hidden) return
      roster(read())
      return {id:Number(unit.value),moves:moves.checked,hits:hits.checked}
    },
    show(b:Battle,playing:boolean) {
      if(panel.hidden || (playing && last>=0 && b.step-last<5)) return
      last=b.step
      el('dbgTime').textContent=t('dbgTime',{n:b.step,time:(b.step/HZ).toFixed(3)})
      el('dbgCost').textContent=b.step?t('dbgCost',{ms:stats.costs[b.step-1].toFixed(3)}):empty
      if(tab==='dbgInspect') inspect(b)
      if(tab==='dbgStats') rank(b)
      if(tab==='dbgEvents') events(b)
    }
  }
}
