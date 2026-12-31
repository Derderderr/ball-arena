import test from 'node:test'
import assert from 'node:assert/strict'
import { starters } from '../src/content/catalog.ts'
import { begin } from '../src/simulation/model.ts'
import { step, run } from '../src/simulation/battle.ts'
import { cells, board } from '../src/simulation/hex.ts'
import { HP, disaster, outcome, setClock } from '../src/simulation/rules.ts'
import { schedule, nextBias, templateSize } from '../src/match/schedule.ts'
import { matchClock, beginMatchBattle } from '../src/match/battle.ts'
import { LocalMatch } from '../src/match/room.ts'

test('A2.2 • deterministic schedule, deployable roles, shared center line, feedback, themes and asymmetry',()=>{
  assert.deepEqual(schedule(7),schedule(7))
  assert.notDeepEqual(schedule(7),schedule(8))
  assert.deepEqual([0,50,100].map(templateSize),[2,5,10])
  assert.deepEqual([nextBias(100,4),nextBias(0,20)],[100,0])
  assert.ok(nextBias(50,8)>50 && nextBias(50,12)<50)
  const gaps=new Set(),center=new Set()
  let themes=0,mirrors=0
  for(let seed=0;seed<500;seed++) {
    const plans=schedule(seed)
    assert.equal(plans.length,8)
    assert.equal(new Set(plans.map(p=>p.scene.seed)).size,8)
    let bias=50
    for(const {sizeBias,themed,scene} of plans) {
      assert.equal(sizeBias,bias)
      bias=nextBias(bias,scene.roster.length)
      assert.equal(scene.width,18)
      const {cell}=board(scene)
      assert.equal(cells.length,144)
      assert.equal(new Set(cell.slice(1)).size,scene.roster.length)
      const sides={left:[],right:[]}
      for(const [i,u] of scene.roster.entries()) {
        assert.ok(starters.includes(u.role))
        const col=cells[cell[i+1]].col
        assert.ok(u.side==='left'?col<9:col>=9)
        if(col===8 || col===9) center.add(col)
        sides[u.side].push(u.role)
      }
      for(const team of Object.values(sides)) assert.ok(team.length>=2 && team.length<=10)
      gaps.add(Math.abs(sides.left.length-sides.right.length))
      if(sides.left.sort().join()===sides.right.sort().join()) mirrors++
      if(themed) {
        themes++
        assert.ok(Object.values(sides).some(t=>t.some(r=>t.filter(x=>x===r).length>=.6*t.length)))
      }
    }
  }
  assert.deepEqual([...center].sort(),[8,9])
  assert.deepEqual([...gaps].sort(),[0,1,2,3])
  assert.ok(themes>300 && themes<500 && mirrors<40)
})

test('A2 G07–08 • 60s storm, integral including late spawns, 120s survival before timeout',()=>{
  function sum(start,end,max) {
    let damage=0
    for(let s=start+1;s<=end;s++) damage+=disaster(s,max,matchClock)
    return damage/HP
  }
  assert.equal(disaster(3600,100,matchClock),0)
  assert.equal(sum(3600,3660,100),2)
  assert.equal(sum(3600,4200,100),110)
  assert.equal(sum(3900,4200,50),40)
  assert.equal(sum(3600,7200,100),3660)
  assert.equal(outcome(3600,true,true,matchClock),null)
  assert.equal(outcome(7199,true,true,matchClock),null)
  assert.equal(outcome(7200,true,true,matchClock),'timeout')
  assert.equal(outcome(7200,true,false,matchClock),'leftWin')
  assert.equal(outcome(7200,false,false,matchClock),'mutual')
  assert.equal(outcome(3600,true,true),'timeout')
  try {
    setClock(1,2,0,0)
    assert.equal(outcome(120,true,true),'timeout')
    assert.equal(run(beginMatchBattle(schedule(7,2)[0].scene)).step,490)
  } finally {setClock(30,60,2,.4)}
})

test('A1 vs A2 • seed 7 round 5 first divergence is the overtime event, then HP',()=>{
  const scene=schedule(7,1)[4].scene
  const a=begin(scene),b=beginMatchBattle(scene)
  for(let i=1;i<=1800;i++) {
    step(a); step(b)
    assert.deepEqual(a.units,b.units)
    assert.deepEqual(a.hex,b.hex)
    assert.deepEqual(a.shots,b.shots)
    assert.deepEqual(a.meteors,b.meteors)
    if(i<1800) assert.deepEqual(a.events,b.events)
  }
  assert.equal(a.events.at(-1).kind,'overtime')
  assert.deepEqual(a.events.slice(0,-1),b.events)
  step(a); step(b)
  assert.ok(a.units.some((u,i)=>u.hp<b.units[i].hp))
  run(a);run(b)
  assert.deepEqual([a.step,a.result,b.step,b.result],[1891,'leftWin',1895,'leftWin'])
})

