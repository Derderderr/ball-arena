import test from 'node:test'
import assert from 'node:assert/strict'
import { capacity } from '../server/capacity.mjs'

import { randomUUID } from 'node:crypto'
import { Hall } from '../server/hall.mjs'
import { Table } from '../server/table.mjs'
import { Ledger } from '../server/ledger.mjs'
import { audit,inspect } from '../server/audit.mjs'

test('B2.2 • independent room, waiting-seat and calculation budgets',()=>{
  assert.deepEqual(capacity({}),{rooms:10,waiting:32,workers:2})
  assert.deepEqual(capacity({ARENA_ROOMS:'50',ARENA_WAITING:'0',ARENA_WORKERS:'4'}),
    {rooms:50,waiting:0,workers:4})
  for(const invalid of [{ARENA_ROOMS:'0'},{ARENA_WAITING:'-1'},{ARENA_WORKERS:'1.2'},
    {ARENA_ROOMS:'Infinity'},{ARENA_WORKERS:'0'},{ARENA_WAITING:'9007199254740992'}])
    assert.throws(()=>capacity(invalid),RangeError)
})

// Synchronous one-second battles, eight 29s rounds after the lobby countdown.
const compute=(_,done)=>{done({frames:Array(11).fill('{}'),finish:{step:60,result:'leftWin'}})}
function fixture(rooms=2,waiting=8,ledger) {
  const hall=new Hall({limits:{rooms,waiting},ledger,create:()=>new Table(compute,()=>7,ledger)})
  function connect(now,extra={}) {
    const peer={messages:[],send(s){this.messages.push(JSON.parse(s))},close(code){this.code=code},
      get last(){return this.messages.at(-1)},
      get room(){return hall.routes.get(this)},
      submit(type,time,data={}) {hall.receive(this,{game:this.room?.id,type,...data},time)}}
    peer.profile={type:'join',name:'Kai',role:'archer',guest:randomUUID(),owner:randomUUID(),...extra}
    hall.receive(peer,peer.profile,now)
    return peer
  }
  const add=(n,now=0)=>Array.from({length:n},()=>connect(now))
  return {hall,connect,add}
}

test('N25 • 15s from first player, full roster locks immediately, no manual start or duplicate guest',()=>{
  const {hall,connect,add}=fixture()
  const a=connect(0),room=a.room
  a.submit('start',10)
  assert.equal(room.start,undefined)
  assert.equal(connect(20,{guest:a.profile.guest}).code,4001)
  const b=connect(14999)
  assert.equal(b.room,room)
  assert.equal(b.last.seconds,1)
  const c=connect(15000)
  assert.notEqual(c.room,room)
  hall.tick(15000)
  assert.equal(room.start,18000)
  const peers=add(7,15010)
  assert.equal(c.room.start,18010)
  assert.equal(peers.at(-1).last.seconds,3)
  hall.tick(18000)
  assert.equal(a.last.view.players.filter(x=>x.bot).length,6)
  assert.equal(c.room.room,undefined)
  hall.tick(18010)
  assert.equal(c.last.view.players.filter(x=>x.bot).length,0)
})

test('N15 • bounded capacity, explicit cancel, expiry, promotion starts a fresh 15s',()=>{
  const {hall,add,connect}=fixture(1,2)
  const peers=add(8)
  const a=connect(10),b=connect(12)
  assert.equal(a.last.type,'waiting')
  assert.equal(connect(13).code,4006)
  assert.equal(connect(14,{guest:b.profile.guest}).code,4001)
  hall.tick(10010)
  assert.equal(a.last.elapsed,10)
  a.submit('leave',10011)
  assert.equal(a.code,4003)
  hall.tick(60012)
  assert.equal(b.code,4007)
  assert.equal(hall.waiting,0)
  const d=connect(60013)
  hall.tick(235000)
  assert.equal(d.code,4007)
  assert.equal(peers[0].last.type,'rematch')
  const e=connect(235001)
  assert.equal(e.last.seconds,15)
  assert.equal(e.room.seats.length,1)
  const second=fixture(1)
  const group=second.add(8),waiter=second.connect(1)
  for(const peer of group) second.hall.disconnect(peer,2000)
  assert.equal(waiter.last.type,'lobby')
  assert.equal(waiter.room.matchUntil,17000)
  assert.equal(second.hall.waiting,0)
})

test('N12/14 • group of three keeps membership, final chat closes, only online ready seats move',()=>{
  const {hall,add,connect}=fixture()
  const [a,b,c,d,e,f]=add(8)
  const old=a.room,grant=a.messages[0]
  hall.tick(3000)
  hall.tick(235000)
  assert.equal(hall.rooms.size,0)
  assert.equal(old.frames.length,1)
  assert.equal(old.room,undefined)
  for(const peer of [a,b,c,d,e]) peer.submit('ready',235100,{ready:true})
  e.submit('ready',235200,{ready:false})
  hall.disconnect(d,235300)
  assert.deepEqual(f.last.ready,[0,1,2])
  a.submit('chat',235400,{text:'good game'})
  assert.equal(f.last.lines[0].text,'good game')
  b.submit('mute',235500,{id:0,muted:true})
  assert.equal(b.last.lines.length,0)
  hall.tick(245000)
  assert.equal(e.last.seconds,0)
  assert.equal(e.code,1000)
  const room=a.room
  assert.notEqual(room.id,old.id)
  assert.equal(room.seats.length,3)
  assert.equal(room.seats[1].muted.size,0)
  assert.equal(room.seats[0].token===grant.token,false)
  assert.equal(room.chat.length,0)
  assert.equal(connect(245001,{...a.profile,type:'resume',game:old.id,token:grant.token}).code,4004)
  a.submit('chat',245010,{game:old.id,text:'late'})
  add(2,245011)
  hall.tick(260000)
  hall.tick(263000)
  assert.equal(a.last.view.players.filter(x=>x.bot).length,3)
  assert.ok(a.last.view.players.every(x=>x.balance===1000 && !x.choice))
  assert.equal(room.chat.length,0)
  a.submit('edit',263030,{game:old.id,round:1,seq:12,action:{type:'pick',choice:'left'}})
  assert.equal(room.seats[0].ack,0)
  assert.equal(f.last.type,'rematch')
})

