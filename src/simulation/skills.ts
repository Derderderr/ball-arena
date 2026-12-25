import { config, field, tuning } from '../content/config.ts'
import type { Role } from '../content/catalog.ts'
import { type Battle, type Effects, type Unit, record, unit } from './model.ts'
import { type Point, add, direction, distance, rotate, snap } from './geometry.ts'
import { healingTarget } from './support.ts'
export { healingTarget } from './support.ts'
import { HZ } from './rules.ts'
import { closest, gap, inReach, place } from './movement.ts'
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

function free(p:Point,r:number,units:Unit[],exclude?:Unit) {
  return p.x>=r && p.y>=r && p.x<=field.width-r && p.y<=field.height-r &&
    units.every(v=>v===exclude || distance(p,v)+(1e-10)>=r+config[v.role].radius)
}
export function dash(b:Battle,u:Unit,live:Unit[]) {
  const c=config[u.role]
  if(!c.dash || u.dashed) return
  u.dashed=true
  const target=closest(u,live,true)??closest(u,live)
  if(!target) return
  const dir=direction(u,target)
  const max=Math.min(c.dash,gap(u,target))
  for(let d=max;d>0;d-=.01) {
    const p=add(u,dir,d)
    if(free(p,c.radius,live,u)) {
      record(b,'dash',u,target,d,u)
      place(u,p)
      u.previous={x:u.x,y:u.y}
      if(gap(u,target)<=c.range) u.target=target.id
      break
    }
  }
}

export function findSpace(u:Unit,r:number,units:Unit[]) {
  const forward={x:u.side==='left'?1:-1,y:0}
  for(let d=config[u.role].radius+r+.01;d<=tuning.searchRadius;d+=.125) {
    for(let i=0;i<32;i++) {
      const angle=(i%2?-1:1)*Math.ceil(i/2)*Math.PI/16
      const p=add(u,rotate(forward,angle*forward.x),d)
      p.x=snap(p.x); p.y=snap(p.y)
      if(free(p,r,units)) return p
    }
  }
}
export function cast(b:Battle,u:Unit,live:Unit[],effects:Effects) {
  const c=config[u.role], s=c.mana?.skill
  if(!s || !c.mana || u.mana<c.mana.max || b.step<u.retryAt) return false
  if(s.kind==='evergreen') {
    const v=healingTarget(u,live,s.range)
    if(!v) return false
    const layers=v.evergreen??=[]
    layers.push({source:u.id,amount:s.amount,next:b.step+HZ,remaining:s.ticks})
    record(b,'evergreen',u,v,layers.length)
  } else if(s.kind==='summon') {
    const occupied=[...live,...effects.births]
    if(occupied.filter(v=>v.owner===u.id).length>=s.limit) return false
    const role=s.character as Role
    const p=findSpace(u,config[role].radius,occupied)
    if(!p) {
      record(b,'blocked',u)
      u.retryAt=b.step+tuning.retry
      return false
    }
    const child=unit(b.units.length+effects.births.length+1,u.side,role,p,u.id)
    effects.births.push(child)
    record(b,'summon',u,child)
  } else {
    const target=b.units[u.target-1]
    if(!target?.hp || !inReach(u,target)) return false
    if(s.kind==='meteor') {
      b.meteors.push({source:u.id,due:b.step+s.delay,x:target.x,y:target.y,radius:s.radius,damage:s.damage})
    } else fire(b,u,target,true)
    record(b,s.kind,u,target,s.kind==='power_arrow'?s.multiplier*c.attack:s.damage)
  }
  u.mana=0
  u.manaCarry=0
  u.phase='cast'
  u.age=1
  return true
}
