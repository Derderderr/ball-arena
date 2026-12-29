import { diagnostics, type Overlay, grid, ranges, zoom, camera, areaTiles, danger } from './hex.ts'
import { blocker } from '../simulation/hex.ts'
import { config, field } from '../content/config.ts'
import { HP, OVERTIME, LIMIT } from '../simulation/rules.ts'
import { type Battle, type BattleEvent, type Unit } from '../simulation/model.ts'
import { blade } from '../simulation/melee.ts'
import { type Point, add, rotate } from '../simulation/geometry.ts'
import { view } from './viewport.ts'
import { body, palette } from './sprites.ts'
import { t } from '../i18n/text.ts'

type Context = CanvasRenderingContext2D
const ink='#1b2331', cream='#fff9e9', gold='#ffbf53'
function line(g:Context,a:Point,b:Point,width:number,color:string) {
  g.lineWidth=width
  g.strokeStyle=color
  g.beginPath()
  g.moveTo(a.x,a.y)
  g.lineTo(b.x,b.y)
  g.stroke()
}
function dot(g:Context,x:number,y:number,r:number,color:string,edge?:string) {
  g.beginPath()
  g.arc(x,y,r,0,Math.PI*2)
  g.fillStyle=color
  g.fill()
  if(edge) { g.lineWidth=.055; g.strokeStyle=edge; g.stroke() }
}

function ground(g:Context,b:Battle) {
  const {width:w,height:h}=field
  const start=b.clock?.overtime??OVERTIME, end=b.clock?.limit??LIMIT
  if(b.step>start || (b.step===start && !b.result)) {
    const level=Math.min(1,(b.step-start)/(end-start))
    g.fillStyle='rgba(59,35,111,'+(.13+level*.16)+')'
    g.fillRect(0,0,w,h)
    g.lineWidth=.09
    g.strokeStyle='#6442ba'
    g.strokeRect(0,0,w,h)
    for(const sign of [-1,1]) for(let i=0;i<4+level*6;i++) {
      const x=(i*7.71+1.3)%w, y=sign===1?0:h
      let a={x,y}
      for(let j=0;j<3;j++) {
        const p={x:x+(j===1?-.04:.19),y:y+sign*(j+1)*(.12+.12*level)}
        line(g,a,p,.1,'#5a438f')
        line(g,a,p,.04,'#f6edff')
        a=p
      }
    }
  }
}

