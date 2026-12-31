import test from 'node:test'
import assert from 'node:assert/strict'
import { schedule } from '../src/match/schedule.ts'
import { LocalMatch } from '../src/match/room.ts'
import { beginMatchBattle } from '../src/match/battle.ts'
import { capture, decode, Incompatible } from '../src/replay/record.ts'
import { openReplay } from '../src/replay/player.ts'
import { Library } from '../src/replay/library.ts'
import { track, scores } from '../src/simulation/report.ts'
import { begin } from '../src/simulation/model.ts'
import { run, step } from '../src/simulation/battle.ts'
import { defaults, applySettings } from '../src/debug/balance.ts'
import { sceneOf } from '../src/debug/scenes.ts'
import { columns,makeCells } from '../src/simulation/hex.ts'
import { openSample } from './packed.mjs'

test.afterEach(()=>applySettings(defaults))

test('B2.3 • replay uses the original grid and rejects mismatched schedules',()=>{
  const scene=schedule(7,2)[0].scene
  const file=capture(scene,{step:490,result:'mutual'},'legacy',1,{ticket:null,net:0,balance:1000})
  assert.equal(file.version.scheduleVersion,2)
  const modern=first()
  for(const f of [modern,file,modern]) {
    const player=openReplay(f)
    assert.equal(columns,f===file?20:18)
    assert.equal(player.seek(f.finish.step).result,f.finish.result)
    player.close()
    assert.equal(columns,18)
  }
  file.version.scheduleVersion=3
  assert.throws(()=>decode(JSON.stringify(file)),/Invalid replay/)
})

