import { config } from '../content/config.ts'
import type { Battle, Effects, Unit } from './model.ts'
import { record } from './model.ts'
import { HP, HZ } from './rules.ts'
import { distance } from './geometry.ts'

// Basic attacks measure the distance between edges. Healing spells use
// center distance.
export function healingTarget(u:Unit,live:Unit[],range:number,basic=false) {
  const c=config[u.role]
  let best:Unit|undefined, lowest=Infinity, nearest=Infinity
  for(const v of live) {
    if(v.side!==u.side || !v.hp) continue
    const target=config[v.role]
    const fraction=v.hp/(target.health*HP)
    if(fraction>=1) continue
    const d=distance(u,v)
    if(d>range+(basic?c.radius+target.radius+1/60000:0)) continue
    const priority=v.hp
    if(priority<lowest || (priority===lowest && (d<nearest || (d===nearest && v.id<best!.id)))) {
      best=v
      lowest=priority
      nearest=d
    }
  }
  return best
}

export function restore(b:Battle,effects:Effects,source:Unit,target:Unit,amount:number,tick=false) {
  effects.healing.set(target.id,(effects.healing.get(target.id)??0)+Math.round(amount*HP))
  record(b,tick?'regen':'heal',source,target,amount)
}

export function tickEvergreen(b:Battle,live:Unit[],effects:Effects) {
  for(const target of live) {
    if(!target.evergreen?.length) continue
    target.evergreen=target.evergreen.filter(layer=>{
      if(b.step<layer.next) return true
      restore(b,effects,b.units[layer.source-1],target,layer.amount,true)
      layer.next+=HZ
      return --layer.remaining>0
    })
  }
}
