import { randomBytes, randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { starters } from '../src/content/catalog.ts'
import { difference } from '../src/online/delta.ts'
import { Bots } from '../src/bots/strategy.ts'
import { LocalMatch } from '../src/match/room.ts'
import { beginMatchBattle } from '../src/match/battle.ts'
import { frame, visibleFrame } from './frames.mjs'

function worker(scene,done,fail) {
  const job=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:scene})
  let received=false
  job.once('message',data=>{received=true;done(data)})
  job.once('error',fail)
  job.once('exit',()=>{if(!received) fail()})
  return ()=>void job.terminate()
}

function valid(action) {
  if(action?.type==='skip') return true
  if(action?.type==='pick') return ['left','right','draw'].includes(action.choice)
  return action?.type==='percent' && Number.isInteger(action.value) && action.value>=0 && action.value<=100
}

// Seats survive transport loss after the roster locks. Only clients in the map can act.
export class Table {
  constructor(launch=worker,seed=()=>randomBytes(4).readUInt32LE(),ledger) {
    this.ledger=ledger
    this.seed=seed
    this.launch=launch
    this.streams=new WeakMap()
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
  broadcast(message) {
    for(const client of this.clients.keys()) this.send(client,message)
  }
  lobby(client,p) {
    this.send(client,{type:'lobby',game:this.id,self:p.id,seats:this.names,locked:!!this.start})
  }
  roster() {
    this.seats.forEach((p,i)=>p.id=i)
    this.names=this.seats.map(({name,role})=>({name,role}))
    for(const [client,p] of this.clients) this.lobby(client,p)
  }
  join(client,msg) {
    if(this.start || this.finished || this.seats.length>=8 || this.clients.has(client)) return false
    if(typeof msg.name!=='string' || !starters.includes(msg.role)) return false
    const name=msg.name.trim()
    if(!name || name.length>16 || /[\u0000-\u001f\u007f]/.test(name)) return false
    const guest=msg.guest??randomUUID()
    if(this.seats.some(p=>p.guest===guest)) return false
    const p={name,role:msg.role,ack:0,lastChat:-Infinity,guest,token:randomUUID(),owner:msg.owner,client}
    if(msg.delta===1) this.streams.set(client,{})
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
    if(this.finished || msg.game!==this.id || now>=this.deadline) return 'expired'
    const p=this.seats.find(p=>p.guest===msg.guest && p.token===msg.token && !p.left)
    if(!p) return 'expired'
    if(p.owner!==msg.owner) {
      if(msg.retry) return 'moved'
      if(p.client && !confirm) {
        const v=this.room?.view(p.id)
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
    this.clients.set(client,p)
    p.client=client
    this.deadline=Infinity
    this.advance(now)
    this.grant(client,p)
    this.lobby(client,p)
    if(this.start && !this.room) this.countdown(client,now)
    this.send(client,{type:'chat',game:this.id,lines:this.chat})
    if(this.room) this.state(client,p,++this.sequence)
    return 'joined'
  }
  receive(client,msg,now) {
    const seat=this.clients.get(client)
    if(!seat || !msg || msg.game!==this.id || this.finished) return
    if(msg.type==='start' && !this.start) {
      this.start=now+3000
      this.roster()
      return
    }
    if(msg.type==='leave') {
      this.leave(client,now,true)
      return
    }
    if(!this.room) return
    if(msg.type==='snapshot' && this.streams.has(client)) {
      this.streams.set(client,{})
      return
    }
    if(msg.type==='chat') {
      const text=typeof msg.text==='string'?msg.text.trim():''
      if(!text || text.length>160 || now-seat.lastChat<600 || text===seat.lastText) return
      seat.lastChat=now
      seat.lastText=text
      this.chat.push({id:seat.id,text})
      if(this.chat.length>30) this.chat.shift()
      this.broadcast({type:'chat',game:this.id,lines:this.chat})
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
    if(now<this.deadline) this.expires=now+60000
    const seq=++this.sequence
    for(const [client,p] of this.clients) this.state(client,p,seq)
  }
  state(client,p,seq) {
    const view=this.room.view(p.id)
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
  tick(now) {
    if(!this.start || this.finished) return
    this.advance(now)
    if(this.finished) return
    if(!this.room) {
      const seconds=Math.ceil((this.start-now)/1000)
      if(seconds!==this.seconds) for(const client of this.clients.keys()) this.countdown(client,now)
      this.seconds=seconds
      return
    }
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
  results() {
    // Retain only each seat's public result, its own history and the final drawing sample.
    const records=new Map()
    if(this.expires) for(const p of this.seats) {
      if(p.left) continue
      const messages=[]
      const out={send:raw=>messages.push(raw)}
      this.lobby(out,p)
      this.send(out,{type:'chat',game:this.id,lines:this.chat})
      this.state(out,p,this.sequence)
      records.set(p.token,{guest:p.guest,messages})
    }
    return {expires:this.expires,records}
  }
}