const path='dist/ball-arena.html'
const storage=()=>{
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
}
function first() {
  const m=new LocalMatch(2)
  m.advance(2e6)
  const {scene,receipt}=m.completed(0)[0]
  return capture(scene,receipt,'match',1,receipt)
}
test('G29 • only settled scenes, no future seed, no further credit across playback',()=>{
  const m=new LocalMatch(7)
  m.advance(23001)
  assert.equal(m.completed(0).length,0)
  m.advance(2e6)
  const previous=m.view(0)
  const files=m.completed(0).map(({scene,receipt:h})=>capture(scene,h,'one',h.round,h))
  assert.equal(files.length,8)
  for(const f of files) {
    const text=JSON.stringify(f)
    assert.equal(text.match(/"seed":/g).length,1)
    assert.ok(!text.includes('players'))
    const r=openReplay(JSON.parse(text))
    assert.equal(r.seek(f.finish.step).result,f.finish.result)
    r.close()
  }
  assert.deepEqual(m.view(0),previous)
})
test('G30 • repeated forward and backward seeks restore stats, health, summons and events',()=>{
  const file=first(),r=openReplay(file)
  for(const at of [601,77,0,file.finish.step,301,300,1000,60,1300]) {
    const live=track(beginMatchBattle(decode(JSON.stringify(file)).scene))
    while(live.step<at && !live.result) step(live)
    const copy=r.seek(at)
    assert.deepEqual(copy.units,live.units)
    assert.deepEqual(copy.hex.cell,live.hex.cell)
    for(const metric of ['damage','healing','taken']) {
      assert.deepEqual(scores(copy,metric).map(s=>s.total),scores(live,metric).map(s=>s.total))
    }
    assert.deepEqual(r.recent(),live.report.events.filter(e=>e.kind!=='finish' && e.step>live.step-24))
  }
  r.close()
})
test('Custom sandbox round-trips its own clock, map and balance then restores defaults',()=>{
  const custom=structuredClone(defaults)
  custom.arena.width=30
  custom.arena.endAt=12;custom.arena.stormAt=4
  custom.units.healer.attack=25
  applySettings(custom)
  const scene=sceneOf(['healer'],['swordsman'])
  const b=run(begin(scene))
  const file=capture(scene,b,'lab',0,undefined,custom)
  applySettings(defaults)
  const player=openReplay(file)
  assert.equal(columns,30)
  assert.deepEqual(player.seek(b.step).units,b.units)
  player.close()
  assert.equal(columns,20)
})
test('Incompatible, malformed and divergent files never overwrite the original result',()=>{
  const file=first()
  const incompatible=structuredClone(file)
  incompatible.version.simulationVersion++
  assert.throws(()=>openReplay(incompatible),Incompatible)
  assert.throws(()=>decode('{}'))
  const bad=structuredClone(file)
  bad.lineup.scene.roster[0].col=-1
  assert.throws(()=>openReplay(bad))
  file.finish.step--
  const before=structuredClone(file)
  assert.throws(()=>openReplay(file),/divergence/)
  assert.deepEqual(file,before)
})
test('Library • retention, favorite priority, deduplication and disabled storage',t=>{
  const store=storage()
  globalThis.localStorage=store
  t.after(()=>{delete globalThis.localStorage})
  const lib=new Library(),file=first()
  assert.ok(lib.add([file]))
  assert.ok(!lib.add([file]))
  lib.toggle(file)
  lib.add(Array.from({length:420},(_,i)=>({...file,group:'g'+i})))
  const copy=new Library()
  assert.ok(copy.items.length<421 && copy.items.length>8)
  assert.ok(copy.items.find(i=>i.file.group==='match').star)
  const old=JSON.parse(store.getItem('ball-arena.replays.v1'))
  for(const i of old) i.saved-=8*86400000
  store.setItem('ball-arena.replays.v1',JSON.stringify(old))
  assert.equal(new Library().items.length,0)
  delete globalThis.localStorage
  const mem=new Library()
  assert.ok(mem.add([file]) && mem.temporary)
})
test('Packed • archive eight rounds after a long frame, play from recap and library, import/export',async()=>{
  const store=storage()
  const {get,tick,downloads}=await openSample(path,undefined,'match',2,store)
  get('beginMatch').click();get('pickLeft').click();get('quickAmounts').children[1].click()
  tick(2e6)
  const recap=get('history').children[0]
  const review=recap.children[1].children.at(-1).children[0]
  review.click()
  assert.equal(get('replayBar').hidden,false)
  get('playReplay').click()
  get('stepReplay').click()
  assert.equal(get('replaySeek').value,'1')
  get('replayPick').click()
  assert.match(get('replayFloatBody').textContent,/Stake 500/)
  get('replayEvents').click()
  get('replayFloatBody').children[0].click()
  assert.equal(get('playReplay').textContent,'Pause')
  get('replayStats').click()
  assert.equal(get('damageWindow').hidden,false)
  get('replaySeek').value='0'
  get('replaySeek').onchange()
  for(const row of get('damageList').children) assert.equal(row.children[2].children[1].textContent,'0')
  get('exitReplay').click()
  assert.equal(get('finalScreen').hidden,false)
  assert.equal(get('history').children[0],recap)
  get('backHome').click();get('openReplays').click()
  assert.equal(get('replayGroups').children.length,1)
  assert.equal(get('replayGroups').children[0].children.length,9)
  get('favoriteReplay').click();get('exportReplay').click()
  const file=downloads.at(-1)
  assert.equal(JSON.parse(await file.text()).round,8)
  const other=await openSample(path,undefined,'match',3,storage())
  other.get('openReplays').click()
  const input=other.get('replayFile')
  input.files=[file];await input.onchange()
  other.get('watchReplay').click()
  assert.equal(other.get('replayBar').hidden,false)
  const reload=await openSample(path,undefined,'match',2,store)
  reload.get('openReplays').click()
  assert.equal(reload.get('replayGroups').children[0].children.length,9)
})

test('Packed • sandbox requires manual saving and restores a playable record',async()=>{
  const store=storage()
  const {get,tick}=await openSample('dist/developer.html',undefined,'sandbox',5,store)
  get('play').click();tick(90000)
  assert.equal(get('saveLabReplay').hidden,false)
  assert.equal(store.getItem('ball-arena.replays.v1'),null)
  get('saveLabReplay').click()
  assert.equal(get('saveLabReplay').disabled,true)
  get('toMatch').click()
  get('openReplays').click()
  assert.equal(get('replayGroups').children.length,1)
  get('watchReplay').click()
  assert.equal(get('replayPick').hidden,true)
  assert.equal(get('replayBar').hidden,false)
  get('exitReplay').click()
  assert.equal(get('library').hidden,false)
})

