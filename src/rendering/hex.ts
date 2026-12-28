import { columns, cells, nearest, pitch, steps } from '../simulation/hex.ts'
import { type Point } from '../simulation/geometry.ts'
import { view, toField } from './viewport.ts'

export const zoom=1.4
export function pickCell(rect:DOMRect,x:number,y:number) {
  const p=toField(rect,x,y)
  const pos={x:columns*1.2+(p.x-columns*1.2)/zoom,y:columns*.48+(p.y-columns*.48)/zoom}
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
    const fill=c.col<columns*.4?(assist?'#328df524':'#30bf932c'):c.col>=columns*.6?(assist?'#ff932529':'#ff544428'):'#fff6d435'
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