function weapon(g:Context,u:Unit,step=-1) {
  const c=config[u.role], w=c.weapon, active=u.phase==='active'||u.lastStrike===step, aiming=u.phase==='windup'
  const facing=u.facing.x>=0?1:-1
  if(w.kind==='shot') {
    const dir=aiming?u.facing:{x:facing,y:0}
    const p=add(u,dir,.68)
    if(u.role==='archer') {
      const a=add(u,rotate(dir,-.64),.62), b=add(u,rotate(dir,.64),.62)
      line(g,a,b,.04,ink)
      line(g,a,p,.095,'#83502c'); line(g,p,b,.095,'#83502c')
      if(aiming) line(g,add(u,dir,.32),add(u,dir,.94),.05,ink)
    } else if(u.role==='summoner') {
      g.fillStyle=ink; g.fillRect(p.x-.25,p.y-.22,.5,.44)
      g.fillStyle=gold; g.fillRect(p.x-.21,p.y-.18,.42,.36)
      g.fillStyle='#61378b'; g.fillRect(p.x-.18,p.y-.15,.36,.30)
    } else {
      const top=add(p,{x:0,y:-.38})
      line(g,top,add(p,{x:-facing*.18,y:.38}),.09,'#744426')
      dot(g,top.x,top.y,aiming?.21:.16,u.role==='mage'?'#ff8836':'#fff5bc',ink)
      if(u.role==='healer') dot(g,top.x,top.y,.08,'#db7999')
    }
    return
  }
  if(aiming && u.role==='great_axe_warrior') {
    const edge=blade(u,0).b
    const angle=Math.atan2(edge.y-u.y,edge.x-u.x)
    g.beginPath();g.moveTo(u.x,u.y)
    if(w.kind==='sweep') g.arc(u.x,u.y,w.outer+w.thickness,angle,angle+w.arc*(u.side==='left'?1:-1),u.side==='right')
    g.closePath();g.fillStyle='#e982303b';g.fill()
    g.strokeStyle='#ab5c21';g.lineWidth=.035;g.stroke()
  }
  const progress=u.phase==='active'?u.age/c.active:active?1:0
  const edge=blade(u,progress)
  const r=c.radius
  const held=active || aiming || w.kind==='push'
  const p=held?edge.b:{x:u.x+facing*r*1.45,y:u.y-r*.95}
  const a=held?edge.a:{x:u.x+facing*r*.86,y:u.y+r*.24}
  const width=edge.radius*2, steel=active?gold:'#b0c7de'
  if(w.kind==='push') {
    // Draw the shield face and boss along the same normal.
    const back=add({x:(a.x+p.x)/2,y:(a.y+p.y)/2},u.facing,-.12)
    line(g,add(a,u.facing,-.1),add(p,u.facing,-.1),.35,ink)
    line(g,add(a,u.facing,-.1),add(p,u.facing,-.1),.26,u.shield?'#3989b7':'#797790')
    line(g,a,p,width,steel)
    dot(g,back.x,back.y,.14,gold,ink)
    dot(g,back.x,back.y,.075,u.shield?'#84fbff':'#82674c')
    return
  }
  const axe=u.role==='great_axe_warrior'
  if(axe) {
    line(g,u,a,.15,ink)
    line(g,u,a,.08,'#ae652c')
  }
  line(g,a,p,width+.08,ink)
  line(g,a,p,width,steel)
  line(g,a,p,.045,cream)
  const normal={x:a.y-p.y,y:p.x-a.x}
  const d=(axe?.18:.14)/Math.hypot(normal.x,normal.y)
  const hilt=axe?p:a
  line(g,add(hilt,normal,-d),add(hilt,normal,d),axe?.15:.10,ink)
  line(g,add(hilt,normal,-d),add(hilt,normal,d),axe?.08:.05,axe?cream:gold)
  dot(g,a.x,a.y,.07,gold,ink)
}

function fighter(g:Context,u:Unit,b:Battle,hit:boolean,bars:boolean,reduced:boolean,assist:boolean) {
  const {x,y}=u,c=config[u.role],r=u.owner ? .24 : .42+(c.radius-.5)*.24,color=palette(u.side,assist)[1]
  const dir=u.facing.x>=0?1:-1
  const won=b.result===u.side+'Win'
  const mood=won?'won':hit?'hurt':u.phase==='cast'?'cast':u.phase==='windup'?'aim':'idle'
  const floating=['mage','summoner','healer'].includes(u.role)
  const heavy=['shield_guard','great_axe_warrior'].includes(u.role)
  const moving=x!==u.previous.x || y!==u.previous.y
  const cycle=floating?110:heavy?42:u.role==='archer'?24:32
  const motion=.5-.5*Math.cos((b.step+u.id*5)*Math.PI*2/cycle)
  const lift=reduced||!b.step||b.result||u.role==='assassin'?0:
    r*motion*(floating?.115:moving?(heavy?.06:.105):.022)
  const squash=reduced?0:hit&&!won?.14:heavy&&moving?.05*(1-motion):0
  g.save()
  g.translate(x,y+r*.74)
  g.scale(1,.32)
  dot(g,0,0,r*1.08,'#1b143b4a')
  g.restore()
  g.save()
  g.translate(x,y-lift)
  g.scale(dir*r*(1+squash*.55)/12,r*(1-squash)/12)
  body(g,u.role,u.side,mood,assist)
  g.restore()
  if(c.weapon.kind==='shot' && r!==.5) {
    g.save()
    g.translate(x,y)
    g.scale(r*2,r*2)
    g.translate(-x,-y)
    weapon(g,u,b.step)
    g.restore()
  } else weapon(g,u,b.step)
  if(bars) {
    const top=y-1.85*r-.36, w=Math.max(.78,2*r+.24)
    g.fillStyle=ink;g.fillRect(x-w/2,top,w,.19+(c.mana||u.shield? .10:0))
    g.fillStyle=color;g.fillRect(x-w/2+.03,top+.03,(w-.06)*u.hp/(HP*c.health),.13)
    if(c.mana) {
      g.fillStyle='#62c9ff'
      g.fillRect(x-w/2+.03,top+.19,(w-.06)*u.mana/c.mana.max,.07)
    }
    if(u.shield) {g.fillStyle=gold;g.fillRect(x-w/2+.03,top+.19,(w-.06)*u.shield/(HP*c.shield!),.07)}
  }
}