test('G45 • oversized sandbox lineup replays, match replays retain the per-side limit',()=>{
  const scene={seed:7,roster:makeCells(20).filter(c=>c.col<8).slice(0,21)
    .map(({x,y})=>({x,y,side:'left',role:'healer'}))}
  const file=capture(scene,run(begin(scene)),'extra',0)
  const player=openReplay(file)
  assert.equal(player.seek(0).units.length,21)
  assert.equal(player.seek(file.finish.step).result,'leftWin')
  player.close()
  const match=first()
  match.lineup=file.lineup
  match.settings=file.settings
  match.version={...match.version,scheduleVersion:2}
  assert.throws(()=>decode(JSON.stringify(match)),/Invalid replay/)
})

test('G45 • largest sandbox file round trips with export whitespace, without simulating it',()=>{
  const roster=makeCells(40).filter(c=>c.col<16||c.col>=24)
    .map(({col,x,y})=>({x,y,role:'great_axe_warrior',side:col<16?'left':'right'}))
  const settings=structuredClone(defaults)
  settings.arena.width=40
  const file=capture({seed:7,roster},{step:1,result:'mutual'},'fixture',0,undefined,settings)
  const text=JSON.stringify(file,null,2)
  assert.ok(text.length>64000)
  assert.equal(roster.length,640)
  assert.deepEqual(decode(text).scene.roster,roster)
})

test('A4 • sandbox edits survive a round trip through replay and never enter the eight match records',async()=>{
  const store=storage()
  const {get,tick}=await openSample('dist/developer.html',undefined,'sandbox',2,store)
  const click=id=>get(id).click()
  const sword=()=>{click('tune');get('unitTabs').children[1].click()}
  sword()
  const hp=get('edit-statHP')
  hp.valueAsNumber=4321
  hp.oninput()
  click('applyTune')
  click('play');tick(90000)
  click('saveLabReplay');click('toMatch')
  click('openReplays');click('watchReplay')
  assert.equal(get('replayBar').hidden,false)
  click('exitReplay');click('closeLibrary')
  click('beginMatch');tick(2e6)
  assert.equal(get('finalScreen').hidden,false)
  const files=JSON.parse(store.getItem('ball-arena.replays.v1')).map(i=>i.file)
  assert.equal(files.length,9)
  const official=files.filter(f=>f.round)
  assert.equal(official.length,8)
  for(const file of official) {
    assert.deepEqual(decode(JSON.stringify(file)).settings,{...defaults,arena:{...defaults.arena,width:18}})
    const player=openReplay(file)
    assert.equal(player.seek(file.finish.step).result,file.finish.result)
    player.close()
  }
  const sandbox=decode(JSON.stringify(files.find(f=>!f.round)))
  assert.equal(sandbox.settings.units.swordsman.health,4321)
  click('backHome');click('toLab');sword()
  assert.equal(get('edit-statHP').value,'4321')
})

test('A4 • v4 and short-action replays reproduce their own opening and finish',()=>{
  const scene=sceneOf(['swordsman'],['swordsman'])
  for(const quickActions of [true,false]) {
    const settings={...defaults,quickActions}
    applySettings(settings)
    const b=run(track(begin(scene)))
    const file=capture(scene,b,'timing',0,undefined,settings)
    if(!quickActions) {file.settings.version=4;delete file.settings.quickActions}
    applySettings(defaults)
    const player=openReplay(file)
    try {
      assert.deepEqual(player.seek(b.step).units,b.units)
      assert.equal(player.seek(0).step,0)
      // Observe every step from zero. Direct seeks skip events before the nearest snapshot.
      assert.deepEqual(player.seek(b.step,()=>{}).report.events,b.report.events)
    } finally {player.close()}
  }
  const old=first()
  old.settings.version=4;delete old.settings.quickActions
  const player=openReplay(old)
  player.close()
})