test('N26 • no split or head-of-line blocking when only two seats remain',()=>{
  const {hall,add,connect}=fixture(1)
  const trio=add(8).slice(0,3)
  hall.tick(3000)
  hall.tick(235000)
  trio.forEach(p=>p.submit('ready',235001,{ready:true}))
  const six=add(6,235010)
  hall.tick(245000)
  assert.ok(trio.every(p=>p.last.type==='waiting'))
  assert.equal(hall.waiting,3)
  const single=connect(245010)
  assert.equal(single.room,six[0].room)
  six[0].submit('leave',245020)
  six[1].submit('leave',245030)
  assert.ok(trio.every(p=>p.room===single.room))
  assert.equal(hall.waiting,0)
  assert.equal(single.room.start,248030)
})

test('N27 • last-second reconnect preserves the window and chat, expiry never reopens it',()=>{
  const {hall,add,connect}=fixture()
  const [a,b]=add(8)
  const auth={...a.profile,type:'resume',token:a.messages[0].token,game:a.room.id}
  hall.tick(3000)
  hall.tick(235000)
  hall.disconnect(a,235050)
  b.submit('chat',240000,{text:'hi'})
  const back=connect(244999,auth)
  assert.equal(back.last.seconds,1)
  assert.equal(back.messages.find(m=>m.type==='chat').lines[0].text,'hi')
  back.submit('ready',245000,{ready:true})
  assert.equal(back.last.seconds,0)
  assert.equal(hall.rooms.size,0)
  const result=connect(245001,auth)
  assert.equal(result.last.seconds,0)
  assert.equal(result.code,1000)
  assert.equal(connect(295000,auth).code,4004)
})

test('A13 • drain cancels unmatched players, forbids new admissions, preserves active match and ledger',t=>{
  const ledger=new Ledger(':memory:')
  ledger.start()
  t.after(()=>ledger.db.close())
  const {hall,add,connect}=fixture(2,2,ledger)
  const [a]=add(8)
  const game=a.room.id
  const lone=connect(1)
  hall.tick(3000)
  hall.drain(3010)
  assert.equal(lone.code,4008)
  assert.equal(connect(3020).code,4008)
  assert.equal(hall.rooms.size,1)
  hall.tick(235000)
  assert.equal(hall.rooms.size,0)
  assert.equal(a.last.seconds,0)
  assert.equal(audit(inspect(ledger.db,game),'complete'),8)
  const full=fixture(1)
  full.add(8)
  const queued=full.connect(1)
  full.hall.drain(2)
  assert.equal(queued.code,4008)
  assert.equal(full.hall.waiting,0)
})

test('N28 • simultaneous rooms isolate chat, private edits, takeover credentials and ledger',t=>{
  const ledger=new Ledger(':memory:')
  ledger.start()
  t.after(()=>ledger.db.close())
  const {hall,add,connect}=fixture(2,0,ledger)
  const peers=add(16),a=peers[0],b=peers[8]
  const first=a.room,second=b.room
  hall.tick(3000)
  assert.equal(connect(3001,{...a.profile,type:'resume',token:a.messages[0].token,game:second.id}).code,4004)
  a.submit('chat',3010,{text:'one'})
  assert.equal(first.chat.length,1)
  assert.equal(second.chat.length,0)
  a.submit('edit',13500,{game:second.id,seq:1,round:1,action:{type:'pick',choice:'left'}})
  assert.equal(second.seats[0].ack,0)
  b.submit('edit',13501,{seq:1,round:1,action:{type:'pick',choice:'right'}})
  hall.tick(13510)
  assert.equal(b.last.view.draft.choice,'right')
  assert.equal(a.last.view.draft.choice,null)
  assert.equal(peers[9].last.view.players[0].choice,undefined)
  hall.tick(235000)
  for(const room of [first,second]) assert.equal(audit(inspect(ledger.db,room.id),'complete'),8)
})

test('N15 • cancellation in flight across promotion releases only that arrival',()=>{
  const {hall,add,connect}=fixture(1)
  const full=add(8)
  const waiter=connect(1)
  const ticket=waiter.last.game
  for(const p of full) hall.disconnect(p,2000)
  const room=waiter.room
  assert.equal(room.seats.length,1)
  waiter.submit('leave',2001,{game:ticket})
  assert.equal(waiter.code,4003)
  assert.equal(hall.guests.size,0)
  assert.equal(hall.rooms.size,0)
})
