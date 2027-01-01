import { frameMeter } from './timing.ts'
import { matchWidth, resize } from '../simulation/hex.ts'
import { chatControls,distinguish,type ChatPacket } from './chat.ts'
import { connection } from './connection.ts'
import { t, type Key } from '../i18n/text.ts'
import { edit, lock, payout, type Edit } from '../match/prediction.ts'
import type { Battle } from '../simulation/model.ts'
import { el, icon, input, node, spectator } from '../ui/watch.ts'
import { hall } from '../ui/hall.ts'
import { player, profileEditor } from '../ui/profile.ts'
import { hear, playSound, unlock } from '../ui/sound.ts'
import { avatar, playerName, finalBoard, scoreboard, setSeats, self, type Presence, type Snapshot } from '../ui/score.ts'
import { predictions } from '../ui/predictions.ts'
import { presentation } from '../ui/presentation.ts'
import { Playback, progressAt } from './playback.ts'
import type { Starter } from '../content/catalog.ts'

type Guest={name:string,role:Starter}
type Message={type:'offer',game:string,round:number,phase:Snapshot['phase']|'lobby'|'countdown',balance:number}|
  {type:'lobby',game:string,seats:Guest[],self:number,locked:boolean,seconds?:number}|
  {type:'waiting',game:string,elapsed:number}|
  {type:'matching',game:string,seconds:number}|
  {type:'rematch',game:string,seconds:number,ready:number[]}|
  {type:'transfer',game:string}|
  {type:'countdown',game:string,seconds:number}|
  ChatPacket|
  {type:'state',game:string,seq:number,ack:number,percent:number,view:Snapshot,battle:Battle,presence:Presence[]}

