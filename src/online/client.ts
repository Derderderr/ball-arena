import { t } from '../i18n/text.ts'
import { edit, lock, payout, type Edit } from '../match/prediction.ts'
import type { Battle } from '../simulation/model.ts'
import { el, icon, input, node, spectator } from '../ui/watch.ts'
import { player } from '../ui/profile.ts'
import { hear, playSound, unlock } from '../ui/sound.ts'
import { finalBoard, scoreboard, setSeats, self, type Snapshot } from '../ui/score.ts'
import { predictions } from '../ui/predictions.ts'
import { presentation } from '../ui/presentation.ts'
import { Playback, progressAt } from './playback.ts'
import type { Starter } from '../content/catalog.ts'

type Guest={name:string,role:Starter}
type Message={type:'lobby',game:string,seats:Guest[],self:number,locked:boolean}|
  {type:'countdown',game:string,seconds:number}|
  {type:'chat',game:string,lines:{id:number,text:string}[]}|
  {type:'state',game:string,seq:number,ack:number,view:Snapshot,battle:Battle}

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
let socket:WebSocket,gameId='',seats:Guest[]=[],scores:ReturnType<typeof scoreboard>
let current:Snapshot|undefined,previous:Snapshot|undefined
let editSeq=0,received=0,lastState=0,stale=false,heard=-1
let pending:{seq:number,action:Edit}[]=[]
let playback=new Playback()

function paintControls(v:Snapshot) {
  if(!pending.length || !v.draft) return controls(v)
  const balance=v.players[self].balance
  const draft=pending.reduce((d,p)=>edit(d,p.action,balance),v.draft)
  const ticket=lock(draft,balance)
  controls({...v,draft,preview:ticket?payout(ticket)-ticket.amount:null})
}

function send(data:object) {
  if(socket.readyState===WebSocket.OPEN) socket.send(JSON.stringify({...data,game:gameId}))
}

function draw(b:Battle) {
  if(!current) return
  if(current.round!==previous?.round) heard=-1
  // Interpolated ticks may not yet include the next sample's hit events.
  const eventStep=current.phase==='battle'?playback.frames[0].step:b.step
  if(eventStep>heard) {
    hear({...b,events:b.events.filter(e=>e.step>heard)})
    heard=eventStep
  }
  present(current,previous,b,b.events)
  previous=current
}

function render(now:number) {
  if(!current || current.phase==='final' || current.phase==='failed') return
  stale=performance.now()-lastState>=2000
  el('predictions').inert=stale
  if(current.phase==='battle') draw(playback.sample(now))
  else if(current.remainingMs!==null && !stale) {
    const transform='scaleX('+progressAt(current,now-lastState)+')'
    el('phaseLine').style.transform=transform
    if(current.timeline) el('pickLine').style.transform=transform
    if(current.phase==='settlement') scores(current,now)
  }
  sync.textContent=stale?t('roomOffline'):current.phase==='battle' && playback.catching?t('roomCatch'):''
  requestAnimationFrame(render)
}

function receive(m:Message) {
  if(gameId && m.game!==gameId) return
  if(m.type==='lobby') {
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
    const now=lastState=performance.now(),v=m.view
    if(!current) {
      scores=scoreboard()
      lobby.hidden=true
      game.hidden=false
      requestAnimationFrame(render)
    }
    if(v.round!==current?.round || !v.draft) pending=[]
    else pending=pending.filter(p=>p.seq>m.ack)
    const changed=current?.phase!==v.phase || v.round!==current?.round
    if(changed) playback=new Playback()
    current=v
    stale=false
    el('predictions').inert=false
    if(v.phase==='battle') {
      playback.push(m.battle,now)
      if(changed) draw(m.battle)
    } else draw(m.battle)
    scores(v,now)
    paintControls(v)
    if(v.phase==='final' || v.phase==='failed') {
      sync.textContent=''
      message.disabled=true
      watch.closeDamage()
      if(v.phase==='final') finalBoard(v)
      else {
        lobby.hidden=false
        game.hidden=true
        hint.textContent=t('failedHelp')
        launch.hidden=true
        el('retry').hidden=false
      }
      socket.close()
    }
  }
}

join.onsubmit=e=>{
  e.preventDefault()
  if(!served || !guest.value.trim()) return
  unlock()
  join.hidden=true
  socket=new WebSocket('ws://'+location.host+'/play')
  socket.onopen=()=>send({type:'join',name:guest.value.trim(),role:player.role})
  socket.onmessage=e=>receive(JSON.parse(e.data))
  socket.onclose=e=>{
    if(current?.phase==='final' || current?.phase==='failed') return
    const inGame=!!current
    current=undefined
    game.hidden=true
    lobby.hidden=false
    hint.textContent=t(e.code===4001?'roomBusy':inGame?'roomLost':'roomUnavailable')
    el('guests').replaceChildren()
    el('population').textContent=''
    launch.hidden=true
    el('retry').hidden=false
  }
}
launch.onclick=()=>{unlock();send({type:'start'})}
el('say').onsubmit=e=>{
  e.preventDefault()
  if(message.value.trim()) send({type:'chat',text:message.value})
  message.value=''
}
el('retry').onclick=el('backHome').onclick=()=>location.reload()
