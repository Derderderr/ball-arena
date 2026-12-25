import type { Stats } from '../types.ts'

export const archer = {
  id:'archer', health:85, defense:0, attack:7, rate:1.25, speed:2.2, range:6, radius:.5,
  mana:{
    max:90, initial:0, perSecond:0, perAttack:30,
    skill:{kind:'power_arrow',multiplier:2,currentHpRatio:.1}
  }
} as const satisfies Stats
