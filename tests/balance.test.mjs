import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults,applySettings,validSettings,unitControls,roles } from '../src/debug/balance.ts'
import { adjust,fitScene } from '../src/debug/editor.ts'
import { largeBattle,scenes } from '../src/debug/scenes.ts'
import { config,field,timing } from '../src/content/config.ts'
import { begin } from '../src/simulation/model.ts'
import { step,run } from '../src/simulation/battle.ts'
import { toField } from '../src/rendering/viewport.ts'
import { gap } from '../src/simulation/movement.ts'
import { OVERTIME,LIMIT,HP,disaster,HZ } from '../src/simulation/rules.ts'
import { openSample } from './packed.mjs'
import en from '../src/i18n/en.json' with {type:'json'}

function set(c,key,value) {
  unitControls(c).find(f=>f.label===key).set(value)
}

test.afterEach(()=>applySettings(defaults))

test('Arena • new dimensions update picking and placement without scaling skills or bodies',()=>{
  const draft=structuredClone(defaults)
  draft.arena.width=30
  const s=largeBattle()
  applySettings(draft)
  assert.deepEqual(config,defaults.units)
  assert.deepEqual(toField({left:-60,top:-90,width:1920,height:870},900,360),{x:15,y:6})
  const smaller=fitScene(s,48)
  assert.deepEqual(smaller.roster.map(u=>u.role),s.roster.map(u=>u.role))
  assert.deepEqual(field,{width:30,height:12,zone:12})
  for(const r of roles) draft.units[r].radius=.9
  applySettings(draft)
  const scene=fitScene(s,48)
  for(const u of scene.roster) {
    const depth=u.side==='left'?u.x:30-u.x
    assert.ok(depth>=.9-1e-9 && depth<=11.1+1e-9 && u.y>=.9 && u.y<=11.1+1e-9)
    for(const other of scene.roster) if(u!==other) assert.ok(gap(u,other)>=-1e-10)
  }
})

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
  assert.equal(run(begin(scenes.duel)).step,850)
})

test('Role cards • derived reach, windup, per-attack charges, independent summon, real HP',()=>{
  const draft=structuredClone(defaults),u=draft.units
  set(u.swordsman,'statHP',175)
  set(u.swordsman,'statRate',2)
  set(u.swordsman,'statReach',1.5)
  set(u.swordsman,'statSize',1.4)
  set(u.shield_guard,'statReach',1)
  set(u.archer,'manaMax',120)
  set(u.healer,'statRange',5)
  set(u.mage,'manaMax',74)
  applySettings(draft)
  assert.equal(config.swordsman.weapon.outer,2.2)
  assert.equal(config.shield_guard.weapon.reach,1.625)
  assert.deepEqual(timing(config.swordsman),{windup:9,active:6,period:30})
  assert.equal(config.summoned_swordsman.health,50)
  assert.equal(config.healer.mana.skill.range,20)
  assert.equal(config.archer.mana.max/config.archer.mana.perAttack,4)
  assert.equal(begin(scenes.duel).units[0].hp,175*HP)
  const mage=begin({seed:7,roster:[{side:'left',role:'mage',x:2,y:2},{side:'right',role:'shield_guard',x:46,y:2}]})
  for(let i=0;i<3.7*HZ;i++) step(mage)
  assert.equal(mage.units[0].mana,74)
  applySettings(defaults)
  assert.deepEqual(config,defaults.units)
})

test('Offline interface • dialog, cards, cancel, validation, apply, replay, reset and switch presets',async()=>{
  const {get,tick}=await openSample('dist/ball-arena.html')
  const edit=(field,n)=>{
    const input=get('edit-'+field)
    input.valueAsNumber=n
    input.oninput()
  }
  get('tune').onclick()
  assert.ok(get('balance').open)
  assert.equal(get('unitTabs').children.length,10)
  edit('arenaWidth',30)
  edit('stormAt',2)
  edit('endAt',1)
  assert.equal(get('applyTune').disabled,true)
  edit('endAt',4)
  assert.equal(get('applyTune').disabled,false)
  for(const [i,r] of roles.entries()) {
    get('unitTabs').children[i+1].onclick()
    assert.equal(get('roleTitle').textContent,en[r])
    assert.ok(get('summary').textContent.length)
  }
  edit('statHP',0)
  assert.ok(get('applyTune').disabled)
  edit('statHP',135)
  get('applyTune').onclick()
  assert.equal(get('balance').open,false)
  assert.match(get('customRules').textContent,/30 × 12/)
  get('scenario').value='duel'
  get('scenario').onchange()
  get('play').onclick()
  tick(2010)
  assert.equal(get('status').textContent,en.near)
  tick(4100)
  assert.equal(get('result').textContent,en.timeout)
  get('tune').onclick()
  get('restoreAll').onclick()
  get('cancelTune').onclick()
  get('tune').onclick()
  assert.equal(get('edit-arenaWidth').value,'30')
  get('restoreAll').onclick()
  get('applyTune').onclick()
  assert.equal(get('customRules').hidden,true)
  assert.equal(get('time').textContent,'0.00s')
  get('leftTeam').children[0].children[0].onclick()
  assert.equal(get('roleTitle').textContent,en.swordsman)
})

test('A small arena can still fit 30 large units on each side without editing the other team',()=>{
  const draft=structuredClone(defaults)
  draft.arena.width=30
  draft.units.mage.radius=.9
  applySettings(draft)
  const s={seed:7,roster:[]}
  for(const side of ['left','right']) {
    const before=structuredClone(s.roster)
    for(let i=0;i<30;i++) assert.ok(adjust(s,side,'mage',1))
    assert.deepEqual(s.roster.slice(0,before.length),before)
    for(let i=30;i<36;i++) assert.ok(adjust(s,side,'mage',1))
    assert.equal(adjust(s,side,'mage',1),false)
  }
  for(const u of s.roster) for(const v of s.roster) if(u!==v) assert.ok(gap(u,v)>=-1e-10)
})
