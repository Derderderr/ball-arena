import test from 'node:test'
import assert from 'node:assert/strict'
const duel={seed:7,roster:[
  {role:'swordsman',side:'left',x:11.5,y:6},{role:'swordsman',side:'right',x:18.5,y:6}
]}
import { Playback } from '../src/debug/playback.ts'
import { begin, unit } from '../src/simulation/model.ts'
import { run, step } from '../src/simulation/battle.ts'
import { swing } from '../src/simulation/melee.ts'

test('Sword baseline • 7, 6 diameters apart at the edge',()=>{
  const hits=[], starts=[], attacks=[]
  const b=run(begin(duel),b=>{
    for(const e of b.events) {
      if(e.kind==='start') starts.push(b.step)
      if(e.kind==='attack') attacks.push(b.step)
      if(e.kind==='hit') hits.push(b.step)
    }
  })
  assert.deepEqual([starts[0],attacks[0],hits[0],hits.length,b.step,b.result],[65,83,87,26,807,'mutual'])
  assert.deepEqual(b.units.map(u=>[u.hp,u.damage]),[[0,100],[0,100]])
  step(b)
  assert.equal(b.step,807)
})
test('B06 • every state and event in irregular playback matches fast simulation',()=>{
  const fast=begin(duel), real=begin(duel), clock=new Playback()
  for(let i=0;i<2000 && !real.result;i++) {
    clock.advance(real,[7,16,88,12][i%4],[.25,1,2,4][i%4],()=>{
      step(fast)
      assert.deepEqual(real,fast,'Step '+real.step)
    })
  }
  assert.equal(real.step,807)
})
test('B01, B09 • live target outside reach, no reset, misses and recovers',()=>{
  const b=begin(duel)
  while(b.step<65) step(b)
  const [u,v]=b.units
  v.x=26
  while(b.step<94) step(b)
  assert.equal(u.phase,'recover')
  assert.ok(b.events.some(e=>e.source===1 && e.kind==='miss'))
  assert.equal(u.damage,0)
})
test('B02 • wide sweep hits all three once, no falloff or decorative damage',()=>{
  const u=unit(1,'left','great_axe_warrior',{x:10,y:5})
  const others=[[11,4],[11.5,5],[11,6],[13,5]].map(([x,y],i)=>unit(i+2,'right','swordsman',{x,y}))
  const effects={hits:[]}
  for(u.age=0;u.age<20;u.age++) swing(u,others,effects)
  assert.deepEqual(effects.hits.map(h=>[h.target.id,h.raw]),[[2,22],[3,22],[4,22]])
})
test('B03, B39 • cancel windup, keep active lock and hit another target',()=>{
  for(const time of [70,83]) {
    const b=begin(duel)
    while(b.step<time) step(b)
    const [u,v]=b.units
    v.hp=0
    b.units.push(unit(3,'right','swordsman',v))
    step(b)
    if(time===70) {
      assert.ok(b.events.some(e=>e.kind==='cancel'))
      assert.equal(u.target,3)
      assert.equal(u.age,1)
    } else {
      assert.equal(u.phase,'active')
      while(b.step<94) step(b)
      assert.deepEqual(u.hits,[3])
    }
  }
})

import { scenes } from '../src/debug/scenes.ts'
test('1v5 • diagonal approaches cannot stall a fraction of one coordinate tick out of range',()=>{
  const b=begin(scenes.solo), started=new Set()
  while(!b.result && b.step<240) {
    step(b)
    for(const e of b.events) if(e.kind==='start') started.add(e.source)
  }
  assert.equal(started.size,6)
})

import { gap } from '../src/simulation/movement.ts'
test('10v10 • opposing bodies separate to within one position tick',()=>{
  run(begin(scenes.crowd),b=>{
    for(const a of b.units) if(a.hp && a.side==='left')
      for(const v of b.units) if(v.hp && v.side==='right')
        assert.ok(gap(a,v)>=-1/60000-1e-10,'Step '+b.step+' pair '+a.id+'/'+v.id)
  })
})