function projectiles(g:Context,b:Battle,soft:boolean) {
  for(const m of b.meteors) {
    const source=b.units[m.source-1], c=config[source.role].mana!.skill
    if(c.kind!=='meteor') continue
    const {dark,main,light}=danger
    dot(g,m.x,m.y,.65*(m.due-b.step)/c.delay,main+'45',light)
    dot(g,m.x,m.y,.09,main,dark)
  }
  g.save()
  if(soft) g.globalAlpha=.6
  for(const s of b.shots) {
    const role=b.units[s.source-1].role
    if(role==='archer') {
      const a=add(s,s.velocity,-2)
      if(s.currentHpRatio!==undefined) {
        line(g,add(s,s.velocity,-4),s,.22,'#ffae2788')
        line(g,add(s,s.velocity,-3),s,.11,'#fff7a1')
        dot(g,s.x,s.y,.13,'#fffce3','#cf6400')
      } else {
        line(g,a,s,.11,ink); line(g,a,s,.06,'#ffda85')
        dot(g,s.x,s.y,.075,ink)
      }
    } else dot(g,s.x,s.y,s.radius,role==='mage'?'#ff793a':role==='healer'?'#ffffb4':'#bc8bff',ink)
  }
  g.restore()
}

function sparks(g:Context,p:Point,t:number,size:number,color:string) {
  g.fillStyle=color
  for(let i=0;i<6;i++) {
    const angle=i*Math.PI/3+.25
    const r=size*(.32+.65*t), width=.1*(1-t)+.025
    g.fillRect(p.x+r*Math.cos(angle),p.y+r*Math.sin(angle)-.16*t,width,width)
  }
}

function farewell(g:Context,b:Battle,e:BattleEvent,t:number,assist:boolean) {
  const u=b.units[e.source-1],r=config[u.role].radius
  g.save()
  g.globalAlpha=(1-t)*.78
  g.translate(e.x,e.y)
  const scale=r*(1-.6*t)/12
  g.scale(scale*(u.facing.x<0?-1:1),scale)
  body(g,u.role,u.side,'lost',assist)
  g.restore()
  g.save()
  g.globalAlpha=1-t
  g.translate((u.side==='left'?-1:1)*t*r, r*t*(3*t-2))
  weapon(g,{...u,phase:'idle'})
  g.restore()
  sparks(g,e,t,1.15,cream)
}

