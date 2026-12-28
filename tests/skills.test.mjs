import test from 'node:test'
import assert from 'node:assert/strict'
import { begin,unit,totals } from '../src/simulation/model.ts'
import { HP } from '../src/simulation/rules.ts'
import { advanceShots,fire } from '../src/simulation/projectiles.ts'
import { step,run } from '../src/simulation/battle.ts'
import { cast } from '../src/simulation/skills.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { sceneOf } from '../src/debug/scenes.ts'

const effects=()=>({hits:[],births:[],healing:new Map()})
import {cells} from '../src/simulation/hex.ts'
function lane(role='archer') {
  const b=begin({seed:7,roster:[101,103,105,107,109,111,113].map((id,i)=>({
    side:i?'right':'left',role:i?'archer':role,x:cells[id].x,y:cells[id].y
  }))})

  return b
}
function shoot(role,ally=false) {
  const b=lane(role), x=effects()
  const [u]=b.units, target=b.units.at(-1)
  if(ally) {b.units.push(unit(8,'left','swordsman',cells[102]));b.hex.cell.push(102)}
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

test('Blocked summon retains mana and retries after the tile is freed',()=>{
  const b=begin({seed:7,roster:[0,1,2,20,21,40,41,199].map((id,i)=>({
    role:i?'archer':'summoner',side:i===7?'right':'left',x:cells[id].x,y:cells[id].y
  }))})
  const u=b.units[0],out=effects()
  u.mana=120
  assert.equal(cast(b,u,b.units,out),false)
  assert.equal(u.mana,120)
  const live=b.units.filter(v=>v.id!==2)
  assert.equal(cast(b,u,live,out),false)
  b.step=u.retryAt
  assert.ok(cast(b,u,live,out))
  assert.equal(b.hex.cell[out.births[0].id],1)
  assert.equal(u.mana,0)
})
