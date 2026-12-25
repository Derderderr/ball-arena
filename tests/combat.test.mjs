import test from 'node:test'
import assert from 'node:assert/strict'
import { config,version } from '../src/content/config.ts'
import { HP } from '../src/simulation/rules.ts'
import { begin,unit } from '../src/simulation/model.ts'
import { step } from '../src/simulation/battle.ts'
import { critical,dash } from '../src/simulation/skills.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { fire,advanceShots } from '../src/simulation/projectiles.ts'
import { swing } from '../src/simulation/melee.ts'
import { sceneOf } from '../src/debug/scenes.ts'

function lane(role,enemy='shield_guard') {
  const b=begin(sceneOf([role],[enemy,'archer']))
  for(const [i,u] of b.units.entries()) {
    u.x=7+2*i;u.y=6;u.previous={x:u.x,y:u.y}
  }
  return b
}
const effects=()=>({hits:[],births:[],healing:new Map()})

test('A1 v3 • separate build, critical and axe parameters',()=>{
  assert.deepEqual(version,{gameVersion:'a1',simulationVersion:6,contentVersion:3})
  const a=config.assassin, g=config.great_axe_warrior
  assert.deepEqual([a.health,a.attack,a.dash,a.critical.chance,a.critical.multiplier],[60,18,18,.2,2])
  assert.deepEqual([g.health,g.speed,g.weapon.arc,g.weapon.outer],[140,1.4,Math.PI,1.5])
  const axe=unit(1,'left',g.id,{x:6,y:6})
  const target=unit(2,'right','summoned_swordsman',{x:5.7,y:4.6})
  const out=effects()
  for(axe.age=0;axe.age<g.active;axe.age++) swing(axe,[axe,target],out)
  assert.equal(out.hits.length,1)
})

test('Assassin • 18-unit cap, first release always crits, cancellation does not consume it',()=>{
  const b=lane('assassin'),[u,v,w]=b.units
  w.x=29
  dash(b,u,[u,v,w])
  assert.equal(u.x,25)
  v.x=26.2;v.y=6
  step(b)
  assert.equal(u.phase,'windup')
  v.hp=0
  step(b)
  assert.ok(b.events.some(e=>e.source===1&&e.kind==='cancel'))
  assert.equal(u.random,0)
  while(!b.result && !u.random) step(b)
  assert.equal(u.random,1)
  assert.equal(u.crit,true)
  while(!b.result&&!u.hits.length) step(b)
  assert.ok(b.events.some(e=>e.source===1&&e.kind==='hit'&&e.value===36))
  const results=new Set()
  for(let i=0;i<100;i++) {
    const fresh=unit(1,'left','assassin',{x:0,y:0})
    assert.equal(critical(fresh,i),true)
    results.add(critical(fresh,i))
  }
  assert.equal(results.size,2)
})

test('Archer • exactly three ordinary releases, no idle charge or charge from skill',()=>{
  const b=lane('archer'),[u]=b.units
  const amounts=[]
  for(let i=0;i<200;i++) {
    step(b)
    for(const e of b.events) if(e.source===1 && ['attack','power_arrow'].includes(e.kind)) amounts.push([e.kind,u.mana])
    if(amounts.length===4) break
  }
  assert.deepEqual(amounts,[['attack',30],['attack',60],['attack',90],['power_arrow',0]])
  assert.equal(b.shots.find(s=>s.source===1).currentHpRatio,.1)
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
