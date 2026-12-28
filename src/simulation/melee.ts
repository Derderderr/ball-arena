import { config } from '../content/config.ts'
import { type Unit } from './model.ts'
import { type Segment, add, rotate } from './geometry.ts'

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
