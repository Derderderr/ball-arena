export const HZ = 60
export let OVERTIME = 30 * HZ
export let LIMIT = 60 * HZ
// 1 HP = 1,800,000 ticks. Integrate the linear rate over each overtime step.
export const HP = 1_800_000
export type Side = 'left' | 'right'
export type Result = 'leftWin' | 'rightWin' | 'mutual' | 'timeout'

export function clockRules(storm:number,end:number,initialPercent:number,growthPercent:number) {
  return Object.freeze({
    overtime:storm*HZ,limit:end*HZ,
    base:initialPercent*HP/(100*HZ),
    growth:growthPercent*HP/(200*HZ*HZ)
  })
}
export type Clock=ReturnType<typeof clockRules>
let sandbox=clockRules(30,60,2,.4)
export function setClock(storm:number,end:number,initialPercent:number,growthPercent:number) {
  sandbox=clockRules(storm,end,initialPercent,growthPercent)
  OVERTIME=sandbox.overtime
  LIMIT=sandbox.limit
}

export function disaster(step:number,maxHealth:number,clock=sandbox):number {
  const n=step-clock.overtime
  return n<=0?0:Math.round(maxHealth*(clock.base+clock.growth*(2*n-1)))
}

export function outcome(step:number,left:boolean,right:boolean,clock=sandbox):Result|null {
  if (!left || !right) return left ? 'leftWin' : right ? 'rightWin' : 'mutual'
  return step>=clock.limit?'timeout':null
}

export function damage(raw: number, defense: number): number {
  return raw > 0 ? Math.round(Math.max(1, raw - defense) * HP) : 0
}

// All inputs are integer HP ticks. Include the entire same-step heal
// before capping health or damage credit. Zero HP from a previous step is final.
export function settle(hp: number, max: number, shield: number, total: number, heal: number) {
  if (!hp) return { hp, shield, credited: 0 }
  const spill = Math.max(0, total - shield)
  return {
    hp: Math.min(max, Math.max(0, hp + heal - spill)),
    shield: Math.max(0, shield - total),
    credited: Math.min(hp + heal, spill)
  }
}
