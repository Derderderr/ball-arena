import type { Stats } from '../types.ts'

export const assassin = {
  id:'assassin', health:60, defense:0, attack:18,
  rate:1.5, speed:3.6, range:1, radius:.5, dash:12,
  critical:{chance:.2, multiplier:2, firstGuaranteed:true}
} as const satisfies Stats
