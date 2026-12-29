import { connection } from './connection.ts'
import { t, type Key } from '../i18n/text.ts'
import { edit, lock, payout, type Edit } from '../match/prediction.ts'
import type { Battle } from '../simulation/model.ts'
import { el, icon, input, node, spectator } from '../ui/watch.ts'
import { player } from '../ui/profile.ts'
import { hear, playSound, unlock } from '../ui/sound.ts'
import { finalBoard, scoreboard, setSeats, self, type Presence, type Snapshot } from '../ui/score.ts'
import { predictions } from '../ui/predictions.ts'
import { presentation } from '../ui/presentation.ts'
import { Playback, progressAt } from './playback.ts'
import type { Starter } from '../content/catalog.ts'

type Guest={name:string,role:Starter}
type Message={type:'offer',game:string,round:number,phase:Snapshot['phase']|'lobby'|'countdown',balance:number}|
  {type:'lobby',game:string,seats:Guest[],self:number,locked:boolean}|
  {type:'countdown',game:string,seconds:number}|
  {type:'chat',game:string,lines:{id:number,text:string}[]}|
  {type:'state',game:string,seq:number,ack:number,percent:number,view:Snapshot,battle:Battle,presence:Presence[]}

const game=el('game'),lobby=el('lobby'),join=el('joinForm'),launch=el('launch') as HTMLButtonElement
const hint=el('roomHint'),guest=input('guest'),message=input('message')
const sync=node('span')
sync.id='sync'
el('phase').after(sync)
const served=location.protocol==='http:' && location.hostname==='127.0.0.1'
join.hidden=!served
el('startHelp').hidden=served
if(!served) hint.textContent=t('roomFile')
guest.value=player.name
const watch=spectator(()=>{})
const present=presentation(watch,8)
const controls=predictions(action=>{
  if(!current?.draft || stale) return
  pending.push({seq:++editSeq,action})
  send({type:'edit',action,round:current.round,seq:editSeq})
  if(action.type!=='percent') playSound('tap')
  paintControls(current)
})
let gameId='',seats:Guest[]=[],scores:ReturnType<typeof scoreboard>
let current:Snapshot|undefined,previous:Snapshot|undefined
let editSeq=0,received=0,lastState=0,stale=false,heard=-1
let pending:{seq:number,action:Edit}[]=[]
let playback=new Playback()
let maskedVotes=false,locked=false,restoring=true,syncedUntil=0
const prompt=el('leavePrompt') as HTMLDialogElement
const link=connection({receive,pause,stop:ended})
const send=link.send

function paintControls(v:Snapshot) {
  if(!pending.length || !v.draft) return controls(v)
  const balance=v.players[self].balance
  const draft=pending.reduce((d,p)=>edit(d,p.action,balance),v.draft)
  const ticket=lock(draft,balance)
  controls({...v,draft,preview:ticket?payout(ticket)-ticket.amount:null})
}

function draw(b:Battle,restored=false) {
  if(!current) return
  if(current.round!==previous?.round) heard=-1
  // Interpolated ticks may not yet include the next sample's hit events.
  const eventStep=current.phase==='battle'?playback.frames[0].step:b.step
  if(restored) heard=eventStep
  if(eventStep>heard) {
    hear({...b,events:b.events.filter(e=>e.step>heard)})
    heard=eventStep
  }
  present(current,previous,b,b.events)
  previous=current
}

function render(now:number) {
  if(!current || current.phase==='final' || current.phase==='failed') return
  if(stale) {
    requestAnimationFrame(render)
    return
  }
  if(current.phase==='battle') draw(playback.sample(now))
  else if(current.remainingMs!==null) {
    const transform='scaleX('+progressAt(current,now-lastState)+')'
    el('phaseLine').style.transform=transform
    if(current.timeline) el('pickLine').style.transform=transform
    if(current.phase==='settlement') scores(current,now)
  }
  sync.textContent=now<syncedUntil?t('roomSynced'):current.phase==='battle' && playback.catching?t('roomCatch'):''
  requestAnimationFrame(render)
}

