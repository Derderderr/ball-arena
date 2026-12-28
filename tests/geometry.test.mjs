import test from 'node:test'
import assert from 'node:assert/strict'
import { intercept, contact } from '../src/simulation/geometry.ts'

const zero = {x:0,y:0}
test('B04 • tangent, moving targets, initial overlap, no future turn', () => {
  assert.equal(contact({x:-2,y:1},{x:4,y:0},1),.5)
  assert.equal(contact({x:-2,y:1.001},{x:4,y:0},1),null)
  assert.equal(contact({x:-2,y:0},{x:4,y:0},1),.25)
  assert.equal(contact({x:2,y:0},{x:4,y:0},1),null)
  assert.equal(contact(zero,zero,1),0)
  assert.deepEqual(intercept({x:4,y:0},{x:0,y:3},5),{x:4,y:3})
})
