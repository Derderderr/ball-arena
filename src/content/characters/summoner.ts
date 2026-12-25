import type { Stats } from '../types.ts'
import { summoned_swordsman } from './summoned_swordsman.ts'

export const summoner = {
  id:'summoner', health:85, defense:0, attack:5, rate:1, speed:2.2, range:4, radius:.5,
  mana:{ max:120, initial:0, perSecond:20, perAttack:0,
    skill:{kind:'summon', character:summoned_swordsman.id, limit:2} }
} as const satisfies Stats
