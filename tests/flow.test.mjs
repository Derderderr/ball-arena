import test from 'node:test'
import assert from 'node:assert/strict'
import { adjust,relocate } from '../src/debug/editor.ts'
import { Playback } from '../src/debug/playback.ts'
import { review, scenes } from '../src/debug/scenes.ts'
import { begin,totals } from '../src/simulation/model.ts'
import { run,step } from '../src/simulation/battle.ts'
import { HP } from '../src/simulation/rules.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { config,timing } from '../src/content/config.ts'

test('Editor • legal drag, reserved center, no overlap, team limits, speed scaling',()=>{
  const s=review(6)
  const first=s.roster[0]
  assert.equal(relocate(s,first,{x:30,y:12}),true)
  assert.deepEqual([first.x,first.y],[18.7,12])
  assert.equal(relocate(s,first,s.roster[1]),false)
  for(let i=0;i<98;i++) assert.equal(adjust(s,'right','assassin',1),true)
  assert.equal(adjust(s,'right','archer',1),false)
  assert.ok(adjust(s,'left','swordsman',-1))
  assert.equal(adjust(s,'left','mage',-1),true)
  assert.deepEqual(timing(config.swordsman,2),{windup:9,active:6,period:30})
})
test('A03 • full state and event stream, 1v1 through 10v10, variable frame intervals',()=>{
  for(const scene of Object.values(scenes)) {
    const a=begin(scene),b=begin(scene),clock=new Playback()
    let i=0
    while(!a.result && i<9000) {
      clock.advance(a,[16,9,34,7,50][i++%5],[1,2,4,.5][i%4],()=>{
        step(b)
        assert.deepEqual(a,b,'Step '+a.step)
      })
    }
    assert.ok(a.result)
  }
})
test('Shared credit excludes shield, overkill and proportional absorption',()=>{
  const b=begin(review(6)), [v,w,u]=b.units
  u.hp=20*HP;u.shield=10*HP
  const hits=[{source:v,target:u,raw:11},{source:w,target:u,raw:31}]
  resolve(b,b.units,{hits,healing:new Map(),births:[]})
  assert.deepEqual([v.damage,w.damage,u.hp],[5,15,0])
})
test('B28 • real numerator includes summons, fixed denominator, capped display only',()=>{
  const b=begin(scenes.duel)
  b.units[0].hp=60*HP
  for(let n=0;n<2;n++) b.units.push({...b.units[0],role:'summoned_swordsman',owner:1,id:3+n,hp:50*HP})
  assert.deepEqual(totals(b,'left'),{hp:160,max:100,fraction:1,shield:0,count:1,summons:2})
  b.units[2].hp=10*HP
  assert.equal(totals(b,'left').hp,120)
  b.units[2].hp=0
  assert.equal(totals(b,'left').hp,110)
})

test('Backline dive • first strike reaches the archer',async()=>{
  const {backline}=await import('../src/debug/scenes.ts')
  const b=begin(backline())
  for(let i=0;i<12;i++) step(b)
  assert.ok(b.events.some(e=>e.kind==='hit' && e.source===1 && e.target===4 && e.value===36))
})
