import type { Stats } from '../types.ts'
import { HZ } from '../../simulation/rules.ts'

export const mage = {
  id:'mage', health:80, defense:0, attack:7, rate:.8, speed:2, range:5, radius:.5,
  mana:{ max:100, initial:0, perSecond:20, perAttack:0,
    skill:{kind:'meteor', damage:20, radius:2, delay:HZ} }
} as const satisfies Stats
