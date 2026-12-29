import { teamLimit, version } from '../content/config.ts'
import { begin, type Scene } from '../simulation/model.ts'
import { run } from '../simulation/battle.ts'
import { clockRules, type Result } from '../simulation/rules.ts'
import { scheduleVersion } from './schedule.ts'

export const matchVersion=Object.freeze({...version,gameVersion:'a2',scheduleVersion,clockVersion:1})
export const matchClock=clockRules(60,120,1,2)
export function withinMatchLimit(scene:Scene) {
  const left=scene.roster.filter(u=>u.side==='left').length
  return left<=teamLimit && scene.roster.length-left<=teamLimit
}
export function beginMatchBattle(scene:Scene) {
  if(!withinMatchLimit(scene)) throw Error('Match roster limit')
  return {...begin(scene,matchClock),matchVersion}
}
export type Finish={step:number,result:Result}
// The local runner completes immediately. A delayed runner may report pending
// on poll. Only the room has access to the private finish step and result.
export type Prepare=(scene:Scene)=>()=>Finish|null
export const prepare:Prepare=scene=>{
  const {step,result}=run(beginMatchBattle(scene))
  if(!result) throw Error('Missing result')
  return ()=>({step,result})
}
