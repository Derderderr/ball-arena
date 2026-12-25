export type Strike = {
  kind: 'sweep'
  arc: number
  inner: number
  outer: number
  thickness: number
}
export type Shot = {
  kind: 'shot'
  speed: number
  radius: number
  blast?: number
}
export type Skill =
  | { kind: 'power_arrow', multiplier:number, currentHpRatio:number }
  | { kind: 'meteor', damage: number, radius: number, delay: number }
  | { kind: 'evergreen', amount:number, range:number, ticks:number }
  | { kind: 'summon', character: string, limit: number }

export type Stats = {
  id: string
  health: number
  defense: number
  attack: number
  rate: number
  speed: number
  range: number
  radius: number
  healingAttack?:boolean
  shield?: number
  summonOnly?: boolean
  mana?: { max: number, initial: number, perSecond: number, perAttack: number, skill: Skill }
  dash?: number
  critical?: { chance: number, multiplier: number, firstGuaranteed?: boolean }
}

export type Character = Stats & {
  weapon: Strike | Shot | {kind:'push', width:number, thickness:number, reach:number}
  reach?: number
  windup: number
  active: number
}
