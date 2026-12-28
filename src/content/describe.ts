import { t, type Key } from '../i18n/text.ts'
import { HZ } from '../simulation/rules.ts'
import type { Character, Stats } from './types.ts'

export function describe(c: Stats & {weapon?:Character['weapon']}): string {
  const s = c.mana?.skill
  if (s?.kind === 'power_arrow') return t(s.kind,{ damage:+(c.attack*s.multiplier).toFixed(2), percent:Math.round(s.currentHpRatio*100) })
  if (s?.kind === 'meteor') {
    const blast=c.weapon?.kind==='shot'?c.weapon.blast:0
    const basic=blast?t('fireballArea',{area:blast+1}):t('fireballSingle')
    const coverage=s.radius?t('areaTiles',{tiles:1+3*s.radius*(s.radius+1)}):t('areaCenter')
    return t(s.kind,{basic,damage:s.damage,area:s.radius+1,coverage,delay:s.delay/HZ})
  }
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
