import test from 'node:test'
import assert from 'node:assert/strict'
import en from '../src/i18n/en.json' with {type:'json'}
import { openSample } from './packed.mjs'

test('Offline HTML starts in hex mode, resets and replays without a fragment',async()=>{
  const {get,tick}=await openSample('dist/ball-arena.html')
  assert.equal(get('scenario').value,'hexRoster')
  for(const id of ['assist','reduced','bars','collision','lines']) {
    get(id).checked=false
    get(id).onchange()
  }
  get('play').onclick()
  tick(1000)
  get('play').onclick()
  assert.equal(get('time').textContent,'1.00s')
  assert.ok(get('setup').disabled)
  get('step').onclick()
  assert.equal(get('time').textContent,'1.02s')
  get('speed').value='4'
  get('play').onclick()
  tick(12000)
  assert.equal(get('result').textContent,en.leftWin)
  get('play').onclick()
  assert.equal(get('time').textContent,'0.00s')
  get('reset').onclick()
  assert.equal(get('setup').disabled,false)
})
