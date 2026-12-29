import { starters } from '../content/catalog.ts'
import type { Scene } from '../simulation/model.ts'
import { makeCells, deploymentCapacity } from '../simulation/hex.ts'
import { allowed } from './editor.ts'
import { arenaControls,roles,unitControls,validNumber,validSettings,type Control,type Settings } from './balance.ts'

export type Scope='arena'|'characters'|'settings'
export type Lineup={name:string,width:number,scene:Scene}
const header={format:'ball-arena'}
const values=(fields:Control[])=>Object.fromEntries(fields.map(f=>[f.label,f.value]))

export function settingsFile(s:Settings,kind:Scope) {
  if(!validSettings(s)) throw Error('Invalid settings')
  return {...header,version:5,kind,
    quickActions:kind==='arena'?undefined:s.quickActions,
    arena:kind==='characters'?undefined:values(arenaControls(s)),
    characters:kind==='arena'?undefined:Object.fromEntries(roles.map(r=>[r,values(unitControls(s.units[r]))]))}
}
export function lineupFile(data:Lineup) {
  const tiles=makeCells(data.width)
  const roster=data.scene.roster.map(({role,side,x,y})=>{
    const tile=tiles.find(c=>c.x===x&&c.y===y)
    if(!tile) throw Error('Invalid tile')
    return {role,side,col:tile.col,row:tile.row}
  })
  return {...header,version:2,kind:'lineup',name:data.name,width:data.width,scene:{seed:data.scene.seed,roster}}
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
export function readFile(text:string,base:Settings):Settings
export function readFile(text:string):Lineup
export function readFile(text:string,base?:Settings) {
  check(text.length<=1000000)
  const data:Record<string,unknown>=JSON.parse(text)
  check(data && typeof data==='object' && 'kind' in data)
  const keys=['format','version','kind']
  const kind=data.kind
  if(base) {
    check(kind==='arena'||kind==='characters'||kind==='settings')
    if(kind!=='characters') keys.push('arena')
    if(kind!=='arena') {
      keys.push('characters')
      if(data.version===5) keys.push('quickActions')
    }
  } else {
    check(kind==='lineup')
    keys.push('name','width','scene')
  }
  object(data,keys)
  check(data.format===header.format && (base?data.version===4||data.version===5:data.version===2))
  if(base) {
    const next=structuredClone(base)
    if(kind!=='characters') install(data.arena,arenaControls(next))
    if(kind!=='arena') {
      // A v4 character file predates short actions, including v4 in old replays.
      const quick=data.version===5?data.quickActions:false
      check(typeof quick==='boolean')
      next.quickActions=quick
      object(data.characters,roles)
      for(const r of roles) {
        const fields=unitControls(next.units[r])
        install(data.characters[r],fields)
      }
    }
    check(validSettings(next))
    return next
  }
  const {name,width,scene}=data
  check(typeof name==='string' && name.trim() && name.length<=48)
  check(typeof width==='number' && Number.isInteger(width) && [20,30,40].includes(width))
  object(scene,['seed','roster'])
  const {seed,roster}=scene
  check(typeof seed==='number' && seed===(seed>>>0))
  const capacity=deploymentCapacity(width)
  check(Array.isArray(roster) && roster.length<=2*capacity)
  const count={left:0,right:0}
  const tiles=makeCells(width),used=new Set<number>()
  const result:Scene={seed,roster:[]}
  for(const entry of roster) {
    object(entry,['side','role','col','row'])
    const {side,role,col,row}=entry
    check((side==='left'||side==='right') && ++count[side]<=capacity)
    const starter=starters.find(id=>id===role)
    const tile=tiles.find(c=>c.col===col && c.row===row)
    check(starter && tile && allowed(side,tile.col,width) && !used.has(tile.id))
    used.add(tile.id)
    const {x,y}=tile
    result.roster.push({side,role:starter,x,y})
  }
  return {name:name.trim(),width,scene:result}
}