const game=el('game'),lobby=el('lobby'),title=el('roomTitle')
const hint=el('roomHint'),message=input('message')
const marks=new Map<number,HTMLElement>()
const ready=input('ready')
let prepared=false,offlineRequested=false
const sync=node('span')
sync.id='sync'
el('phase').after(sync)
function monitor() {
  const label=node('span','','frameSample')
  game.append(label)
  return frameMeter(label)
}
const measure=location.hash==='#perf'?monitor():undefined
const served=location.protocol==='http:' && /^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname) && /^[0-9.]+$/.test(location.hostname)
resize(matchWidth)
const menu=hall(true)
profileEditor(()=>{})
el('startHelp').hidden=served
if(!served) hint.textContent=t('roomFile')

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
const chat=chatControls(send)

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
  measure?.(now,!stale && current?.phase==='battle')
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
  if(m.type==='transfer') {
    resetMatch()
    showQueue()
  } else if(m.type==='waiting') {
    title.textContent=t('roomCapacity')
    hint.textContent=t('roomElapsed',{seconds:m.elapsed})
    el('lobbyActions').hidden=el('localInstead').hidden=el('leaveLobby').hidden=false
    el('localInstead').classList.toggle('primary',m.elapsed>=10)
  } else if(m.type==='matching') {
    hint.textContent=t('roomSearch',{seconds:m.seconds})
  } else if(m.type==='rematch') {
    if(current?.phase!=='final') return
    const open=m.seconds>0
    prepared=m.ready.includes(self)
    for(const [id,marker] of marks) marker.hidden=!open || !m.ready.includes(id)
    el('windowTime').textContent=open?t('roomWindow',{seconds:m.seconds}):t('roomReadOnly')
    ready.textContent=t(prepared?'roomCancelReady':'roomContinue')
    ready.hidden=message.disabled=!open
    ready.disabled=false
    if(!open) {
      chat.close()
      link.stop()
    }
  } else if(m.type==='offer') {
    title.textContent=t('takeSeat')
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
    el('localInstead').hidden=true
    el('leaveLobby').textContent=t(locked?'leaveRoom':'roomCancel')
    title.textContent=t(locked?'roomCountdown':'roomTitle')
    hint.textContent=locked?'':t('roomSearch',{seconds:m.seconds??15})
    gameId=m.game
    seats=distinguish(m.seats)
    chat.roster(seats)
    setSeats(seats,m.self)
    el('population').textContent=t('inRoom',{count:seats.length})
    el('guests').replaceChildren(...seats.map((p,id)=>{
      const row=node('div')
      row.append(icon(p.role),node('strong',p.name),node('small',id===self?t('you'):''))
      return row
    }))
    if(locked) for(let i=seats.length;i<8;i++) {
      const row=node('div','','bot')
      row.append(avatar(i),node('strong',playerName(i)))
      el('guests').append(row)
    }
  } else if(m.type==='countdown') {
    hint.textContent=t('roomLocked',{seconds:m.seconds})
  } else if(m.type==='chat' || m.type==='chatDelta' || m.type==='chatRejected') {
    chat.receive(m)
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
      scores=scoreboard(chat.portrait)
      menu.hide()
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
      chat.close()
      message.disabled=true
      watch.closeDamage()
      if(v.phase==='final') {
        marks.clear()
        finalBoard(v,undefined,(id,row)=>{
          if(id>=seats.length) return
          const marker=node('small',t('roomReady'),'prepared')
          marker.hidden=true
          row.children[2].append(marker)
          marks.set(id,marker)
        })
        chat.post()
      }
      if(prompt.open) prompt.close()
      if(v.phase==='failed') {
        link.stop()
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
    chat.close()
    el('predictions').inert=true
    message.disabled=true
    lobby.inert=true
    ready.disabled=true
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
  if(reason==='roomLeft') {
    if(offlineRequested) return location.assign('/local')
    return home()
  }
  menu.hide()
  title.textContent=t('roomClosed')
  const retryable=reason==='roomTimedOut' || reason==='roomQueueFull'
  el('requeue').hidden=!retryable
  el('localInstead').hidden=!retryable && reason!=='roomMaintenance'
  chat.close()
  current=undefined
  stale=true
  if(prompt.open) prompt.close()
  game.hidden=true
  lobby.hidden=lobby.inert=false
  hint.textContent=t(reason)
  el('connecting').hidden=el('reconnect').hidden=true
  el('guests').replaceChildren()
  el('population').textContent=''
  el('takeover').hidden=el('leaveLobby').hidden=true
  el('lobbyActions').hidden=el('retry').hidden=false
}

function resetMatch() {
  current=previous=undefined
  gameId=''
  prepared=locked=offlineRequested=false
  marks.clear()
  ready.hidden=true
  el('windowTime').textContent=''
  el('history').replaceChildren()
  el('finalRanks').replaceChildren()
  el('guests').replaceChildren()
  el('population').textContent=''
  el('takeover').hidden=el('localInstead').hidden=el('requeue').hidden=true
  el('connecting').hidden=el('reconnect').hidden=true
  el('leaveLobby').hidden=true
  lobby.inert=game.inert=false
  playback=new Playback()
  syncedUntil=0
  watch.closeDamage()
  received=editSeq=0
  pending=[]
  restoring=true
  stale=false
  el('rankRows').replaceChildren()
  chat.reset()
  el('finalScreen').hidden=el('lobbyActions').hidden=el('retry').hidden=true
}
function home() {
  link.stop()
  resetMatch()
  lobby.hidden=true
  menu.show()
}
function showQueue() {
  menu.show(true)
  lobby.hidden=false
  title.textContent=t('roomTitle')
  hint.textContent=t('roomTip')
  el('leaveLobby').textContent=t('roomCancel')
}

function leave() {
  if(stale) return
  if(prompt.open) prompt.close()
  game.inert=lobby.inert=true
  hint.textContent=t('roomLeaving')
  send({type:'leave'})
}

el('beginMatch').onclick=()=>{
  if(!served || el('hall').hidden) return
  unlock()
  showQueue()
  link.begin({name:player.name,role:player.role})
}
el('requeue').onclick=()=>{home();el('beginMatch').click()}
el('localInstead').onclick=()=>{
  if(stale) return location.assign('/local')
  offlineRequested=true
  leave()
}
ready.onclick=()=>{
  if(stale || ready.disabled || ready.hidden) return
  ready.disabled=true
  send({type:'ready',ready:!prepared})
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
el('backHome').onclick=()=>{send({type:'leave'});link.forget();home()}
if(served && !link.begin()) {
  lobby.hidden=true
  menu.show()
}
