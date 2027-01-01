import test from 'node:test'
import assert from 'node:assert/strict'
import { begin as beginHex } from '../src/simulation/model.ts'
import { resize, pitch, cells, neighbors, steps, route, blocker, contest, hexHeal } from '../src/simulation/hex.ts'
import { step, run } from '../src/simulation/battle.ts'
import { config } from '../src/content/config.ts'
import { advanceShots, fire } from '../src/simulation/projectiles.ts'
import { hexScene,hexPresets } from '../src/debug/hex-scenes.ts'
import { view } from '../src/rendering/viewport.ts'
import { schedule } from '../src/match/schedule.ts'
import { pickCell, touchFighter, camera, zoom } from '../src/rendering/hex.ts'
import { openSample } from './packed.mjs'
import { createHash } from 'node:crypto'

function spawn(id,side='left',role='swordsman') {
  return {x:cells[id].x,y:cells[id].y,side,role}
}
function battle(...roster) { return beginHex({seed:7,roster}) }
const point=c=>({clientX:(c.x+camera(zoom).left)*37.5*zoom-60,clientY:(c.y+camera(zoom).top)*37.5*zoom-90})
test('Hex · all tile centers round-trip through the camera, six equal neighbors, 180° symmetry',()=>{
  assert.equal(cells.length,200)
  assert.equal(neighbors[109].length,6)
  for(const c of cells) {
    const {clientX,clientY}=point(c)
    assert.equal(pickCell({left:-60,top:-90,width:1920,height:870},clientX,clientY),c)
    for(const n of neighbors[c.id]) {
      assert.equal(steps(199-c.id,199-n),1)
      assert.ok(Math.abs(Math.hypot(c.x-cells[n].x,c.y-cells[n].y)-pitch)<1e-9)
    }
  }
  assert.throws(()=>battle(spawn(95),spawn(95)),/spawn/)
  assert.throws(()=>battle(...cells.slice(0,81).map(c=>spawn(c.id))),/limit/)
})

test('Hex · shortest accessible attack position skips an enclosed nearby enemy',()=>{
  const b=battle(spawn(104),spawn(107,'right'),spawn(24,'right'),...neighbors[107].map(n=>spawn(n)))
  const [u,a,z]=b.units
  const busy=new Set(b.hex.cell)
  assert.equal(route(b.hex,u,[a,z],busy).target,z)
  assert.equal(route(b.hex,u,[a],busy),undefined)
  busy.delete(106)
  assert.equal(route(b.hex,u,[a,z],busy).next,105)
  busy.add(105)
  assert.ok(neighbors[104].includes(route(b.hex,u,[a,z],busy).next))
})

test('Hex · crossing halfway switches one cell, never pushes a stationary attacker',()=>{
  const b=battle(spawn(104),spawn(110,'right'))
  step(b)
  for(let i=1;i<=36;i++) {
    step(b)
    assert.equal(b.hex.cell[1],i<18?104:105)
    assert.ok(Math.abs(b.units[0].x-cells[104].x-pitch*i/36)<1e-9)
  }
  const front=battle(spawn(104),spawn(105,'right'),spawn(103))
  for(let i=0;i<90;i++) {
    step(front)
    assert.equal(front.units[0].x,cells[104].x)
    assert.equal(front.units[1].x,cells[105].x)
  }
})

function intercept(offset,role) {
  const b=battle(spawn(102,'left','archer'),spawn(105,'right',role),spawn(109,'right'))
  const a=b.units[0],v=b.units[1]
  v.y=v.previous.y=a.y+offset
  b.shots.push({source:1,target:3,x:a.x,y:a.y,velocity:{x:12,y:0},remaining:12,damage:7,radius:.055,blast:0})
  const effects={hits:[]}
  advanceShots(b,b.units,effects)
  return effects.hits[0].target.id
}
test('Hex · center, near tangent and open gap use one blocker independent of sprite size',()=>{
  for(const role of ['shield_guard','archer']) {
    assert.equal(intercept(0,role),2)
    assert.equal(intercept(blocker+.055-.00001,role),2)
    assert.equal(intercept(blocker+.055+.00001,role),3)
  }
})
test('Hex · integer meteor radius hits a whole ring, excludes allies and next ring',()=>{
  const b=battle(spawn(104,'left','mage'),spawn(107,'right'),...neighbors[107].map(id=>spawn(id,'right')),
    spawn(109,'right'))
  const {damage,radius}=config.mage.mana.skill
  b.meteors.push({...cells[107],source:1,due:0,damage,radius})
  const effects={hits:[]}
  advanceShots(b,b.units,effects)
  assert.deepEqual(effects.hits.map(h=>h.target.id),[2,3,4,5,6,7,8])
})

