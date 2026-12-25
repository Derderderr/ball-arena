import test from 'node:test'
import assert from 'node:assert/strict'
import { begin,unit,totals } from '../src/simulation/model.ts'
import { HP } from '../src/simulation/rules.ts'
import { advanceShots,fire } from '../src/simulation/projectiles.ts'
import { step,run } from '../src/simulation/battle.ts'
import { cast } from '../src/simulation/skills.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { swing } from '../src/simulation/melee.ts'
import { sceneOf } from '../src/debug/scenes.ts'

const effects=()=>({hits:[],births:[],healing:new Map()})
function lane(role='archer') {
  const b=begin(sceneOf([role],[]))
  b.units[0].x=b.units[0].previous.x=8
  b.units[0].y=b.units[0].previous.y=6
  for(let i=0;i<6;i++) b.units.push(unit(i+2,'right','archer',{x:10+i*1.5,y:6}))
  return b
}
function shoot(role,ally=false) {
  const b=lane(role), x=effects()
  const [u]=b.units, target=b.units.at(-1)
  if(ally) b.units.push(unit(8,'left','swordsman',{x:9,y:6}))
  fire(b,u,target)
  target.hp=0
  for(let i=0;i<100 && b.shots.length;i++) advanceShots(b,b.units.filter(v=>v.hp),x)
  return x.hits.map(h=>[h.target.id,h.raw])
}

test('B04, B19 • intercept, fireball and support bolts',()=>{
  assert.deepEqual(shoot('archer',true),[[2,7]])
  for(const role of ['mage','healer','summoner'])
    assert.deepEqual(shoot(role,true),[[2,role==='summoner'?5:7]])
})
test('A04 • simultaneous contacts use offset then stable ID',()=>{
  const b=lane(), x=effects()
  const [a,v,w]=b.units
  w.x=v.x; w.y=v.y
  fire(b,a,v)
  while(b.shots.length) advanceShots(b,[a,w,v],x)
  assert.equal(x.hits[0].target.id,v.id)
})
test('Shield face • two targets, no knockback or repeat',()=>{
  const b=lane('shield_guard'), x=effects()
  const [u,v,w]=b.units
  v.x=w.x=9.4;v.y=5.5;w.y=6.5
  for(const t of [v,w]) t.previous={x:t.x,y:t.y}
  for(u.age=0;u.age<12;u.age++) swing(u,b.units,x)
  assert.equal(x.hits.length,2)
  assert.deepEqual([v.x,w.x],[9.4,9.4])
})
test('B15–17 • mana once on release, not cancellation, finish recovery then cast',()=>{
  const b=lane(), [a,v]=b.units
  step(b)
  v.hp=0
  step(b)
  assert.equal(a.mana,0)
  assert.ok(b.events.some(e=>e.kind==='cancel'))
  a.mana=72
  for(let i=0;i<14;i++) step(b)
  assert.equal(a.mana,90)
  assert.equal(a.phase,'recover')
  while(a.phase==='recover') step(b)
  step(b)
  assert.ok(b.events.some(e=>e.kind==='power_arrow' && e.source===1))
  assert.equal(a.mana,0)
})
test('B23 • delayed meteor remains fixed after target moves and caster dies',()=>{
  const b=lane('mage'), [u,v,w]=b.units, x=effects()
  u.mana=100;u.target=v.id
  assert.ok(cast(b,u,b.units,x))
  v.x=23;w.x=10;u.hp=0
  b.step=59
  advanceShots(b,[v,w],x)
  assert.equal(x.hits.length,0)
  b.step++
  advanceShots(b,[v,w],x)
  assert.deepEqual(x.hits.map(h=>[h.target.id,h.raw]),[[3,20]])
})
test('B25, B28, B34 • summoning and lethal damage resolve together, orphan wins',()=>{
  const b=begin(sceneOf(['summoner'],['archer'])), [a,v]=b.units,x=effects()
  a.mana=120;v.hp=1
  assert.ok(cast(b,a,b.units,x))
  x.hits.push({source:v,target:a,raw:99})
  resolve(b,b.units,x)
  assert.equal(a.hp,0)
  assert.equal(b.result,null)
  assert.equal(totals(b,'left').hp,50)
  assert.equal(totals(b,'left').max,85)
  assert.equal(run(b).result,'leftWin')
  assert.equal(a.damage,0)
  assert.ok(b.units[2].damage>0)
})
test('B31, A05 • independent slots, reserved positions, no space, retry, fresh IDs',()=>{
  const b=begin(sceneOf(['summoner','summoner'],['archer'])),[a,v]=b.units
  const blocked=[]
  for(let x=-2;x<=2;x++) for(let y=-2;y<=2;y++)
    blocked.push(unit(100+blocked.length,'left','shield_guard',{x:a.x+x,y:a.y+y}))
  a.mana=120
  assert.ok(!cast(b,a,[...b.units,...blocked],effects()))
  assert.equal(a.mana,120)
  assert.ok(!cast(b,a,b.units,effects()))
  b.step=a.retryAt
  for(let i=0;i<2;i++) {
    const x=effects()
    for(const u of [a,v]) {
      u.mana=120
      assert.ok(cast(b,u,b.units,x))
    }
    assert.notEqual(x.births[0].y,x.births[1].y)
    b.units.push(...x.births)
  }
  a.mana=120
  assert.equal(cast(b,a,b.units,effects()),false)
  b.units[3].hp=0
  const x=effects()
  assert.ok(cast(b,a,b.units.filter(u=>u.hp),x))
  assert.equal(x.births[0].id,8)
  assert.equal(x.births[0].owner,a.id)
})

test('B33 • storm absorbs shield, ignores armor, gives nobody damage credit',()=>{
  const b=begin(sceneOf(['swordsman'],['swordsman']))
  const u=b.units[0]
  u.shield=10*HP
  for (b.step=1801;b.step<=2400;b.step++) resolve(b,b.units,effects())
  assert.deepEqual([u.hp/HP,u.shield,u.damage,b.units[1].damage],[70,0,0,0])
})
test('B30 • late arrival and actual timeout boundary with summons',()=>{
  const b=begin(sceneOf(['summoner'],['summoner']))
  b.units.forEach(u=>u.hp=0)
  for(const [i,side] of ['left','right'].entries())
    b.units.push(unit(i+3,side,'summoned_swordsman',{x:12+5*i,y:6},i+1))
  const live=b.units.slice(2)
  for(b.step=2401;b.step<=2700;b.step++) resolve(b,live,effects())
  assert.equal(live[0].hp/HP,32.5)
  b.step=3600
  resolve(b,live,effects())
  assert.equal(b.result,'timeout')
})
test('B16 • launched projectile persists after shooter dies',()=>{
  const b=lane(), x=effects(), [u,v]=b.units
  fire(b,u,v)
  u.hp=0
  for(let i=0;i<20 && b.shots.length;i++) advanceShots(b,b.units.slice(1),x)
  assert.equal(x.hits.length,1)
  resolve(b,b.units.slice(1),x)
  assert.equal(u.damage,7)
})
