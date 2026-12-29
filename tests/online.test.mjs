import test from 'node:test'
import assert from 'node:assert/strict'
import { Table } from '../server/table.mjs'
import { compute } from '../server/frames.mjs'
import { beginMatchBattle } from '../src/match/battle.ts'
import { step as advanceBattle } from '../src/simulation/battle.ts'
import { config } from '../src/content/config.ts'
import { Playback, progressAt } from '../src/online/playback.ts'
import { Worker } from 'node:worker_threads'
import { once } from 'node:events'
import { scenes } from '../src/debug/scenes.ts'
import { draw } from '../src/rendering/arena.ts'
import { readFileSync } from 'node:fs'

function setup(n=2,run=(scene,done)=>{done(compute(scene))}) {
  const room=new Table(run,()=>7)
  const clients=Array.from({length:n},(_,i)=>{
    const client={send(raw){this.last=JSON.parse(raw)}}
    assert.ok(room.join(client,{name:'Guest'+i,role:'archer'}))
    return client
  })
  const send=(id,msg,ms)=>room.receive(clients[id],{game:room.id,...msg},ms+3000)
  send(0,{type:'start'},-3000)
  const tick=ms=>{room.tick(ms+3000);return clients.map(c=>c.last)}
  return {room,clients,send,tick}
}

test('B1.2 • interpolated samples discard expired meteor warnings and effects',()=>{
  const p=new Playback()
  p.push({step:60,units:[],meteors:[{due:61}],shots:[],events:[{step:38}]},0)
  p.push({step:66,units:[],meteors:[],shots:[],events:[]},0)
  const sample=p.sample(50)
  assert.equal(sample.step,63)
  assert.equal(sample.meteors.length,0)
  assert.equal(sample.events.length,0)
})

test('B1.2 • small delay catches up, two seconds jumps, no unannounced progress',()=>{
  const p=new Playback()
  const f=step=>({step,units:[],meteors:[],shots:[],events:[]})
  p.push(f(0),0)
  p.push(f(60),0)
  assert.equal(p.sample(400).step,30)
  assert.ok(p.catching)
  p.push(f(150),400)
  assert.equal(p.sample(401).step,150)
  assert.equal(p.sample(10000).step,150)
})

test('B1.1 • seat authorization, deadlines, public intentions and private wire data',()=>{
  const {room,send,tick}=setup()
  assert.equal(tick(-1)[0].seconds,1)
  assert.equal(room.join({},{name:'Late',role:'archer'}),false)
  const initial=tick(0)
  assert.deepEqual(initial[0].view.players.map(p=>p.bot),[false,false,true,true,true,true,true,true])
  const edit=(seq,action,extra={})=>({type:'edit',round:1,seq,action,...extra})
  send(1,edit(1,{type:'pick',choice:'left'},{id:0,balance:9999}),1)
  send(1,edit(2,{type:'percent',value:25}),2)
  send(1,edit(2,{type:'skip'}),3)
  send(1,edit(3,{type:'percent',value:101}),4)
  send(1,edit(4,{type:'skip'},{game:'old'}),5)
  const [other,own]=tick(9999)
  assert.equal(other.view.players[1].choice,'left')
  assert.equal(other.view.draft.choice,null)
  assert.equal(other.ack,0)
  assert.equal(own.view.draft.amount,250)
  assert.equal(own.ack,2)
  assert.equal(other.view.players[1].balance,1000)
  assert.ok(!('ticket' in other.view.players[1]))
  send(1,edit(5,{type:'pick',choice:'right'}),10000)
  const [hidden,me]=tick(19999)
  assert.equal(me.view.draft.choice,'right')
  assert.ok(hidden.view.players.every(p=>!('choice' in p) && !('ticket' in p)))
  assert.doesNotMatch(JSON.stringify(hidden),/"(random|seed|plans|amounts|frames|schedule|ticket)"/)
  assert.equal(hidden.view.finish,null)
  send(1,edit(6,{type:'skip'}),20000)
  assert.equal(tick(20000)[0].view.players[1].ticket.choice,'right')
  const [a,b]=tick(23000)
  assert.equal(a.view.players[1].balance,750)
  assert.deepEqual(a.battle,b.battle)
  assert.equal(a.battle.result,null)
})

