import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('B1.2 • packed client excludes room, scheduler, bots and debug tools',()=>{
  const html=readFileSync('dist/online.html','utf8')
  const keys=Object.keys(JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]).imports)
  assert.ok(keys.includes('arena/online/client.ts'))
  assert.doesNotMatch(keys.join(','),/arena\/(bots|debug)\/|match\/(room|battle|schedule)\.ts/)
  assert.doesNotMatch(html,/\{\{\w+\}\}/)
  assert.doesNotMatch(readFileSync('dist/ball-arena.html','utf8'),/arena\/online\//)
})

test('B1.2 • file URLs offer launch instructions, only the local service enables joining',async()=>{
  const {openSample}=await import('./packed.mjs')
  const open=url=>openSample('dist/online.html',undefined,'online',7,undefined,new URL(url))
  const file=await open('file:///dist/online.html')
  assert.equal(file.get('joinForm').hidden,true)
  assert.equal(file.get('startHelp').hidden,false)
  assert.doesNotThrow(()=>file.get('joinForm').onsubmit({preventDefault(){}}))
  const local=await open('http://127.0.0.1:48113/')
  assert.equal(local.get('joinForm').hidden,false)
  assert.equal(local.get('startHelp').hidden,true)
})
