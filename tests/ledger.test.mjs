import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync,rmSync,statSync } from 'node:fs'
import { Ledger } from '../server/ledger.mjs'
import { inspect,audit } from '../server/audit.mjs'
import { Hall } from '../server/service.mjs'
import { Table } from '../server/table.mjs'
import { LocalMatch } from '../src/match/room.ts'

const ready=()=>()=>({result:'mutual',step:60})
function setup(t) {
  const dir=mkdtempSync('.ball-arena-test-')
  let now=0
  const ledger=new Ledger(dir+'/test.sqlite',()=>now)
  t.after(()=>{ledger.db.close();rmSync(dir,{recursive:true,force:true})})
  ledger.start()
  return {ledger,advance:ms=>{now+=ms}}
}
test('eight rounds, all skip, tie, refunds, all-in, duplicate writes, cleanup',t=>{
  const {ledger,advance}=setup(t)
  const times=[]
  for(const game of ['skip','draw']) {
    const write=ledger.writer(game,7,8)
    const log=[]
    const room=new LocalMatch(7,{},ready,undefined,8,(...args)=>{
      const at=performance.now()
      write(...args)
      times.push(performance.now()-at)
      log.push(args)
    })
    if(game==='draw') for(const id of [0,1]) {
      room.submit(id,1,1,{type:'pick',choice:id?'left':'draw'})
      room.submit(id,1,2,{type:'percent',value:100})
    }
    room.advance(300000)
    for(const args of log) write(...args)
    const rows=inspect(ledger.db,game)
    assert.equal(audit(rows,'complete'),8)
    for(const p of room.view(0).players) {
      assert.equal(p.balance,game==='draw' && !p.id?15700:1700)
      if(game==='skip') assert.equal(p.rank,1)
      assert.equal(p.hits,Number(game==='draw' && !p.id))
    }
    rows[0].balance++
    assert.throws(()=>audit(rows,'complete'))
  }
  const walBytes=statSync(ledger.path+'-wal').size
  ledger.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  t.diagnostic(JSON.stringify({walBytes,writes:times.length,maxMs:Math.max(...times),medianMs:times.sort((a,b)=>a-b)[33],bytes:statSync(ledger.path).size}))
  advance(30*86400000)
  ledger.cleanDue()
  assert.equal(inspect(ledger.db,'skip').length,0)
})
test('restart interrupts only unfinished games, no invented payments',t=>{
  const {ledger}=setup(t)
  const open=(id,run=ready)=>new LocalMatch(7,{},run,undefined,8,ledger.writer(id,7,8))
  const early=open('early')
  early.advance(24000)
  early.closeSettled()
  open('failed',()=>{throw Error()})
  open('lost').advance(23000)
  ledger.db.close()
  ledger.start()
  for(const [id,status] of [['early','early'],['failed','failed'],['lost','interrupted']]) {
    assert.equal(ledger.db.prepare('SELECT status FROM games WHERE game=?').get(id).status,status)
    assert.equal(audit(inspect(ledger.db,id),status),Number(id==='early'))
  }
})
test('mid-transaction error rolls back every seat and blocks new admissions',t=>{
  const {ledger}=setup(t)
  const table=new Table((scene,done)=>{done({frames:['{}'],finish:ready()()})},()=>7,ledger)
  const hall=new Hall({ledger,create:()=>table})
  const client={send(raw){this.last=raw},close(code){this.code=code}}
  hall.receive(client,{type:'join',owner:'1'.repeat(36),guest:'2'.repeat(36),name:'Private',role:'archer'},0)
  table.lock(0)
  hall.tick(3000)
  const prior=client.last
  ledger.db.exec("CREATE TRIGGER fault BEFORE INSERT ON entries WHEN NEW.seat=3 BEGIN SELECT RAISE(ABORT,'error'); END")
  hall.tick(23000)
  assert.equal(client.code,4005)
  assert.equal(client.last,prior)
  assert.equal(inspect(ledger.db,table.id).length,8)
  const next={close(code){this.code=code}}
  hall.receive(next,{type:'join'},24000)
  assert.equal(next.code,4005)
})

test('takeover, reconnect and last departure preserve one debit and no future income',t=>{
  const {ledger}=setup(t)
  const table=new Table((scene,done)=>{done({frames:Array(11).fill('{}'),finish:ready()()})},()=>7,ledger)
  const hall=new Hall({ledger,create:()=>table})
  const game=table.id
  const socket=()=>({send(raw){this.last=JSON.parse(raw)},close(code){this.code=code}})
  const a=socket(),b=socket(),c=socket()
  const send=(client,msg,time)=>hall.receive(client,{game,...msg},time)
  const owner='1'.repeat(36),guest='2'.repeat(36),other='3'.repeat(36)
  send(a,{type:'join',owner,guest,name:'Private',role:'archer',delta:1},0)
  table.lock(0)
  hall.tick(3000)
  send(a,{type:'edit',round:1,seq:1,action:{type:'pick',choice:'left'}},4000)
  send(a,{type:'edit',round:1,seq:2,action:{type:'percent',value:50}},5000)
  const resume=()=>({type:'resume',owner:other,guest,token:table.seats[0].token,delta:1})
  send(b,resume(),15000)
  send(b,{type:'takeover'},15100)
  assert.equal(a.code,4002)
  hall.tick(26000)
  hall.disconnect(b,26100)
  send(c,resume(),26200)
  assert.equal(c.last.view.players[0].balance,500)
  hall.tick(32000)
  send(c,{type:'leave'},32100)
  hall.tick(57000)
  const rows=inspect(ledger.db,game)
  assert.equal(audit(rows,'early'),2)
  assert.equal(rows.at(-8).balance,1100)
  assert.equal(hall.ledger,ledger)
  const text=JSON.stringify(rows)
  for(const value of [owner,guest,'Private']) assert.ok(!text.includes(value))
})

test('a read-only audit snapshot cannot block a live round commit',t=>{
  const {ledger}=setup(t)
  const room=new LocalMatch(7,{},ready,undefined,8,ledger.writer('live',7,8))
  const reader=new DatabaseSync(ledger.path,{readOnly:true})
  try {
    reader.exec('BEGIN')
    assert.equal(inspect(reader,'live').length,8)
    room.advance(24000)
    assert.equal(inspect(reader,'live').length,8)
    reader.exec('COMMIT')
    assert.equal(audit(inspect(reader,'live'),'active'),1)
    assert.ok(!ledger.broken)
  } finally {reader.close()}
})
