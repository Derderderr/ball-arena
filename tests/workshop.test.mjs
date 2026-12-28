import assert from 'node:assert/strict'
import test,{afterEach} from 'node:test'
import { openSample } from './packed.mjs'
import { defaults, applySettings,validSettings } from '../src/debug/balance.ts'
import { settingsFile,lineupFile,readFile } from '../src/debug/files.ts'
import { scenes } from '../src/debug/scenes.ts'
import { cells } from '../src/simulation/hex.ts'
import { config,timing } from '../src/content/config.ts'
import { begin,totals } from '../src/simulation/model.ts'
import { step,run } from '../src/simulation/battle.ts'
import en from '../src/i18n/en.json' with {type:'json'}

afterEach(()=>applySettings(defaults))

test('Shared JSON reader • scoped draft round trips, invalid data never installed',()=>{
  const s=structuredClone(defaults)
  s.arena.width=40
  s.units.archer.rate=49.99
  s.units.healer.range=3
  s.units.healer.mana.skill.range=12
  for(const kind of ['arena','characters','settings']) {
    const text=JSON.stringify(settingsFile(s,kind))
    const decoded=readFile(text,defaults)
    assert.equal(decoded.arena.width,kind==='characters'?20:40)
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
  assert.equal(defaults.arena.width,20)
})
test('Lineup JSON • seed, order and original positions, reject oversize or illegal starter',()=>{
  const data={name:'Test',width:20,scene:structuredClone(scenes.hexCrowd)}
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
    const b=begin({seed:7,roster:[104,105].map((id,i)=>({role:'swordsman',side:i?'right':'left',x:cells[id].x,y:cells[id].y}))})
    let attacks=0
    for(let i=0;i<240;i++) {
      step(b)
      attacks+=b.events.filter(e=>e.kind==='attack'&&e.source===1).length
      if(rate===50 && i===59) assert.equal(attacks,50)
    }
    assert.equal(attacks,4*rate)
  }
})
test('Empty field • finite HUD and normal outcomes on first step',()=>{
  for(const [side,expected] of [['left','leftWin'],['right','rightWin'],['','mutual']]) {
    const b=begin({seed:7,roster:scenes.duel.roster.filter(u=>u.side===side)})
    assert.equal(totals(b,side==='left'?'right':'left').fraction,0)
    step(b)
    assert.equal(b.result,expected)
  }
})
test('Packed HTML • preset switching, JSON, grid resize, clear and subtle effects',async()=>{
  const {get,downloads}=await openSample('dist/ball-arena.html')
  const click=id=>get(id).onclick()
  const choose=id=>{get('scenario').value=id;get('scenario').onchange()}
  async function upload(id,blob) {
    get(id).files=[blob]
    await get(id).onchange()
  }
  choose('hexCrowd')
  assert.equal(get('leftSize').textContent,'· 20 / 20')
  assert.ok(get('rightTeam').children.every(row=>row.children[3].disabled))
  get('lineupName').value='Test'
  click('saveLineup')
  click('exportLineup')
  click('clear')
  assert.equal(get('leftSize').textContent,'· 0 / 20')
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
  assert.equal(get('balance').open,false)
  click('tune')
  click('restoreAll')
  get('unitTabs').children[3].onclick()
  click('closeIn')
  get('scope').value='characters'
  click('exportConfig')
  assert.equal(readFile(await downloads[1].text(),defaults).units.great_axe_warrior.reach,2)
  click('applyTune')
  assert.equal(get('leftSize').textContent,'· 20 / 20')
})

test('Mage area includes the center on the card and keeps distance-based v4 settings',async()=>{
  const {get}=await openSample('dist/ball-arena.html')
  get('tune').onclick()
  get('unitTabs').children[Object.keys(defaults.units).indexOf('mage')+1].onclick()
  assert.equal(get('edit-shotBlast').value,'1')
  const field=get('edit-spellRadius')
  assert.equal(field.value,'2')
  for(const [area,tiles] of [[1,1],[2,7],[3,19]]) {
    field.valueAsNumber=area
    field.oninput()
    assert.ok(get('summary').textContent.includes('Area '+area+' · '+(tiles===1?'center tile only':'up to '+tiles+' tiles')))
    assert.equal(get('applyTune').disabled,false)
  }
  const mage=settingsFile(defaults,'characters').characters.mage
  assert.deepEqual([mage.shotBlast,mage.spellRadius],[0,1])
})
