import type { Stats } from '../types.ts'
export const swordsman = {
  id: 'swordsman', health: 100, defense: 2, attack: 10,
  rate: 1, speed: 2.5, range: .6, radius: .5
} as const satisfies Stats
