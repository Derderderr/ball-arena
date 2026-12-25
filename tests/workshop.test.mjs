import assert from 'node:assert/strict'
import test,{afterEach} from 'node:test'
import { openSample } from './packed.mjs'
import { defaults, applySettings,validSettings } from '../src/debug/balance.ts'
import { settingsFile,lineupFile,readFile } from '../src/debug/files.ts'
import { legion,scenes,mirror } from '../src/debug/scenes.ts'
import { fitScene } from '../src/debug/editor.ts'
import { config,timing } from '../src/content/config.ts'
import { begin,totals } from '../src/simulation/model.ts'
import { step,run } from '../src/simulation/battle.ts'
import { inReach } from '../src/simulation/movement.ts'
import { swing } from '../src/simulation/melee.ts'
import en from '../src/i18n/en.json' with {type:'json'}

afterEach(()=>applySettings(defaults))

test('Shared JSON reader • scoped draft round trips, invalid data never installed',()=>{
  const s=structuredClone(defaults)
  s.arena.width=60
  s.units.archer.rate=49.99
  s.units.healer.range=3.37
  s.units.healer.mana.skill.range=13.48
  for(const kind of ['arena','characters','settings']) {
    const text=JSON.stringify(settingsFile(s,kind))
    const decoded=readFile(text,defaults)
    assert.equal(decoded.arena.width,kind==='characters'?48:60)
    assert.equal(decoded.units.archer.rate,kind==='arena'?1.25:49.99)
    assert.equal(JSON.stringify(settingsFile(decoded,kind)),text)
    assert.throws(()=>readFile(text))
  }
  const data=settingsFile(s,'settings')
  data.characters.archer.statRate=50.001
  assert.throws(()=>readFile(JSON.stringify(data),defaults))
  data.characters.archer.statRate=1
  assert.throws(()=>readFile(JSON.stringify({...data,version:99}),defaults))
  assert.throws(()=>readFile(JSON.stringify({...data,extra:1}),defaults))
  assert.equal(defaults.arena.width,48)
})
test('Lineup JSON • seed, order and original positions, reject oversize or illegal starter',()=>{
  const data={name:'Test',width:48,scene:legion()}
  const encode=()=>JSON.stringify(lineupFile(data))
  assert.deepEqual(readFile(encode()),data)
  data.scene.roster[0].side='right'
  data.scene.roster[0].x=40
  assert.throws(()=>readFile(encode()))
  data.scene=structuredClone(scenes.duel)
  data.scene.roster[0].role='summoned_swordsman'
  assert.throws(()=>readFile(encode()))
})
test('Uninterrupted attacks • 50 per second and fractional cadence, slowest cycle 100 seconds',()=>{
  for(const rate of [50,30,7.25,.01]) {
    const s=structuredClone(defaults)
    Object.assign(s.units.swordsman,{rate,health:10000})
    applySettings(s)
    if(rate===.01) {
      assert.equal(timing(config.swordsman).period,6000)
      continue
    }
    const b=begin(scenes.duel)
    b.units[1].x=b.units[0].x+1.5
    let attacks=0
    for(let i=0;i<240;i++) {
      step(b)
      attacks+=b.events.filter(e=>e.kind==='attack'&&e.source===1).length
      if(rate===50 && i===59) assert.equal(attacks,50)
    }
    assert.equal(attacks,4*rate)
  }
})
test('Close in • later engagement and a real second blade contact',()=>{
  const s=structuredClone(defaults)
  const axe=s.units.great_axe_warrior
  function hits(expected) {
    applySettings(s)
    const live=begin({seed:1,roster:[
      {side:'left',role:axe.id,x:10,y:6},
      {side:'right',role:'swordsman',x:11.5,y:6},
      {side:'right',role:'swordsman',x:12.5,y:6}
    ]}).units
    const [u,v]=live
    assert.equal(inReach(u,{...v,x:11.8}),expected)
    const effects={hits:[]}
    for(;u.age<config[axe.id].active;u.age++) swing(u,live,effects)
    return effects.hits.map(h=>h.target.id)
  }
  assert.deepEqual(hits(true),[2])
  Object.assign(axe,{range:.5,reach:1.5})
  assert.deepEqual(hits(false),[2,3])
  axe.range=2
  assert.ok(!validSettings(s))
})
test('Empty field • finite HUD and normal outcomes on first step',()=>{
  for(const [side,expected] of [['left','leftWin'],['right','rightWin'],['','mutual']]) {
    const b=begin({seed:7,roster:scenes.duel.roster.filter(u=>u.side===side)})
    assert.equal(totals(b,side==='left'?'right':'left').fraction,0)
    step(b)
    assert.equal(b.result,expected)
  }
})
test('Legion • 100v100 preset and mirror finish together',()=>{
  const scene=fitScene(legion(),48)
  const a=run(begin(scene)),b=run(begin(mirror(scene)))
  assert.deepEqual([a.result,b.result,a.step,b.step],['rightWin','leftWin',2220,2220])
})
test('Packed HTML • preset switching, JSON, size rollback, clear and subtle effects',async()=>{
  const {get,downloads}=await openSample('dist/ball-arena.html')
  const click=id=>get(id).onclick()
  const choose=id=>{get('scenario').value=id;get('scenario').onchange()}
  async function upload(id,blob) {
    get(id).files=[blob]
    await get(id).onchange()
  }
  choose('legion')
  assert.equal(get('leftSize').textContent,'· 100 / 100')
  assert.ok(get('rightTeam').children.every(row=>row.children[3].disabled))
  get('lineupName').value='Test'
  click('saveLineup')
  click('exportLineup')
  click('clear')
  assert.equal(get('leftSize').textContent,'· 0 / 100')
  get('softEffects').checked=true
  get('softEffects').onchange()
  click('step')
  assert.equal(get('result').textContent,en.mutual)
  click('reset')
  choose('preset1')
  click('clear')
  await upload('lineupFile',downloads[0])
  assert.equal(get('scenario').value,'preset2')
  click('tune')
  const s=structuredClone(defaults)
  s.arena.width=30
  for(const u of Object.values(s.units)) u.radius=.9
  await upload('configFile',new Blob([JSON.stringify(settingsFile(s,'settings'))]))
  click('applyTune')
  assert.equal(get('configStatus').textContent,en.tooDense)
  assert.ok(get('balance').open)
  click('restoreAll')
  get('unitTabs').children[3].onclick()
  click('closeIn')
  get('scope').value='characters'
  click('exportConfig')
  assert.equal(readFile(await downloads[1].text(),defaults).units.great_axe_warrior.reach,1.5)
  click('applyTune')
  assert.equal(get('leftSize').textContent,'· 100 / 100')
})
