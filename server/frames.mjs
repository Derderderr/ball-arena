import { beginMatchBattle } from '../src/match/battle.ts'
import { run } from '../src/simulation/battle.ts'
import { track } from '../src/simulation/report.ts'
import { HZ } from '../src/simulation/rules.ts'

const interval=HZ/10

// Only drawing data crosses the wire. Never send the scene, RNG, or simulation report log.
export function frame(b,events=[]) {
  const {step,result,initial,clock,shots,meteors,report}=b
  const units=b.units.map(u=>{
    const {id,role,side,x,y,previous,facing,hp,shield,mana,owner,damage,phase,age,target,lastStrike,crit}=u
    return {id,role,side,x,y,previous,facing,hp,shield,mana,owner,damage,phase,age,target,lastStrike,
      crit:crit && events.some(e=>e.kind==='hit' && e.source===id),
      evergreen:u.evergreen?.map(()=>({}))}
  })
  return JSON.stringify({step,result,initial,clock,shots,meteors,units,hex:{cell:b.hex.cell},
    report:report && {healing:report.healing,taken:report.taken},events})
}

export function compute(scene) {
  const b=track(beginMatchBattle(scene))
  const frames=[frame(b)]
  let recent=[]
  run(b,state=>{
    recent.push(...state.events)
    if(state.step%interval===0 || state.result) {
      recent=recent.filter(e=>state.step-e.step<24)
      frames.push(frame(state,recent))
    }
  })
  return {frames,finish:{step:b.step,result:b.result}}
}

export function visibleFrame(frames,view) {
  if(view.finish) return frames.at(-1)
  return frames[Math.floor((view.battleStep??0)/interval)]
}
