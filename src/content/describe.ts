import { t, type Key } from '../i18n/text.ts'
import { HZ } from '../simulation/rules.ts'
import type { Stats } from './types.ts'

export function describe(c: Stats): string {
  const s = c.mana?.skill
  if (s?.kind === 'power_arrow') return t(s.kind,{ damage:+(c.attack*s.multiplier).toFixed(2), percent:Math.round(s.currentHpRatio*100) })
  if (s?.kind === 'meteor') return t(s.kind,{ damage:s.damage, radius:s.radius, delay:s.delay/HZ })
  if (s?.kind === 'evergreen') return t(s.kind,{attack:c.attack, range:c.range, radius:s.range,
    amount:s.amount, ticks:s.ticks})
  if (s?.kind === 'summon') return t(s.kind,{ name:t(s.character as Key), limit:s.limit })
  if (c.critical && c.dash!==undefined) return t(c.critical.firstGuaranteed?'openingCritical':'critical', {
    dash:c.dash, chance:Math.round(c.critical.chance*100), multiplier:c.critical.multiplier
  })
  if(c.id==='swordsman') return t('swordDesc')
  if(c.id==='shield_guard') return t('guardDesc')
  if(c.id==='summoned_swordsman') return t('minionDesc')
  if(c.id==='great_axe_warrior') return t('axeDesc')
  return ''
}