test('Hex · six presets, summons, determinism, unique occupancy and reproducible engagement',()=>{
  for(const id of hexPresets) {
    const scene=hexScene(id),first=new Map()
    const hash=createHash('sha256')
    const b=run(beginHex(scene),b=>{
      const {step,events,units,shots,meteors,hex}=b
      hash.update(JSON.stringify([step,events,units,shots,meteors,hex.cell,hex.travel]))
      const live=b.units.filter(u=>u.hp>0)
      const occupied=live.map(u=>b.hex.cell[u.id])
      const holds=live.flatMap(u=>{
        const path=b.hex.travel[u.id]
        return path&&path.to!==b.hex.cell[u.id]?[path.to]:[]
      })
      assert.equal(new Set([...occupied,...holds]).size,occupied.length+holds.length)
      assert.ok(occupied.every(i=>cells[i]))
      for(const e of b.events) if(e.kind==='hit'&&!first.has(e.source)) first.set(e.source,b.step)
    })
    // Simulation 9 / content 5. All six hashes are unchanged from simulation 8.
    const baseline={hexColumn:'bf9ed6bc7d80a58c',hexWide:'e9031aaf49667a9f',
      hexGuard:'783d7a139fd13eff',hexSummon:'dbc21078984809bc',
      hexCrowd:'be1ad93e13888294',hexRoster:'831b2ba581c6d80e'}
    assert.equal(hash.digest('hex').slice(0,16),baseline[id],id)
    assert.deepEqual(b,run(beginHex(scene)))
    const start=beginHex(scene).hex.cell
    const mirrored=scene.roster.map((u,i)=>spawn(199-start[i+1],
      u.side==='left'?'right':'left',u.role))
    const reverse=run(battle(...mirrored))
    assert.equal(reverse.step,b.step)
    assert.equal(reverse.result,({leftWin:'rightWin',rightWin:'leftWin'})[b.result]??b.result)
    if(id==='hexColumn') {
      assert.equal(first.size,16)
      assert.ok(Math.max(...first.values())<6*60)
    }
    if(id==='hexSummon') assert.ok(b.units.some(u=>u.owner))
    assert.ok(b.step<=3600)
  }
})

test('Packed hex · select, drag, play, reset and step',async()=>{
  const {get,canvas,tick}=await openSample('dist/developer.html',undefined)
  assert.equal(get('scenario').value,'hexRoster')
  get('seed').valueAsNumber=42
  get('seed').onchange()
  assert.equal(get('setup').disabled,false)
  canvas.onpointerdown({...point(cells[87]),isPrimary:true})
  canvas.onpointerup(point(cells[81]))
  assert.equal(get('scenario').value,'custom')
  get('play').onclick()
  tick(5000)
  assert.equal(get('time').textContent,'5.00s')
  get('reset').onclick()
  assert.equal(get('time').textContent,'0.00s')
  get('scenario').value='hexGuard'
  get('scenario').onchange()
  get('play').onclick()
  tick(11000)
  get('reset').onclick()
  get('step').onclick()
  assert.equal(get('time').textContent,'0.02s')
})

test('Hex · incoming axe keeps bottom guard on its row, then in-place windup',()=>{
  const b=beginHex(hexScene('hexGuard'))
  while(b.step<99) step(b)
  assert.equal(b.hex.cell[13],129)
  assert.equal(b.hex.travel[13],undefined)
  assert.equal(b.units[12].phase,'windup')
  assert.equal(b.units[12].target,2)
})

