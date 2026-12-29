import type { Battle, Unit } from '../simulation/model.ts'
import { config, timing, tuning } from '../content/config.ts'
import { HZ } from '../simulation/rules.ts'
import { scores, type Metric } from '../simulation/report.ts'
import { step } from '../simulation/battle.ts'

export type Stat=Metric|'dps'|'hps'|'survival'|'firstAttack'
export type Entry=NonNullable<Battle['report']>['events'][number]

export function cooldown(u:Unit) {
  if(!u.hp || u.phase==='idle') return 0
  if(u.phase==='cast') return tuning.spellRecovery-u.age
  if(u.phase==='recover') return u.recovery-u.age
  const c=config[u.role]
  const period=Math.floor((HZ*100+u.carry)/Math.round(c.rate*100))
  return period-u.age-(u.phase==='active'?timing(c).windup:0)
}

export function matches(e:Entry,actor:number,kind:string) {
  if(kind && e.kind!==kind) return false
  if(!actor) return true
  return e.kind!=='finish' && e.kind!=='overtime' && (actor===e.source || actor===e.target)
}

// Real time is a local diagnostic only. It must never affect battle state or step count.
export class Inspection {
  costs:number[]=[]
  elapsed=0
  peak=0
  private born=new Map<number,number>()
  private dead=new Map<number,number>()
  private first=new Map<number,number>()
  advance(b:Battle) {
    if(b.result) return
    const start=performance.now()
    step(b)
    const cost=performance.now()-start
    this.costs.push(cost)
    this.elapsed+=cost
    this.peak=Math.max(this.peak,cost)
    for(const e of b.events) {
      if(e.kind==='summon') this.born.set(e.target,b.step)
      if(e.kind==='death') this.dead.set(e.source,b.step)
      if(e.kind==='attack' && !this.first.has(e.source)) this.first.set(e.source,b.step)
    }
  }
  rank(b:Battle,stat:Stat) {
    const metric=stat==='hps'?'healing':stat==='damage'||stat==='taken'||stat==='healing'?stat:'damage'
    return scores(b,metric).map(({u,total,own})=>{
      let value:number|null=total
      if(stat==='survival') value=((this.dead.get(u.id)??b.step)-(this.born.get(u.id)??0))/HZ
      if(stat==='firstAttack') value=this.first.has(u.id)?this.first.get(u.id)!/HZ:null
      if(stat==='dps'||stat==='hps') value=b.step?total*HZ/b.step:0
      return {u,value,share:total && stat!=='survival' && stat!=='firstAttack'?own/total:1}
    }).sort((a,b)=>stat==='firstAttack'?(a.value??Infinity)-(b.value??Infinity):(b.value??0)-(a.value??0))
  }
}
