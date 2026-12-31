import { stream } from './random.ts'
import { starters, type Starter } from '../content/catalog.ts'
import { deploymentColumns,makeCells,matchWidth } from '../simulation/hex.ts'
import type { Scene, Spawn } from '../simulation/model.ts'
import type { Side } from '../simulation/rules.ts'

export const roundCount=8
export const scheduleVersion=3
export const themeRate=.10
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))
export function templateSize(bias:number) {
  return Math.round(bias<=50?2+bias*3/50:5+(bias-50)/10)
}
export function nextBias(bias:number,total:number) {
  return clamp(bias+(10-total)*(total>10?4:5)+2,0,100)
}

type Random=()=>number
const draw=<T>(list:readonly T[],rng:Random)=>list[Math.floor(rng()*list.length)]

// Provisional per-role budget by template size, not combat stats or win odds.
const values:Record<Starter,[number,number,number,number]>={
  swordsman:[85,80,80,75], shield_guard:[105,105,110,110],
  great_axe_warrior:[90,100,105,110], assassin:[140,120,100,95],
  mage:[70,75,80,85], archer:[125,140,145,150],
  healer:[95,110,120,125], summoner:[115,110,105,105]
}
function team(n:number,theme:boolean,rng:Random) {
  const roles:Starter[]=[]
  if(theme) {
    const main=draw(starters,rng)
    while(roles.length<Math.ceil(n*.6)) roles.push(main)
  }
  while(roles.length<n) {
    const first=draw(starters,rng)
    roles.push(roles.includes(first)?draw(starters,rng):first)
  }
  return roles
}
function matchup(size:number,rng:Random) {
  const tier=size<=3?0:size<=5?1:size<=7?2:3
  const cost=(roles:Starter[])=>roles.reduce((sum,r)=>sum+values[r][tier],0)
  const themed=rng()<themeRate
  const a=team(size,themed,rng)
  const target=cost(a), key=[...a].sort().join()
  const asymmetric=rng()<.2+.05*size
  // Permit larger headcount gaps only when the rosters support them.
  const options=new Map<number,Starter[]>()
  for(let i=0;i<24;i++) {
    const delta=asymmetric?draw([-3,-2,-1,1,2,3],rng):0
    const n=size+delta
    if(n<2 || n>10) continue
    const b=team(n,false,rng)
    const budget=cost(b)
    if(Math.max(budget,target)>Math.min(budget,target)*(asymmetric?1.07:1.25)) continue
    if([...b].sort().join()===key) continue
    options.set(n,b)
  }
  const b=options.size?draw([...options.values()],rng):team(size,false,rng)
  const [left,right]=rng()<.5?[a,b]:[b,a]
  return {left,right,themed}
}

const legacyGrid=makeCells(20),matchGrid=makeCells(matchWidth)
function deploy(roles:Starter[],side:Side,rng:Random,width:number):Spawn[] {
  const grid=width===matchWidth?matchGrid:legacyGrid
  const depth=deploymentColumns(width)
  const open=grid.filter(c=>c.col<depth)
  return roles.map(role=>{
    const front=['shield_guard','swordsman','great_axe_warrior'].includes(role)
    const preferred=open.filter(c=>front?c.col>=depth-3:c.col<depth-3)
    const chosen=draw(rng()<.8?preferred:open,rng)
    open.splice(open.indexOf(chosen),1)
    const {x,y}=side==='left'?chosen:grid[grid.length-1-chosen.id]
    return {x,y,side,role}
  })
}

export type Plan={sizeBias:number,template:number,themed:boolean,scene:Scene}
// Keep the first schedule reproducible for saved diagnostics.
export function schedule(seed:number,version:1|2|3=scheduleVersion):Plan[] {
  if(!Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw RangeError('Invalid match seed')
  const width=version===3?matchWidth:20
  let bias=50
  return Array.from({length:roundCount},(_,i)=>{
    const sizeBias=bias
    const roll=stream(seed,i*4)()-.5
    const template=version===1
      ?clamp(Math.round(bias<=50?2+bias/10:7+(bias-50)*3/50)+Math.round(roll*8)-Math.max(0,4-i),2,10)
      :clamp(templateSize(bias)+Math.round(roll*11)-(i===0?1:0),2,10)
    const {left,right,themed}=matchup(template,stream(seed,i*4+1))
    const positions=stream(seed,i*4+2)
    const roster=[...deploy(left,'left',positions,width),...deploy(right,'right',positions,width)]
    bias=version===1?clamp(bias+(14-roster.length)*(roster.length>14?7:3)+2,0,100):nextBias(bias,roster.length)
    return {sizeBias,template,themed,scene:{width,seed:Math.floor(stream(seed,i*4+3)()*4294967296),roster}}
  })
}