test('B1.2 • two clients see one eight-round ledger, no early finish or repeat settlement',()=>{
  const {send,tick}=setup()
  let time=0
  for(let round=1;round<=8;round++) {
    const [initial]=tick(time)
    assert.equal(initial.view.round,round)
    for(const i of [0,1]) {
      send(i,{type:'edit',seq:round*2,round,action:{type:'pick',choice:i?'right':'left'}},time+1+i*2)
      send(i,{type:'edit',seq:round*2+1,round,action:{type:'percent',value:i?50:25}},time+2+i*2)
    }
    time+=23000
    for(;;time+=500) {
      const [a,b]=tick(time)
      assert.deepEqual(a.battle,b.battle)
      assert.deepEqual(a.view.players,b.view.players)
      if(a.view.phase==='settlement') {
        assert.equal(a.battle.result,a.view.finish.result)
        assert.equal(a.battle.step,a.view.finish.step)
        assert.deepEqual(tick(time)[0].view.players,a.view.players)
        time=Math.floor(time+a.view.remainingMs)+1
        break
      }
      assert.equal(a.view.phase,'battle')
      assert.ok(a.battle.step<=a.view.battleStep)
      assert.equal(a.battle.result,null)
      assert.equal(a.view.finish,null)
      assert.doesNotMatch(JSON.stringify(a.battle),/"(seed|random)"/)
    }
  }
  const [a,b]=tick(time+.01)
  assert.equal(a.view.phase,'final')
  assert.deepEqual(a.view.players,b.view.players)
  for(const [id,state] of [a,b].entries()) {
    assert.equal(state.view.history.length,8)
    let balance=1000
    for(const h of state.view.history) {
      assert.equal(h.opening,balance+h.income)
      assert.equal(h.ticket.choice,id?'right':'left')
      assert.equal(h.afterDebit,h.opening-h.ticket.amount)
      balance=h.afterDebit+h.returned
      assert.equal(h.balance,balance)
    }
    assert.equal(balance,state.view.players[id].balance)
  }
})

test('B1.1 • full human table, independent rooms, bounded chat',()=>{
  const a=setup(8),b=setup(1)
  assert.equal(a.room.join({},{name:'extra',role:'mage'}),false)
  assert.ok(a.tick(0)[0].view.players.every(p=>!p.bot))
  b.tick(0)
  for(let i=0;i<31;i++) a.send(7,{type:'chat',text:String(i)},i*700)
  a.send(7,{type:'chat',text:'30'},22000)
  a.send(7,{type:'chat',text:'x'.repeat(161)},23000)
  assert.equal(a.clients[0].last.lines.length,30)
  assert.equal(a.clients[0].last.lines[0].text,'1')
  assert.equal(b.room.chat.length,0)
  assert.notEqual(a.room.id,b.room.id)
  assert.equal(b.tick(2000)[0].view.phase,'public')
  assert.ok(a.tick(20000)[0].view.players.every(p=>p.ticket===null))
})

test('B1.2 • packed client excludes room, scheduler, bots and debug tools',()=>{
  const html=readFileSync('dist/online.html','utf8')
  const keys=Object.keys(JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]).imports)
  assert.ok(keys.includes('arena/online/client.ts'))
  assert.doesNotMatch(keys.join(','),/arena\/(bots|debug)\/|match\/(room|battle|schedule)\.ts/)
  assert.doesNotMatch(html,/\{\{\w+\}\}/)
  assert.doesNotMatch(readFileSync('dist/ball-arena.html','utf8'),/arena\/online\//)
})