test('Hex · same-step approach prevents an unnecessary archer move',()=>{
  const b=battle(spawn(102,'left','archer'),spawn(109,'right'))
  step(b)
  assert.equal(b.hex.travel[2].to,108)
  assert.equal(b.hex.travel[1],undefined)
  while(b.step<19) step(b)
  assert.equal(b.units[0].phase,'windup')
})

test('Hex · equally short routes prefer forward, rear axes advance behind a full line',()=>{
  const duel=battle(spawn(104),spawn(126,'right'))
  step(duel)
  assert.equal(duel.hex.travel[1].to,105)
  const b=beginHex(hexScene('hexCrowd'))
  step(b)
  for(const u of b.units.filter(u=>u.role==='great_axe_warrior')) {
    assert.equal(b.hex.travel[u.id].to,b.hex.cell[u.id]+(u.side==='left'?1:-1))
  }
})

test('Hex · one seeded winner independent of traversal, loser rechecks on next tick',()=>{
  const winners=new Set()
  for(let seed=1;seed<=32;seed++) {
    const b=battle(spawn(104),spawn(106,'right'))
    b.seed=seed
    step(b)
    const winner=contest(seed,1,b.units.slice().reverse())
    winners.add(winner.id)
    assert.equal(b.hex.travel[winner.id].to,105)
    assert.equal(b.hex.travel[3-winner.id],undefined)
    step(b)
    assert.equal(b.hex.travel[3-winner.id],undefined)
  }
  assert.equal(winners.size,2)
})

test('Hex · assassin crosses blockers to last free cell and retains first critical',()=>{
  const b=battle(spawn(101,'left','assassin'),spawn(107,'right','archer'),spawn(106,'right'))
  step(b)
  assert.equal(b.hex.cell[1],105)
  while(b.step<15) step(b)
  assert.equal(b.units[0].crit,true)
  assert.ok(b.events.some(e=>e.kind==='hit'&&e.source===1&&e.value===34))
  assert.equal(b.units[2].hp/b.initial.right,66/185)
})

test('Hex · healing uses occupied cells, absolute HP and true cast range',()=>{
  const b=battle(spawn(101,'left','healer'),spawn(105),spawn(106),spawn(115,'right'))
  const [u,a,z]=b.units
  a.hp/=2
  z.hp/=4
  assert.equal(hexHeal(b.hex,u,b.units,4),a)
  assert.equal(hexHeal(b.hex,u,b.units,16),z)
  u.mana=60
  step(b)
  assert.equal(z.evergreen.length,1)
})

test('Hex · guard in both reported lineups advances twice and attacks without reversing',()=>{
  const shield=id=>spawn(id,'right','shield_guard')
  const small=[spawn(87),spawn(107),shield(112),shield(92),spawn(67),shield(132),shield(72),spawn(127)]
  const full=[...[87,107,67,127].map(n=>spawn(n)),...[84,104].map(n=>spawn(n,'left','archer')),
    ...[64,124].map(n=>spawn(n,'left','mage')),...[112,92,132,72].map(shield),
    ...[115,95,135,75].map(n=>spawn(n,'right','healer'))]
  for(const roster of [small,full]) {
    const b=battle(...roster),id=b.hex.cell.indexOf(92),moves=[]
    while(b.step<91) {
      step(b)
      const walk=b.hex.travel[id]
      if(walk?.start===b.step) moves.push([b.step,walk.to])
    }
    assert.deepEqual(moves,[[1,91],[46,90]])
    assert.ok(b.events.some(e=>e.kind==='start' && e.source===id && e.target===1))
  }
})

