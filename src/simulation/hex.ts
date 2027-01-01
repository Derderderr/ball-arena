import { strikeTick } from './melee.ts'
import { healingTarget } from './support.ts'
import { config, tuning, field } from '../content/config.ts'
import { add, direction, dot, sub, type Point } from './geometry.ts'
import { type Battle, type Effects, type Unit, type Scene } from './model.ts'
import { HZ, type Side } from './rules.ts'

export const pitch=1.5, blocker=pitch*.30
export const matchWidth=18
export const gridWidths:readonly number[]=[18,20,30,40]
export let columns=20,rows=10
export const rowCount=(width:number)=>width===18?8:2*Math.round(width/4)
export const deploymentColumns=(width=columns)=>width===18?9:width*2/5
export const deploymentCapacity=(width=columns)=>deploymentColumns(width)*rowCount(width)
export function allowed(side:Side,col:number,width=columns) {
  const depth=deploymentColumns(width)
  return side==='left'?col<depth:col>=width-depth
}

export function makeCells(width:number) {
  const columns=width,rows=rowCount(width)
  return Array.from({length:columns*rows},(_,id)=>{
    const col=id%columns, row=Math.floor(id/columns), q=col-Math.floor(row/2)
    return {id,col,row,q,x:columns*1.2+(col+(row%2)*.5-columns/2+.25)*pitch,y:columns*.48+(row-(rows-1)/2)*Math.sqrt(3)*pitch/2}
  })
}
export let cells=makeCells(columns)
function table() {
  return cells.map(a=>cells.map(b=>{
    const x=a.q-b.q,y=a.row-b.row
    return Math.max(Math.abs(x),Math.abs(y),Math.abs(x+y))
  }))
}
let distances=table()
function adjacent() {
  return distances.map(ds=>cells.filter(c=>ds[c.id]===1).map(c=>c.id))
}
export let neighbors=adjacent()
// Sort once per grid for each side and flank. Filtering occupied cells preserves order.
function routeOrders() {
  return [1,-1].flatMap(sign=>[1,-1].map(flank=>neighbors.map(list=>
    list.slice().sort((a,b)=>sign*(cells[b].x-cells[a].x)||flank*(a-b)))))
}
let orders=routeOrders()
export function resize(width:number) {
  if(!gridWidths.includes(width)) throw RangeError('Invalid grid')
  if(width===columns) return
  columns=width
  rows=rowCount(width)
  field.width=width*2.4
  field.height=width*.96
  cells=makeCells(width)
  distances=table()
  neighbors=adjacent()
  orders=routeOrders()
}
export const steps=(a:number,b:number)=>distances[a][b]
export function nearest(p:Point) {
  let best=Infinity,id=0
  for(const c of cells) {
    const d=(p.x-c.x)**2+(p.y-c.y)**2
    if(d<best) { best=d; id=c.id }
  }
  return id
}

type Travel={from:number,to:number,start:number,duration:number}
export type Board={version:2, cell:number[], travel:(Travel|undefined)[]}
export function board(scene:Scene):Board {
  if(scene.width!==undefined) resize(scene.width)
  const cell=[-1], travel:Board['travel']=[]
  for(const side of ['left','right']) {
    if(scene.roster.filter(u=>u.side===side).length>deploymentCapacity()) throw Error('Hex roster limit')
  }
  for(const u of scene.roster) {
    const id=nearest(u)
    if(cell.includes(id) || cells[id].x!==u.x || cells[id].y!==u.y) throw Error('Invalid hex spawn')
    cell.push(id)
  }
  return {version:2,cell,travel}
}
export function hexHeal(h:Board,u:Unit,live:Unit[],range:number) {
  const start=h.cell[u.id]
  return healingTarget(u,live,range,(_,p)=>steps(start,h.cell[p.id]))
}

