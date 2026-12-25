import { config, field } from '../content/config.ts'
import { HP, HZ } from './rules.ts'
import { type Battle, type Unit, type Effects, type Projectile, record } from './model.ts'
import { type Point, sub, add, length, direction, distance, contact, intercept, snap } from './geometry.ts'

export function fire(b:Battle,u:Unit,target:Unit,special=false) {
  const c=config[u.role], w=c.weapon
  if(w.kind!=='shot') throw Error('Projectile weapon required')
  const skill=special ? c.mana?.skill : undefined
  const power=skill?.kind==='power_arrow'?skill:null
  const speed=w.speed/HZ
  const aim=intercept(sub(target,u),sub(target,target.previous),speed)
  const dir=direction({x:0,y:0},aim)
  u.facing=dir
  const velocity={x:snap(dir.x*speed),y:snap(dir.y*speed)}
  b.shots.push({source:u.id,target:target.id,x:u.x,y:u.y,velocity,radius:w.radius,
    remaining:w.blast?length(aim):field.width+field.height,damage:power?c.attack*power.multiplier:c.attack,
    ...(power?{currentHpRatio:power.currentHpRatio}:{}),
    blast:w.blast??0})
}

function area(source:Unit,p:Point,radius:number,damage:number,live:Unit[],effects:Effects,f:number) {
  for(const target of live) if(target.side!==source.side) {
    const at=add(target.previous,sub(target,target.previous),f)
    if(distance(at,p)<=radius+config[target.role].radius+1e-10) effects.hits.push({source,target,raw:damage})
  }
}

function fly(b:Battle,s:Projectile,live:Unit[],effects:Effects) {
  const source=b.units[s.source-1]
  const speed=length(s.velocity)
  const end=Math.min(1,s.remaining/speed)
  const contacts:{v:Unit,t:number,offset:number}[]=[]
  for(const v of live) {
    if(v.side===source.side) continue
    const dv=sub(v,v.previous)
    const time=contact(sub(s,v.previous),sub(s.velocity,dv),s.radius+config[v.role].radius)
    if(time===null || time>end) continue
    const d=sub(add(v.previous,dv,time),s)
    const offset=Math.abs(d.x*s.velocity.y-d.y*s.velocity.x)
    contacts.push({v,t:time,offset})
  }
  contacts.sort((a,b)=>a.t-b.t || a.offset-b.offset || a.v.id-b.v.id)
  for(const {v,t} of contacts) {
    if(s.blast) {
      const p=add(s,s.velocity,t)
      record(b,'blast',source,v,s.blast,p)
      area(source,p,s.blast,s.damage,live,effects,t)
      return false
    }
    // Use the actual interceptor's HP before this step's simultaneous settlement.
    const raw=s.damage+(s.currentHpRatio??0)*v.hp/HP
    effects.hits.push({source,target:v,raw})
    return false
  }
  s.x=snap(s.x+s.velocity.x*end)
  s.y=snap(s.y+s.velocity.y*end)
  s.remaining=snap(s.remaining-speed)
  if(s.remaining<=0 && s.blast) {
    record(b,'blast',source,undefined,s.blast,s)
    area(source,s,s.blast,s.damage,live,effects,end)
    return false
  }
  if(s.remaining<=0 || s.x<0 || s.x>field.width || s.y<0 || s.y>field.height) {
    record(b,'miss',source,undefined,0,s)
    return false
  }
  return true
}

export function advanceShots(b:Battle,live:Unit[],effects:Effects) {
  b.shots=b.shots.filter(s=>fly(b,s,live,effects))
  b.meteors=b.meteors.filter(m=>{
    if(m.due>b.step) return true
    const source=b.units[m.source-1]
    record(b,'blast',source,undefined,m.radius,m)
    area(source,m,m.radius,m.damage,live,effects,1)
    return false
  })
}
