import test from 'node:test'
import assert from 'node:assert/strict'
import { HP, damage, settle, outcome, disaster } from '../src/simulation/rules.ts'

const hit = (hp, shield, amount, heal = 0) => {
  const result = settle(hp * HP, 100 * HP, shield * HP, amount * HP, heal * HP)
  return [result.hp, result.shield, result.credited].map(n => n / HP)
}

test('B11 • defense applies independently', () => {
  assert.deepEqual([30,10,5,0].map(raw => damage(raw,8)/HP), [22,2,1,0])
})
test('B12, B14 • shield absorbs after defense, healing cannot restore shield', () => {
  assert.deepEqual(hit(80,20,15), [80,5,0])
  assert.deepEqual(hit(80,5,0,10), [90,5,0])
  assert.deepEqual(hit(90,5,12), [83,0,7])
  assert.deepEqual(hit(100,50,damage(100,5)/HP), [55,0,45])
  assert.deepEqual(hit(100,50,10*damage(10,5)/HP), [100,0,0])
})
test('B32 • no early heal cap, no early death, no revival', () => {
  assert.deepEqual(hit(95,0,20,20), [95,0,20])
  assert.deepEqual(hit(10,0,15,12), [7,0,15])
  assert.deepEqual(hit(10,0,50,12), [0,0,22])
  assert.deepEqual(hit(0,0,0,12), [0,0,0])
})
test('B29–30, B33 • exact overtime integral for existing and late-born units', () => {
  assert.equal(disaster(1800,100),0)
  const sum = (start,end,max) => {
    let total=0
    for(let s=start+1;s<=end;s++) total+=disaster(s,max)
    return total/HP
  }
  assert.equal(sum(1800,2400,100),40)
  assert.equal(sum(1800,3000,100),120)
  assert.equal(50-sum(2400,2700,50),32.5)
  assert.deepEqual(hit(100,10,sum(1800,2400,100)),[70,0,30])
})
test('G06–08 • survival takes priority on steps 1800 and 3600', () => {
  for (const s of [1800,3600]) {
    assert.equal(outcome(s,true,false),'leftWin')
    assert.equal(outcome(s,false,true),'rightWin')
    assert.equal(outcome(s,false,false),'mutual')
  }
  assert.equal(outcome(1800,true,true),null)
  assert.equal(outcome(3599,true,true),null)
  assert.equal(outcome(3600,true,true),'timeout')
})
