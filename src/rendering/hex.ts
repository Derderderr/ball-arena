import { strikeTick } from '../simulation/melee.ts'
import type { Battle } from '../simulation/model.ts'
import { config, timing } from '../content/config.ts'
import { allowed, columns, cells, nearest, pitch, steps, blocker, swingCovers } from '../simulation/hex.ts'
import { type Point } from '../simulation/geometry.ts'
import { view, toField } from './viewport.ts'

export const zoom=1.4
function fieldPoint(rect:DOMRect,x:number,y:number) {
  const p=toField(rect,x,y)
  return {x:columns*1.2+(p.x-columns*1.2)/zoom,y:columns*.48+(p.y-columns*.48)/zoom}
}
export function touchFighter(b:Battle,rect:DOMRect,x:number,y:number) {
  const p=fieldPoint(rect,x,y)
  // Keep a finger-sized target at overview scale, bounded to one hex.
  let distance=Math.min(pitch,Math.max(.7,19*view.width/(zoom*rect.width))),id=0
  for(const u of b.units) if(u.hp) {
    const d=Math.hypot(u.x-p.x,u.y-p.y)
    if(d<distance) {distance=d;id=u.id}
  }
  return id
}
export function pickCell(rect:DOMRect,x:number,y:number) {
  const pos=fieldPoint(rect,x,y)
  const c=cells[nearest(pos)]
  return Math.hypot(c.x-pos.x,c.y-pos.y)<=pitch/Math.sqrt(3)?c:undefined
}

export function camera(factor:number) {
  return {left:view.left+view.width*(1/factor-1)/2,top:view.top+view.height*(1/factor-1)/2}
}

type Context=CanvasRenderingContext2D
const corners=Array.from({length:6},(_,i)=>({
  x:pitch*Math.sin(i*Math.PI/3)/Math.sqrt(3),
  y:pitch*Math.cos(i*Math.PI/3)/Math.sqrt(3)
}))
function hexPath(g:Context,p:Point) {
  g.moveTo(p.x+corners[0].x,p.y+corners[0].y)
  for(let i=1;i<6;i++) g.lineTo(p.x+corners[i].x,p.y+corners[i].y)
  g.closePath()
}
function tile(g:Context,p:Point,fill:string,line:string,width=.022) {
  g.beginPath()
  hexPath(g,p)
  g.fillStyle=fill
  g.fill()
  g.lineWidth=width
  g.strokeStyle=line
  g.stroke()
}
export function grid(g:Context,step:number,assist:boolean,clear=false) {
  g.save()
  g.globalAlpha=clear?1:Math.max(.11,1-step/33)
  for(const c of cells) {
    const fill=allowed('left',c.col)?(assist?'#328df524':'#30bf932c'):allowed('right',c.col)?(assist?'#ff932529':'#ff544428'):'#fff6d435'
    if(clear) tile(g,c,step?'transparent':fill,'#303849a6',.043)
    else tile(g,c,fill,'#41426372')
  }
  g.restore()
}
export function ranges(g:Context,id:number,engage:number,reach:number) {
  for(const c of cells) {
    const d=steps(id,c.id)
    if(d<=engage) tile(g,c,'#57bbff35','#12598c99')
    else if(d<=reach) tile(g,c,'#ffbc3955','#9e5715bb')
  }
}
export const danger={dark:'#891c40',main:'#ff424b',light:'#ffaca9'}
export function areaTiles(g:Context,p:Point,radius:number,warning=false) {
  const id=nearest(p),{dark,main,light}=danger
  const area=cells.filter(c=>steps(c.id,id)<=radius)
  g.save()
  g.beginPath()
  for(const c of area) hexPath(g,c)
  g.fillStyle=main+(warning?'32':'87')
  g.fill()
  // Clockwise from the lower-right edge. Only outline exposed edges,
  // including those clipped by the board, never the internal seams.
  g.beginPath()
  for(const c of area) {
    const right=c.row%2,left=right-1
    const dx=[right,1,right,left,-1,left]
    const dy=[1,0,-1,-1,0,1]
    for(let i=0;i<6;i++) {
      const col=c.col+dx[i],n=c.id+dy[i]*columns+dx[i]
      if(col>=0 && col<columns && cells[n] && steps(n,id)<=radius) continue
      const a=corners[i],b=corners[(i+1)%6]
      g.moveTo(c.x+a.x,c.y+a.y)
      g.lineTo(c.x+b.x,c.y+b.y)
    }
  }
  g.lineWidth=.135
  g.strokeStyle=dark
  g.stroke()
  g.lineWidth=.072
  g.strokeStyle=warning?main:light
  g.stroke()
  g.restore()
}

export type Overlay={id:number,moves:boolean,hits:boolean}
export function diagnostics(g:Context,b:Battle,{id,moves,hits}:Overlay) {
  const u=b.units[id-1]
  if(!u) return
  const h=b.hex,at=h.cell[id],c=config[u.role]
  g.save()
  if(hits) {
    if(u.hp && c.weapon.kind!=='shot') {
      // act() increments age after resolving the active frame.
      const active=timing(c).active,frame=strikeTick(c.active)
      const now=u.phase==='active'?u.age===frame+1:u.lastStrike===b.step && active===frame+1
      for(const cell of cells) if(cell.id!==at && swingCovers(h,u,cell.id))
        tile(g,cell,now?'#ff354a99':'#ff5b5340',now?'#810921':'#a52b41',now?.11:.045)
    } else if(u.hp) ranges(g,at,c.range,c.range)
    // An interceptor touches a shot at the sum of the two collision radii.
    for(const shot of b.shots) if(shot.source===id) {
      g.beginPath()
      g.arc(shot.x,shot.y,shot.radius+blocker,0,2*Math.PI)
      g.strokeStyle='#a80728'
      g.lineWidth=.08
      g.stroke()
    }
    for(const e of b.events) if(e.source===id && e.kind==='hit')
      tile(g,cells[h.cell[e.target]],'#ff3446aa','#890329',.12)
  }
  if(moves && u.hp) {
    const walk=h.travel[id]
    const target=b.units[u.target-1]
    if(target?.hp) tile(g,cells[h.cell[target.id]],'#9a64ff25','#6227aa',.08)
    tile(g,cells[at],'#18cbff36','#006b8e',.085)
    if(walk) {
      const to=cells[walk.to]
      if(at!==walk.to) tile(g,to,'#ffc63864','#a95f00',.1)
      g.beginPath()
      g.moveTo(u.x,u.y);g.lineTo(to.x,to.y)
      g.lineWidth=.1
      g.strokeStyle=at===walk.to?'#006b8e':'#a95f00'
      g.stroke()
    }
  }
  g.restore()
}