function receive(m:Message) {
  if(gameId && m.game!==gameId) return
  if(m.type==='offer') {
    gameId=m.game
    const phase=m.phase==='lobby'?t('roomTitle'):m.phase==='countdown'?t('roomCountdown'):t(m.phase)
    hint.textContent=t('roomOffer',{phase:m.round?t('roomOfferRound',{round:m.round,phase}):phase,balance:m.balance})
    lobby.inert=false
    el('lobbyActions').hidden=el('takeover').hidden=el('retry').hidden=false
    el('connecting').hidden=el('reconnect').hidden=true
  } else if(m.type==='lobby') {
    locked=m.locked
    if(!current) stale=false
    el('takeover').hidden=el('retry').hidden=true
    el('lobbyActions').hidden=el('leaveLobby').hidden=false
    el('connecting').hidden=el('reconnect').hidden=true
    lobby.inert=false
    hint.textContent=t('roomTip')
    gameId=m.game
    seats=m.seats
    setSeats(seats,m.self)
    el('population').textContent=t('inRoom',{count:seats.length})
    el('guests').replaceChildren(...seats.map((p,id)=>{
      const row=node('div')
      row.append(icon(p.role),node('strong',p.name),node('small',id===self?t('you'):''))
      return row
    }))
    launch.hidden=false
    launch.disabled=m.locked
  } else if(m.type==='countdown') {
    hint.textContent=t('roomLocked',{seconds:m.seconds})
  } else if(m.type==='chat') {
    const lines=el('lines')
    const follow=lines.scrollHeight-lines.scrollTop<=lines.clientHeight+12
    lines.replaceChildren(...m.lines.map(line=>{
      const row=node('div')
      row.append(node('strong',seats[line.id].name+'  ',line.id===self?'mine':''),document.createTextNode(line.text))
      return row
    }))
    if(follow) lines.scrollTop=lines.scrollHeight
  } else if(m.type==='state' && m.seq>received) {
    received=m.seq
    editSeq=Math.max(editSeq,m.ack)
    const resumed=restoring || stale
    if(stale) syncedUntil=performance.now()+1200
    maskedVotes=false
    restoring=false
    stale=false
    game.inert=false
    message.disabled=false
    el('leaveGame').hidden=false
    el('connecting').hidden=el('reconnect').hidden=true
    const now=lastState=performance.now(),v=m.view
    if(!current) {
      scores=scoreboard()
      lobby.hidden=true
      game.hidden=false
      requestAnimationFrame(render)
    }
    if(resumed || v.round!==current?.round || !v.draft) pending=[]
    else pending=pending.filter(p=>p.seq>m.ack)
    const changed=current?.phase!==v.phase || v.round!==current?.round
    if(changed || resumed) playback=new Playback()
    current=v
    el('predictions').inert=false
    if(v.phase==='battle') {
      playback.push(m.battle,now)
      if(changed || resumed) draw(m.battle,resumed)
    } else draw(m.battle,resumed)
    scores(v,now,m.presence,resumed)
    if(resumed) controls(v,true,m.percent)
    else paintControls(v)
    if(v.phase==='final' || v.phase==='failed') {
      sync.textContent=''
      message.disabled=true
      watch.closeDamage()
      if(v.phase==='final') finalBoard(v)
      if(prompt.open) prompt.close()
      link.stop()
      if(v.phase==='failed') {
        link.forget()
        ended('failedHelp')
      }
    }
  }
}

function pause(elapsed:number) {
  if(!stale) {
    stale=true
    pending=[]
    if(prompt.open) prompt.close()
    el('predictions').inert=true
    message.disabled=true
    lobby.inert=true
    if(current) controls(current,true)
  }
  const age=performance.now()-lastState
  const immediate=(current?.lockInMs??Infinity)-age<=5000
  if(current?.phase==='public' && age>=current.remainingMs! && !maskedVotes) {
    maskedVotes=true
    const masked={...current,phase:'hidden' as const,players:current.players.map(p=>({...p,choice:undefined}))}
    scores(masked,performance.now())
    controls(masked,true)
  }
  el('connecting').hidden=elapsed>=5000 || (!immediate && elapsed<1000)
  el('reconnect').hidden=elapsed<5000
  game.inert=elapsed>=5000
}

function ended(reason:Key) {
  current=undefined
  stale=true
  if(prompt.open) prompt.close()
  game.hidden=true
  lobby.hidden=lobby.inert=false
  hint.textContent=t(reason)
  el('connecting').hidden=el('reconnect').hidden=true
  el('guests').replaceChildren()
  el('population').textContent=''
  launch.hidden=join.hidden=el('takeover').hidden=el('leaveLobby').hidden=true
  el('lobbyActions').hidden=el('retry').hidden=false
}

function home() {
  link.stop()
  // Returning while disconnected must also work with the server down.
  ended('roomTip')
  gameId=''
  watch.closeDamage()
  received=editSeq=0
  previous=undefined
  pending=[]
  restoring=true
  stale=false
  el('rankRows').replaceChildren()
  el('lines').replaceChildren()
  message.value=''
  el('finalScreen').hidden=el('lobbyActions').hidden=el('retry').hidden=true
  join.hidden=false
}

function leave() {
  if(stale) return
  if(prompt.open) prompt.close()
  game.inert=lobby.inert=true
  hint.textContent=t('roomLeaving')
  send({type:'leave'})
}

join.onsubmit=e=>{
  e.preventDefault()
  if(!served || !guest.value.trim() || join.hidden) return
  unlock()
  join.hidden=true
  link.begin({name:guest.value.trim(),role:player.role})
}
launch.onclick=()=>{unlock();send({type:'start'})}
el('say').onsubmit=e=>{
  e.preventDefault()
  if(!stale && message.value.trim()) send({type:'chat',text:message.value})
  message.value=''
}
el('leaveGame').onclick=()=>{
  if(stale) return
  ;(el('gameSettings') as HTMLDetailsElement).open=false
  prompt.showModal()
}
el('leaveLobby').onclick=()=>{
  if(!locked) return leave()
  document.body.append(prompt)
  prompt.showModal()
}
el('abandon').onclick=leave
el('stay').onclick=()=>prompt.close()
el('takeover').onclick=()=>{unlock();send({type:'takeover'})}
el('tryNow').onclick=link.open
el('goHome').onclick=el('retry').onclick=home
el('backHome').onclick=()=>{link.forget();home()}
if(served && link.begin()) join.hidden=true
