import test from 'node:test'
import assert from 'node:assert/strict'
import { Bots, assessment } from '../src/bots/strategy.ts'
import { LocalMatch } from '../src/match/room.ts'

const fixed=(result='leftWin')=>()=>()=>({step:60,result})
const room=(seed,result)=>new LocalMatch(7,{},fixed(result),new Bots(seed))
const bots=m=>m.view(0).players.slice(1)
const pick=choice=>({type:'pick',choice})

test('A12 • seven styles, staggered public choices, private inputs and unseen outcomes',()=>{
  const a=room(21,'leftWin'),b=room(21,'rightWin')
  for(const m of [a,b]) {
    assert.equal(m.submit(1,1,0,pick('draw')),false)
    assert.ok(m.submit(0,1,0,pick('left')))
    m.submit(0,1,1,{type:'amount',value:m===a?500:50})
    m.advance(4500)
    const early=bots(m).filter(p=>p.choice)
    assert.ok(early.length>0 && early.length<7)
    m.advance(9999)
    assert.ok(bots(m).every(p=>p.choice && !('ticket' in p)))
    m.submit(0,1,10000,pick(m===a?'right':'draw'))
    assert.ok(bots(m).every(p=>!('choice' in p)))
    m.advance(20000)
  }
  assert.deepEqual(bots(a),bots(b))
  assert.notDeepEqual(a.view(0).players[0].ticket,b.view(0).players[0].ticket)
})

test('A12 • identical choices across long frames, eight real battles independent of bot seed',()=>{
  const a=LocalMatch.withBots(7),b=LocalMatch.withBots(7),c=LocalMatch.withBots(7,91)
  for(let t=0;t<500000;t+=787) b.advance(t)
  for(const m of [a,b,c]) m.advance(2e6)
  const outcomes=m=>m.view(0).history.map(h=>[h.step,h.result])
  assert.deepEqual(outcomes(a),outcomes(c))
  assert.notDeepEqual(a.view(1).history,c.view(1).history)
  for(let id=0;id<8;id++) assert.deepEqual(a.view(id),b.view(id))
})

test('A12 • zero balances, skips, all-ins, changing preferences, varying phase lengths',()=>{
  const m=new LocalMatch(6,{income:0,publicMs:101,hiddenMs:77},fixed(),new Bots(7))
  m.advance(100)
  assert.ok(bots(m).every(p=>p.choice))
  m.advance(177)
  assert.equal(m.view(0).phase,'hidden')
  m.advance(178)
  assert.equal(m.view(0).phase,'reveal')
  m.advance(2e6)
  for(let id=1;id<8;id++) for(const h of m.view(id).history) {
    if(h.opening===0) assert.equal(h.ticket,null)
    if(h.ticket) assert.ok(h.ticket.amount>0 && h.ticket.amount<=h.opening)
  }
  const stats=Array.from({length:7},()=>({all:0,skip:0,changed:0}))
  for(let seed=0;seed<40;seed++) {
    const g=room(seed)
    for(let i=0;i<8;i++) {
      g.advance(29000*i+9999)
      const visible=bots(g)
      g.advance(29000*i+20000)
      bots(g).forEach(({ticket,balance},j)=>{
        if(!ticket) stats[j].skip++
        else {
          if(ticket.amount===balance) stats[j].all++
          if(ticket.choice!==visible[j].choice) stats[j].changed++
        }
      })
    }
  }
  assert.ok(stats[0].skip>0 && stats[4].all>stats[0].all)
  assert.ok(stats[1].changed>0 && stats[6].changed>0)
})

test('A12 • skill tiers use only visible units, support and positioning',()=>{
  const back={role:'archer',side:'left',x:10,y:6}
  const cover={role:'swordsman',side:'left',x:12,y:6}
  const enemy={role:'swordsman',side:'right',x:32,y:6}
  const lineup=[back,cover,enemy,{...enemy,y:10}]
  const exposed=[back,{...cover,x:8},...lineup.slice(2)]
  assert.equal(assessment(lineup,.1),0)
  assert.notEqual(assessment(lineup,.3),0)
  assert.ok(assessment(lineup,.6)>assessment(lineup,.3))
  assert.equal(assessment(lineup,.6),assessment(exposed,.6))
  assert.ok(assessment(lineup,.9)>assessment(exposed,.9))
})

test('A12 • social memory follows public credibility and resets between matches',()=>{
  const group=new Bots(4), follower=group.profiles[3]
  follower.random=()=>.5
  const players=room(4).view(0).players
  players[0].choice='left'
  players[1].choice='right'
  const decide=()=>group.act(4,{players,roster:[{role:'swordsman',side:'left'},
    {role:'swordsman',side:'right'}],phase:'public'})[0].choice
  assert.equal(decide(),'left')
  group.remember(players)
  group.learn([{id:0,ticket:{choice:'right',amount:100,balance:1000},receipt:{status:'miss'}},
    {id:1,ticket:{choice:'right',amount:100,balance:1000},receipt:{status:'hit'}}])
  assert.equal(decide(),'right')
  const fresh=new Bots(4)
  assert.equal(fresh.profiles[3].estimate,0)
  assert.equal(fresh.profiles[3].social,follower.social)
})

test('A12 • intentional feint and progressively stronger rank response',()=>{
  const group=new Bots(3)
  const p=group.profiles[6]
  p.random=()=>.1
  const players=room(3).view(0).players
  const lineup=[{role:'shield_guard',side:'left',x:1,y:2},
    {role:'archer',side:'left',x:0,y:2},{role:'swordsman',side:'right',x:20,y:2}]
  assert.equal(group.act(7,{phase:'public',roster:lineup,players})[0].choice,'right')
  p.random=()=>.5
  p.risk=.4
  const decide=round=>group.act(7,{players,phase:'hidden',round,draft:{choice:'right'}})
  assert.equal(decide(1)[0].choice,'left')
  const stake=r=>decide(r).at(-1).value??0
  players[7].rank=8
  players[7].balance=500
  assert.ok(stake(1)<stake(5) && stake(5)<stake(8))
  players[7].rank=1
  players[7].balance=2200
  assert.ok(stake(1)>stake(5) && stake(5)>stake(8))
})