test('A2.1–2 • real eight-round run, preview isolation and result independence',()=>{
  const plans=schedule(7)
  const m=new LocalMatch(7), other=new LocalMatch(7)
  const results=[]
  let time=0
  for(const [i,{scene}] of plans.entries()) {
    const v=m.view(0)
    assert.equal(v.players.filter(p=>p.bot).length,7)
    assert.deepEqual(v.roster,scene.roster)
    assert.doesNotMatch(JSON.stringify(v),/seed|sizeBias|theme|template|budget/i)
    v.roster.pop()
    assert.deepEqual(m.view(0).roster,scene.roster)
    m.submit(0,i+1,time,{type:'pick',choice:'left'})
    m.submit(0,i+1,time,{type:'percent',value:50})
    const {step,result}=run(beginMatchBattle(scene))
    time+=23000
    time+=step*1000/60
    m.advance(time-0.01)
    assert.equal(m.view(0).finish,null)
    m.advance(time)
    assert.deepEqual(m.view(0).finish,{step,result})
    results.push([step,result])
    time+=5000
    m.advance(time)
  }
  assert.deepEqual(results,[[675,'leftWin'],[2664,'rightWin'],[2634,'rightWin'],[1106,'leftWin'],
    [3469,'rightWin'],[1519,'leftWin'],[1170,'leftWin'],[1769,'leftWin']])
  assert.deepEqual(schedule(7,2).map(({scene})=>{
    const {step,result}=run(beginMatchBattle(scene))
    return [step,result]
  }),[[490,'mutual'],[1394,'leftWin'],[2568,'rightWin'],[1364,'leftWin'],
    [2416,'rightWin'],[1639,'leftWin'],[1509,'rightWin'],[1769,'leftWin']])
  other.advance(2e6)
  assert.equal(m.view(0).phase,'final')
  assert.deepEqual(other.view(0).history.map(h=>[h.step,h.result]),results)
  assert.equal(other.view(0).players[0].balance,1700)
})

test('M03 • real battle stays alive at 60 s and ends during the A2 storm',()=>{
  const scene=schedule(7)[0].scene
  const battle=beginMatchBattle(scene)
  for(const u of battle.units) u.shield=5000*HP
  while(battle.step<3600 && !battle.result) step(battle)
  assert.equal(battle.result,null)
  assert.equal(battle.events.at(-1).kind,'overtime')
  for(const u of battle.units) u.shield=0
  run(battle)
  assert.ok(battle.step>3600 && battle.step<7200)
  assert.notEqual(battle.result,'timeout')
})

test('M02 • reproduce v1 separately, v2 changes the lineup, not the battle random stream',()=>{
  assert.deepEqual(run(beginMatchBattle(schedule(0,2)[0].scene)).units.map(u=>u.damage),[26,208,30,21])
  const old=schedule(7,1), current=schedule(7,2)
  assert.deepEqual(old.map(({scene})=>{
    const {step,result}=run(beginMatchBattle(scene))
    return [step,result]
  }),[[490,'mutual'],[1394,'leftWin'],[1481,'rightWin'],[1282,'rightWin'],
    [1895,'leftWin'],[1831,'leftWin'],[1689,'rightWin'],[1154,'rightWin']])
  assert.deepEqual(current.map(p=>p.scene.seed),old.map(p=>p.scene.seed))
  assert.deepEqual(current.slice(0,2).map(p=>p.scene),old.slice(0,2).map(p=>p.scene))
  assert.equal(current[2].scene.roster[6].role,'great_axe_warrior')
  assert.equal(old[2].scene.roster[6].role,'shield_guard')
  const sample=version=>{
    let count=0,change=0
    for(let seed=0;seed<200;seed++) {
      let last
      for(const {scene} of schedule(seed,version)) {
        count+=scene.roster.length
        if(last) change+=Math.abs(last-scene.roster.length)
        last=scene.roster.length
      }
    }
    return {count,change}
  }
  const before=sample(1),after=sample(2)
  assert.ok(after.count<before.count && after.change>before.change)
})
