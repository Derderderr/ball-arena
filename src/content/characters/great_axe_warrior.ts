import type { Stats } from '../types.ts'

export const great_axe_warrior = {
  id:'great_axe_warrior', health:140, defense:1, attack:22,
  rate:.5, speed:1.4, range:1, radius:.5
} as const satisfies Stats
