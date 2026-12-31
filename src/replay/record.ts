import { matchWidth } from '../simulation/hex.ts'
import { defaults, type Settings } from '../debug/balance.ts'
import { lineupFile, readFile, settingsFile } from '../debug/files.ts'
import { matchClock, matchVersion, withinMatchLimit, type Finish } from '../match/battle.ts'
import { type Ticket, settlePrediction } from '../match/prediction.ts'
import type { Scene } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'

const version={...matchVersion,gameVersion:'a3',replayVersion:1}
export type Personal={ticket:Ticket|null,net:number,balance:number}
export type Replay={
  format:'ball-arena-replay',version:Omit<typeof version,'scheduleVersion'>&{scheduleVersion:1|2|3},group:string,round:number,at:number,
  lineup:ReturnType<typeof lineupFile>,settings:ReturnType<typeof settingsFile>,
  finish:Finish,personal?:Personal
}
export function groupId() {
  return Date.now().toString(36)+'-'+Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(36)).join('-')
}
export function capture(scene:Scene,{step,result}:Finish,group:string,round:number,
  personal?:Personal,settings:Settings=defaults):Replay {
  if(round) settings={...settings,arena:{...settings.arena,width:scene.width??matchWidth}}
  const replayVersion=round && settings.arena.width===20?{...version,scheduleVersion:2 as const}:version
  return {format:'ball-arena-replay',version:replayVersion,group,round,at:Date.now(),
    lineup:lineupFile({name:round?'Match':'Sandbox',scene,width:settings.arena.width}),
    settings:settingsFile(settings,'settings'),finish:{step,result},
    ...(personal?{personal:{ticket:personal.ticket,net:personal.net,balance:personal.balance}}:{})}
}

export class Incompatible extends Error {}
function check(value:unknown):asserts value {
  if(!value) throw Error('Invalid replay')
}
export function decode(text:string) {
  // A full 40-column sandbox lineup exceeds 64k with export indentation.
  check(text.length<=128000)
  const data:Replay=JSON.parse(text)
  check(data?.format==='ball-arena-replay' && data.version)
  for(const k of ['replayVersion','simulationVersion','contentVersion','clockVersion'] as const)
    if(data.version[k]!==version[k]) throw new Incompatible()
  const {group,round,at,finish,personal}=data
  check(typeof group==='string' && /^[a-z0-9-]{1,64}$/.test(group))
  check(Number.isSafeInteger(at) && at>0 && at<8640000000000000)
  check(Number.isInteger(round) && round>=0 && round<=8)
  check(data.settings.kind==='settings')
  const settings=readFile(JSON.stringify(data.settings),defaults)
  const {scene,width}=readFile(JSON.stringify(data.lineup))
  check(width===settings.arena.width)
  check(Number.isInteger(finish.step) && finish.step>0 && finish.step<=(round?matchClock.limit:settings.arena.endAt*HZ))
  check(['leftWin','rightWin','mutual','timeout'].includes(finish.result))
  if(round) {
    check(withinMatchLimit(scene))
    const expected=data.version.scheduleVersion
    check(expected===1 || expected===2 || expected===3)
    check(width===(expected===3?matchWidth:20))
    scene.width=width
    const standard={...defaults,arena:{...defaults.arena,width}}
    check(JSON.stringify(settingsFile(settings,'settings'))===JSON.stringify(settingsFile(standard,'settings')))
    check(personal && Number.isSafeInteger(personal.balance) && personal.balance>=0)
    const ticket=personal.ticket
    if(ticket!==null) {
      check(['left','right','draw'].includes(ticket.choice) && Number.isSafeInteger(ticket.amount) &&
        Number.isSafeInteger(ticket.balance) && ticket.amount>0 && ticket.amount<=ticket.balance)
    }
    check(settlePrediction(ticket,finish.result).net===personal.net)
    if(ticket) check(personal.balance===ticket.balance+personal.net)
  } else check(personal===undefined)
  return {data,scene,settings}
}