// Sample the straight line at whole-cell intervals, then backtrack from
// the furthest allowed landing. Occupied intermediate tiles can be crossed.
export function dashCell(h:Board,u:Unit,live:Unit[],limit:number) {
  const from=h.cell[u.id],a=cells[from],busy=unavailable(h,live)
  const enemies=live.filter(v=>v.side!==u.side)
  const priority=(v:Unit)=>Number(config[v.role].weapon.kind!=='shot')
  const dist=(v:Unit)=>steps(from,h.cell[v.id])
  const target=enemies.sort((a,b)=>priority(a)-priority(b)||dist(a)-dist(b)||a.id-b.id)[0]
  if(!target) return
  const d=dist(target),z=cells[h.cell[target.id]]
  for(let i=Math.min(d-1,limit);i>0;i--) {
    const p=add(a,sub(z,a),i/d)
    const score=(c:Point)=>(c.x-p.x)**2+(c.y-p.y)**2
    const cell=cells.filter(c=>steps(from,c.id)===i && steps(c.id,z.id)===d-i)
      .sort((l,r)=>Math.round((score(l)-score(r))*1e8)||(u.side==='left'?l.id-r.id:r.id-l.id))[0]
    if(!busy.has(cell.id)) return {cell,target}
  }
}

function travelTicks(u:Unit) {
  return Math.ceil(HZ*pitch/config[u.role].speed)
}
function reach(u:Unit) {
  return config[u.role].range
}
export function hexReach(h:Board,u:Unit,v:Unit) {
  return steps(h.cell[u.id],h.cell[v.id])<=reach(u)
}

// Losing a contested cell must not buy half a step of windup in a
// symmetric melee approach. Keep the halfway occupancy for incoming damage.
export function waitForContact(h:Board,u:Unit,v:Unit) {
  const walk=h.travel[v.id]
  return walk && v.target===u.id && u.side!==v.side && h.cell[v.id]===walk.to &&
    config[u.role].weapon.kind!=='shot' && config[v.role].weapon.kind!=='shot' &&
    reach(u)===reach(v) && travelTicks(u)===walk.duration
}

// One occupied cell per unit. A pending destination is unavailable for
// planning but never counts a second time for area damage or targeting.
function unavailable(h:Board,live:Unit[]) {
  const busy=new Set<number>()
  for(const u of live) {
    busy.add(h.cell[u.id])
    const path=h.travel[u.id]
    if(path) busy.add(path.to)
  }
  return busy
}

type Nearest={target:Unit,d:number}
export function route(h:Board,u:Unit,enemies:Unit[],busy:Set<number>,advance=false,cache?:Nearest[]) {
  const start=h.cell[u.id], queue=[start], first=new Int16Array(cells.length).fill(-1)
  first[start]=start
  const radius=reach(u)
  let closest=Infinity, fallback: {target:Unit,next:number}|undefined
  // BFS stops at the first reachable firing position, not the nearest enemy body.
  // Prefer staying on the same row and advancing toward the opposing team.
  const order=orders[(u.side==='left'?0:2)+(cells[start].row<rows/2?0:1)]
  const prior=u.target?enemies.find(v=>v.id===u.target):undefined
  for(let i=0;i<queue.length;i++) {
    const at=queue[i]
    // Current attacks use occupied tiles. Future positions use committed destinations,
    // identical for all allies until the movement lottery at the end of this step.
    let best=at===start?undefined:cache?.[at]
    if(!best) {
      let target:Unit|undefined,min=Infinity
      for(const v of enemies) {
        const goal=at===start?h.cell[v.id]:(h.travel[v.id]?.to??h.cell[v.id])
        const d=steps(at,goal)
        if(d<min) {min=d;target=v}
      }
      if(!target) return
      best={target,d:min}
      if(cache && at!==start) cache[at]=best
    }
    if(advance && best.d<closest) {
      closest=best.d
      fallback=at===start?undefined:{target:best.target,next:first[at]}
    }
    if(best.d<=radius) {
      const keep=prior && steps(at,at===start?h.cell[prior.id]:(h.travel[prior.id]?.to??h.cell[prior.id]))===best.d
      return {target:keep?prior:best.target,next:first[at]}
    }
    // An enemy already committed to closing the gap will enter range.
    // Still prefer any target we can hit immediately.
    if(at===start) {
      const incoming=enemies.find(v=>{
        const travel=h.travel[v.id]
        return travel && steps(start,travel.to)<=radius
      })
      if(incoming) return {target:incoming,next:start}
    }
    for(const n of order[at]) {
      if(first[n]>=0 || busy.has(n)) continue
      first[n]=at===start?n:first[at]
      queue.push(n)
    }
  }
  return fallback
}