test('B1.2 • worker snapshots render every intermediate step of a full roster',async()=>{
  const worker=new Worker(new URL('../server/worker.mjs',import.meta.url),{workerData:scenes.hexRoster})
  const [{frames,finish}]=await once(worker,'message')
  const p=new Playback()
  const g=new Proxy({canvas:{width:1920,height:870},
    arc(x,y,r){assert.ok(Number.isFinite(x+y+r) && r>=0)}},
    {get:(target,key)=>target[key]??(()=>{})})
  const reference=beginMatchBattle(scenes.hexRoster)
  let last=0,meteors=0,poses=0
  for(const raw of frames) {
    const f=JSON.parse(raw)
    assert.equal(f.result,f.step===finish.step?finish.result:null)
    meteors+=f.meteors.length
    p.push(f,last*1000/60)
    for(let step=last+1;step<=f.step;step++) {
      const b=p.sample(step*1000/60)
      advanceBattle(reference)
      assert.equal(b.step,reference.step)
      for(const u of reference.units) {
        if(!u.hp || config[u.role].weapon.kind==='shot' || u.phase!=='active') continue
        const pose=b.units[u.id-1]
        assert.equal(pose.phase,u.phase)
        assert.equal(pose.age,u.age,u.role+' at step '+step)
        poses++
      }
      draw(g,b,b.events,true,false,false)
    }
    last=f.step
  }
  assert.ok(meteors>0 && poses>0)
  assert.equal(last,finish.step)
})

test('B1.2 • late computation holds locked stakes and releases them once',()=>{
  let complete
  const {tick,send}=setup(2,(scene,done)=>{complete=()=>done(compute(scene))})
  tick(0)
  send(1,{type:'edit',seq:1,round:1,action:{type:'pick',choice:'right'}},1)
  send(1,{type:'edit',seq:2,round:1,action:{type:'percent',value:50}},2)
  const [waiting]=tick(23001)
  assert.equal(waiting.view.phase,'waiting')
  assert.equal(waiting.view.players[1].balance,1000)
  complete()
  const [ready]=tick(25000)
  assert.equal(ready.view.phase,'battle')
  assert.equal(ready.battle.step,0)
  assert.equal(tick(25100)[0].view.players[1].balance,500)
})

test('B1.2 • file URLs offer launch instructions, only the local service enables joining',async()=>{
  const {openSample}=await import('./packed.mjs')
  const open=url=>openSample('dist/online.html',undefined,'online',7,undefined,new URL(url))
  const file=await open('file:///dist/online.html')
  assert.equal(file.get('joinForm').hidden,true)
  assert.equal(file.get('startHelp').hidden,false)
  assert.doesNotThrow(()=>file.get('joinForm').onsubmit({preventDefault(){}}))
  const local=await open('http://127.0.0.1:48113/')
  assert.equal(local.get('joinForm').hidden,false)
  assert.equal(local.get('startHelp').hidden,true)
})

test('B1.2 • six simulation ticks between packets still show all six weapon poses',()=>{
  const p=new Playback()
  const sample=(step,phase,age,events=[])=>({step,events,meteors:[],shots:[],
    units:[{id:1,hp:1,role:'shield_guard',phase,age,x:1,y:1}]})
  const attack={kind:'attack',source:1,step:3}
  p.push(sample(0,'windup',20),0)
  p.push(sample(6,'active',4,[attack]),0)
  p.push(sample(12,'active',10,[attack]),0)
  p.push(sample(18,'recover',4,[attack]),0)
  const poses=[]
  for(let tick=1;tick<=16;tick++) {
    const unit=p.sample(tick*1000/60+.001).units[0]
    if(unit.phase==='active') poses.push(unit.age)
    if(tick===14) assert.equal(unit.lastStrike,14)
  }
  assert.deepEqual(poses,[1,2,3,4,5,6,7,8,9,10,11])
})

test('B1.2 • rails move between packets but stop at the current phase boundary',()=>{
  const {tick}=setup()
  const cases=[[0,10/23],[10000,20/23],[20000,1]]
  for(const [ms,end] of cases) {
    const {view}=tick(ms)[0]
    const frames=Array.from({length:6},(_,i)=>progressAt(view,i*1000/60))
    assert.equal(new Set(frames).size,6)
    assert.equal(progressAt(view,60000),end)
    assert.equal(progressAt(view,-1),view.timeline.fraction)
    assert.ok(Math.abs(progressAt(view,100)-tick(ms+100)[0].view.timeline.fraction)<1e-12)
  }
})
