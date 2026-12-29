import type { Battle, BattleEvent, Effects, Unit } from './model.ts'
import { HP, HZ, type Result } from './rules.ts'

export type Metric='damage'|'healing'|'taken'
type Entry=BattleEvent|{kind:'finish',step:number,result:Result}
export type Report={events:Entry[],healing:number[],taken:number[]}

// Only visible playback and the sandbox opt in. Never read this data for combat decisions.
export function track<T extends Battle>(battle:T):T {
  battle.report={events:[],healing:[],taken:[]}
  return battle
}

export function credit(report:Report,u:Unit,effects:Effects,total:number,heal:number,
  next:{hp:number,shield:number,credited:number},attacks:number,mitigation:number) {
  // hp' = hp + effective healing - credited damage, even on a lethal step.
  const effective=next.hp-u.hp+next.credited
  if(effective && heal) for(const {id,ticks} of effects.healers?.get(u.id)??[]) {
    report.healing[id]=(report.healing[id]??0)+effective*(ticks/heal)/HP
  }
  if(attacks) {
    const absorbed=u.shield-next.shield
    report.taken[u.id]=(report.taken[u.id]??0)+mitigation/HP+(absorbed+next.credited)/HP*(attacks/total)
  }
}

export function scores(b:Battle,metric:Metric) {
  const rows=b.units.map(u=>{
    const own=metric==='damage'?u.damage:b.report?.[metric][u.id]??0
    return {u,own,total:own}
  })
  // IDs are one-based and stable, including dead summons. Only aggregate direct contributions.
  for(const {u,own} of rows) if(u.owner) rows[u.owner-1].total+=own
  return rows
}

export function highlights(report:Report) {
  return report.events.filter(e=>e.kind==='death'||e.kind==='summon'||e.kind==='overtime'||e.kind==='finish')
    .map(e=>({...e,from:Math.max(0,e.step-2*HZ)}))
}
