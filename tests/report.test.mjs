import test from 'node:test'
import assert from 'node:assert/strict'
import { begin, unit } from '../src/simulation/model.ts'
import { track, scores, highlights } from '../src/simulation/report.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { restore } from '../src/simulation/support.ts'
import { step } from '../src/simulation/battle.ts'
import { HP, clockRules } from '../src/simulation/rules.ts'
import { sceneOf, scenes } from '../src/debug/scenes.ts'
import { LocalMatch } from '../src/match/room.ts'

const effects=()=>({hits:[],healing:new Map(),births:[]})
test('G39 • effective healing shares same-step damage and excludes overheal',()=>{
  for(const hit of [false,true]) {
    const b=track(begin(sceneOf(['healer','healer','swordsman'],['archer'])))
    const [a,w,v,e]=b.units,x=effects()
    v.hp=95*HP
    restore(b,x,a,v,12)
    restore(b,x,w,v,8,true)
    if(hit) x.hits.push({source:e,target:v,raw:22})
    resolve(b,b.units.slice(),x)
    assert.deepEqual(scores(b,'healing').map(s=>s.own),hit?[12,8,0,0]:[3,2,0,0])
    assert.equal(v.hp,(hit?95:100)*HP)
    assert.equal(e.damage,hit?20:0)
  }
})
test('G39 • mitigation respects minimum damage, shields and overkill, excluding Storm',()=>{
  for(const [raw,hp,shield,expected] of [[100,5,0,8],[100,125,20,100],[2,125,20,2],[0,125,20,0]]) {
    const b=track(begin(sceneOf(['shield_guard'],['archer'])))
    const [v,e]=b.units,x=effects()
    v.hp=hp*HP;v.shield=shield*HP
    if(raw) x.hits.push({source:e,target:v,raw})
    else b.step=2000
    resolve(b,b.units.slice(),x)
    assert.equal(scores(b,'taken')[0].own,expected)
  }
})
test('G40 • owner totals include fallen children once without changing individual scores',()=>{
  const b=track(begin(sceneOf(['summoner'],['swordsman'])))
  const [u]=b.units
  u.damage=100
  for(const damage of [80,60]) b.units.push({...unit(b.units.length+1,'left','summoned_swordsman',u,1),damage,hp:0})
  assert.deepEqual(scores(b,'damage').map(s=>[s.own,s.total]),[[100,240],[0,0],[80,80],[60,60]])
})
test('G41 • tracking preserves simulation, ordered events and exact highlight boundaries',()=>{
  const clock=clockRules(1,12,1,2)
  const b=track(begin(scenes.hexSummon,clock)),plain=begin(scenes.hexSummon,clock)
  const log=[]
  while(!plain.result) {
    step(plain);step(b)
    const {report,...state}=b
    assert.deepEqual(state,plain)
    log.push(...plain.events)
  }
  assert.deepEqual(b.report.events.slice(0,-1),log)
  assert.deepEqual(b.report.events.at(-1),{kind:'finish',step:b.step,result:b.result})
  const keys=highlights(b.report)
  assert.equal(keys[0].from,0)
  assert.ok(keys.some(e=>e.kind==='overtime'))
  assert.ok(keys.some(e=>e.kind==='summon'))
  assert.ok(keys.every(e=>['summon','overtime','death','finish'].includes(e.kind)))
  assert.equal(keys.at(-1).from,b.step-120)
})
test('G41 • playback only logs visible steps and never exposes the report to seats',()=>{
  const room=new LocalMatch(2)
  room.advance(0)
  assert.deepEqual(room.playback().report.events,[])
  room.advance(28000)
  const b=room.playback(),n=b.report.events.length
  assert.ok(n>0 && b.report.events.every(e=>e.step<=b.step))
  assert.equal(room.playback().report.events.length,n)
  assert.ok(!('report' in room.view(0)))
})

test('G39 • 10 defense with 5 HP credits 15, and concurrent Storm shares only the capped loss',async t=>{
  const {config}=await import('../src/content/config.ts')
  const before=config.swordsman.defense
  t.after(()=>{config.swordsman.defense=before})
  config.swordsman.defense=10
  for(const storm of [false,true]) {
    const b=track(begin(sceneOf(['swordsman'],['archer']),clockRules(0,60,60,0)))
    const [v,e]=b.units,x=effects()
    v.hp=5*HP
    b.step=storm?1:0
    x.hits.push({source:e,target:v,raw:100})
    resolve(b,b.units.slice(),x)
    assert.equal(v.hp,0)
    assert.equal(scores(b,'taken')[0].own,storm?10+5*90/91:15)
  }
})
