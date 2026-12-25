import { config, field, tuning } from '../content/config.ts'
import { type Unit } from './model.ts'
import { add, direction, distance, dot, length, clamp, snap, type Point } from './geometry.ts'
import { healingTarget } from './support.ts'
import { HZ } from './rules.ts'

export function gap(u:Unit,v:Unit) {
  return distance(u,v)-config[u.role].radius-config[v.role].radius
}
// A diagonal endpoint rounds independently on each axis. Use one position
// quantum at both the stop and start thresholds, never for actual weapon hits.
export function inReach(u:Unit,v:Unit) {
  return gap(u,v)<=config[u.role].range+1/60000
}
export function closest(u:Unit,live:Unit[],ranged=false) {
  let target:Unit|undefined, best=Infinity
  for(const v of live) {
    if(v.side===u.side || (ranged && config[v.role].weapon.kind!=='shot')) continue
    const d=gap(u,v)
    if(d<best || (d===best && v.id<target!.id)) {
      best=d
      target=v
    }
  }
  return target
}
export function place(u:Unit,p:Point) {
  const r=config[u.role].radius
  u.x=snap(clamp(p.x,r,field.width-r))
  u.y=snap(clamp(p.y,r,field.height-r))
}

function steer(u:Unit,target:Unit,live:Unit[]) {
  const c=config[u.role]
  const forward=direction(u,target)
  let steer=forward
  for(const v of live) {
    if(u===v || target===v || gap(u,v)>tuning.avoidance) continue
    const offset=direction(u,v)
    if(dot(offset,forward)<.25) continue
    const tangent={x:-offset.y,y:offset.x}
    const sign=dot(tangent,forward)
    const side=Math.abs(sign)>.01?Math.sign(sign):(u.id%2===0?1:-1)*(u.side==='left'?1:-1)
    steer=add(steer,tangent,side*1.4)
  }
  return add(u,steer,Math.min(c.speed/HZ,gap(u,target)-c.range)/Math.max(.0001,length(steer)))
}

// Compute intentions before moving anyone. Stable pair order and Jacobi
// corrections prevent a later mover from seeing an earlier mover's new pose.
export function move(live:Unit[]) {
  const next=live.map(u=>{
    if(u.phase!=='idle') return u
    const c=config[u.role]
    if(c.healingAttack) {
      const ally=healingTarget(u,live,c.range,true)
      if(ally) {
        u.target=ally.id
        if(u!==ally) u.facing=direction(u,ally)
        return u
      }
      if(live.some(v=>v.id===u.target && v.side===u.side)) u.target=0
    }
    let target=live.find(v=>v.id===u.target)
    if(!target || gap(u,target)>c.range+tuning.abandonGap) target=closest(u,live)
    if(!target) return u
    u.target=target.id
    u.facing=direction(u,target)
    return inReach(u,target) ? u : steer(u,target,live)
  })
  live.forEach((u,i)=>place(u,next[i]))
  separate(live)
}

function separate(live:Unit[]) {
  // Build nearby pairs in stable ID order once per step. An omitted pair
  // cannot touch while both bodies have shifted at most half the padding.
  const padding=.25
  const radii=live.map(u=>config[u.role].radius)
  const pairs:number[]=[]
  const dx=new Float64Array(live.length),dy=new Float64Array(live.length)
  let travel=Infinity
  const passes=tuning.separationPasses
  // Dense shield walls can quantize to opposing corrections of equal size.
  // If soft spacing stalls, finish hard contacts without pushing teammates.
  for(let pass=0;pass<passes+(12);pass++) {
    if(travel>=padding/2) {
      pairs.length=0
      for(let i=0;i<live.length;i++) for(let j=i+1;j<live.length;j++) {
        const u=live[i],v=live[j]
        const min=(radii[i]+radii[j])*(u.side===v.side?tuning.softLimit:1)
        if(Math.abs(u.x-v.x)<min+padding && Math.abs(u.y-v.y)<min+padding) pairs.push(i,j,min)
      }
      travel=0
    }
    dx.fill(0)
    dy.fill(0)
    let overlaps=false
    for(let p=0;p<pairs.length;p+=3) {
      const i=pairs[p],j=pairs[p+1],min=pairs[p+2]
      const u=live[i],v=live[j]
      if(pass>=passes && u.side===v.side) continue
      if(Math.abs(u.x-v.x)>=min || Math.abs(u.y-v.y)>=min) continue
      const d=distance(u,v)
      if(d+1/60000>=min) continue
      const k=(min-d+1/60000)*.5/(d||1)
      const x=d?(v.x-u.x)*k:k,y=d?(v.y-u.y)*k:0
      dx[i]-=x; dy[i]-=y
      dx[j]+=x; dy[j]+=y
      overlaps=true
    }
    if(!overlaps) break
    let max=0
    for(let i=0;i<live.length;i++) {
      if(!dx[i] && !dy[i]) continue
      const u=live[i],x=u.x,y=u.y
      place(u,{x:x+dx[i],y:y+dy[i]})
      max=Math.max(max,Math.abs(u.x-x),Math.abs(u.y-y))
    }
    if(!max) {
      if(pass>=passes) break
      pass=passes-1
    }
    travel+=max
  }
}
