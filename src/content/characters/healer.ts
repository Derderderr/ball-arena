import type { Stats } from '../types.ts'

const range=4
export const healer = {
  id:'healer', health:90, defense:0, attack:7, rate:1, speed:2.2, range, radius:.5,
  healingAttack:true,
  mana:{
    max:60, initial:0, perSecond:20, perAttack:0,
    skill:{kind:'evergreen', amount:5, range:4*range, ticks:3}
  }
} as const satisfies Stats
