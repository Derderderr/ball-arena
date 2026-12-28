import test from 'node:test'
import assert from 'node:assert/strict'
import { LocalMatch } from '../src/match/room.ts'
import { ranks, settlePrediction } from '../src/match/prediction.ts'

const fixed=(result='leftWin')=>()=>()=>({result,step:60})
const pick=choice=>({type:'pick',choice})
const amount=value=>({type:'amount',value})
const percent=value=>({type:'percent',value})
const skip={type:'skip'}
function bet(m,id,round,now,choice,stake=percent(100)) {
  assert.ok(m.submit(id,round,now,pick(choice)))
  assert.ok(m.submit(id,round,now,stake))
}

test('P05–10 • public intentions, hidden edits, invalidation and exact boundaries',()=>{
  const m=new LocalMatch(1,{},fixed())
  const act=(input,t=9000)=>m.submit(0,1,t,input)
  const own=()=>m.view(0), other=()=>m.view(1).players[0]
  assert.equal(act(amount(50)),false)
  act(pick('left'))
  assert.deepEqual(other(),{id:0,bot:false,balance:1000,hits:0,rank:1,choice:'left'})
  act(amount('500'))
  assert.equal(own().preview,625)
  act(pick('draw'))
  assert.equal(own().preview,5750)
  assert.equal(other().choice,'draw')
  act(pick('draw'))
  assert.equal(own().draft.amount,500)
  assert.equal(act(amount(20)),false)
  assert.equal(own().preview,null)
  act(pick('right'))
  for(const bad of [0,-1,'','1.5',1.5,'1e2','0x10','2x',1001]) {
    act(amount(50))
    act(amount(bad))
    assert.equal(own().preview,null)
    assert.equal(other().choice,'right')
  }
  act(skip)
  assert.deepEqual(own().draft,{choice:null,amount:0,skipped:true})
  act(pick('left'),10000)
  assert.equal(own().phase,'hidden')
  assert.equal('choice' in other(),false)
  assert.equal('ticket' in other(),false)
  const hidden=m.view(1)
  act(amount(500),10000)
  assert.deepEqual(m.view(1),hidden)
  act(pick('right'),19999)
  assert.equal(act(pick('left'),20000),false)
  assert.equal(act(amount(10),19999),false)
  assert.deepEqual(other().ticket,{choice:'right',amount:500,balance:1000})
  assert.equal(other().balance,1000)
  assert.equal(own().finish,null)
  m.advance(23000)
  assert.equal(other().balance,500)
  assert.equal(other().rank,1)
  assert.equal(own().remainingMs,null)
  assert.equal(own().finish,null)
  assert.equal(own().battleStep,0)
  m.advance(23999)
  assert.equal(own().finish,null)
  m.advance(24000)
  assert.equal(other().receipt.net,-500)
  assert.equal(other().rank,8)
  m.advance(29000)
  assert.equal(own().round,2)
  assert.equal(other().balance,600)
  assert.equal(own().draft.amount,0)
  assert.equal(m.submit(0,1,29000,pick('right')),false)
})

test('P09–12, G09–10 • clear before lock, late correction, zero balance, percentage rounding',()=>{
  for(const income of [0,1,5,100]) {
    const m=new LocalMatch(1,{income},fixed())
    bet(m,0,1,0,'right')
    bet(m,1,1,0,'left')
    m.submit(1,1,19900,amount(''))
    assert.equal(m.submit(1,1,20000,amount(500)),false)
    assert.equal(m.view(0).players[1].ticket,null)
    m.advance(29000)
    assert.equal(m.view(0).players[0].balance,income)
    m.submit(0,2,29000,pick('left'))
    m.submit(0,2,29000,percent(income===1?10:50))
    assert.equal(m.view(0).draft.amount,Math.round(income/2))
    if(!income) assert.equal(m.view(0).preview,null)
  }
  assert.deepEqual(settlePrediction({choice:'draw',balance:1000,amount:250},'timeout'),
    {status:'hit',returned:2813,net:2563})
})

