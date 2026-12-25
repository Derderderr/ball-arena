import { catalog, type Role } from './catalog.ts'
import type { Character, Stats, Strike } from './types.ts'
import { HZ } from '../simulation/rules.ts'

export const version = { gameVersion:'a1', simulationVersion:6, contentVersion:3 } as const
export const teamLimit=100
export const field = { width:48, height:19.2, zone:19.2 }
export const tuning = {
  separationPasses:192,
  abandonGap:3, softLimit:.82, avoidance:.16, searchRadius:2, retry:15, spellRecovery:18
}

function sweep(c: Stats, windup: number, active: number, arc: number, inner: number, thickness: number): Character {
  const weapon: Strike = { kind:'sweep', arc:arc*Math.PI/180, inner, outer:c.radius+c.range, thickness }
  return {...c,reach:c.range,weapon,windup,active}
}
function shot(c: Stats, windup:number, speed:number, radius:number, blast?:number): Character {
  return {...c,windup,active:1,weapon:{kind:'shot',speed,radius,blast}}
}
const bolt = (c: Stats) => shot(c,18,10,.10)
export const config: Record<Role,Character> = {
  swordsman:sweep(catalog.swordsman,18,12,120,.48,.065),
  summoned_swordsman:sweep(catalog.summoned_swordsman,18,12,120,.24,.0325),
  great_axe_warrior:sweep(catalog.great_axe_warrior,48,20,180,.80,.16),
  assassin:sweep(catalog.assassin,10,8,95,.42,.07),
  shield_guard:{...catalog.shield_guard,reach:catalog.shield_guard.range,windup:22,active:12,
    weapon:{kind:'push',width:1,thickness:.08,reach:catalog.shield_guard.radius+catalog.shield_guard.range}},
  archer:shot(catalog.archer,14,14,.055),
  mage:shot(catalog.mage,24,9,.14,1),
  healer:bolt(catalog.healer),
  summoner:bolt(catalog.summoner)
}

export function timing(c: Character, speed = 1) {
  // Fit the strike into the shortest cycle. Fractional ticks go into recovery.
  const period=Math.floor(HZ*100/Math.round(c.rate*speed*100))
  const windup=Math.min(period-1,Math.round(c.windup/speed))
  const active=Math.min(period-windup,Math.max(1,Math.round(c.active/speed)))
  return {windup,active,period}
}
