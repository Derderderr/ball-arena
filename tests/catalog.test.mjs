import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../tools/content.mjs'
import { catalog, starters } from '../src/content/catalog.ts'

test('A02 • invalid registration, duplicate sources, required fields and references', () => {
  const s = catalog.swordsman
  assert.throws(()=>validate([['swordsman.ts',s],['other.ts',s]]),/swordsman.ts.*other.ts/)
  assert.throws(()=>validate([['other.ts',s]]))
  assert.throws(()=>validate([['swordsman.ts',{...s,attack:undefined}]]))
  assert.throws(()=>validate([['summoner.ts',catalog.summoner]]),/Missing summon/)
})
test('B27 • summon template, roster separation, exact mana rates', () => {
  const {summoned_swordsman:s,archer:a,summoner:c} = catalog
  assert.equal(starters.length,8)
  assert.equal(starters.includes(s.id),false)
  assert.deepEqual([s.health,s.radius*2,s.attack,s.defense,s.rate,s.speed,s.range],[50,.5,5,1,1,2.5,.3])
  assert.deepEqual([a.mana.max,a.mana.perSecond,a.mana.perAttack],[90,0,30])
  assert.deepEqual([c.mana.max,c.mana.perSecond,c.mana.perAttack],[120,20,0])
})

import { validateCharacter } from '../tools/content.mjs'
import { config } from '../src/content/config.ts'
import { t } from '../src/i18n/text.ts'
test('A02 • resolved weapon parameters, skill references and translation placeholders',()=>{
  const a=structuredClone(config.archer)
  delete a.weapon.speed
  assert.throws(()=>validateCharacter(a),/speed/)
  const s=structuredClone(config.summoner)
  s.mana.skill.character='mage'
  assert.throws(()=>validateCharacter(s))
  assert.throws(()=>t('power_arrow',{count:3,damage:14}),/percent/)
})
