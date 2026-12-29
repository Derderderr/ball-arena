import { randomBytes, randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { starters } from '../src/content/catalog.ts'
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

// One local test table. A connection owns one seat for its lifetime.
export class Table {
  constructor(launch=worker,seed=()=>randomBytes(4).readUInt32LE()) {
    this.seed=seed
    this.launch=launch
    this.clients=new Map()
    this.chat=[]
    this.id=randomUUID()
    this.sequence=0
  }
  send(client,message) {
    client.send(JSON.stringify(message))
  }
  broadcast(message) {
    for(const client of this.clients.keys()) this.send(client,message)
  }
  lobby() {
    const seats=Array.from(this.clients.values())
    seats.forEach((p,i)=>p.id=i)
    this.names=seats.map(({name,role})=>({name,role}))
    for(const [client,p] of this.clients)
      this.send(client,{type:'lobby',game:this.id,self:p.id,seats:this.names,locked:!!this.start})
  }
  join(client,msg) {
    if(this.start || this.clients.size>=8 || this.clients.has(client)) return false
    if(typeof msg.name!=='string' || !starters.includes(msg.role)) return false
    const name=msg.name.trim()
    if(!name || name.length>16 || /[\u0000-\u001f\u007f]/.test(name)) return false
    this.clients.set(client,{name,role:msg.role,ack:0,lastChat:-Infinity})
    this.lobby()
    return true
  }
  receive(client,msg,now) {
    const seat=this.clients.get(client)
    if(!seat || !msg || msg.game!==this.id) return
    if(msg.type==='start' && !this.start) {
      this.start=now+3000
      this.lobby()
      return
    }
    if(!this.room || this.finished) return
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
      this.room.submit(seat.id,msg.round,now-this.start,msg.action)
      // No input-triggered broadcasts. Even the timing of hidden edits stays private.
    }
  }
  prepare(scene) {
    this.frames=[frame(beginMatchBattle(scene))]
    let finish,failed=false
    this.cancel=this.launch(scene,result=>{
      this.frames=result.frames
      finish=result.finish
    },()=>{failed=true})
    return ()=>{
      if(failed) throw Error('Computation failed')
      return finish??null
    }
  }
  tick(now) {
    if(!this.start || this.finished) return
    if(now<this.start) {
      const seconds=Math.ceil((this.start-now)/1000)
      if(seconds!==this.seconds) this.broadcast({type:'countdown',game:this.id,seconds})
      this.seconds=seconds
      return
    }
    if(!this.room) {
      this.room=new LocalMatch(this.seed(),{},scene=>this.prepare(scene),new Bots(this.seed()),this.names.length)
    }
    this.room.advance(now-this.start)
    const seq=++this.sequence
    for(const [client,p] of this.clients) {
      const view=this.room.view(p.id)
      // Discard replaceable samples under backpressure. Always deliver the terminal state.
      const end=view.phase==='final' || view.phase==='failed'
      if(!end && client.bufferedAmount>256*1024) continue
      const payload=JSON.stringify({type:'state',game:this.id,seq,ack:p.ack,view})
      client.send(payload.slice(0,-1)+',"battle":'+visibleFrame(this.frames,view)+'}')
      this.finished=end
    }
  }
  leave(client) {
    if(!this.clients.delete(client)) return
    if(!this.start) this.lobby()
    if(!this.clients.size) this.cancel?.()
  }
}
