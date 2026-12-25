import { starters } from '../content/catalog.ts'
import { teamLimit } from '../content/config.ts'
import type { Scene } from '../simulation/model.ts'
import { defaults,arenaControls,roles,unitControls,validNumber,validSettings,type Control,type Settings } from './balance.ts'

export type Scope='arena'|'characters'|'settings'
export type Lineup={name:string,width:number,scene:Scene}
const header={format:'ball-arena'}
const values=(fields:Control[])=>Object.fromEntries(fields.map(f=>[f.label,f.value]))

export function settingsFile(s:Settings,kind:Scope) {
  if(!validSettings(s)) throw Error('Invalid settings')
  return {...header,version:3,kind,
    arena:kind==='characters'?undefined:values(arenaControls(s)),
    characters:kind==='arena'?undefined:Object.fromEntries(roles.map(r=>[r,values(unitControls(s.units[r]))]))}
}
export function lineupFile(data:Lineup) {
  return {...header,version:1,kind:'lineup',...data}
}

function check(ok:unknown):asserts ok {
  if(!ok) throw Error('Invalid arena file')
}
function object(data:unknown,keys:string[]):asserts data is Record<string,unknown> {
  check(data && typeof data==='object' && !Array.isArray(data))
  check(Object.keys(data).length===keys.length && keys.every(k=>Object.hasOwn(data,k)))
}
function install(data:unknown,fields:Control[]) {
  object(data,fields.map(f=>f.label))
  for(const f of fields) {
    const n=data[f.label]
    check(typeof n==='number' && validNumber(f,n))
    f.set(n)
  }
}
// v1/v2 stored the full charge interval. Keep it exact using an integer ratio.
function migrateMana(data:unknown,fields:Control[],version:number,base:NonNullable<Settings['units']['archer']['mana']>) {
  const other=fields.filter(f=>!f.label.startsWith('mana'))
  const key=base.perAttack?'chargeCount':'recharge'
  object(data,[...other.map(f=>f.label),key,...(version===2?['manaMax']:[])])
  const cap=version===1?100:data.manaMax
  const interval=data[key]
  check(typeof cap==='number' && Number.isInteger(cap) && cap>=1 && cap<=10000)
  check(typeof interval==='number')
  const scale=base.perAttack?1:10
  const duration=interval*scale
  check(Number.isInteger(duration) && (base.perAttack?duration>=1 && duration<=30:duration>=5 && duration<=600))
  const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a
  const divisor=gcd(duration,scale)
  const size=duration/divisor, gain=scale/divisor
  const multiple=Math.max(1,Math.min(Math.round(cap/size),Math.floor(10000/Math.max(size,gain))))
  const original=cap===100 && base.max*scale===duration*(base.perAttack||base.perSecond)
  const result:Record<string,unknown>={...data,manaMax:original?base.max:size*multiple,manaInitial:0,
    manaAttack:base.perAttack?(original?base.perAttack:gain*multiple):0,
    manaSecond:base.perSecond?(original?base.perSecond:gain*multiple):0}
  delete result[key]
  return result
}
export function readFile(text:string,base:Settings,onMigration?:()=>void):Settings
export function readFile(text:string):Lineup
export function readFile(text:string,base?:Settings,onMigration?:()=>void) {
  check(text.length<=1000000)
  const data:Record<string,unknown>=JSON.parse(text)
  check(data && typeof data==='object' && 'kind' in data)
  const keys=['format','version','kind']
  const kind=data.kind
  if(base) {
    check(kind==='arena'||kind==='characters'||kind==='settings')
    if(kind!=='characters') keys.push('arena')
    if(kind!=='arena') keys.push('characters')
  } else {
    check(kind==='lineup')
    keys.push('name','width','scene')
  }
  object(data,keys)
  check(data.format===header.format && (data.version===1 || (base && (data.version===2 || data.version===3))))
  if(base) {
    const next=structuredClone(base)
    if(kind!=='characters') install(data.arena,arenaControls(next))
    if(kind!=='arena') {
      object(data.characters,roles)
      for(const r of roles) {
        const fields=unitControls(next.units[r])
        const m=defaults.units[r].mana
        const raw=data.characters[r]
        install(m && data.version!==3?migrateMana(raw,fields,data.version,m):raw,fields)
      }
      if(data.version!==3) onMigration?.()
    }
    check(validSettings(next))
    return next
  }
  const {name,width,scene}=data
  check(typeof name==='string' && name.trim() && name.length<=48)
  check(typeof width==='number' && Number.isInteger(width) && width>=30 && width<=96)
  object(scene,['seed','roster'])
  const {seed,roster}=scene
  check(typeof seed==='number' && seed===(seed>>>0))
  check(Array.isArray(roster) && roster.length<=2*teamLimit)
  const count={left:0,right:0}
  const result:Scene={seed,roster:[]}
  for(const entry of roster) {
    object(entry,['side','role','x','y'])
    const {side,role,x,y}=entry
    check((side==='left'||side==='right') && ++count[side]<=teamLimit)
    const starter=starters.find(id=>id===role)
    check(starter && typeof x==='number' && typeof y==='number')
    const depth=side==='left'?x:width-x
    check(depth>=0 && depth<=width*.4 && y>=0 && y<=width*.4)
    result.roster.push({side,role:starter,x,y})
  }
  return {name:name.trim(),width,scene:result}
}
