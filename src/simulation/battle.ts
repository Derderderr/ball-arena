import { config, timing, tuning } from '../content/config.ts'
import { direction } from './geometry.ts'
import { type Battle, type Effects, type Unit, record } from './model.ts'
import { advanceShots, fire } from './projectiles.ts'
import { critical, cast, dash } from './skills.ts'
import { restore,tickEvergreen } from './support.ts'
import { HZ,HP } from './rules.ts'
import { hexReach, waitForContact, hexSwing, moveHex, cells } from './hex.ts'
import { resolve } from './resolve.ts'

// Carry elapsed recharge ticks only. A full bar cannot bank extra mana.
function gainMana(u:Unit,max:number,amount:number) {
  u.mana=Math.min(max,u.mana+amount)
  if(u.mana===max) u.manaCarry=0
}

function act(b:Battle,u:Unit,live:Unit[],effects:Effects) {
  const c=config[u.role], clock=timing(c)
  const target=b.units[u.target-1]
  if(u.phase==='idle') {
    if(b.hex.travel[u.id]) return
    if(cast(b,u,live,effects)) return
    if(!target?.hp || !hexReach(b.hex,u,target) || waitForContact(b.hex,u,target)) return
    u.phase='windup'
    u.age=0
    record(b,'start',u,target)
  }
  if(u.phase==='windup') {
    if(u!==target) u.facing=direction(u,cells[b.hex.cell[target.id]])
    if(u.age<clock.windup) {
      u.age++
      return
    }
    u.phase='active'
    u.age=0
    u.hits=[]
    u.crit=critical(u,b.seed)
    if(c.mana?.perAttack) gainMana(u,c.mana.max,c.mana.perAttack)
    record(b,'attack',u,target,u.crit?2:1)
    if(c.healingAttack && u.side===target.side) {
      if(hexReach(b.hex,u,target)) restore(b,effects,u,target,c.attack)
      else record(b,'miss',u,target)
    } else if(c.weapon.kind==='shot') fire(b,u,target)
  }
  if(u.phase==='active') {
    hexSwing(b.hex,u,live,effects)
    if(++u.age===clock.active) {
      if(c.weapon.kind!=='shot' && !u.hits.length) record(b,'miss',u)
      u.lastStrike=b.step
      const rate=Math.round(c.rate*100)
      const ticks=HZ*100+u.carry
      u.carry=ticks%rate
      u.recovery=Math.floor(ticks/rate)-clock.active-clock.windup
      u.phase=u.recovery?'recover':'idle'
      u.age=0
    }
    return
  }
  const recovery=u.phase==='cast' ? tuning.spellRecovery : u.recovery
  if(++u.age>=recovery) {
    u.phase='idle'
    u.age=0
  }
}

export function step(b:Battle) {
  if(b.result) return
  b.step++
  b.events=[]
  const live=b.units.filter(u=>u.hp>0)
  const effects:Effects={hits:[],healing:new Map(),births:[]}
  for(const u of live) {
    u.previous={x:u.x,y:u.y}
    const mana=config[u.role].mana
    if(mana?.perSecond && u.mana<mana.max) {
      u.manaCarry+=mana.perSecond
      const points=Math.floor(u.manaCarry/HZ)
      u.manaCarry%=HZ
      gainMana(u,mana.max,points)
    }
    const target=b.units[u.target-1]
    if(u.phase==='windup' && (!target?.hp || (u.side===target.side &&
      target.hp>=config[target.role].health*HP))) {
      record(b,'cancel',u)
      u.phase='idle'
      u.age=0
    }
  }
  if(b.step===1) for(const u of live) dash(b,u,live)
  tickEvergreen(b,live,effects)
  moveHex(b,b.hex,live)
  advanceShots(b,live,effects)
  for(const u of live) act(b,u,live,effects)
  resolve(b,live,effects)
}

export function run(b:Battle,observe?:(b:Battle)=>void) {
  while(!b.result) {
    step(b)
    observe?.(b)
  }
  return b
}
