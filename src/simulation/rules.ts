export const HZ = 60
export let OVERTIME = 30 * HZ
export let LIMIT = 60 * HZ
// 1 HP = 1,800,000 ticks. Integral of 0.02 + 0.004 t over step n
// in overtime is (600 + 2*n - 1) / 1,800,000 of maximum HP.
export const HP = 1_800_000
export type Side = 'left' | 'right'
export type Result = 'leftWin' | 'rightWin' | 'mutual' | 'timeout'

let base=600,growth=1
export function setClock(storm:number,end:number,initialPercent:number,growthPercent:number) {
  OVERTIME=storm*HZ
  LIMIT=end*HZ
  base=initialPercent*HP/(100*HZ)
  growth=growthPercent*HP/(200*HZ*HZ)
}

export function disaster(step: number, maxHealth: number): number {
  const n = step - OVERTIME
  return n <= 0 ? 0 : Math.round(maxHealth*(base+growth*(2*n-1)))
}

export function outcome(step: number, left: boolean, right: boolean): Result | null {
  if (!left || !right) return left ? 'leftWin' : right ? 'rightWin' : 'mutual'
  return step >= LIMIT ? 'timeout' : null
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
