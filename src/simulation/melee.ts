import { config } from '../content/config.ts'
import { type Unit, type Effects } from './model.ts'
import { type Segment, add, sub, rotate, distance, length, sweptHit } from './geometry.ts'

export function blade(u:Unit, progress:number):Segment {
  const c=config[u.role], w=c.weapon
  if(w.kind==='shot') throw Error('No blade')
  if(w.kind==='push') {
    const p=add(u,u.facing,c.radius+(w.reach-c.radius)*progress)
    const normal={x:-u.facing.y,y:u.facing.x}
    return {a:add(p,normal,-w.width/2),b:add(p,normal,w.width/2),radius:w.thickness}
  }
  const dir=rotate(u.facing,(progress-.5)*w.arc*(u.side==='left'?1:-1))
  return {a:add(u,dir,w.inner),b:add(u,dir,w.outer),radius:w.thickness}
}

export function swing(u:Unit, live:Unit[], effects:Effects) {
  const c=config[u.role], w=c.weapon
  if(w.kind==='shot') return
  const travel=(w.kind==='push'?w.reach-c.radius:w.arc*w.outer)/c.active
  const path=(f:number)=>blade(u,(u.age+f)/c.active)
  const shift=sub(u,u.previous)
  for(const v of live) {
    if(v.side===u.side || u.hits.includes(v.id)) continue
    const radius=config[v.role].radius
    const velocity=sub(sub(v,v.previous),shift)
    const reach=w.kind==='push'?w.reach+w.width/2:w.outer
    if(distance(u,v)>reach+radius+w.thickness+length(velocity)) continue
    // Keep the attacker at its end-step center and translate the target into that frame.
    if(sweptHit(path,add(v.previous,shift),velocity,radius,travel)) {
      u.hits.push(v.id)
      effects.hits.push({source:u,target:v,raw:c.attack*(u.crit?c.critical!.multiplier:1)})
    }
  }
}