test('Hex · symmetric melee waits for landing even when one fighter wins the tile lottery',()=>{
  for(const seed of [1,2,7,42]) for(const z of [94,95]) {
    const roster=[spawn(84),spawn(z,'right')]
    for(const pair of [roster,roster.slice().reverse()]) {
      const starts=[],hits=[]
      const b=run(beginHex({seed,roster:pair}),state=>{
        for(const e of state.events) {
          if(e.kind==='start') {
            assert.ok(state.units.every(u=>!state.hex.travel[u.id]))
            starts.push(e.step)
          }
          if(e.kind==='hit') hits.push(e.step)
        }
      })
      assert.deepEqual(starts.slice(0,2),[181,181])
      assert.deepEqual(hits.slice(0,2),[205,205])
      assert.equal(b.result,'mutual')
    }
  }
})

test('Hex · slower guard holds for a faster equal-reach approach, equal speeds stay symmetric',()=>{
  const b=battle(spawn(104,'left','shield_guard'),spawn(64,'right'))
  step(b)
  assert.equal(b.hex.travel[2].to,84)
  assert.equal(b.hex.travel[1],undefined)
  while(b.step<19) step(b)
  assert.equal(b.units[0].phase,'windup')
  const pair=battle(spawn(104),spawn(64,'right'))
  step(pair)
  assert.deepEqual([pair.hex.travel[1].to,pair.hex.travel[2].to],[85,84])
})

test('B19 · default fireball hits only the interceptor, no splash or ground blast',()=>{
  const b=battle(spawn(104,'left','mage'),spawn(106,'right'),spawn(107,'right'),spawn(109,'right'))
  const effects={hits:[]}
  fire(b,b.units[0],b.units[3])
  for(let i=0;i<30 && b.shots.length;i++) advanceShots(b,b.units,effects)
  assert.deepEqual(effects.hits.map(h=>[h.target.id,h.raw]),[[2,7]])
  assert.equal(b.shots.length,0)
  assert.ok(!b.events.some(e=>e.kind==='blast'))
})

test('Touch targeting follows a moving unit, skips the dead and leaves distant empty cells clear',()=>{
  const b=battle(spawn(84),spawn(85),spawn(98,'right'))
  const rect={left:10,top:5,width:480,height:217.5}
  function tap(p) {
    const {clientX,clientY}=point(p)
    return touchFighter(b,rect,10+(clientX+60)/4,5+(clientY+90)/4)
  }
  assert.equal(tap(cells[84]),1)
  b.units[0].x+=.63
  const p={x:cells[84].x+.86,y:cells[84].y}
  assert.equal(tap(p),1)
  b.units[0].hp=0
  assert.equal(tap(p),2)
  assert.equal(tap(cells[91]),0)
})

test('B2.3 • adjacent opponents stay individually selectable at minimum landscape size',()=>{
  const rect={left:108,top:16,width:452,height:236}
  try {
    for(const seed of [0,210]) {
      const b=beginHex(schedule(seed)[0].scene)
      assert.equal(b.units.length,seed===0?4:19)
      assert.ok(b.units.some(u=>b.units.some(v=>u.side!==v.side && steps(b.hex.cell[u.id],b.hex.cell[v.id])===1)))
      for(const c of cells) {
        const x=rect.left+(c.x+camera(zoom).left)*rect.width*zoom/view.width
        const y=rect.top+(c.y+camera(zoom).top)*rect.height*zoom/view.height
        assert.equal(pickCell(rect,x,y),c)
        const id=b.hex.cell.indexOf(c.id)
        if(id>0) assert.equal(touchFighter(b,rect,Math.round(x),Math.round(y)),id)
      }
    }
  } finally {resize(20)}
})

test('Hex · shared future cell keeps individual target ties and never overrides current reach',()=>{
  resize(20)
  const b=battle(spawn(104),spawn(106,'right'),spawn(86,'right'))
  const [u,a,z]=b.units,cache=[],busy=new Set(b.hex.cell)
  const plan=()=>route(b.hex,u,[a,z],busy,true,cache)
  assert.equal(plan().target,a)
  assert.equal(plan().next,105)
  u.target=z.id
  assert.equal(plan().target,z)
  assert.equal(cache[105].target,a)
  b.hex.cell[u.id]=105
  b.hex.travel[z.id]={from:86,to:87,start:0,duration:36}
  assert.equal(plan().target,z)
})
