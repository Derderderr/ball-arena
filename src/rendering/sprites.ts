import type { Role } from '../content/catalog.ts'
import type { Side } from '../simulation/rules.ts'

type Mood='idle'|'aim'|'hurt'|'cast'|'won'|'lost'
type Pixel=[number,number,number,string]
const ink='#211c3e', shadow='#675e85', steel='#a8b9d4', silver='#e0edfa', white='#fffdf0'
const gold='#ffbc30', shine='#fff692', bronze='#aa5120', purple='#7349b5', plum='#412773'
const team={
  left:['#115439','#38d45f','#bcff70'],
  right:['#891c40','#ff424b','#ffb668'],
  blue:['#173472','#338afe','#afeaff'],
  orange:['#8c3615','#ff862c','#fff4a0']
}
export function palette(side:Side,assist:boolean) {
  return team[assist?(side==='left'?'blue':'orange'):side]
}

const cache=new Map<string,Pixel[]>()
// 24 pixels per standard ball. Store horizontal color runs, so headgear,
// expressions and team colors can be combined without a texture dependency.
export function pixels(role:Role,side:Side,mood:Mood,assist=false):Pixel[] {
  const key=[role,side,mood,assist].join('/')
  const saved=cache.get(key)
  if(saved) return saved
  const grid=Array.from({length:42},()=>Array<string>(42).fill(''))
  function box(x:number,y:number,w:number,h:number,color:string) {
    for(let i=y;i<y+h;i++) grid[25+i].fill(color,21+x,21+x+w)
  }
  function oval(x:number,y:number,rx:number,ry:number,color:string) {
    for(let i=-ry;i<=ry;i++) {
      const n=Math.floor(rx*Math.sqrt(1-(i/(ry+.35))**2))
      box(x-n,y+i,2*n+1,1,color)
    }
  }
  function jewel(x:number,y:number,color:string) {
    oval(x,y,3,3,ink); oval(x,y,2,2,gold);box(x-1,y-1,3,3,color);box(x-1,y-1,1,1,white)
  }
  const [dark,accent,bright]=palette(side,assist)
  function band(y:number) {
    box(-11,y-1,23,5,ink); box(-10,y,21,3,dark)
    box(-8,y,18,2,accent); box(-6,y,10,1,bright)
  }
  function feather(x:number,y:number) {
    for(let i=0;i<2;i++) {
      const c=i?accent:ink
      oval(x-4,y-3,6-i,3-i,c);oval(x-9,y-1,4-i,3-i,c)
      box(x-13+i,y-1,3-i,5-i,c);box(x-1,y-3,3-i,6-i,c)
    }
    box(x-7,y-5,6,1,bright);box(x-10,y-4,4,1,bright)
    box(x-11,y,5,1,dark);box(x-6,y-1,5,1,dark)
  }
  oval(0,0,12,12,ink);oval(0,0,10,10,'#a89abb')
  oval(1,-1,9,10,'#eadfdf');oval(2,-2,8,9,white)
  box(-8,4,3,1,'#f6b9ad');box(8,4,2,1,'#f6b9ad')
  switch(role) {
    case 'summoned_swordsman':
    case 'swordsman':
      feather(1,-15)
      oval(0,-8,11,7,ink);oval(0,-8,10,6,shadow);oval(1,-9,9,5,steel)
      box(-4,-13,8,2,silver)
      for(const x of (role==='swordsman'?[-7,-4,-1,2,5,8]:[-6,0,6])) box(x,-10,1,5,ink)
      box(-11,-6,23,3,ink);box(-10,-5,21,1,gold)
      if(role==='swordsman') jewel(-9,-4,steel)
      break
    case 'shield_guard':
      box(-12,-13,25,11,ink);box(-11,-12,23,8,shadow);box(-8,-12,19,8,steel)
      for(const x of [-12,-4,4]) {
        box(x,-16,7,5,ink);box(x+1,-15,5,4,silver);box(x+1,-14,2,4,steel)
      }
      box(5,-11,4,6,silver);band(-7);jewel(-11,-4,gold);jewel(11,-4,gold)
      break
    case 'great_axe_warrior':
      for(const d of [-1,1]) {
        for(let i=0;i<7;i++) {
          const x=d*(9+Math.min(5,i)),y=-8-i
          oval(x,y,4,3,ink)
        }
        for(let i=0;i<9;i++) {
          const x=d*(9+Math.min(5,i)),y=-8-i
          oval(x,y,i<6?2:1,1,i>3?white:'#eeb55e')
        }
        box(d*14,-17,1,2,white)
      }
      oval(0,-7,12,8,ink);oval(0,-7,10,7,shadow);oval(1,-7,8,6,steel)
      box(-3,-15,7,11,ink);box(-2,-14,5,9,accent);box(0,-13,2,7,bright)
      box(-11,-6,23,4,ink);box(-10,-5,21,2,gold);jewel(0,-5,shine)
      break
    case 'archer':
      feather(2,-14)
      oval(-1,-8,11,6,ink);oval(-1,-8,10,5,'#aa5926');box(-6,-12,8,2,'#ed9442')
      band(-8);box(-13,-5,28,3,ink);box(-12,-5,26,2,'#ed9e46')
      break
    case 'mage':
      oval(-4,-13,8,5,ink);oval(-10,-12,5,5,ink);oval(-10,-12,4,4,plum)
      oval(-4,-13,7,4,purple);box(-6,-15,7,1,'#c4a4ff')
      oval(0,-8,10,6,ink);oval(0,-8,9,5,purple)
      band(-9);oval(0,-5,16,3,ink);oval(0,-5,14,2,plum)
      box(-10,-6,19,1,'#ad87ef');jewel(-7,-6,gold)
      break
    case 'assassin':
      oval(0,-5,13,10,ink);oval(0,-6,12,8,'#353254');oval(0,-7,9,6,'#494771')
      box(-4,-12,8,1,shadow);box(-16,-7,8,4,ink);box(-17,-5,6,2,accent)
      box(-18,-3,4,2,accent);band(-6)
      box(-10,4,21,3,steel);box(-9,4,18,2,white);box(-6,7,13,1,silver)
      box(-6,-3,15,7,'#a6a5ca')
      box(-5,-2,13,5,'#dcdbeb')
      break
    case 'healer':
      for(const d of [-1,1]) for(let i=0;i<3;i++) {
        const x=(11+i)*d,y=-12+3*i
        oval(x,y,4,4,ink);oval(x,y,3,3,steel);oval(x,y-1,2,2,white)
      }
      band(-7);box(-9,-9,19,2,gold);box(-7,-9,12,1,shine)
      oval(0,-10,4,5,ink);oval(0,-10,3,4,gold);jewel(0,-10,'#50b9ff')
      break
    case 'summoner':
      for(const d of [-1,1]) for(let i=0;i<8;i++) {
        const x=d*(6+Math.floor(i/2)),y=-10-i
        box(x-5+Math.floor(i/2),y,11-2*Math.floor(i/2),1,ink)
        box(x-3+Math.floor(i/2),y,7-2*Math.floor(i/2),1,purple)
      }
      oval(0,-8,11,6,ink);oval(0,-8,10,5,plum);oval(1,-10,8,3,purple)
      band(-6)
      for(let i=0;i<7;i++) for(const d of [-1,1]) {
        box(d*(10-i)-2,2+i,5,5,ink);box(d*(10-i)-1,3+i,3,3,plum)
      }
      jewel(0,9,gold)
  }
  for(const d of [-1,1]) {
    const x=2+d*4
    if(mood==='hurt'||mood==='lost'||mood==='won') {
      for(let i=-2;i<=2;i++) {
        const y=mood==='won'?Math.abs(i):1+i
        box(mood==='hurt'?x-d*(2-Math.abs(i)):x+i,y,2,2,ink)
        if(mood==='lost')box(x-i,y,2,2,ink)
      }
    } else if(mood==='cast') {
      box(x-2,1,5,2,bronze);box(x,-1,1,6,gold);box(x-1,1,3,1,shine)
    } else {
      box(x-1,0,3,4,ink);box(x-1,-1,2,1,ink)
      if(mood==='aim') {
        box(x-1-d,-1,3,1,ink);box(x-1+d,-2,3,1,ink)
      } else box(x,0,1,1,silver)
    }
  }
  if(mood==='won'||mood==='hurt') box(1,5,3,2,ink)
  const runs:Pixel[]=[]
  grid.forEach((row,y)=>{
    for(let x=0;x<row.length;) {
      const start=x, color=row[x++]
      while(row[x]===color)x++
      if(color)runs.push([start-21,y-25,x-start,color])
    }
  })
  cache.set(key,runs)
  return runs
}

// Rasterize at whole-pixel coordinates once. Fractional rectangles drawn
// directly at the final scale would reveal seams between neighboring runs.
const sheets=new Map<Pixel[],OffscreenCanvas>()
export function prepareBody(role:Role,side:Side,mood:Mood,assist:boolean) {
  const rows=pixels(role,side,mood,assist)
  if(typeof OffscreenCanvas==='undefined') return
  let sheet=sheets.get(rows)
  if(!sheet) {
    sheet=new OffscreenCanvas(42,42)
    const ctx=sheet.getContext('2d')!
    for(const [x,y,n,color] of rows) {
      ctx.fillStyle=color
      ctx.fillRect(x+21,y+25,n,1)
    }
    sheets.set(rows,sheet)
  }
  return sheet
}

export function body(g:CanvasRenderingContext2D,role:Role,side:Side,mood:Mood,assist:boolean) {
  const sheet=prepareBody(role,side,mood,assist)
  if(sheet) {
    g.imageSmoothingEnabled=false
    g.drawImage(sheet,-21,-25)
  } else {
    for(const [x,y,n,color] of pixels(role,side,mood,assist)) {
      g.fillStyle=color
      g.fillRect(x,y,n,1)
    }
  }
}
