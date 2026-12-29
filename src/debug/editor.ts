import { config } from '../content/config.ts'
import type { Starter } from '../content/catalog.ts'
import type { Scene,Spawn } from '../simulation/model.ts'
import type { Side } from '../simulation/rules.ts'
import { cells,columns,rows,deploymentCapacity,deploymentColumns,makeCells,nearest } from '../simulation/hex.ts'

export function allowed(side:Side,col:number,width=columns) {
  const depth=deploymentColumns(width)
  return side==='left'?col<depth:col>=width-depth
}

export function adjust(scene:Scene,side:Side,role:Starter,delta:1|-1) {
  const team=scene.roster.filter(u=>u.side===side)
  if(delta===-1) {
    const last=team.filter(u=>u.role===role).at(-1)
    if(!last) return false
    scene.roster.splice(scene.roster.indexOf(last),1)
    return true
  }
  if(team.length>=deploymentCapacity()) return false
  const busy=new Set(scene.roster.map(nearest))
  const rank=deploymentColumns()-1-(config[role].weapon.kind==='shot'?3:0)
  const col=side==='left'?rank:columns-1-rank
  const score=(p:typeof cells[number])=>Math.abs(p.col-col)*3+Math.abs(p.row-(rows-1)/2)
  const tile=cells.filter(p=>allowed(side,p.col)&&!busy.has(p.id))
    .sort((a,b)=>score(a)-score(b)||(side==='left'?a.id-b.id:b.id-a.id))[0]
  if(!tile) return false
  scene.roster.push({role,side,x:tile.x,y:tile.y})
  return true
}

export function relocate(scene:Scene,u:Spawn,tile:typeof cells[number]) {
  if(!allowed(u.side,tile.col)) return false
  const other=scene.roster.find(v=>v.x===tile.x&&v.y===tile.y)
  if(other===u) return false
  if(other) {other.x=u.x;other.y=u.y}
  u.x=tile.x
  u.y=tile.y
  return true
}

// Keep the nearest legal position on resize, resolving duplicate cells in roster order.
export function fitScene(scene:Scene,width:number):Scene {
  if(width===columns) return structuredClone(scene)
  const old=makeCells(width),busy=new Set<number>()
  const roster=scene.roster.map(u=>{
    const prev=old.find(c=>c.x===u.x&&c.y===u.y)
    if(!prev) throw RangeError('Unknown tile')
    const col=(prev.col+.5)*columns/width-.5,row=(prev.row+.5)*rows/(old.length/width)-.5
    const score=(c:typeof prev)=>(c.col-col)**2+(c.row-row)**2
    const tile=cells.filter(c=>allowed(u.side,c.col)&&!busy.has(c.id))
      .sort((a,b)=>score(a)-score(b)||a.id-b.id)[0]
    if(!tile) throw RangeError('No tile')
    busy.add(tile.id)
    return {...u,x:tile.x,y:tile.y}
  })
  return {seed:scene.seed,roster}
}
