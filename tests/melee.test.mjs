import test from 'node:test'
import assert from 'node:assert/strict'
import { begin } from '../src/simulation/model.ts'
import { step } from '../src/simulation/battle.ts'
import { blade } from '../src/simulation/melee.ts'
import { config } from '../src/content/config.ts'
import { cells,hexSwing } from '../src/simulation/hex.ts'
import { applySettings,defaults } from '../src/debug/balance.ts'

function pack(ids,role='great_axe_warrior') {
  return begin({seed:7,roster:ids.map((id,i)=>({side:i?'right':'left',role:i?'swordsman':role,x:cells[id].x,y:cells[id].y}))})
}
test('Axe sector hits three adjacent opponents once, not the rear or the second ring',()=>{
  const b=pack([104,105,85,125,103,106])
  const u=b.units[0],out={hits:[]}
  for(u.age=0;u.age<20;u.age++)hexSwing(b.hex,u,b.units,out)
  assert.deepEqual(out.hits.map(h=>[h.target.id,h.raw]),[[2,22],[3,22],[4,22]])
})
test('Close in: engage at one, strike two tiles, no backward damage',()=>{
  const s=structuredClone(defaults)
  s.units.great_axe_warrior.reach=2
  try {
    applySettings(s)
    const b=pack([104,107])
    step(b)
    assert.ok(b.hex.travel[1])
    const a=pack([104,105,106,103]),u=a.units[0],out={hits:[]}
    u.age=10
    hexSwing(a.hex,u,a.units,out)
    assert.deepEqual(out.hits.map(h=>h.target.id),[2,3])
  } finally {applySettings(defaults)}
})
test('Shield faces forward, cannot push or hit adjacent flank',()=>{
  const b=pack([104,105,85,125],'shield_guard'),u=b.units[0],out={hits:[]}
  const before=structuredClone(b.hex)
  for(u.age=0;u.age<12;u.age++)hexSwing(b.hex,u,b.units,out)
  assert.deepEqual(out.hits.map(h=>h.target.id),[2])
  assert.deepEqual(b.hex,before)
})
test('Lost target cancels windup before charge and crit are consumed',()=>{
  for(const role of ['archer','assassin']) {
    const b=pack([104,105],role)
    step(b)
    b.units[1].hp=0
    step(b)
    assert.ok(b.events.some(e=>e.kind==='cancel'&&e.source===1))
    assert.equal(b.units[0].mana,0)
    assert.equal(b.units[0].random,0)
  }
})

test('A4 • shield peaks on the hit frame and retracts as all basic attack phases scale',()=>{
  try {
    for(const [rate,windup,active,cycles] of [[.8,22,12,[75,75]],[1.6,11,6,[37,38]]]) {
      const draft=structuredClone(defaults)
      draft.units.shield_guard.rate=rate
      applySettings(draft)
      const c=config.shield_guard
      assert.deepEqual([c.windup,c.active],[windup,active])
      const b=pack([104,105],'shield_guard'),u=b.units[0],starts=[],hits=[],reach=[]
      while(b.step<=cycles[0]+cycles[1]+1) {
        step(b)
        for(const e of b.events) if(e.source===1) {
          if(e.kind==='start') starts.push(e.step)
          if(e.kind==='hit') hits.push(e.step)
        }
        if(b.step<=cycles[0]) {
          const progress=u.phase==='active'?u.age/active:u.lastStrike===b.step?1:0
          reach.push(blade(u,progress).a.x-u.x)
        }
      }
      assert.deepEqual(starts,[1,1+cycles[0],1+cycles[0]+cycles[1]])
      const peak=hits[0]-1
      assert.deepEqual(hits,[windup+active/2+1,windup+active/2+1+cycles[0]])
      assert.equal(reach[peak],c.weapon.reach)
      for(let i=windup;i<=windup+active;i++)
        assert.ok(i<=peak?reach[i]>reach[i-1]:reach[i]<reach[i-1])
      assert.equal(reach[windup+active],c.radius)
    }
  } finally {applySettings(defaults)}
})
