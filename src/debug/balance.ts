import { config, field, timing } from '../content/config.ts'
import type { Character } from '../content/types.ts'
import type { Role } from '../content/catalog.ts'
import { HZ, setClock } from '../simulation/rules.ts'
import type { Key } from '../i18n/text.ts'

export const roles=Object.keys(config) as Role[]
export const defaults={
  arena:{width:48,stormAt:30,endAt:60,stormBase:2,stormGrowth:.4},
  units:structuredClone(config)
}
export type Settings=typeof defaults
export type Control={
  label:Key, value:number, min:number, max:number, step:number, set:(n:number)=>void
}

export function arenaControls(s:Settings):Control[] {
  const a=s.arena
  return [
    {label:'arenaWidth',value:a.width,min:30,max:96,step:1,set:n=>a.width=n},
    {label:'stormAt',value:a.stormAt,min:1,max:299,step:1,set:n=>a.stormAt=n},
    {label:'endAt',value:a.endAt,min:2,max:300,step:1,set:n=>a.endAt=n},
    {label:'stormBase',value:a.stormBase,min:0,max:100,step:.1,set:n=>a.stormBase=n},
    {label:'stormGrowth',value:a.stormGrowth,min:0,max:20,step:.1,set:n=>a.stormGrowth=n}
  ]
}

export function unitControls(c:Character):Control[] {
  const fields:Control[]=[]
  function add(label:Key,value:number,min:number,max:number,step:number,set:(n:number)=>void) {
    fields.push({label,value:+value.toFixed(6),min,max,step,set})
  }
  const m=c.mana, s=m?.skill, w=c.weapon
  add('statHP',c.health,1,10000,1,n=>c.health=n)
  add('statAttack',c.attack,.01,1000,.01,n=>c.attack=n)
  add('statDefense',c.defense,0,500,.01,n=>c.defense=n)
  add('statSpeed',c.speed,.01,15,.01,n=>c.speed=n)
  add('statRate',c.rate,.01,50,.01,n=>c.rate=n)
  add('statRange',c.range,.01,30,.01,n=>{
    if(s?.kind==='evergreen') s.range=+(s.range/c.range*n).toFixed(6)
    c.range=n
  })
  add('statSize',2*c.radius,.4,1.8,.05,n=>c.radius=n/2)
  if(c.reach!==undefined) add('statReach',c.reach,.01,30,.01,n=>c.reach=n)
  if(c.shield!==undefined) add('statShield',c.shield,0,5000,1,n=>c.shield=n)
  if(w.kind==='sweep') add('statArc',w.arc*180/Math.PI,10,360,1,n=>w.arc=n*Math.PI/180)
  if(w.kind==='push') add('statWidth',w.width,.2,6,.05,n=>w.width=n)
  if(w.kind==='shot') {
    add('shotSpeed',w.speed,1,60,.5,n=>w.speed=n)
    if(w.blast) add('shotBlast',w.blast,.1,10,.1,n=>w.blast=n)
  }
  if(c.dash!==undefined) add('statDash',c.dash,0,96,.5,n=>c.dash=n)
  const crit=c.critical
  if(crit) {
    add('critChance',crit.chance*100,0,100,1,n=>crit.chance=n/100)
    add('critDamage',crit.multiplier*100,100,1000,5,n=>crit.multiplier=n/100)
    add('firstCrit',Number(crit.firstGuaranteed),0,1,1,n=>crit.firstGuaranteed=!!n)
  }
  if(m) {
    add('manaMax',m.max,1,10000,1,n=>m.max=n)
    add('manaInitial',m.initial,0,10000,1,n=>m.initial=n)
    add('manaSecond',m.perSecond,0,10000,1,n=>m.perSecond=n)
    add('manaAttack',m.perAttack,0,10000,1,n=>m.perAttack=n)
  }
  if(s?.kind==='power_arrow') {
    add('arrowPower',s.multiplier*100,10,1000,5,n=>s.multiplier=n/100)
    add('arrowLife',s.currentHpRatio*100,0,100,1,n=>s.currentHpRatio=n/100)
  }
  if(s?.kind==='evergreen') {
    add('healScale',s.range/c.range,.5,10,.5,n=>s.range=n*c.range)
    add('healTick',s.amount,1,500,1,n=>s.amount=n)
    add('healTicks',s.ticks,1,30,1,n=>s.ticks=n)
  }
  if(s?.kind==='meteor') {
    add('spellHit',s.damage,1,2000,1,n=>s.damage=n)
    add('spellRadius',s.radius,.1,20,.1,n=>s.radius=n)
    add('spellDelay',s.delay/HZ,.1,10,.1,n=>s.delay=Math.round(n*HZ))
  }
  if(s?.kind==='summon') add('summonCap',s.limit,1,5,1,n=>s.limit=n)
  return fields
}

// Scale attack phases together. Never compound previous edits or shorten
// the advertised period by leaving an old windup longer than a new cycle.
export function prepare(role:Role,c:Character) {
  const base=defaults.units[role]
  const speed=c.rate/base.rate
  const clock=timing(base,speed)
  c.windup=clock.windup
  c.active=c.weapon.kind==='shot'?1:clock.active
  const w=c.weapon
  if(w.kind==='sweep' && base.weapon.kind==='sweep') {
    w.outer=c.radius+c.reach!
    w.inner=Math.min(base.weapon.inner,.85*w.outer)
  }
  if(w.kind==='push') w.reach=c.radius+c.reach!
}

export function validNumber(f:Control,n:number) {
  return Number.isFinite(n) && n>=f.min && n<=f.max &&
    Math.abs((n-f.min)/f.step-Math.round((n-f.min)/f.step))<1e-6
}

export function validMana(c:Character) {
  return !c.mana || c.mana.initial<=c.mana.max
}

export function validSettings(s:Settings) {
  const all=[...arenaControls(s),...roles.flatMap(r=>unitControls(s.units[r]))]
  return roles.every(r=>validMana(s.units[r]) && s.units[r].range<=(s.units[r].reach??Infinity)) && s.arena.stormAt<s.arena.endAt && all.every(f=>validNumber(f,f.value))
}

// The offline editor owns one battle. Install a validated snapshot only
// when the playback is stopped and immediately rebuild the initial state.
export function applySettings(s:Settings) {
  if(!validSettings(s)) throw Error('Invalid battle settings')
  const {arena,units}=structuredClone(s)
  for(const r of roles) prepare(r,units[r])
  Object.assign(config,units)
  field.width=arena.width
  field.height=field.zone=arena.width*2/5
  setClock(arena.stormAt,arena.endAt,arena.stormBase,arena.stormGrowth)
}