export function draw(g:Context,b:Battle,events:BattleEvent[],bars:boolean,collision:boolean,lines:boolean,
                     reduced=false,assist=false,soft=false,numbers=true,hover=-1,selected:number[]=[],clearGrid=false,overlay?:Overlay) {
  const factor=zoom
  const scale=g.canvas.width/view.width*factor
  const {left,top}=camera(factor)
  g.setTransform(1,0,0,1,0,0)
  g.clearRect(0,0,g.canvas.width,g.canvas.height)
  g.setTransform(scale,0,0,scale,left*scale,top*scale)
  g.lineCap='round'
  ground(g,b)
  grid(g,b.step,assist,clearGrid)
  if(overlay) diagnostics(g,b,overlay)
  if(!b.step && hover>=0 && !overlay?.hits) {
    const u=b.units.find(v=>b.hex.cell[v.id]===hover)
    if(u) {
      const c=config[u.role]
      ranges(g,hover,c.range,c.reach??c.range)
    }
  }
  // Keep the full warning on the ground until impact, below units and bars.
  if(!b.result) for(const m of b.meteors) areaTiles(g,m,m.radius,true)
  g.save()
  if(soft) g.globalAlpha=.32
  for(const e of events) {
    const age=b.step-e.step
    if(e.kind==='blast' && age<15) {
      const t=age/15
      g.save()
      g.globalAlpha=(soft?.45:1)*(1-t)**2
      areaTiles(g,e,e.value)
      if(!soft && !reduced) sparks(g,e,t,e.value+.65,'#ffd341')
      g.restore()
    }
    if(e.kind==='evergreen' && age<14) {
      line(g,b.units[e.source-1],e,.075,'#40bc8e')
      dot(g,e.x,e.y,.67,'#5affa72d','#116449')
    }
    if(e.kind==='regen' && age<12) dot(g,e.x,e.y,.59,'#5affa72d','#dcff8d')
    if(e.kind==='heal' && age<14) {
      line(g,b.units[e.source-1],e,.095,'#fffdc9')
      dot(g,e.x,e.y,.60,'#ffe55d33','#fffa96')
    }
    if(e.kind==='dash' && age<12) {
      line(g,e,b.units[e.source-1],.19,'#69358ba8')
      line(g,e,b.units[e.source-1],.06,'#e8d0ff')
    }
    if(e.kind==='summon' && age<18) dot(g,e.x,e.y,.52,'#9366eb55','#fff1ac')
    if(e.kind==='death' && !reduced && !b.result) farewell(g,b,e,age/24,assist)
  }
  g.restore()
  if(lines) for(const u of b.units) {
    const target=b.units[u.target-1]
    if(u.hp && target?.hp) line(g,u,target,.045,'#6e3d96')
  }
  for(const id of selected) {
    const u=b.units[id-1]
    if(!u?.hp) continue
    const target=b.units[u.target-1]
    if(selected.length===1 && target?.hp) line(g,u,target,.055,'#ffe25c')
    dot(g,u.x,u.y,.79,'#ffcd452e','#573708')
    dot(g,u.x,u.y,.73,'transparent','#ffdf57')
  }
  const live=b.units.filter(u=>u.hp).sort((u,v)=>u.y-v.y)
  for(const u of live) {
    fighter(g,u,b,!soft && events.some(e=>e.kind==='hit' && e.target===u.id && b.step-e.step<6),bars,reduced,assist)
  }
  if(!b.result) projectiles(g,b,soft)
  if(collision) for(const u of live) dot(g,u.x,u.y,blocker,'transparent','#017391')
  // Combine nearby hits per target. Keep heals and shield breaks distinct.
  const labels=new Map<string,{event:BattleEvent,total:number,heavy:boolean}>()
  for(const e of events) {
    const age=b.step-e.step
    if(e.kind==='break' && age<16) {
      dot(g,e.x,e.y,.78,'transparent',gold)
      if(!soft && !reduced) sparks(g,e,age/16,1.15,'#4deaff')
    }
    if(e.kind!=='hit' && e.kind!=='heal' && e.kind!=='regen') continue
    const source=b.units[e.source-1]
    const heavy=e.kind==='hit' && (source.crit || source.role==='great_axe_warrior' || e.value>=14)
    if(!soft && !reduced && e.kind==='hit' && age<10) sparks(g,e,age/10,heavy?1.2:.8,heavy?gold:cream)
    if(!numbers) continue
    const key=(e.kind==='hit'?'hit':'heal')+e.target
    const prev=labels.get(key)
    labels.set(key,{event:e,total:(prev?.total??0)+e.value,heavy:heavy||!!prev?.heavy})
  }
  g.setTransform(1,0,0,1,left*scale,top*scale)
  g.textAlign='center'
  g.lineWidth=.09*scale
  for(const u of live) if(u.evergreen?.length) {
    const text=t('stacks',{count:u.evergreen.length})
    const x=(u.x+config[u.role].radius+.32)*scale, y=(u.y-.55)*scale
    g.font='bold '+Math.round(.49*scale)+'px system-ui'
    g.strokeStyle='#073939'; g.strokeText(text,x,y)
    g.fillStyle='#a4ff8f'; g.fillText(text,x,y)
  }
  for(const {event:e,total,heavy} of labels.values()) {
    const heal=e.kind!=='hit'
    const x=Math.min(field.width-.48,Math.max(.48,e.x+(heal?.32:-.16)))
    const y=Math.max(-.98,e.y-1.44-(heal?.5:0)-(reduced?0:(b.step-e.step)*.022))
    const str=t(heal?'restore':'damage',{value:Math.round(total*10)/10})
    g.font='bold '+Math.round((heavy?.57:.45)*scale)+'px system-ui'
    g.strokeStyle=ink;g.strokeText(str,x*scale,y*scale)
    g.fillStyle=heal?'#a5ffba':heavy?'#ffbe44':'#fff4d3'
    g.fillText(str,x*scale,y*scale)
  }
}
