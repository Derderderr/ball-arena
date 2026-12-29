import { config } from '../content/config.ts'
import { type Unit } from './model.ts'
import { type Segment, add, rotate } from './geometry.ts'

// Zero-based tick within the active phase, before act() increments age.
export const strikeTick=(active:number)=>Math.floor(active/2)

export function blade(u:Unit, progress:number):Segment {
  const c=config[u.role], w=c.weapon
  if(w.kind==='shot') throw Error('No blade')
  if(w.kind==='push') {
    // Drawing observes the step after the hit test. Return to rest by the
    // first recovery frame, even when there is only one active tick.
    const age=progress*c.active, peak=strikeTick(c.active)+1
    const t=age<=peak?age/peak:(c.active+1-age)/(c.active+1-peak)
    const extension=t*t*(3-2*t)
    const p=add(u,u.facing,c.radius+(w.reach-c.radius)*extension)
    const normal={x:-u.facing.y,y:u.facing.x}
    return {a:add(p,normal,-w.width/2),b:add(p,normal,w.width/2),radius:w.thickness}
  }
  const dir=rotate(u.facing,(progress-.5)*w.arc*(u.side==='left'?1:-1))
  return {a:add(u,dir,w.inner),b:add(u,dir,w.outer),radius:w.thickness}
}
