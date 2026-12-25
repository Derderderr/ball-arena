import { writeFileSync,mkdirSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { version } from '../src/content/config.ts'
import { starters } from '../src/content/catalog.ts'
import { scenes,sceneOf,review,mirror } from '../src/debug/scenes.ts'
import { begin,totals } from '../src/simulation/model.ts'
import { run } from '../src/simulation/battle.ts'
import { HZ,LIMIT } from '../src/simulation/rules.ts'
import { gap } from '../src/simulation/movement.ts'

const suites={reviewA:review(6),reviewB:review(1),...scenes,
  care:sceneOf(['healer','healer'],['healer','healer']),
  swarm:sceneOf(Array(10).fill('summoner'),Array(10).fill('summoner')),
  sustain:sceneOf(['shield_guard','healer'],['shield_guard','healer'])}
for(const [i,l] of starters.entries()) for(const r of starters.slice(i)) suites[l+'-'+r]=sceneOf([l],[r])

const report=[]
function measure(name,variant,scene) {
  const events=[], waiting=[], stalled=new Set(), firstAction=new Set(), firstTargets=[]
  let peak=0, lastImpact=0, maxQuiet=0, overlap=0
  const start=performance.now()
  const b=run(begin(scene),state=>{
    const live=state.units.filter(u=>u.hp)
    peak=Math.max(peak,live.length)
    for(const u of live) {
      if(!Number.isFinite(u.x+u.y+u.hp+u.mana+u.damage)) throw Error(name+': invalid state')
      if(state.step===1) firstTargets.push(u.target)
      if(u.phase==='idle' && u.previous.x===u.x && u.previous.y===u.y) {
        waiting[u.id]=(waiting[u.id]||0)+1
        if(waiting[u.id]>=HZ*3) stalled.add(u.id)
      } else waiting[u.id]=0
      for(const v of live) if(v.id>u.id && v.side!==u.side && Math.abs(v.x-u.x)<1.26) {
        overlap=Math.max(overlap,-gap(u,v))
      }
    }
    for(const e of state.events) {
      if(e.kind==='attack') firstAction.add(e.source)
      if(e.kind==='hit') lastImpact=state.step
      events.push(e)
    }
    maxQuiet=Math.max(maxQuiet,state.step-lastImpact)
    if(state.step>LIMIT) throw Error(name+': exceeded step limit')
  })
  const ms=performance.now()-start
  const count=kind=>events.filter(e=>e.kind===kind).length
  return {name,variant,scene,ms:+ms.toFixed(2),steps:b.step,seconds:+(b.step/HZ).toFixed(3),result:b.result,
    left:totals(b,'left'),right:totals(b,'right'),firstHit:events.find(e=>e.kind==='hit')?.step??null,
    maxQuiet,stalled:[...stalled],peak,overlap,firstTargets,
    neverAttacked:scene.roster.flatMap((_,i)=>firstAction.has(i+1)?[]:[i+1]),
    overtime:!!count('overtime'), attacks:count('attack'), misses:count('miss'),
    blocks:count('blocked'),casts:count('summon'),hits:count('hit'),heals:count('heal'),evergreen:count('evergreen'),regen:count('regen'),
    decisive: name.startsWith('review')?events.filter(e=>['death','meteor','heal'].includes(e.kind)||
      (e.kind==='hit' && e.source===2 && e.value>=19)):undefined}
}
for(const [name,scene] of Object.entries(suites)) {
  const moved=structuredClone(scene)
  moved.roster[0].y+=.35
  for(const [key,s] of Object.entries({base:scene,mirror:mirror(scene),position:moved,seed:{...scene,seed:47}})) {
    report.push(measure(name,key,s))
  }
}
const invert={leftWin:'rightWin',rightWin:'leftWin',mutual:'mutual',timeout:'timeout'}
for(const [label,set] of [['all',report],['1v1 grid',report.filter(r=>r.name.includes('-'))],['extra duel',report.filter(r=>r.name==='duel')],['teams',report.filter(r=>r.scene.roster.length>2)]]) {
  const sorted=set.map(r=>r.seconds).sort((a,b)=>a-b)
  console.log(label,{n:set.length,median:(sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2,inTarget:set.filter(r=>r.steps>=15*HZ && r.steps<=30*HZ).length,min:sorted[0],max:sorted.at(-1),
    overtime:set.filter(r=>r.overtime).length,mutual:set.filter(r=>r.result==='mutual').length,
    timeout:set.filter(r=>r.result==='timeout').length,stalled:set.filter(r=>r.stalled.length).length,
    quiet:set.filter(r=>r.maxQuiet>300).length,noHits:set.filter(r=>!r.hits).length,
    neverAttacked:set.filter(r=>r.neverAttacked.length).length,
    misses:set.reduce((n,r)=>n+r.misses,0),blocks:set.reduce((n,r)=>n+r.blocks,0),
    peak:Math.max(...set.map(r=>r.peak)),overlap:Math.max(...set.map(r=>r.overlap)),
    ms:Math.round(set.reduce((n,r)=>n+r.ms,0))})
}
for(let k=1;k<4;k++) {
  const changed=report.filter((r,i)=>{
    if(i%4!==k) return false
    const base=report[i-k]
    return r.result!==(k===1?invert[base.result]:base.result)
  })
  console.log(report[k].variant,changed.map(r=>r.name))
}
for(const r of report) if((r.variant==='base'&&!r.name.includes('-'))||r.stalled.length||r.maxQuiet>300) console.log(r.name,r.variant,r.result,r.seconds,r.maxQuiet,r.stalled,r.neverAttacked,r.misses,r.peak)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/batch.json',JSON.stringify({version,report},null,2)+'\n')
