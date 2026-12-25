import { swordsman } from './characters/swordsman.ts'
import { summoned_swordsman } from './characters/summoned_swordsman.ts'
import { archer } from './characters/archer.ts'
import { assassin } from './characters/assassin.ts'
import { shield_guard } from './characters/shield_guard.ts'
import { great_axe_warrior } from './characters/great_axe_warrior.ts'
import { mage } from './characters/mage.ts'
import { healer } from './characters/healer.ts'
import { summoner } from './characters/summoner.ts'
import type { Stats } from './types.ts'

export const catalog = {
  swordsman, shield_guard, archer, great_axe_warrior, mage, assassin, healer, summoner,
  summoned_swordsman
} as const satisfies Record<string, Stats>
export type Role = keyof typeof catalog
export type Starter = Exclude<Role, 'summoned_swordsman'>
export const starters = (Object.keys(catalog) as Role[]).filter(
  (key): key is Starter => !('summonOnly' in catalog[key]))
