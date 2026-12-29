import assert from 'node:assert/strict'
import test,{afterEach} from 'node:test'
import { openSample } from './packed.mjs'
import { defaults, applySettings,validSettings } from '../src/debug/balance.ts'
import { settingsFile,lineupFile,readFile } from '../src/debug/files.ts'
import { scenes } from '../src/debug/scenes.ts'
import { cells,columns } from '../src/simulation/hex.ts'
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
  assert.equal(get('leftSize').textContent,'· 20 / 80')
  assert.ok(get('rightTeam').children.every(row=>!row.children[3].disabled))
  get('leftTeam').children[0].children[3].click()
  assert.equal(get('leftSize').textContent,'· 21 / 80')
  get('lineupName').value='Test'
  click('saveLineup')
  click('exportLineup')
  click('clear')
  assert.equal(get('leftSize').textContent,'· 0 / 80')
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
  assert.equal(get('leftSize').textContent,'· 21 / 192')
  click('tune')
  click('restoreAll')
  get('unitTabs').children[3].onclick()
  click('closeIn')
  get('scope').value='characters'
  click('exportConfig')
  assert.equal(readFile(await downloads[1].text(),defaults).units.great_axe_warrior.reach,2)
  click('applyTune')
  assert.equal(get('leftSize').textContent,'· 21 / 80')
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

test('G45 • deployment capacity disables adding only on a full side, failed shrink preserves lineup',async()=>{
  const {get,downloads}=await openSample('dist/ball-arena.html')
  const upload=async(id,data)=>{
    get(id).files=[new Blob([JSON.stringify(data)])]
    await get(id).onchange()
  }
  const setWidth=async width=>{
    get('tune').click()
    const s=structuredClone(defaults)
    s.arena.width=width
    await upload('configFile',settingsFile(s,'settings'))
    get('applyTune').click()
  }
  const lineup=n=>lineupFile({name:'Capacity',width:columns,scene:{seed:7,
    roster:cells.filter(c=>c.col<columns*.4).slice(0,n).map(({x,y})=>({x,y,role:'archer',side:'left'}))}})
  await upload('lineupFile',lineup(80))
  assert.ok(get('leftTeam').children.every(row=>row.children[3].disabled))
  assert.ok(get('rightTeam').children.every(row=>!row.children[3].disabled))
  await setWidth(40)
  assert.equal(get('leftSize').textContent,'· 80 / 320')
  get('leftTeam').children[0].children[3].click()
  get('exportLineup').click()
  await setWidth(20)
  assert.equal(get('configStatus').textContent,en.tooDense)
  assert.equal(get('balance').open,true)
  get('cancelTune').click()
  get('exportLineup').click()
  assert.equal(get('leftSize').textContent,'· 81 / 320')
  assert.equal(await downloads[0].text(),await downloads[1].text())
})

test('A4 • whole attack and defense nudges preserve decimal settings from older builds',async()=>{
  const {get}=await openSample('dist/ball-arena.html')
  get('tune').click()
  get('unitTabs').children[1].click()
  assert.equal(get('edit-statDefense').step,'1')
  assert.equal(get('edit-statAttack').step,'1')
  const s=structuredClone(defaults)
  s.units.swordsman.defense=2.25
  s.units.swordsman.attack=9.75
  const file=settingsFile(s,'characters')
  const input=get('configFile')
  input.files=[new Blob([JSON.stringify(file)])]
  await input.onchange()
  assert.equal(get('edit-statDefense').value,'2.25')
  assert.equal(get('edit-statAttack').value,'9.75')
  assert.equal(get('applyTune').disabled,false)
})

