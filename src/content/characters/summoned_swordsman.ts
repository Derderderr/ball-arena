import type { Stats } from '../types.ts'
import { swordsman } from './swordsman.ts'

export const summoned_swordsman = {
  ...swordsman, id: 'summoned_swordsman', summonOnly: true,
  health: swordsman.health / 2, radius: swordsman.radius / 2,
  attack: swordsman.attack / 2, defense: swordsman.defense / 2, range: swordsman.range / 2
} as const satisfies Stats
