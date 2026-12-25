import { config, field, teamLimit } from '../content/config.ts'
import type { Scene, Spawn } from '../simulation/model.ts'
import type { Starter } from '../content/catalog.ts'
import type { Side } from '../simulation/rules.ts'
import { clamp, distance, snap, type Point } from '../simulation/geometry.ts'

export function relocate(scene:Scene,p:Spawn,to:Point) {
  const r=config[p.role].radius
  const start=p.side==='left'?0:field.width-field.zone
  const q={
    x:snap(clamp(to.x,start+r,start+field.zone-r)),
    y:snap(clamp(to.y,r,field.height-r))
  }
  if(scene.roster.some(v=>v!==p && distance(v,q)<r+config[v.role].radius)) return false
  Object.assign(p,q)
  return true
}

export function adjust(scene:Scene,side:Side,role:Starter,delta:-1|1) {
  const team=scene.roster.filter(p=>p.side===side)
  if(delta<0) {
    const unit=team.filter(p=>p.role===role).at(-1)
    if(!unit) return false
    scene.roster.splice(scene.roster.indexOf(unit),1)
    return true
  }
  if(team.length>=teamLimit) return false
  const p={x:0,y:0,role,side}
  const home=field.zone-(config[role].weapon.kind==='shot'?4:1)
  const rows=[field.height/2]
  for(let offset=1.5;offset<=field.height/2-config[role].radius;offset+=1.5) {
    rows.push(field.height/2-offset,field.height/2+offset)
  }
  for(let x=home;x>0;x-=1.5) for(const y of rows) {
    if(relocate(scene,p,{x:side==='left'?x:field.width-x,y})) {
      scene.roster.push(p)
      return true
    }
  }
  // Leave hand-placed allies untouched unless the normal placement grid
  // is exhausted. Repack just this side for large edited body sizes.
  let packed:Scene
  try { packed=gridScene({seed:scene.seed,roster:[...team,p]}) }
  catch(e) { if(e instanceof RangeError) return false; throw e }
  team.forEach((unit,i)=>Object.assign(unit,packed.roster[i]))
  scene.roster.push(packed.roster[team.length])
  return true
}

// Preserve the formation at the same relative coordinates. If larger
// bodies would overlap, use the nearest legal position on the same side.
export function fitScene(source:Scene,fromWidth:number):Scene {
  const out:Scene={seed:source.seed,roster:[]}
  const factor=field.width/fromWidth
  for(const unit of source.roster) {
    const p={...unit,x:unit.x*factor,y:unit.y*factor}
    const original={x:p.x,y:p.y}
    if(!relocate(out,p,p)) {
      let found=false
      for(let d=.25;d<field.width && !found;d+=.25) {
        for(let i=0;i<24 && !found;i++) {
          const a=i*Math.PI/12
          found=relocate(out,p,{x:original.x+Math.cos(a)*d,y:original.y+Math.sin(a)*d})
        }
      }
      if(!found) return gridScene(source)
    } else if(factor===1 && distance(original,p)<1e-10) Object.assign(p,original)
    out.roster.push(p)
  }
  return out
}

// Keep IDs stable when a dense formation needs new positions.
export function gridScene(source:Scene):Scene {
  const roster=structuredClone(source.roster)
  for(const side of ['left','right'] as const) {
    const ranged=(u:Spawn)=>Number(config[u.role].weapon.kind==='shot')
    const team=roster.filter(u=>u.side===side).sort((a,b)=>ranged(a)-ranged(b))
    if(!team.length) continue
    const rows=Math.ceil(Math.sqrt(team.length))
    const cell=field.zone/rows
    if(team.some(u=>2*config[u.role].radius>cell+1e-10)) throw new RangeError('Deployment area too small')
    team.forEach((u,i)=>{
      const depth=field.zone-(Math.floor(i/rows)+.5)*cell
      u.x=side==='left'?depth:field.width-depth
      u.y=(i%rows+.5)*cell
    })
  }
  return {seed:source.seed,roster}
}
