import test from 'node:test'
import assert from 'node:assert/strict'
import { openSample } from './packed.mjs'
import { config,field,teamLimit } from '../src/content/config.ts'
import { adjust,relocate } from '../src/debug/editor.ts'
import { toField } from '../src/rendering/viewport.ts'
import { largeBattle,sceneOf,spotlights,scenes,evergreenPair,review,mirror } from '../src/debug/scenes.ts'
import { begin } from '../src/simulation/model.ts'
import { step,run } from '../src/simulation/battle.ts'
import { gap } from '../src/simulation/movement.ts'
import { Playback } from '../src/debug/playback.ts'
import en from '../src/i18n/en.json' with {type:'json'}

test('48 × 19.2 • screen coordinates, 100 per side, central buffer and legal initial formations',()=>{
  assert.deepEqual(field,{width:48,height:19.2,zone:19.2})
  assert.equal(teamLimit,100)
  assert.deepEqual(toField({left:-60,top:-90,width:1920,height:870},900,360),{x:24,y:9.6})
  const s=structuredClone(scenes.duel)
  for(const side of ['left','right']) {
    for(let i=1;i<100;i++) assert.ok(adjust(s,side,'shield_guard',1))
    assert.ok(!adjust(s,side,'shield_guard',1))
  }
  assert.throws(()=>sceneOf(Array(101).fill('swordsman'),['mage']))
  for(const scene of [s,largeBattle(),...Object.values(spotlights),...Object.values(scenes),evergreenPair]) {
    const b=begin(scene)
    for(const u of b.units) {
      const r=config[u.role].radius
      const depth=u.side==='left'?u.x:field.width-u.x
      assert.ok(depth>=r && depth<=field.zone-r+1e-10 && u.y>=r && u.y<=field.height-r)
      for(const v of b.units) if(u.id<v.id) assert.ok(gap(u,v)>=-1e-10)
    }
  }
  const duel=structuredClone(scenes.duel)
  assert.ok(relocate(duel,duel.roster[0],{x:40,y:30}))
  assert.deepEqual([duel.roster[0].x,duel.roster[0].y],[18.7,18.7])
})

test('30v30 • repeatable playback and mirrored results, no opposing overlap beyond one grid step',()=>{
  const scene=largeBattle()
  const a=begin(scene),b=begin(scene),clock=new Playback()
  let i=0
  while(!a.result) {
    clock.advance(a,[7,35,16,23][i++%4],[4,.25,1,2][i%4],()=>{
      step(b)
      assert.deepEqual(a,b,'step '+a.step)
      // Unit 7 moves away during 28's windup. A live target leaving
      // range still consumes the swing, without a remote heal.
      if(a.step===204) assert.equal(a.units[27].phase,'windup')
      if(a.step===217) assert.ok(a.events.some(e=>e.source===28 && e.target===7 && e.kind==='miss'))
      const live=a.units.filter(u=>u.hp)
      for(const u of live) if(u.side==='left')
        for(const v of live) if(v.side==='right'&&Math.abs(u.x-v.x)<1.26)
          assert.ok(gap(u,v)>=-1/60000-1e-10,'Step '+a.step+' pair '+u.id+'/'+v.id)
    })
  }
  const other=run(begin(mirror(scene)))
  assert.deepEqual([a.result,a.step,other.result,other.step],['rightWin',2227,'leftWin',2227])
})

test('10v10 • tangent dash ends equally far forward after swapping sides',()=>{
  const a=begin(scenes.crowd),b=begin(mirror(scenes.crowd))
  step(a);step(b)
  assert.ok(Math.abs(a.units[14].x+b.units[14].x-field.width)<1e-10)
  run(a);run(b)
  assert.deepEqual([a.result,a.step,b.result,b.step],['rightWin',2118,'leftWin',2118])
})

test('A/B • new map and healing keep the first meteor coverage contrast',()=>{
  for(const [y,when,targets,end] of [[6,367,[3,4],1354],[1,398,[3],1389]]) {
    const hits=[]
    const b=run(begin(review(y)),b=>{
      if(b.step===when) for(const e of b.events) if(e.source===2 && e.kind==='hit') hits.push(e.target)
    })
    assert.deepEqual([hits,b.result,b.step],[targets,'rightWin',end])
  }
})

test('Current offline HTML • full teams, controls, extra presets and healing labels',async()=>{
  const {get,tick}=await openSample('dist/ball-arena.html')
  let now=0
  assert.equal(get('scenario').value,'largeBattle')
  for(const side of ['left','right']) {
    assert.equal(get(side+'Size').textContent,'· 30 / 100')
    assert.ok(get(side+'Team').children.every(row=>!row.children[3].disabled))
  }
  for(const name of ['largeBattle','evergreenPair','backline','sustain']) {
    get('scenario').value=name
    get('scenario').onchange()
    get('speed').value='4'
    get('reduced').checked=false
    get('reduced').onchange()
    get('play').onclick()
    for(let i=0;i<151;++i) tick(now+=100)
    assert.equal(get('result').textContent,({largeBattle:en.rightWin,evergreenPair:en.rightWin,backline:en.leftWin,sustain:en.timeout})[name])
    get('reset').onclick()
  }
})

test('30 shield guards • opposing walls must separate even when soft corrections cancel',()=>{
  const team=Array(30).fill('shield_guard')
  const b=begin(sceneOf(team,team))
  while(b.step<446) step(b)
  assert.ok(gap(b.units[0],b.units[30])>=-1/60000-1e-10)
})

test('Summon formations • preserve search direction and half-grid symmetry at the first contact',()=>{
  const team=Array(30).fill('summoner')
  const s=sceneOf(team,team),a=begin(s),b=begin(mirror(s))
  while(a.step<450) {
    step(a);step(b)
    if(a.step<416) continue
    assert.equal(a.units.length,b.units.length)
    for(const [i,u] of a.units.entries()) {
      const v=b.units[i]
      assert.ok(Math.abs(u.x+v.x-field.width)<1e-9 && Math.abs(u.y-v.y)<1e-9)
      assert.equal(u.hp,v.hp)
    }
  }
})
