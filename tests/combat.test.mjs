import test from 'node:test'
import assert from 'node:assert/strict'
import { config,version } from '../src/content/config.ts'
import { HP } from '../src/simulation/rules.ts'
import { begin,unit } from '../src/simulation/model.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { fire,advanceShots } from '../src/simulation/projectiles.ts'
import { sceneOf } from '../src/debug/scenes.ts'

function lane(role,enemy='shield_guard') {
  const b=begin(sceneOf([role],[enemy,'archer']))
  for(const [i,u] of b.units.entries()) {
    u.x=7+2*i;u.y=6;u.previous={x:u.x,y:u.y}
  }
  return b
}
const effects=()=>({hits:[],births:[],healing:new Map()})

test('Hex v4 • separate build, critical and axe parameters',()=>{
  assert.deepEqual(version,{gameVersion:'a1',simulationVersion:8,contentVersion:5})
  const a=config.assassin, g=config.great_axe_warrior
  assert.deepEqual([a.health,a.attack,a.dash,a.critical.chance,a.critical.multiplier],[60,18,12,.2,2])
  assert.deepEqual([g.health,g.speed,g.weapon.arc,g.weapon.outer],[140,1.4,Math.PI,1.5])

})
test('Power arrows • two simultaneous intercepts use pre-step HP, one defense per arrow, then shield',()=>{
  const b=lane('archer'), [u,v,w]=b.units
  const ally=unit(4,'left','swordsman',{x:8,y:6})
  b.units.push(ally)
  const out=effects()
  fire(b,u,w,true)
  fire(b,u,w,true)
  v.hp=75*HP
  for(let i=0;i<20&&b.shots.length;i++) advanceShots(b,b.units,out)
  assert.equal(b.shots.length,0)
  assert.deepEqual(out.hits.map(h=>[h.target.id,h.raw]),[[2,21.5],[2,21.5]])
  resolve(b,b.units,out)
  assert.deepEqual([v.hp/HP,v.shield,w.hp/HP],[58,0,85])
})
