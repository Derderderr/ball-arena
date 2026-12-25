// Local A1 stress cases. Kept separate from the original 192-case matrix.
import { mkdirSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { config,field,version } from '../src/content/config.ts'
import { starters } from '../src/content/catalog.ts'
import { largeBattle,mirror,sceneOf } from '../src/debug/scenes.ts'
import { begin } from '../src/simulation/model.ts'
import { run } from '../src/simulation/battle.ts'
import { gap } from '../src/simulation/movement.ts'
import { HZ } from '../src/simulation/rules.ts'

const both=role=>sceneOf(Array(30).fill(role),Array(30).fill(role))
const cases={mixed:largeBattle(),summons:both('summoner'),guards:both('shield_guard'),dives:both('assassin')}
const opposite={leftWin:'rightWin',rightWin:'leftWin',mutual:'mutual',timeout:'timeout'}
const report=[]
function measure(scene) {
  const start=performance.now()
  let peak=0,overlap=0,firstViolation=null,maxLayers=0
  const b=run(begin(scene),b=>{
    const live=b.units.filter(u=>u.hp)
    peak=Math.max(peak,live.length)
    for(const a of live) {
      const r=config[a.role].radius
      if(!(a.x>=r && a.x<=field.width-r+1e-10 && a.y>=r && a.y<=field.height-r+1e-10)) throw Error('Invalid position at '+b.step)
      maxLayers=Math.max(maxLayers,a.evergreen?.length??0)
      if(a.side==='left') for(const v of live) if(v.side==='right' && Math.abs(v.x-a.x)<1.26) {
        overlap=Math.max(overlap,-gap(a,v))
        if(overlap>1/60000+1e-10) firstViolation??=[b.step,a.id,v.id]
      }
    }
  })
  return {steps:b.step,seconds:b.step/HZ,result:b.result,peak,overlap,firstViolation,maxLayers,ms:Math.round(performance.now()-start)}
}
for(const [name,scene] of Object.entries(cases)) {
  const a=measure(scene),b=measure(mirror(scene))
  console.log(name,a,b.result,b.steps)
  report.push({name,scene,base:a,mirror:b})
}
const duels={}
for(const other of starters.filter(role=>role!=='assassin')) {
  let wins=0
  for(let seed=1;seed<=24;seed++) {
    const b=run(begin(sceneOf(['assassin'],[other],seed)))
    if(b.result==='leftWin') wins++
  }
  duels[other]=wins
}
console.log('Assassin wins, left side, seeds 1–24',duels)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/scale.json',JSON.stringify({version,report,duels},null,2)+'\n')
for(const {name,base:a,mirror:b} of report) {
  assert.deepEqual([b.result,b.steps],[opposite[a.result],a.steps],name)
  assert.equal(a.firstViolation??b.firstViolation,null,name)
}
