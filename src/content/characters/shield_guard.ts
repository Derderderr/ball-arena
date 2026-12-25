import type { Stats } from '../types.ts'

export const shield_guard = {
  id:'shield_guard', health:125, shield:20, defense:3, attack:10, rate:.8, speed:2, range:.5, radius:.625
} as const satisfies Stats
