import test from 'node:test'
import assert from 'node:assert/strict'
import { scenes,mirror } from '../src/debug/scenes.ts'
import { adjust,relocate,fitScene,allowed } from '../src/debug/editor.ts'
import { deploymentCapacity, cells,columns,nearest } from '../src/simulation/hex.ts'
import { beginMatchBattle } from '../src/match/battle.ts'
import { begin } from '../src/simulation/model.ts'
import { applySettings,defaults } from '../src/debug/balance.ts'
import { lineupFile,readFile,settingsFile } from '../src/debug/files.ts'

test('All presets use deployable, distinct cells with stable mirror and export',()=>{
  for(const scene of Object.values(scenes)){
    assert.deepEqual(mirror(mirror(scene)),scene)
    const data={name:'Formation',scene,width:20}
    assert.deepEqual(readFile(JSON.stringify(lineupFile(data))),data)
    begin(scene)
  }
})
test('B36 • swap allies, forbid the center, allow a 21st starter only in sandbox',()=>{
  const s=structuredClone(scenes.hexCrowd)
  const [u,,v]=s.roster
  const a=nearest(u),b=nearest(v)
  assert.equal(relocate(s,u,cells[9]),false)
  assert.equal(relocate(s,u,cells[19]),false)
  assert.equal(relocate(s,u,cells[b]),true)
  assert.deepEqual([nearest(u),nearest(v)],[b,a])
  beginMatchBattle(s)
  assert.equal(adjust(s,'left','healer',1),true)
  begin(s)
  assert.throws(()=>beginMatchBattle(s),/limit/)
  assert.deepEqual(readFile(JSON.stringify(lineupFile({name:'Extra',width:20,scene:s}))).scene,s)
  assert.equal(adjust(s,'left','shield_guard',-1),true)
  assert.equal(adjust(s,'left','healer',1),true)
  begin(s)
})
test('Resizing keeps each side legal and handles collisions without losing units',()=>{
  let scene=scenes.hexCrowd
  try {
    for(const width of [18,30,40,20]){
      const old=columns
      applySettings({...defaults,arena:{...defaults.arena,width}})
      scene=fitScene(scene,old)
      assert.equal(scene.roster.length,40)
      for(const u of scene.roster) assert.ok(allowed(u.side,cells[nearest(u)].col))
      begin(scene)
      const data={name:'Big',width,scene}
      assert.deepEqual(readFile(JSON.stringify(lineupFile(data))),data)
    }
  } finally {applySettings(defaults)}
})
test('Reject legacy JSON, duplicate tiles, fractional or off-board positions',()=>{
  for(const version of [1,2,3])
    assert.throws(()=>readFile(JSON.stringify({...settingsFile(defaults,'settings'),version}),defaults))
  const file=lineupFile({scene:scenes.hexRoster,width:20,name:'Example'})
  assert.throws(()=>readFile(JSON.stringify({...file,version:1})))
  for(const patch of [{col:9},{row:2.2},{row:10},{...file.scene.roster[2]}]){
    const bad=structuredClone(file)
    Object.assign(bad.scene.roster[0],patch)
    assert.throws(()=>readFile(JSON.stringify(bad)))
  }
})

test('B2.3 • small sandbox accepts every tile on the correct half only',()=>{
  assert.equal(deploymentCapacity(18),72)
  const settings=structuredClone(defaults)
  settings.arena.width=19
  assert.throws(()=>applySettings(settings))
  settings.arena.width=18
  try {
    applySettings(settings)
    const roster=cells.map(({col,x,y})=>({side:col<9?'left':'right',role:'swordsman',x,y}))
    const data={name:'All',width:18,scene:{seed:7,roster}}
    const file=lineupFile(data)
    assert.deepEqual(readFile(JSON.stringify(file)),data)
    file.scene.roster[8].side='right'
    file.scene.roster[9].side='left'
    assert.throws(()=>readFile(JSON.stringify(file)))
  } finally {applySettings(defaults)}
})
