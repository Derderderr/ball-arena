import test from 'node:test'
import assert from 'node:assert/strict'
import en from '../src/i18n/en.json' with {type:'json'}
import { openSample } from './packed.mjs'

test('Single HTML • load modules, start, pause, step, change scenario, replay, edit', async()=>{
  const {get,canvas,tick}=await openSample('dist/ball-arena.html')
  let now=0
  assert.equal(get('play').textContent,en.start)
  for(const id of ['assist','reduced','bars','collision','lines']) {
    get(id).checked=false
    get(id).onchange()
  }
  get('reviewA').onclick()
  get('play').onclick()
  tick(now+=1000)
  get('play').onclick()
  assert.equal(get('time').textContent,'1.00s')
  assert.ok(get('setup').disabled)
  tick(now+=1000)
  get('step').onclick()
  assert.equal(get('time').textContent,'1.02s')
  get('speed').value='4'
  get('play').onclick()
  for(let i=0;i<60;i++) tick(now+=100)
  assert.equal(get('result').textContent,en.rightWin)
  get('reviewB').onclick()
  get('play').onclick()
  tick(now+=10000)
  assert.equal(get('result').textContent,en.rightWin)
  get('scenario').value='crowd'
  get('scenario').onchange()
  get('play').onclick()
  for(let i=0;i<100;i++) tick(now+=100)
  assert.equal(get('result').textContent,en.rightWin)
  get('play').onclick()
  tick(now+=10000)
  assert.equal(get('result').textContent,en.rightWin)
  get('reset').onclick()
  assert.ok(!get('setup').disabled)
  get('seed').valueAsNumber=321
  get('seed').onchange()
  assert.equal(get('seed').value,'321')
  get('reviewA').onclick()
  canvas.onpointerdown({isPrimary:true,clientX:1140,clientY:360})
  canvas.onpointermove({isPrimary:true,clientX:1140,clientY:60})
  canvas.onlostpointercapture()
  get('play').onclick()
  tick(now+=10000)
  assert.equal(get('result').textContent,en.rightWin)
})
