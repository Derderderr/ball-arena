import { config, tuning } from '../content/config.ts'
import type { Role } from '../content/catalog.ts'
import { type Battle, type Effects, type Unit, record, unit } from './model.ts'
import { distance } from './geometry.ts'
import { HZ } from './rules.ts'
import { cells, hexReach, summonCell, dashCell, hexHeal } from './hex.ts'
import { fire } from './projectiles.ts'

// Each instance advances only its own critical-hit stream.
export function critical(u:Unit,seed:number) {
  const rule=config[u.role].critical
  if(!rule) return false
  if(rule.firstGuaranteed && u.random===0) {
    u.random++
    return true
  }
  let x=(seed ^ Math.imul(u.id,0x9e3779b1) ^ Math.imul(++u.random,0x85ebca77))>>>0
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)/4294967296<rule.chance
}

export function dash(b:Battle,u:Unit,live:Unit[]) {
  const c=config[u.role]
  if(!c.dash || u.dashed) return
  u.dashed=true
  const landing=dashCell(b.hex,u,live,c.dash)
  if(!landing) return
  const {cell,target}=landing
  record(b,'dash',u,target,distance(u,cell),u)
  b.hex.cell[u.id]=cell.id
  u.x=cell.x
  u.y=cell.y
  u.previous={x:u.x,y:u.y}
}

export function cast(b:Battle,u:Unit,live:Unit[],effects:Effects) {
  const c=config[u.role], s=c.mana?.skill
  if(!s || !c.mana || u.mana<c.mana.max || b.step<u.retryAt) return false
  if(s.kind==='evergreen') {
    const v=hexHeal(b.hex,u,live,s.range)
    if(!v) return false
    const layers=v.evergreen??=[]
    layers.push({source:u.id,amount:s.amount,next:b.step+HZ,remaining:s.ticks})
    record(b,'evergreen',u,v,layers.length)
  } else if(s.kind==='summon') {
    const occupied=[...live,...effects.births]
    if(occupied.filter(v=>v.owner===u.id).length>=s.limit) return false
    const role=s.character as Role
    const p=summonCell(b.hex,u,occupied)
    if(!p) {
      record(b,'blocked',u)
      u.retryAt=b.step+tuning.retry
      return false
    }
    const child=unit(b.units.length+effects.births.length+1,u.side,role,p,u.id)
    b.hex.cell[child.id]=p.id
    effects.births.push(child)
    record(b,'summon',u,child)
  } else {
    const target=b.units[u.target-1]
    if(!target?.hp || !(hexReach(b.hex,u,target))) return false
    if(s.kind==='meteor') {
      const p=cells[b.hex.cell[target.id]]
      b.meteors.push({source:u.id,due:b.step+s.delay,x:p.x,y:p.y,radius:s.radius,damage:s.damage})
    } else fire(b,u,target,true)
    record(b,s.kind,u,target,s.kind==='power_arrow'?s.multiplier*c.attack:s.damage)
  }
  u.mana=0
  u.manaCarry=0
  u.phase='cast'
  u.age=1
  return true
}
