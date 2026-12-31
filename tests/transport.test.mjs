import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { brotliDecompressSync,gunzipSync } from 'node:zlib'
import { servePage } from '../server/page.mjs'
import { workerQueue } from '../server/queue.mjs'
import { Table } from '../server/table.mjs'

test('page • conditional requests, changed build, compression and negotiation',()=>{
  const html=Buffer.from('Ball Arena • 测试'.repeat(1000))
  const serve=servePage(html)
  function request(encoding,tag,method='GET',page=serve) {
    const headers={'accept-encoding':encoding,'if-none-match':tag}
    const res={writeHead(status,fields){this.status=status;this.headers=fields;return this},end(body){this.body=body}}
    page({url:'/',method,headers},res)
    return res
  }
  const plain=request()
  assert.deepEqual(plain.body,html)
  assert.equal(plain.headers.Vary,'Accept-Encoding')
  assert.equal(plain.headers['Cache-Control'],'private, no-cache')
  const tag=plain.headers.ETag
  for(const [accept,format,decompress] of [
    ['gzip, br','br',brotliDecompressSync],['gzip;q=1, br;q=0.5','gzip',gunzipSync],
    ['*;q=0.9, br;q=0','gzip',gunzipSync]
  ]) {
    const response=request(accept)
    assert.equal(response.headers['Content-Encoding'],format)
    assert.ok(response.body.length<html.length)
    assert.deepEqual(decompress(response.body),html)
    const head=request(accept,undefined,'HEAD')
    assert.equal(head.body,undefined)
    assert.equal(head.headers['Content-Length'],response.body.length)
    const cached=request(accept,'"old", '+tag)
    assert.equal(cached.status,304)
    assert.equal(cached.body,undefined)
    assert.equal(cached.headers.ETag,tag)
  }
  assert.equal(request('identity;q=0, *;q=0').status,406)
  assert.equal(request('br;q=0, gzip;q=0').headers['Content-Encoding'],undefined)
  assert.equal(request('gzip',tag,'POST').status,404)
  const next=request('br',tag,'GET',servePage('new build'))
  assert.equal(next.status,200)
  assert.notEqual(next.headers.ETag,tag)
})

test('workers • FIFO across tables, errors, cancellations and slot release only on exit',()=>{
  const jobs=[],log=[]
  const launch=workerQueue(2,id=>{
    if(id===5) throw Error('spawn failed')
    const job=new EventEmitter()
    job.terminate=()=>log.push('stop'+id)
    jobs.push({id,job})
    return job
  })
  const cancel=Array.from({length:7},(_,id)=>launch(id,()=>log.push('ok'+id),()=>log.push('fail'+id)))
  assert.equal(jobs.length,2)
  cancel[2]()
  cancel[1]()
  cancel[1]()
  jobs[1].job.emit('message',{})
  jobs[0].job.emit('message',{})
  assert.equal(jobs.length,2)
  jobs[0].job.emit('exit',0)
  jobs[1].job.emit('exit',1)
  assert.deepEqual(jobs.map(j=>j.id),[0,1,3,4])
  jobs[2].job.emit('error',Error('worker failed'))
  jobs[2].job.emit('exit',1)
  jobs[3].job.emit('exit',1)
  jobs[4].job.emit('message',{})
  jobs[4].job.emit('exit',0)
  assert.deepEqual(log,['stop1','ok0','fail3','fail5','fail4','ok6'])
  assert.throws(()=>workerQueue(0))
})

test('workers • queue past reveal preserves ticket, skips early debit, settles once',()=>{
  const jobs=[]
  const launch=workerQueue(1,()=>{
    const job=new EventEmitter()
    jobs.push(job)
    return job
  })
  const tables=[7,8].map(seed=>{
    const room=new Table(launch,()=>seed)
    const client={send(){}}
    room.join(client,{name:'Player',role:'mage'})
    room.lock(0)
    room.tick(3000)
    for(const [seq,action] of [{type:'pick',choice:'left'},{type:'percent',value:50}].entries())
      room.receive(client,{type:'edit',action,seq:seq+1,round:1,game:room.id},3100)
    return room
  })
  const room=tables[1],view=()=>room.room.view(0)
  room.advance(26000)
  assert.equal(view().phase,'waiting')
  assert.equal(view().players[0].ticket.amount,500)
  assert.equal(view().players[0].balance,1000)
  assert.equal(jobs.length,1)
  for(let i=0;i<2;i++) {
    jobs[i].emit('message',{frames:['{}'],finish:{result:'leftWin',step:60}})
    jobs[i].emit('exit',0)
  }
  room.advance(28000)
  assert.equal(view().phase,'battle')
  assert.equal(view().players[0].balance,500)
  room.advance(29000)
  room.advance(29001)
  assert.equal(view().players[0].balance,1625)
})

test('chat • per-seat deltas match visible tail, hidden eviction, resync and old client',()=>{
  const table=new Table(()=>()=>{},()=>7)
  const clients=Array.from({length:3},(_,id)=>{
    const c={send(raw){this.last=JSON.parse(raw);this.count++},count:0}
    table.join(c,{name:'same',role:'archer',chatDelta:id===0?1:0})
    return c
  })
  const [a,b,c]=clients
  const send=(peer,msg,time=3000)=>table.receive(peer,{...msg,game:table.id},time)
  table.lock(0)
  table.tick(3000)
  send(a,{type:'mute',id:1,muted:true})
  const lines=[]
  let seq=0
  for(let n=0;n<64;n++) {
    const count=a.count
    send(n===0 || n>31?c:b,{type:'chat',text:String(n)},3000+n*1000)
    if(count!==a.count) {
      const m=a.last
      assert.equal(m.type,'chatDelta')
      assert.equal(m.seq,++seq)
      if(m.drop) lines.shift()
      if(m.line) lines.push(m.line)
      if(n===30) assert.equal(m.line,undefined)
    }
    assert.equal(b.last.type,'chat')
    assert.deepEqual(lines,b.last.lines.filter(l=>l.id!==1))
  }
  send(a,{type:'chatSnapshot'})
  assert.deepEqual(a.last.lines,lines)
  assert.equal(a.last.seq,seq)
  send(a,{type:'mute',id:1,muted:false})
  assert.deepEqual(a.last.lines,b.last.lines)
})

test('B2.1 • only the two public pages are served, with independent validators',()=>{
  const serve=servePage('online','offline')
  function request(url,tag) {
    const res={writeHead(status,h){this.status=status;this.tag=h?.ETag;return this},end(body){this.body=body?.toString()}}
    serve({url,method:'GET',headers:{'if-none-match':tag}},res)
    return res
  }
  const root=request('/'),local=request('/local',root.tag)
  assert.equal(root.body,'online')
  assert.equal(local.body,'offline')
  assert.equal(request('/local',local.tag).status,304)
  assert.equal(request('/developer.html').status,404)
})
