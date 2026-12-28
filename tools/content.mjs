import { readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import en from '../src/i18n/en.json' with { type: 'json' }
import { catalog } from '../src/content/catalog.ts'
import { describe } from '../src/content/describe.ts'

export function validate(entries) {
  const names = new Map()
  for (const [file,c] of entries) {
    const sources = names.get(c.id) ?? []
    sources.push(file)
    names.set(c.id, sources)
  }
  const conflicts = [...names.entries()].filter(([,v])=>v.length>1)
  assert.ok(!conflicts.length,JSON.stringify(conflicts))
  for (const [file,c] of entries) {
    assert.match(c.id,/^[a-z]+(_[a-z]+)*$/)
    assert.equal(file,c.id+'.ts')
    assert.ok(en[c.id]?.trim(), c.id)
    for (const key of ['health','attack','defense','rate','range','speed','radius']) {
      assert.ok(Number.isFinite(c[key]) && (key==='defense' ? c[key]>=0 : c[key]>0),file+' '+key)
    }
    if (c.mana) {
      const {skill,max,initial,perSecond,perAttack} = c.mana
      assert.ok(Number.isInteger(max) && max>0)
      assert.ok([initial,perSecond,perAttack].every(n=>Number.isInteger(n) && n>=0) && initial<=max)
      if (skill.kind==='summon') assert.ok(names.has(skill.character), 'Missing summon '+skill.character)
    }
    if (c.mana || c.critical) {
      const label = describe(c)
      assert.ok(label && !/undefined|NaN|[{}]/.test(label), file+' '+label)
    }
  }
}
const entries = []
for (const file of readdirSync('src/content/characters').filter(n=>n.endsWith('.ts'))) {
  const name = file.slice(0,-3)
  const mod = await import('../src/content/characters/'+file)
  assert.ok(mod[name],file)
  entries.push([file,mod[name]])
}
validate(entries)
assert.deepEqual(Object.keys(catalog).sort(), entries.map(([file])=>file.slice(0,-3)).sort())
for (const [,c] of entries) assert.equal(catalog[c.id],c)

import { config, timing, version } from '../src/content/config.ts'
assert.ok(version.gameVersion && Number.isInteger(version.simulationVersion) && Number.isInteger(version.contentVersion))
const uses={}
export function validateCharacter(c) {
  const {weapon:w} = c
  const {windup,active,period} = timing(c)
  assert.ok(Number.isInteger(c.windup) && Number.isInteger(c.active) && c.windup>0 && c.active>0)
  assert.ok(windup+active<period)
  const fields={
    sweep:['arc','inner','outer','thickness'],push:['width','thickness','reach'],shot:['speed','radius']
  }
  for(const key of fields[w.kind]) assert.ok(Number.isFinite(w[key]) && w[key]>0,c.id+' '+key)
  if(w.kind==='shot' && w.blast!==undefined) assert.ok(Number.isInteger(w.blast) && w.blast>=0)
  if(c.critical) {
    assert.ok(c.dash>0 && c.critical.chance>=0 && c.critical.chance<=1 && c.critical.multiplier>0)
    assert.equal(typeof c.critical.firstGuaranteed,'boolean')
  }
  const s=c.mana?.skill
  if(s) {
    for(const k of {evergreen:['amount','range','ticks'],power_arrow:['multiplier','currentHpRatio'],meteor:['delay','damage'],summon:['limit']}[s.kind])
      assert.ok(Number.isFinite(s[k]) && s[k]>0,c.id+' '+k)
    if(s.kind==='meteor') assert.ok(Number.isInteger(s.radius) && s.radius>=0)
    if(s.kind==='summon') assert.ok(config[s.character]?.summonOnly)
    if(s.kind==='evergreen') assert.ok(w.kind==='shot' && Number.isInteger(s.ticks) && c.healingAttack)
    if(s.kind==='power_arrow') assert.ok(w.kind==='shot' && !w.blast && s.currentHpRatio<=1)
  }
}
for(const [id,c] of Object.entries(config)) {
  assert.equal(c.id,id)
  validateCharacter(c)
  for(const key of [c.weapon.kind,c.mana?.skill.kind,c.critical&&'critical',c.dash&&'dash',c.weapon.blast&&'blast']) {
    if(key) (uses[key]??=[]).push(id)
  }
}
if(process.argv.includes('--refs')) console.log(uses)