test('A4 • sandbox accepts expanded stats, a sixth living summon and zero summon cap',()=>{
  const draft=structuredClone(defaults)
  const summoner=draft.units.summoner
  Object.assign(summoner,{health:50000,defense:1500,attack:2000,range:50})
  Object.assign(summoner.mana,{max:20000,initial:20000,perSecond:1200000})
  for(const limit of [6,0]) {
    summoner.mana.skill.limit=limit
    const s=readFile(JSON.stringify(settingsFile(draft,'settings')),defaults)
    applySettings(s)
    const b=begin({seed:7,roster:[101,118].map((id,i)=>({
      x:cells[id].x,y:cells[id].y,role:'summoner',side:i?'right':'left'
    }))})
    for(let i=0;i<110;i++) step(b)
    assert.equal(b.units.filter(u=>u.owner===1 && u.hp).length,limit)
    assert.equal(new Set(b.hex.cell.slice(1)).size,b.units.length)
  }
})

test('A4 • short actions advance contact but not the uninterrupted attack cycle',()=>{
  for(const [role,interval] of [['swordsman',60],['great_axe_warrior',120],['archer',48]]) {
    const settings=structuredClone(defaults)
    settings.quickActions=true
    settings.units[role].health=10000
    applySettings(settings)
    const b=begin({seed:7,roster:[104,105].map((id,i)=>({
      x:cells[id].x,y:cells[id].y,side:i?'right':'left',role
    }))})
    const attacks=[],hits=[]
    while(b.step<260) {
      step(b)
      for(const e of b.events) if(e.source===1) {
        if(e.kind==='attack') attacks.push(e.step)
        if(e.kind==='hit') hits.push(e.step)
      }
    }
    assert.deepEqual(attacks.slice(0,3),[7,7+interval,7+2*interval])
    if(role==='archer') assert.equal(attacks[3],7+3*interval+6)
    else assert.equal(hits[0],8)
  }
})
test('A4 • rate and movement cannot exceed one action or tile per step, speed zero holds position',()=>{
  const s=structuredClone(defaults),c=s.units.swordsman
  s.quickActions=true
  Object.assign(c,{speed:90,rate:60,health:10000})
  applySettings(s)
  const b=begin(scenes.duel)
  step(b)
  assert.equal(b.hex.travel[1].duration,1)
  let attacks=0
  while(b.step<80) {
    step(b)
    if(b.events.some(e=>e.kind==='attack' && e.source===1)) attacks++
    else assert.equal(attacks,0)
  }
  assert.ok(attacks>=60)
  c.speed=90.01
  assert.ok(!validSettings(s))
  c.speed=0
  c.rate=60.01
  assert.ok(!validSettings(s))
  c.rate=1
  applySettings(s)
  const still=begin(scenes.duel)
  for(let i=0;i<60;i++) step(still)
  assert.equal(still.hex.travel[1],undefined)
  assert.deepEqual(still.hex.cell,begin(scenes.duel).hex.cell)
})

test('A4 • quick actions preview and scope, legacy characters restore original timing',async()=>{
  const {get,downloads}=await openSample('dist/ball-arena.html')
  get('tune').click()
  get('unitTabs').children[1].click()
  const quick=get('quickActions'),facts=()=>get('facts').children.map(e=>e.textContent)
  assert.equal(quick.checked,false)
  assert.match(facts()[0],/0\.30s/)
  const rate=get('edit-statRate')
  rate.valueAsNumber=2;rate.oninput()
  assert.deepEqual(Array.from(facts()),['Windup  0.15s','Active  0.10s','Cooldown  0.250s','Attack cycle  0.500s'])
  quick.checked=true;quick.onchange()
  assert.match(facts()[0],/0\.10s/)
  get('restoreAll').click()
  assert.equal(quick.checked,false)
  quick.checked=true;quick.onchange()
  for(const kind of ['characters','arena','settings']) {
    get('scope').value=kind
    get('exportConfig').click()
    const text=await downloads.at(-1).text()
    const data=JSON.parse(text)
    assert.equal(data.version,5)
    assert.equal(readFile(text,defaults).quickActions,kind!=='arena')
    if(kind==='arena') continue
    delete data.quickActions
    assert.throws(()=>readFile(JSON.stringify(data),defaults))
    data.version=4
    assert.equal(readFile(JSON.stringify(data),{...defaults,quickActions:true}).quickActions,false)
  }
})
