import test from 'node:test'
import assert from 'node:assert/strict'
import { Mixer, cue, waveform } from '../src/rendering/audio.ts'
import { begin } from '../src/simulation/model.ts'
import { step } from '../src/simulation/battle.ts'
import { scenes } from '../src/debug/scenes.ts'
import { openSample } from './packed.mjs'

class Context {
  state='running'
  sampleRate=48000
  currentTime=0
  gains=[]
  pans=[]
  started=[]
  createGain(){
    const gain={schedule:[],cancelScheduledValues(){this.schedule=[]},
      setTargetAtTime(value,time){this.value=value;this.schedule.push([value,time])}}
    this.gains.push(gain)
    return {gain,connect(){}}
  }
  createStereoPanner(){
    const pan={}
    this.pans.push(pan)
    return {pan,connect(){}}
  }
  createBuffer(_,length){return {getChannelData:()=>new Float32Array(length)}}
  createBufferSource(){
    const node={connect:to=>to,start:()=>this.started.push(node),stop(){this.stopped=true}}
    return node
  }
}

test('Only confirmed hits play impacts and patches fade to silence',()=>{
  const b=begin(scenes.hexRoster)
  for(const kind of ['start','cancel','miss','attack','blocked','regen'])
    assert.equal(cue(b,{kind}),undefined)
  const names=new Set(b.units.map(u=>cue(b,{kind:'hit',source:u.id})))
  assert.equal(names.size,6)
  for(const name of [...names,'dash','blast','evergreen','finish','tap','overtime']){
    const data=waveform(name,44100)
    assert.ok(data.every(v=>Math.abs(v)<.32))
    assert.ok(data.some(v=>Math.abs(v)>.01))
    assert.equal(Math.abs(data[0]),0)
    assert.ok(Math.abs(data.at(-1))<1e-6)
  }
})

test('Crowd merges across steps, caps voices, reserves alerts and clears cooldowns',()=>{
  const ctx=new Context(), mix=new Mixer(ctx)
  const b=begin(scenes.hexRoster)
  b.events=['dash','dash','death','heal','summon','break'].map(kind=>({kind,x:1}))
  mix.collect(b)
  mix.collect(b)
  mix.flush()
  assert.equal(ctx.started.length,3)
  assert.ok(ctx.pans.every(p=>p.value<0))
  b.events=['blast','power_arrow','meteor','overtime'].map(kind=>({kind,x:40}))
  mix.collect(b)
  mix.flush()
  assert.equal(ctx.started.length,6)
  assert.equal(ctx.pans.length,5)
  mix.clear()
  assert.ok(ctx.started.every(n=>n.stopped))
  mix.levels(70,0,25,80,false)
  mix.collect(b)
  mix.flush()
  assert.equal(ctx.started.length,10)
  assert.equal(ctx.pans.length,5)
  assert.deepEqual(ctx.gains.map(g=>g.value),[.7,0,.8,.25])
})

test('Seed 7 • sound on and off match every step through All classes',()=>{
  const ctx=new Context(), mix=new Mixer(ctx)
  const a=begin(scenes.hexRoster), b=begin(scenes.hexRoster)
  while(!a.result){
    step(a)
    step(b)
    ctx.currentTime=b.step/60
    mix.collect(b)
    mix.flush()
    assert.deepEqual(a,b)
  }
  assert.equal(b.step,2238)
  assert.equal(b.result,'leftWin')
  assert.ok(ctx.started.length>100)
})

test('Packed controls • mute stops active sound, reset and replay do not leak voices',async()=>{
  let ctx
  const {get,tick}=await openSample('dist/ball-arena.html',class extends Context {
    constructor(){super();ctx=this}
  })
  get('mix').value='quiet'
  get('mix').onchange()
  get('mute').checked=false
  get('play').onclick()
  assert.deepEqual(ctx.gains.map(g=>g.value),[.45,.35,.85,.45])
  tick(100)
  assert.ok(ctx.started.length>=2)
  get('mute').checked=true
  get('mute').onchange()
  const n=ctx.started.length
  assert.ok(ctx.started.every(v=>v.stopped))
  tick(1200)
  assert.equal(ctx.started.length,n)
  get('mute').checked=false
  get('mute').onchange()
  assert.equal(ctx.started.length,n+1)
  get('reset').onclick()
  assert.ok(ctx.started.every(v=>v.stopped))
  get('play').onclick()
  assert.equal(ctx.started.length,n+2)
  get('masterVolume').value='0'
  get('masterVolume').oninput()
  assert.equal(ctx.gains[0].value,0)
  assert.equal(get('mix').value,'manual')
})

test('Packed controls • denied audio initialization leaves battle playable',async()=>{
  const {get,tick}=await openSample('dist/ball-arena.html',class {constructor(){throw Error('denied')}})
  get('mute').checked=false
  get('play').onclick()
  tick(1000)
  assert.equal(get('noAudio').hidden,false)
  assert.equal(get('time').textContent,'1.00s')
})

test('Simultaneous attacks on opposite sides stay centered even when iteration order changes',()=>{
  const ctx=new Context(), mix=new Mixer(ctx)
  const b=begin(scenes.hexRoster)
  for(const xs of [[1,47],[47,1]]) {
    b.events=xs.map(x=>({kind:'dash',x}))
    mix.collect(b)
    mix.flush()
    mix.clear()
  }
  assert.equal(ctx.started.length,2)
  assert.ok(ctx.pans.every(p=>Math.abs(p.value)<1e-6))
})

test('A full crowd of ordinary impacts cannot mask a new meteor warning',()=>{
  const ctx=new Context(), mix=new Mixer(ctx), b=begin(scenes.hexRoster)
  b.events=b.units.map(u=>({kind:'hit',source:u.id,x:12}))
  mix.collect(b)
  mix.flush()
  ctx.currentTime=.02
  mix.collect(b)
  mix.flush()
  const before=ctx.started.length
  ctx.currentTime=.04
  b.events=[{kind:'meteor',x:24}]
  mix.collect(b)
  mix.flush()
  assert.equal(ctx.started.length,before+1)
  assert.ok(ctx.started.filter(n=>!n.stopped).length<=5)
})

test('Overtime ducks combat, respects volume changes, and clears automation on reset',()=>{
  const ctx=new Context(), mix=new Mixer(ctx), b=begin(scenes.hexRoster)
  const battle=ctx.gains[1]
  mix.levels(70,80,65,90,true)
  b.events=[{kind:'overtime',x:0}]
  mix.collect(b)
  mix.flush()
  assert.deepEqual(battle.schedule,[[.8*.4,0],[.8,.24]])
  ctx.currentTime=.1
  mix.levels(70,0,65,90,true)
  assert.deepEqual(battle.schedule,[[0,.1],[0,.24]])
  mix.clear()
  assert.deepEqual(battle.schedule,[])
  assert.equal(battle.value,0)
  mix.levels(70,80,65,0,true)
  mix.collect(b)
  mix.flush()
  assert.deepEqual(battle.schedule,[[.8,.1]])
})