test('G09, G12, G24–25 • refund, only correct draw, shared ranking, simultaneous settlement',()=>{
  assert.deepEqual(ranks([{balance:2000,hits:4},{balance:2000,hits:4},
    {balance:2000,hits:3},{balance:1999,hits:8}]),[1,1,3,4])
  const m=new LocalMatch(1,{},fixed('mutual'))
  bet(m,0,1,0,'left')
  bet(m,1,1,0,'draw',amount(500))
  m.advance(24000)
  const {players,highlight}=m.view(0)
  assert.deepEqual(highlight,{id:1,kind:'onlyDraw'})
  assert.deepEqual(players.slice(0,3).map(p=>[p.balance,p.hits,p.receipt.status,p.rank]),
    [[1000,0,'refund',2],[6750,1,'hit',1],[1000,0,'skip',2]])
})

test('G11, G13–14, G26, A08 • eight rounds, exact large payouts, idempotence and reset',()=>{
  for(const [choice,total] of [[null,1700],['left',1627438],['draw',2581196986500]]) {
    const m=new LocalMatch(1,{},fixed(choice==='draw'?'mutual':'leftWin'))
    for(let r=1;r<=8;r++) {
      const start=(r-1)*29000
      for(let id=0;id<8;id++) {
        if(choice) bet(m,id,r,start,choice)
        else m.submit(id,r,start,skip)
      }
      for(const elapsed of [0,10000,20000,23000,24000,29000]) {
        m.advance(start+elapsed)
        const snapshot=m.view(0)
        m.advance(start+elapsed)
        assert.deepEqual(m.view(0),snapshot)
      }
    }
    m.advance(1e6)
    const {phase,players,history,highlight}=m.view(0)
    assert.equal(phase,'final')
    assert.equal(highlight,null)
    assert.equal(history.length,8)
    assert.equal(history.reduce((acc,h)=>acc+h.income,0),700)
    for(const h of history) {
      assert.equal(h.opening+h.net,h.balance)
      assert.equal(h.afterDebit+h.returned,h.balance)
    }
    assert.ok(players.every(p=>p.balance===total && p.hits===(choice?8:0) && p.rank===1))
    assert.ok(new LocalMatch(2,{},fixed()).view(0).players.every(p=>p.balance===1000 && !p.hits && p.rank===1))
  }
})

test('Only the current battle starts. Pending, failed and retried computations never double charge',()=>{
  let ready=false,calls=0
  const m=new LocalMatch(5,{publicMs:1,hiddenMs:2,revealMs:3,settlementMs:4},()=>{
    calls++
    return ()=>ready?{step:60,result:'rightWin'}:null
  })
  bet(m,0,1,0,'right')
  m.advance(6)
  assert.equal(m.view(0).phase,'waiting')
  assert.equal(m.view(0).players[0].balance,1000)
  ready=true
  m.advance(100)
  assert.equal(m.view(0).players[0].balance,0)
  m.advance(1099)
  assert.equal(m.view(0).phase,'battle')
  assert.equal(calls,1)
  m.advance(1104)
  assert.equal(calls,2)
  assert.equal(m.view(0).players[0].balance,2600)
  for(const success of [true,false]) {
    const seen=[]
    const room=new LocalMatch(1,{},scene=>{
      seen.push(structuredClone(scene))
      scene.roster.length=0
      if(seen.length===1 || !success) throw Error('worker')
      return fixed()()
    })
    room.advance(24000)
    assert.equal(seen.length,2)
    assert.deepEqual(seen[0],seen[1])
    assert.equal(room.view(0).phase,success?'settlement':'failed')
    assert.equal(room.view(0).players[0].balance,1000)
  }
})

test('M01 • failure after a settled round keeps past receipts and the next income intact',()=>{
  let attempts=0
  const room=new LocalMatch(42,{},()=>{
    if(++attempts===1) return fixed()()
    return ()=>{throw Error('simulation failed')}
  })
  bet(room,0,1,0,'left',amount(500))
  room.advance(29000)
  room.advance(2e6)
  const {phase,players,history}=room.view(0)
  assert.equal(attempts,3)
  assert.equal(phase,'failed')
  assert.equal(players[0].balance,1725)
  assert.equal(history.length,1)
  assert.equal(history[0].net,625)
})
