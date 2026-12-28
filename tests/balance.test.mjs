import {scenes} from '../src/debug/scenes.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults,applySettings,validSettings,unitControls,roles } from '../src/debug/balance.ts'
import { adjust,fitScene } from '../src/debug/editor.ts'
import { config,field,timing } from '../src/content/config.ts'
import { begin } from '../src/simulation/model.ts'
import { step,run } from '../src/simulation/battle.ts'
import { OVERTIME,LIMIT,HP,disaster,HZ } from '../src/simulation/rules.ts'
test('Custom timing • transition, exact storm growth, result, invalid draft, restore',()=>{
  const draft=structuredClone(defaults)
  Object.assign(draft.arena,{stormAt:1,endAt:2,stormBase:5,stormGrowth:2})
  applySettings(draft)
  assert.equal(OVERTIME,60)
  assert.equal(LIMIT,120)
  let amount=0
  for(let i=1;i<=120;i++) amount+=disaster(i,100)
  assert.equal(amount/HP,6)
  const b=run(begin(scenes.duel))
  assert.deepEqual([b.step,b.result],[120,'timeout'])
  draft.arena.endAt=1
  assert.ok(!validSettings(draft))
  assert.throws(()=>applySettings(draft))
  assert.equal(LIMIT,120)
  applySettings(defaults)
  assert.deepEqual([OVERTIME,LIMIT],[1800,3600])
  assert.ok(run(begin(scenes.duel)).step>120)
})
