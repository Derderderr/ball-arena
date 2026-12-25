import test from 'node:test'
import assert from 'node:assert/strict'
import { rotate, sweptHit, intercept, contact } from '../src/simulation/geometry.ts'

const zero = {x:0,y:0}
test('B04 • tangent, moving targets, initial overlap, no future turn', () => {
  assert.equal(contact({x:-2,y:1},{x:4,y:0},1),.5)
  assert.equal(contact({x:-2,y:1.001},{x:4,y:0},1),null)
  assert.equal(contact({x:-2,y:0},{x:4,y:0},1),.25)
  assert.equal(contact({x:2,y:0},{x:4,y:0},1),null)
  assert.equal(contact(zero,zero,1),0)
  assert.deepEqual(intercept({x:4,y:0},{x:0,y:3},5),{x:4,y:3})
})
test('B06 • fast rotation crosses a small circle between rendered frames', () => {
  const edge = f => ({a:zero,b:rotate({x:1,y:0},(f-.5)*Math.PI),radius:.01})
  assert.equal(sweptHit(edge,{x:.5,y:.2},zero,.01,Math.PI),true)
  assert.equal(sweptHit(edge,{x:1.1,y:0},zero,.01,Math.PI),false)
})
test('B02 • same location at different times does not count', () => {
  const blade = f => ({a:{x:f,y:0},b:{x:f,y:.1},radius:.01})
  assert.equal(sweptHit(blade,{x:.5,y:0},{x:1,y:0},.05,1),false)
  assert.equal(sweptHit(blade,{x:.25,y:0},{x:0,y:0},.05,1),true)
})
