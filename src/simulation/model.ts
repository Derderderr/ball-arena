import { board, type Board } from './hex.ts'
import type { Role, Starter } from '../content/catalog.ts'
import type { Report } from './report.ts'
import type { Point } from './geometry.ts'
import { HP, type Clock, type Side, type Result } from './rules.ts'
import { config, version } from '../content/config.ts'

export type Spawn = Point & {role:Starter, side:Side}
export type Scene = {width?:number, seed:number, roster:Spawn[]}
export type Unit = Point & {
  id:number, side:Side, role:Role, owner:number, hp:number, shield:number, mana:number, manaCarry:number,
  previous:Point, facing:Point, target:number, phase:'idle'|'windup'|'active'|'recover'|'cast',
  evergreen?:{source:number,amount:number,next:number,remaining:number}[]
  lastStrike?:number
  carry:number, recovery:number, age:number, hits:number[], damage:number, crit:boolean, random:number, dashed:boolean, retryAt:number
}
export type EventKind = 'start'|'cancel'|'attack'|'hit'|'break'|'death'|'evergreen'|'regen'|'heal'|'summon'|'blocked'|
  'dash'|'meteor'|'blast'|'power_arrow'|'miss'|'overtime'
export type BattleEvent = Point & {step:number,kind:EventKind, source:number, target:number, value:number}
export type Projectile = Point & {
  source:number, target:number, velocity:Point, radius:number, remaining:number, damage:number,
  blast:number, currentHpRatio?:number
}
export type Meteor = Point & {source:number, due:number, radius:number, damage:number}
export type Battle = {
  report?:Report
  clock?:Clock
  hex:Board
  shots:Projectile[], meteors:Meteor[],
  version:typeof version, step:number, seed:number, units:Unit[], result:Result|null,
  initial:Record<Side,number>, events:BattleEvent[]
}
export type Hit = {source:Unit, target:Unit, raw:number}
export type Effects = {
  hits:Hit[], healing:Map<number,number>, births:Unit[]
  healers?:Map<number,{id:number,ticks:number}[]>
}

export function unit(id:number,side:Side,role:Role,p:Point,owner=0):Unit {
  const c=config[role]
  return {id,side,role,owner,x:p.x,y:p.y,hp:c.health*HP, shield:(c.shield??0)*HP,mana:c.mana?.initial??0,manaCarry:0,
    previous:{x:p.x,y:p.y},facing:{x:side==='left'?1:-1,y:0},target:0,phase:'idle',carry:0,recovery:0,age:0,hits:[],
    damage:0,crit:false,random:0,dashed:false,retryAt:0}
}
export function begin(scene:Scene,clock?:Clock):Battle {
  const units=scene.roster.map((s,i)=>unit(i+1,s.side,s.role,s))
  const initial={left:0,right:0}
  for(const u of units) initial[u.side]+=u.hp
  return {...(clock?{clock}:{}),hex:board(scene),shots:[],meteors:[],step:0,seed:scene.seed,version,units,initial,result:null,events:[]}
}
export function record(b:Battle,kind:EventKind,source:Unit,target?:Unit,value=0,p:Point=target??source) {
  b.events.push({step:b.step,kind,source:source.id,target:target?.id??0,value,x:p.x,y:p.y})
}
export function totals(b:Battle,side:Side) {
  let hp=0, shield=0, count=0, summons=0
  for (const u of b.units) if(u.side===side && u.hp>0) {
    hp+=u.hp
    shield+=u.shield
    if(u.owner) summons++
    else count++
  }
  return { hp:hp/HP, max:b.initial[side]/HP, fraction:b.initial[side]?Math.min(1,hp/b.initial[side]):0,
    shield:shield/HP, count, summons }
}
