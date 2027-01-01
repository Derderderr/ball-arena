// Real tables, workers and SQLite. No listening sockets, DOM or production data.
import assert from 'node:assert/strict'
import { mkdtempSync,rmSync,statSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { Hall } from '../server/hall.mjs'
import { Ledger } from '../server/ledger.mjs'
import { Table } from '../server/table.mjs'
import { audit,inspect } from '../server/audit.mjs'
import { compute } from '../server/frames.mjs'

const [mode='burst',count=5,humans=8,first=7]=process.argv.slice(2).map((v,i)=>i?Number(v):v)
if(!['burst','stagger','match','hall','full'].includes(mode) || !Number.isInteger(count) || count<1 || count>50 ||
  ![1,8].includes(humans) || !Number.isSafeInteger(first) || first<0 || first+count>2**32)
  throw Error('online-load [burst|stagger|match|hall|full] [1..50] [1|8] [seed]')
const dir=mkdtempSync('.qa-load-')
const ledger=new Ledger(dir+'/ledger.sqlite')
const clock=()=>performance.now()
const round=x=>Number(x.toFixed(2))
const stats=values=>{
  const v=[...values].sort((a,b)=>a-b)
  return {p50:round(v[Math.ceil(v.length/2)-1]),p95:round(v[Math.ceil(.95*v.length)-1]),p99:round(v[Math.ceil(.99*v.length)-1]),max:round(v.at(-1))}
}
const rss=()=>process.memoryUsage.rss()/1048576
const initial=rss()
let peak=initial,bytes=0,packets=0
function sample(){peak=Math.max(peak,rss())}
function setup(seed,launch) {
  const table=new Table(launch,()=>seed,ledger)
  for(let i=0;i<humans;i++) {
    const client={bufferedAmount:0,send(raw){
      if(!table.room) return
      bytes+=Buffer.byteLength(raw)
      packets++
    }}
    assert.ok(table.join(client,{name:'Test'+i,role:'archer',delta:1}))
  }
  table.lock(0)
  return table
}
function input(table,at) {
  for(const p of table.seats) {
    const common={game:table.id,type:'edit',round:table.room.view(p.id).round}
    table.receive(p.client,{...common,seq:p.ack+1,action:{type:'pick',choice:p.id%2?'left':'right'}},at)
    table.receive(p.client,{...common,seq:p.ack+1,action:{type:'percent',value:50}},at)
  }
}
function check(table,n,status) {
  const rows=inspect(ledger.db,table.id)
  assert.equal(audit(rows,status),n)
  for(const r of rows) if(r.phase==='reveal' && r.id<humans) assert.equal(r.ticket?.amount,Math.round(r.balance/2))
}

// First-round cold starts. Keep ticking the public window at 10 Hz until ready.
// Once ready, fast-forward the clock and measure the cost of a batch of ticks.
async function startLoad() {
  const rooms=[],due=[],ready=[],late=[],ticks=[],edits=[]
  const origin=clock()
  let next=origin
  while(ready.length<count) {
    const elapsed=clock()-origin
    if(elapsed>=23000) throw Error('Exceeded preparation window')
    while(rooms.length<count && elapsed>=(mode==='burst'?0:rooms.length*100)) {
      const i=rooms.length,room=setup(first+i)
      due.push(mode==='burst'?origin:origin+i*100)
      const launch=room.launch
      room.launch=(scene,done,fail)=>launch(scene,data=>{
        done(data)
        ready.push(clock()-due[i])
        sample()
      },fail)
      rooms.push(room)
    }
    late.push(Math.max(0,clock()-next))
    for(const [i,room] of rooms.entries()) {
      const at=3000+Math.floor(next-due[i])
      room.tick(at)
      if(!room.seats[0].ack) {
        const now=clock()
        input(room,at)
        edits.push(clock()-now)
      }
    }
    sample()
    next+=100
    await sleep(Math.max(0,next-clock()))
  }
  assert.ok(Math.max(...ready)<23000)
  const frames=Math.min(100,...rooms.map(room=>room.frames.length-1))
  for(const room of rooms) room.tick(23000)
  for(let i=0;i<frames;i++) {
    const now=clock()
    for(const room of rooms) room.tick(26000+i*100)
    ticks.push(clock()-now)
    sample()
  }
  for(const room of rooms) {
    room.advance(26000+(room.frames.length-1)*100)
    assert.equal(room.room.phase,'settlement')
    room.room.closeSettled()
    check(room,1,'early')
  }
  return {readyMs:stats(ready),over18s:ready.filter(v=>v>18000).length,
    startupTickLagMs:stats(late),firstEditBatchMs:stats(edits),
    playbackTicks:frames,batchMs:stats(ticks),over100ms:ticks.filter(v=>v>100).length}
}

// Match full parties through real routing, then exercise the first round and audit
// the early close. The clock is virtual except while waiting for worker results.
async function hallLoad() {
  if(humans!==8) throw Error('hall requires 8 human seats')
  let seed=first
  const ready=[],ticks=[]
  let pending=0
  const hall=new Hall({ledger,limits:{rooms:count,waiting:0},create(){
    const n=seed++
    const table=new Table(undefined,()=>n,ledger)
    const launch=table.launch
    table.launch=(scene,done,fail)=>{
      const queued=clock()
      pending++
      return launch(scene,result=>{
        done(result)
        ready.push(clock()-(mode==='full'?queued:start))
        pending--
        sample()
      },fail)
    }
    return table
  }})
  const admission=clock()
  for(let i=0;i<count*humans;i++) {
    const peer={send(raw){bytes+=Buffer.byteLength(raw);packets++},close(code){assert.equal(code,mode==='full'?1000:4003)}}
    hall.receive(peer,{type:'join',owner:randomUUID(),guest:randomUUID(),name:'Seat'+i,role:'archer',delta:1,chatDelta:1},0)
  }
  const admissionMs=round(clock()-admission)
  const tables=[...hall.rooms.values()]
  assert.equal(tables.length,count)
  assert.ok(tables.every(t=>t.start===3000 && t.seats.length===8))
  const start=clock()
  if(mode==='full') {
    // Freeze virtual time during each batch of worker jobs. Measure queue + compute
    // separately from the 10 Hz broadcast, including SQLite writes on transitions.
    const throughput=[]
    let now=3000,prior=bytes
    for(;hall.rooms.size && now<1500000;now+=100) {
      const before=clock()
      hall.tick(now)
      ticks.push(clock()-before)
      while(pending) {
        if(clock()-before>23000) throw Error('Worker batch exceeded 23 seconds')
        await sleep(2)
      }
      for(const table of hall.rooms.values()) {
        if(table.room.phase==='public' && table.seats[0].round!==table.room.view(0).round)
          input(table,now)
      }
      if(now%1000===900) {
        throughput.push((bytes-prior)*8/1e6)
        prior=bytes
        sample()
      }
    }
    assert.equal(hall.rooms.size,0)
    assert.equal(ready.length,8*count)
    hall.tick(now+60000)
    assert.equal(hall.history.size+hall.guests.size+hall.waiting,0)
    for(const table of tables) {
      assert.equal(table.clients.size,0)
      check(table,8,'complete')
    }
    return {admissionMs,readyMs:stats(ready),batchMs:stats(ticks),over100ms:ticks.filter(v=>v>100).length,
      outboundMbps:stats(throughput),meanMB:round(bytes/count/humans/1e6),lastEndSeconds:(now-3100)/1000}
  }
  hall.tick(3000)
  for(const room of tables) {
    for(const p of room.seats) {
      const edit={type:'edit',game:room.id,round:1}
      hall.receive(p.client,{...edit,seq:1,action:{type:'pick',choice:'left'}},3001)
      hall.receive(p.client,{...edit,seq:2,action:{type:'percent',value:50}},3001)
    }
  }
  while(ready.length<count) {
    const elapsed=clock()-start
    if(elapsed>=23000) throw Error('Exceeded preparation window')
    hall.tick(3002+elapsed)
    await sleep(100)
  }
  hall.tick(23000)
  const frames=Math.min(100,...tables.map(room=>room.frames.length-1))
  for(let i=0;i<frames;i++) {
    const now=clock()
    hall.tick(26000+i*100)
    ticks.push(clock()-now)
    sample()
  }
  for(const table of tables) {
    for(const peer of [...table.clients.keys()]) hall.receive(peer,{game:table.id,type:'leave'},26000+frames*100)
  }
  hall.tick(180000)
  assert.equal(hall.rooms.size,0)
  assert.equal(hall.guests.size,0)
  for(const table of tables) check(table,1,'early')
  return {admissionMs,readyMs:stats(ready),batchMs:stats(ticks),over100ms:ticks.filter(v=>v>100).length}
}

// Whole matches use synchronous compute to isolate payload and CPU work from worker startup.
function matches() {
  const mb=[],seconds=[]
  for(let i=0;i<count;i++) {
    const before=bytes
    const room=setup(first+i,(scene,done)=>{done(compute(scene))})
    let now=3000,edited=0
    for(;!room.finished && now<1500000;now+=100) {
      room.tick(now)
      if(room.room.phase==='public' && room.seats[0].round!==room.room.view(0).round) {
        input(room,now)
        edited++
      }
      if(now%1000===0) sample()
    }
    assert.equal(edited,8)
    check(room,8,'complete')
    seconds.push((now-3100)/1000)
    mb.push((bytes-before)/humans/1e6)
  }
  return {perSeatMB:stats(mb),meanMB:round(bytes/count/humans/1e6),matchSeconds:stats(seconds)}
}

try {
  ledger.start()
  const cpu=process.cpuUsage(),start=clock()
  const data=mode==='match'?matches():['hall','full'].includes(mode)?await hallLoad():await startLoad()
  const used=process.cpuUsage(cpu)
  ledger.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  console.log(JSON.stringify({mode,count,humans,first,...data,packets,bytes,
    elapsedMs:round(clock()-start),processCpuMs:round((used.user+used.system)/1000),
    initialMiB:round(initial),peakMiB:round(peak),dbBytes:statSync(ledger.path).size}))
} finally {
  ledger.db?.close()
  rmSync(dir,{recursive:true,force:true})
}
