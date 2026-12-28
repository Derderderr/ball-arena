import { type Battle, type Unit, type Effects, record } from './model.ts'
import { HP, damage, disaster, outcome, OVERTIME, settle } from './rules.ts'
import { config } from '../content/config.ts'

export function resolve(b:Battle,live:Unit[],effects:Effects) {
  const packets = new Map<number,{source:Unit,amount:number}[]>()
  for (const {source,target,raw} of effects.hits) {
    const amount=damage(raw,config[target.role].defense)
    if(!amount) continue
    const group=packets.get(target.id)??[]
    group.push({source,amount})
    packets.set(target.id,group)
    record(b,'hit',source,target,amount/HP)
  }
  for(const u of live) {
    const health=config[u.role].health
    const group=packets.get(u.id)??[]
    const total=group.reduce((sum,hit)=>sum+hit.amount,disaster(b.step,health,b.clock))
    const heal=effects.healing.get(u.id)??0
    if(!total && !heal) continue
    const next=settle(u.hp,health*HP,u.shield,total,heal)
    for(const hit of group) hit.source.damage+=next.credited/HP*(hit.amount/total)
    if(u.shield && !next.shield) record(b,'break',u)
    u.hp=next.hp
    u.shield=next.shield
    if(!u.hp) {
      delete u.evergreen
      record(b,'death',u)
    }
  }
  b.units.push(...effects.births)
  b.result=outcome(b.step,b.units.some(u=>u.hp && u.side==='left'),b.units.some(u=>u.hp && u.side==='right'),b.clock)
  if(!b.result && b.step===(b.clock?.overtime??OVERTIME)) record(b,'overtime',live[0])
}
