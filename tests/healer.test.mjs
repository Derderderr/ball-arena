import {cells} from '../src/simulation/hex.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { config } from '../src/content/config.ts'
import { begin } from '../src/simulation/model.ts'
import { step } from '../src/simulation/battle.ts'
import { cast } from '../src/simulation/skills.ts'
import { tickEvergreen } from '../src/simulation/support.ts'
import { resolve } from '../src/simulation/resolve.ts'
import { HP } from '../src/simulation/rules.ts'
import { sceneOf } from '../src/debug/scenes.ts'

const effects=()=>({hits:[],births:[],healing:new Map()})
function setup() {
  const b=begin(sceneOf(['healer','great_axe_warrior','healer'],['swordsman']))
  const [a,v,w,enemy]=b.units
  for(const [i,id] of [104,106,98,108].entries()) {
    b.hex.cell[i+1]=id
    Object.assign(b.units[i],{x:cells[id].x,y:cells[id].y})
  }
  return {b,a,v,w,enemy}
}

test('Healer • basic attack heals directly for 7, can heal self and fires when nobody in range needs it',()=>{
  for(const target of ['ally','self','opponent']) {
    const {b,a,v,w,enemy}=setup()
    if(target==='ally') v.hp=60*HP
    if(target==='self') a.hp=60*HP
    if(target==='opponent') w.hp=20*HP
    for(let i=0;i<19;i++) step(b)
    assert.equal(a.target,{ally:v.id,self:a.id,opponent:enemy.id}[target])
    const shots=b.shots.filter(s=>s.source===a.id)
    assert.equal(shots.length,target==='opponent'?1:0)
    if(target!=='opponent') assert.equal(b.units[a.target-1].hp,67*HP)
  }
})

test('Evergreen • no instant heal, independent offsets, outlives caster, no refresh on overlap',()=>{
  const {b,a,v,w}=setup()
  const times=[]
  a.mana=config.healer.mana.max
  assert.equal(cast(b,a,b.units,effects()),false)
  assert.equal(a.mana,config.healer.mana.max)
  v.hp=50*HP
  assert.ok(cast(b,a,b.units,effects()))
  assert.equal(v.hp,50*HP)
  a.hp=0
  for(b.step=1;b.step<=220;b.step++) {
    b.events=[]
    const out=effects(),live=b.units.filter(u=>u.hp)
    if(b.step===30) {
      w.mana=config.healer.mana.max
      assert.ok(cast(b,w,live,out))
      assert.equal(v.evergreen.length,2)
      b.hex.cell[v.id]=199
    }
    tickEvergreen(b,live,out)
    resolve(b,live,out)
    if(b.step===180) assert.equal(v.evergreen.length,1)
    for(const e of b.events) if(e.kind==='regen') times.push([b.step,e.source])
  }
  assert.deepEqual(times,[[60,1],[90,3],[120,1],[150,3],[180,1],[210,3]])
  assert.equal(v.evergreen.length,0)
  assert.equal(v.hp,80*HP)
})

test('Evergreen • simultaneous layers and damage settle together, dead targets never return',()=>{
  const {b,a,v,w,enemy}=setup()
  v.hp=2*HP
  for(const healer of [a,w]) {
    healer.mana=config.healer.mana.max
    assert.ok(cast(b,healer,b.units,effects()))
  }
  b.step=60
  const out=effects()
  tickEvergreen(b,b.units,out)
  out.hits.push({source:enemy,target:v,raw:12})
  resolve(b,b.units,out)
  assert.equal(v.hp,HP)
  resolve(b,b.units,{...effects(),hits:[{source:enemy,target:v,raw:12}]})
  assert.equal(v.hp,0)
  assert.equal(v.evergreen,undefined)
})

test('Basic healing rechecks tile range on release, not the original target position',()=>{
  const {b,a,v}=setup()
  v.hp=60*HP
  step(b)
  assert.equal(a.target,v.id)
  b.hex.cell[v.id]=19
  v.x=cells[19].x
  v.y=cells[19].y
  v.phase='recover'
  v.recovery=100
  while(b.step<19) step(b)
  assert.equal(v.hp,60*HP)
  assert.ok(b.events.some(e=>e.kind==='miss'&&e.source===a.id))
})