// Stable lottery per contest, independent of iteration order and other RNG.
// A rotated board with the same contestants must select the same unit.
export function contest(seed:number,step:number,group:Unit[]) {
  if(group.length===1) return group[0]
  const ids=group.slice().sort((a,b)=>a.id-b.id)
  let x=seed^Math.imul(step,0x9e3779b1)
  for(const u of ids) x=Math.imul(x^u.id,0x85ebca6b)
  x=Math.imul(x^(x>>>16),0xc2b2ae35)
  return ids[((x^(x>>>16))>>>0)%ids.length]
}

export function moveHex(b:Battle,h:Board,live:Unit[]) {
  for(const u of live) {
    const walk=h.travel[u.id]
    if(!walk) continue
    const f=(b.step-walk.start)/walk.duration
    const a=cells[walk.from], z=cells[walk.to]
    if(f>=.5) h.cell[u.id]=walk.to
    const p=f>=1?z:add(a,sub(z,a),f)
    u.x=p.x
    u.y=p.y
    if(f>=1) h.travel[u.id]=undefined
  }
  const busy=unavailable(h,live)
  const plans=new Map<number,Unit[]>()
  const enemies={left:live.filter(v=>v.side==='right'),right:live.filter(v=>v.side==='left')}
  const nearestBySide:{left:Nearest[],right:Nearest[]}={left:[],right:[]}
  for(const u of live) {
    if(u.phase!=='idle'||h.travel[u.id]) continue
    const c=config[u.role]
    if(c.healingAttack) {
      const ally=hexHeal(h,u,live,c.range)
      if(ally) {
        u.target=ally.id
        if(u!==ally) u.facing=direction(u,ally)
        continue
      }
    }
    const plan=route(h,u,enemies[u.side],busy,true,nearestBySide[u.side])
    u.target=plan?.target.id??0
    if(!plan) continue
    const from=h.cell[u.id]
    if(plan.next===from) {
      u.facing=direction(u,plan.target)
      continue
    }
    if(!c.speed) continue
    const group=plans.get(plan.next)??[]
    group.push(u)
    plans.set(plan.next,group)
  }
  // At equal reach prefer the earlier arrival. Symmetric approaches
  // still commit together so roster order never grants a free first hit.
  const winners=Array.from(plans,([to,group])=>{
    const u=contest(b.seed,b.step,group)
    return {to,u,duration:travelTicks(u)}
  })
  winners.sort((a,b)=>reach(a.u)-reach(b.u)||a.duration-b.duration)
  for(const {to,u,duration} of winners) {
    const incoming=winners.find(w=>w.u.side!==u.side && h.travel[w.u.id] &&
      (reach(w.u)<reach(u)||w.duration<duration) && steps(h.cell[u.id],w.to)<=reach(u))
    if(incoming) {
      u.target=incoming.u.id
      u.facing=direction(u,incoming.u)
      continue
    }
    const from=h.cell[u.id]
    u.facing=direction(cells[from],cells[to])
    h.travel[u.id]={from,to,start:b.step,duration}
  }
}

export function summonCell(h:Board,u:Unit,occupied:Unit[]) {
  const busy=unavailable(h,occupied)
  const from=h.cell[u.id],sign=u.side==='left'?1:-1
  return cells.filter(c=>steps(from,c.id)<=tuning.searchRadius&&!busy.has(c.id))
    .sort((a,b)=>steps(from,a.id)-steps(from,b.id)||sign*(b.x-a.x||a.id-b.id))[0]
}

// Shared by the hit test and the sandbox overlay. Range alone does not imply a hit.
export function swingCovers(h:Board,u:Unit,id:number) {
  const c=config[u.role],w=c.weapon,from=h.cell[u.id]
  if(w.kind==='shot'||steps(from,id)>(c.reach??c.range)) return false
  const limit=w.kind==='push'?Math.cos(Math.PI/6):Math.cos(w.arc/2)
  return dot(u.facing,direction(cells[from],cells[id]))+1e-9>=limit
}

export function hexSwing(h:Board,u:Unit,live:Unit[],effects:Effects) {
  const c=config[u.role],w=c.weapon
  if(w.kind==='shot'||u.age!==strikeTick(c.active)) return
  for(const v of live) {
    if(v.side===u.side || !swingCovers(h,u,h.cell[v.id])) continue
    u.hits.push(v.id)
    effects.hits.push({source:u,target:v,raw:c.attack*(u.crit?c.critical!.multiplier:1)})
  }
}
