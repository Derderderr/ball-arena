import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog } from '../src/content/catalog.ts'
import { config,field } from '../src/content/config.ts'
import { view,toField } from '../src/rendering/viewport.ts'
import { palette,pixels } from '../src/rendering/sprites.ts'
import { draw } from '../src/rendering/arena.ts'
import { begin } from '../src/simulation/model.ts'
import { step } from '../src/simulation/battle.ts'
import { blade } from '../src/simulation/melee.ts'
import { OVERTIME } from '../src/simulation/rules.ts'
import { review,scenes,spotlights } from '../src/debug/scenes.ts'

test('Every role keeps its team accent through all six expressions, even without bars',()=>{
  for(const role of Object.keys(catalog)) for(const assist of [false,true]) for(const side of ['left','right']) {
    const poses=new Set()
    for(const mood of ['idle','aim','cast','hurt','lost','won']) {
      const rows=pixels(role,side,mood,assist)
      assert.ok(rows.some(row=>row[3]===palette(side,assist)[1]),role)
      assert.ok(rows.every(([x,y,n])=>x>=-21&&x+n<=21&&y>=-25&&y<17&&n>0))
      poses.add(JSON.stringify(rows))
    }
    assert.equal(poses.size,6,role)
  }
})

test('Local art is packed once and ground axes keep the same scale',()=>{
  const html=readFileSync('dist/ball-arena.html','utf8')
  const art=readFileSync('src/assets/courtyard.png')
  const parts=html.split('data:image/png;base64,')
  assert.equal(parts.length,2)
  assert.ok(parts[1].startsWith(art.toString('base64')))
  // Embedding the bytes alone isn't sufficient. A multi-MB custom property
  // can be dropped by the browser even though the PNG is present in the file.
  const prefix=parts[0].slice(-130)
  assert.match(prefix,/\.field,\s*\.sky\s*\{\s*background-image:\s*url\($/)
  assert.ok(!html.includes('var(--court)'))
  assert.ok(parts[1].slice(art.toString('base64').length).startsWith(')'))
  const [w,h]=[art.readUInt32BE(16),art.readUInt32BE(20)]
  const [,width,height]=html.match(/<canvas .*width="(\d+)" height="(\d+)"/)
  assert.equal(width/height,view.width/view.height)
  const [,frameW,frameH]=html.match(/aspect-ratio:([\d.]+) \/ ([\d.]+)/)
  const [,x,y,span]=html.match(/canvas \{ .*left:([\d.]+)%; top:([\d.]+)%; width:([\d.]+)%/)
  const rect={left:x*w/100,top:y*h/100,width:span*w/100,height:span*frameW/100*height/width*h/frameH}
  const origin=toField(rect,101,198)
  const corner=toField(rect,1673,800)
  assert.ok(Math.abs(origin.x)<.001 && Math.abs(origin.y)<.001)
  assert.ok(Math.abs(corner.x-field.width)<.001 && Math.abs(corner.y-field.height)<.001)
})

function recorder() {
  const log=[]
  const g={canvas:{width:1920,height:870},log}
  for(const key of ['clearRect','setTransform','beginPath','arc','stroke','fill','fillRect','strokeRect','moveTo',
    'lineTo','closePath','restore','save','translate','scale','setLineDash','strokeText','fillText']) {
    g[key]=(...args)=>{
      if(['arc','moveTo','lineTo','translate','strokeRect'].includes(key)) log.push([key,...args])
    }
  }
  return g
}

test('Display toggles preserve the entire battle, including storm, summons and death',()=>{
  for(const scene of [scenes.crowd,spotlights.sustain]) {
    const b=begin(scene),control=begin(scene)
    let recent=[]
    if(scene===spotlights.sustain) assert.equal(b.units.length,4)
    while(!b.result) {
      step(b);step(control)
      recent=recent.filter(e=>b.step-e.step<24).concat(b.events)
      if(b.step%12===0||b.events.length||b.result) {
        const g=recorder()
        draw(g,b,recent,true,true,true)
        draw(g,b,recent,false,false,false,true,true,true)
        if(b.step>OVERTIME) assert.ok(g.log.some(([op])=>op==='strokeRect'))
        assert.deepEqual(b,control,'step '+b.step)
      }
    }
    if(scene===spotlights.sustain) assert.ok(b.step>OVERTIME)
  }
})

test('Drawn melee segments follow blade coordinates and meteor rings keep the locked radius',()=>{
  let rings=0
  const roles=new Set()
  for(const scene of [scenes.crowd,review(6)]) {
    const b=begin(scene)
    while(!b.result) {
      step(b)
      const active=b.units.filter(u=>u.hp && u.phase==='active' && config[u.role].weapon.kind!=='shot' && !roles.has(u.role))
      if(!active.length&&!b.meteors.length) continue
      const g=recorder()
      draw(g,b,b.events,false,false,false)
      for(const u of active) {
        const edge=blade(u,u.age/config[u.role].active)
        assert.ok(g.log.some(([op,x,y],i)=>op==='moveTo' && x===edge.a.x && y===edge.a.y &&
          g.log[i+1]?.[0]==='lineTo' && g.log[i+1][1]===edge.b.x && g.log[i+1][2]===edge.b.y),u.role)
        roles.add(u.role)
      }
      for(const m of b.meteors) {
        assert.ok(g.log.some(([op,x,y,r])=>op==='arc' && x===m.x && y===m.y && r===m.radius))
        rings++
      }
    }
  }
  assert.ok(rings>=60)
  for(const role of ['assassin','shield_guard','great_axe_warrior','swordsman']) assert.ok(roles.has(role),role)
})

test('Floating damage and healing are independent of attack effects, stacks and warnings',()=>{
  const b=begin(review(6))
  while(!b.meteors.length && !b.result) step(b)
  const m=b.meteors[0]
  assert.ok(m)
  b.units[0].evergreen=[{},{}]
  const events=['hit','heal','regen'].map((kind,i)=>({kind,source:1,target:2,
    x:12,y:5,value:[12,7,5][i],step:b.step}))
  for(const soft of [true,false]) for(const numbers of [false,true]) {
    const g=recorder(),texts=[]
    g.fillText=text=>texts.push(text)
    draw(g,b,events,false,false,false,false,false,soft,numbers)
    assert.equal(texts.includes('−12'),numbers)
    assert.equal(texts.includes('+12'),numbers)
    assert.ok(texts.includes('✚2'))
    assert.ok(g.log.some(([op,x,y,r])=>op==='arc' && x===m.x && y===m.y && r===m.radius))
  }
})
