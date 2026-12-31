import { randomBytes, randomUUID } from 'node:crypto'
import { launchBattle } from './queue.mjs'
import { starters } from '../src/content/catalog.ts'
import { difference } from '../src/online/delta.ts'
import { Bots } from '../src/bots/strategy.ts'
import { LocalMatch } from '../src/match/room.ts'
import { beginMatchBattle } from '../src/match/battle.ts'
import { frame, visibleFrame } from './frames.mjs'

function valid(action) {
  if(action?.type==='skip') return true
  if(action?.type==='pick') return ['left','right','draw'].includes(action.choice)
  return action?.type==='percent' && Number.isInteger(action.value) && action.value>=0 && action.value<=100
}

export function validProfile(msg) {
  if(typeof msg?.name!=='string' || !starters.includes(msg.role)) return false
  const name=msg.name.trim()
  return !!name && name.length<=16 && !/[\u0000-\u001f\u007f]/.test(name)
}

// Seats survive transport loss after the roster locks. Only clients in the map can act.
export class Table {
  constructor(launch=launchBattle,seed=()=>randomBytes(4).readUInt32LE(),ledger) {
    this.ledger=ledger
    this.seed=seed
    this.launch=launch
    this.streams=new WeakMap()
    this.chatStreams=new WeakMap()
    this.clients=new Map()
    this.seats=[]
    this.chat=[]
    this.id=randomUUID()
    this.sequence=0
    this.deadline=Infinity
    this.finished=false
  }
  send(client,message) {
    client.send(JSON.stringify(message))
  }
  chatView(client,seat) {
    const lines=this.chat.filter(line=>!seat.muted.has(line.id))
    const seq=this.chatStreams.get(client)
    this.send(client,{type:'chat',game:this.id,lines,muted:[...seat.muted],seq})
  }
  appendChat(line) {
    this.chat.push(line)
    const expired=this.chat.length>30?this.chat.shift():undefined
    for(const [peer,p] of this.clients) {
      const seq=this.chatStreams.get(peer)
      if(seq===undefined) {
        this.chatView(peer,p)
        continue
      }
      const drop=expired && !p.muted.has(expired.id)
      const visible=!p.muted.has(line.id)
      // Muted lines still age older visible messages out of the room's 30-line window.
      if(!visible && !drop) continue
      this.chatStreams.set(peer,seq+1)
      this.send(peer,{type:'chatDelta',game:this.id,seq:seq+1,drop:drop||undefined,line:visible?line:undefined})
    }
  }
  lobby(client,p) {
    this.send(client,{type:'lobby',game:this.id,self:p.id,seats:this.names,locked:!!this.start,seconds:this.start?undefined:this.remaining})
  }
  roster() {
    this.seats.forEach((p,i)=>p.id=i)
    this.names=this.seats.map(({name,role})=>({name,role}))
    for(const [client,p] of this.clients) this.lobby(client,p)
  }
  join(client,msg) {
    if(this.start || this.finished || this.seats.length>=8 || this.clients.has(client)) return false
    if(!validProfile(msg)) return false
    const name=msg.name.trim()
    const guest=msg.guest??randomUUID()
    if(this.seats.some(p=>p.guest===guest)) return false
    const p={name,role:msg.role,ack:0,chatCredit:6000,muted:new Set(),guest,token:randomUUID(),owner:msg.owner,client}
    if(msg.delta===1) this.streams.set(client,{})
    if(msg.chatDelta===1) this.chatStreams.set(client,0)
    this.clients.set(client,p)
    this.seats.push(p)
    this.grant(client,p)
    this.roster()
    return true
  }
  grant(client,p) {
    this.send(client,{type:'grant',game:this.id,token:p.token})
  }
  resume(client,msg,now,confirm=false) {
    this.advance(now)
    if((this.finished && !this.results) || msg.game!==this.id || now>=this.deadline) return 'expired'
    const p=this.seats.find(p=>p.guest===msg.guest && p.token===msg.token && !p.left)
    if(!p) return 'expired'
    if(p.owner!==msg.owner) {
      if(msg.retry) return 'moved'
      if(p.client && !confirm) {
        const v=this.results?.[p.id]??this.room?.view(p.id)
        this.send(client,{type:'offer',game:this.id,round:v?.round??0,
          phase:v?.phase??(this.start?'countdown':'lobby'),balance:v?.players[p.id].balance??1000})
        return 'offer'
      }
      p.owner=msg.owner
      p.token=randomUUID()
    }
    if(p.client) {
      this.clients.delete(p.client)
      p.client.close(4002)
    }
    if(msg.delta===1) this.streams.set(client,{})
    if(msg.chatDelta===1) this.chatStreams.set(client,0)
    this.clients.set(client,p)
    p.client=client
    this.deadline=Infinity
    this.advance(now)
    this.grant(client,p)
    this.lobby(client,p)
    if(this.start && !this.room && !this.results) this.countdown(client,now)
    this.chatView(client,p)
    if(this.room || this.results) this.state(client,p,++this.sequence)
    if(this.results) this.status(now,client)
    return 'joined'
  }
  lock(at) {
    if(this.start || this.finished || !this.clients.size) return
    this.start=at+3000
    this.roster()
    this.countdownAll(at)
  }
  matchTime(now) {
    if(this.start || this.finished) return
    if(now>=this.matchUntil) return this.lock(this.matchUntil)
    const seconds=Math.ceil((this.matchUntil-now)/1000)
    if(seconds===this.remaining) return
    this.remaining=seconds
    for(const client of this.clients.keys()) this.send(client,{type:'matching',game:this.id,seconds})
  }
  receive(client,msg,now) {
    const seat=this.clients.get(client)
    if(!seat || !msg || msg.game!==this.id) return
    if(this.finished) {
      if(!this.results || now>=this.rematchUntil) return
      if(msg.type==='ready' && typeof msg.ready==='boolean' && !!seat.ready!==msg.ready) {
        seat.ready=msg.ready
        this.status(now)
      }
      if(!['chat','chatSnapshot','mute'].includes(msg.type)) return
    }
    if(msg.type==='leave') {
      this.leave(client,now,true)
      return
    }
    if(!this.room && !this.results) return
    if(msg.type==='snapshot' && this.streams.has(client)) {
      this.streams.set(client,{})
      return
    }
    if(msg.type==='chatSnapshot' && this.chatStreams.has(client)) return this.chatView(client,seat)
    if(msg.type==='mute') {
      if(!Number.isInteger(msg.id) || !this.seats[msg.id] || msg.id===seat.id || typeof msg.muted!=='boolean') return
      if(msg.muted) seat.muted.add(msg.id)
      else seat.muted.delete(msg.id)
      this.chatView(client,seat)
      return
    }
    if(msg.type==='chat') {
      const text=typeof msg.text==='string'?msg.text.trim():''
      if(!text || text.length>160) return
      // Credit is measured in milliseconds. Preserve fractional refill across sends.
      const credit=Math.min(6000,seat.chatCredit+Math.max(0,now-(seat.lastChat??now)))
      const duplicate=text===seat.lastText
      if(duplicate || credit<1000) {
        this.send(client,{type:'chatRejected',game:this.id,duplicate,text})
        return
      }
      seat.chatCredit=credit-1000
      seat.lastChat=now
      seat.lastText=text
      this.appendChat({id:seat.id,text})
    } else if(msg.type==='edit' && valid(msg.action) && Number.isSafeInteger(msg.seq) && msg.seq>seat.ack) {
      seat.ack=msg.seq
      const accepted=this.room.submit(seat.id,msg.round,now-this.start,msg.action)
      if(accepted && msg.action.type==='percent') {
        seat.percent=msg.action.value
        seat.round=msg.round
      }
      // No input-triggered broadcasts. Even the timing of hidden edits stays private.
    }
  }
  prepare(scene) {
    this.frames=[frame(beginMatchBattle(scene))]
    let finish,failed=false
    this.cancel=this.launch(scene,result=>{
      if(failed) return
      this.frames=result.frames
      finish=result.finish
    },()=>{failed=true})
    return ()=>{
      if(failed) throw Error('Computation failed')
      return finish??null
    }
  }
  advance(now) {
    if(!this.start || this.finished || now<this.start) return
    if(!this.room) {
      const seed=this.seed(),botSeed=this.seed()
      const record=this.ledger?.writer(this.id,seed,botSeed)
      this.room=new LocalMatch(seed,{},scene=>this.prepare(scene),new Bots(botSeed),this.names.length,record)
    }
    this.room.advance(now-this.start,!this.clients.size)
    if(now>=this.deadline && this.room.phase==='settlement') this.room.closeSettled()
    const end=this.room.phase
    if(end!=='final' && end!=='failed') return
    this.finished=true
    this.cancel?.()
    if(end==='final' && now<this.deadline) this.expires=now+60000
    const seq=++this.sequence
    for(const [client,p] of this.clients) this.state(client,p,seq)
  }
  state(client,p,seq) {
    const view=this.results?.[p.id]??this.room.view(p.id)
    const presence=this.seats.map(s=>s.left?'left':s.client?'online':'offline')
    const percent=view.draft?.amount && view.round===p.round?p.percent:0
    const payload=JSON.stringify({type:'state',game:this.id,seq,ack:p.ack,percent,view,presence})
    const raw=payload.slice(0,-1)+',"battle":'+visibleFrame(this.frames,view)+'}'
    const stream=this.streams.get(client)
    if(!stream) return client.send(raw)
    // Diff only the exact per-connection JSON that could have gone on the wire.
    const next=JSON.parse(raw),last=stream.last
    stream.last=next
    if(last && last.view.round===view.round && last.view.phase===view.phase && seq-stream.full<10) {
      const delta=JSON.stringify({type:'delta',game:this.id,seq,base:last.seq,patch:difference(last,next)})
      if(delta.length<raw.length) return client.send(delta)
    }
    stream.full=seq
    client.send(raw)
  }
  countdown(client,now) {
    this.send(client,{type:'countdown',game:this.id,seconds:Math.ceil((this.start-now)/1000)})
  }
  countdownAll(now) {
    const seconds=Math.ceil((this.start-now)/1000)
    if(seconds!==this.seconds) for(const client of this.clients.keys()) this.countdown(client,now)
    this.seconds=seconds
  }
  tick(now) {
    if(!this.start || this.finished) return
    this.advance(now)
    if(this.finished) return
    if(!this.room) return this.countdownAll(now)
    const seq=++this.sequence
    for(const [client,p] of this.clients) {
      if(client.bufferedAmount>256*1024) continue
      this.state(client,p,seq)
    }
  }
  leave(client,now,explicit=false) {
    const p=this.clients.get(client)
    if(!p || this.finished) return
    // Advance before changing presence. At the exact lock boundary the ticket already stands.
    this.advance(now)
    if(this.finished) return
    this.clients.delete(client)
    p.client=null
    if(explicit) {
      p.left=true
      p.token=null
      if(this.room) this.room.submit(p.id,this.room.view(p.id).round,now-this.start,{type:'skip'})
      client.close(4003)
    }
    if(!this.start) {
      this.seats.splice(p.id,1)
      this.roster()
    } else if(!this.clients.size) {
      if(!this.room) this.finished=true
      else {
        this.deadline=this.seats.some(s=>!s.left)?now+60000:now
        this.advance(now)
      }
    }
  }
  freeze(now) {
    // Keep only private scorecards and the final drawing sample for reconnects.
    this.results=this.seats.map(p=>this.room.view(p.id))
    this.frames=[this.frames.at(-1)]
    this.room=this.cancel=undefined
    for(const peer of this.clients.keys()) if(this.streams.has(peer)) this.streams.set(peer,{})
    this.rematchUntil=now+10000
    this.status(now)
  }
  status(now,only) {
    const seconds=Math.max(0,Math.ceil((this.rematchUntil-now)/1000))
    const ready=this.seats.filter(p=>p.ready && p.client).map(p=>p.id)
    const message={type:'rematch',game:this.id,ready,seconds}
    if(only) return this.send(only,message)
    this.remaining=seconds
    for(const client of this.clients.keys()) this.send(client,message)
  }
}
