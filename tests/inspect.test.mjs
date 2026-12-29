import test from 'node:test'
import assert from 'node:assert/strict'
import { openSample } from './packed.mjs'
import { Inspection, cooldown, matches } from '../src/debug/inspect.ts'
import { scenes } from '../src/debug/scenes.ts'
import { camera, zoom } from '../src/rendering/hex.ts'
import { step } from '../src/simulation/battle.ts'
import { cells, swingCovers } from '../src/simulation/hex.ts'
import { begin } from '../src/simulation/model.ts'
import { track, scores } from '../src/simulation/report.ts'
import { HZ } from '../src/simulation/rules.ts'

test('G42 • inspection times only simulated steps and preserves the default battle',()=>{
  const a=track(begin(scenes.hexRoster)),b=track(begin(scenes.hexRoster)),d=new Inspection()
  let strikes=0
  while(!a.result) {
    step(a)
    d.advance(b)
    for(const u of b.units) {
      assert.ok(cooldown(u)>=0)
      if(u.phase==='recover' && u.hp) assert.equal(cooldown(u),u.recovery-u.age)
      for(const id of u.hits) if(u.phase==='active' && b.events.some(e=>e.kind==='hit' && e.source===u.id && e.target===id)) {
        assert.ok(swingCovers(b.hex,u,b.hex.cell[id]))
        strikes++
      }
    }
  }
  d.advance(b)
  assert.ok(strikes>0)
  assert.deepEqual(a,b)
  assert.equal(d.costs.length,b.step)
  assert.ok(d.costs.every(n=>Number.isFinite(n) && n>=0))
  assert.equal(d.peak,Math.max(...d.costs))
  assert.equal(d.elapsed,d.costs.reduce((x,y)=>x+y,0))
})

test('G43 • elapsed rates, first basic attack, summon lifetime and event participants',()=>{
  const b=track(begin(scenes.hexRoster)),d=new Inspection()
  assert.ok(d.rank(b,'firstAttack').every(r=>r.value===null))
  assert.ok(d.rank(b,'dps').every(r=>r.value===0))
  while(!b.result) d.advance(b)
  const log=b.report.events
  const born=log.find(e=>e.kind==='summon')
  assert.ok(born && matches(born,born.source,'summon') && matches(born,born.target,'summon'))
  assert.ok(!matches(born,born.target,'hit'))
  assert.ok(matches(log.at(-1),0,'finish') && !matches(log.at(-1),1,''))
  for(const {u,value} of d.rank(b,'survival')) {
    const start=log.find(e=>e.kind==='summon' && e.target===u.id)?.step??0
    const end=log.find(e=>e.kind==='death' && e.source===u.id)?.step??b.step
    assert.equal(value,(end-start)/HZ)
  }
  for(const {u,value} of d.rank(b,'firstAttack')) {
    const attack=log.find(e=>e.kind==='attack' && e.source===u.id)
    assert.equal(value,attack?attack.step/HZ:null)
  }
  for(const [stat,metric] of [['dps','damage'],['hps','healing'],['taken','taken']]) {
    const totals=scores(b,metric)
    for(const {u,value,share} of d.rank(b,stat)) {
      const {total,own}=totals[u.id-1]
      assert.equal(value,stat==='taken'?total:total*HZ/b.step)
      assert.equal(share,total?own/total:1)
    }
  }
})

test('G44 • packed sandbox separates deployment, inspection, list filters and reset',async()=>{
  const {get,canvas,tick}=await openSample('dist/ball-arena.html')
  const choose=(id,value)=>{get(id).value=value;get(id).onchange()}
  const point=c=>({clientX:(c.x+camera(zoom).left)*37.5*zoom-60,clientY:(c.y+camera(zoom).top)*37.5*zoom-90})
  const b=begin(scenes.hexRoster)
  const unit=point(cells[b.hex.cell[2]])
  canvas.onclick(unit)
  assert.ok(get('debugWindow').hidden)
  get('labDebug').click()
  assert.equal(get('dbgUnit').children.length,16)
  canvas.onpointerdown({...point(cells[87]),isPrimary:true})
  canvas.onpointerup(point(cells[81]))
  assert.equal(get('scenario').value,'custom')
  choose('scenario','hexRoster')
  get('step').click()
  assert.equal(get('dbgTime').textContent,'Step 1 · 0.017s')
  get('dbgClose').click()
  canvas.onclick(unit)
  assert.equal(get('debugWindow').hidden,false)
  assert.equal(get('dbgUnit').value,'2')
  get('dbgStats').click()
  choose('dbgMetric','dps')
  const row=get('dbgBoard').children[0]
  get('play').click()
  tick(7500)
  get('play').click()
  assert.ok(get('dbgBoard').children.includes(row))
  row.click()
  assert.equal(get('dbgInfo').hidden,false)
  get('dbgStep').value='1'
  get('dbgStep').oninput()
  assert.equal(get('dbgReadout').textContent,'0.000 ms')
  get('play').click()
  tick(90000)
  get('dbgEvents').click()
  const entries=()=>get('dbgEntries').children.map(r=>r.children[1].textContent)
  assert.equal(entries().length,40)
  assert.match(entries()[0],/Battle ended/)
  get('dbgOlder').click()
  assert.doesNotMatch(entries()[0],/Battle ended/)
  get('dbgNewer').click()
  assert.match(entries()[0],/Battle ended/)
  choose('dbgActor','1')
  choose('dbgKind','hit')
  assert.ok(entries().length && entries().every(e=>e.includes('Hit') && /#1\b/.test(e)))
  get('reset').click()
  assert.equal(entries().length,0)
  assert.equal(get('dbgActor').value,'0')
  assert.equal(get('dbgKind').value,'')
  assert.equal(get('dbgStep').value,'')
  assert.equal(get('dbgUnit').children.length,16)
})
