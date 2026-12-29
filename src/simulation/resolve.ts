import { type Battle, type Unit, type Effects, record } from './model.ts'
import { HP, damage, disaster, outcome, OVERTIME, settle } from './rules.ts'
import { credit } from './report.ts'
import { config } from '../content/config.ts'

export function resolve(b:Battle,live:Unit[],effects:Effects) {
  const packets = new Map<number,{source:Unit,amount:number,raw:number}[]>()
  for (const {source,target,raw} of effects.hits) {
    const amount=damage(raw,config[target.role].defense)
    if(!amount) continue
    const group=packets.get(target.id)??[]
    group.push({source,amount,raw})
    packets.set(target.id,group)
    record(b,'hit',source,target,amount/HP)
  }
  for(const u of live) {
    const health=config[u.role].health
    const group=packets.get(u.id)??[]
    const storm=disaster(b.step,health,b.clock)
    const total=group.reduce((sum,hit)=>sum+hit.amount,storm)
    const heal=effects.healing.get(u.id)??0
    if(!total && !heal) continue
    const next=settle(u.hp,health*HP,u.shield,total,heal)
    for(const hit of group) hit.source.damage+=next.credited/HP*(hit.amount/total)
    if(b.report) {
      const mitigation=group.reduce((sum,h)=>sum+Math.max(0,Math.round(h.raw*HP)-h.amount),0)
      credit(b.report,u,effects,total,heal,next,total-storm,mitigation)
    }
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
  if(b.report) {
    for(const event of b.events) b.report.events.push(event)
    if(b.result) b.report.events.push({kind:'finish',step:b.step,result:b.result})
  }
}
