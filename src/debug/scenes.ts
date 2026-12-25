import { gridScene } from './editor.ts'
import type { Scene } from '../simulation/model.ts'
import type { Starter } from '../content/catalog.ts'
import { config, field, teamLimit } from '../content/config.ts'
import type { Side } from '../simulation/rules.ts'

const scale=field.width/30
export const duel:Scene={ seed:7, roster:[
  {role:'swordsman',side:'left',x:field.zone-.5,y:field.height/2},
  {role:'swordsman',side:'right',x:field.width-field.zone+.5,y:field.height/2}
]}

export function sceneOf(left:Starter[],right:Starter[],seed=7):Scene {
  const roster:Scene['roster']=[]
  function group(side:Side,roles:Starter[]) {
    if(roles.length>teamLimit) throw Error('Team limit exceeded')
    const n=roles.length, rows=Math.min(n,Math.floor(field.height/1.65)-1)
    for(const [i,role] of roles.entries()) {
      const row=i%rows, rank=Math.floor(i/rows)
      const ranged=config[role].weapon.kind==='shot'
      // Keep ranged and melee files disjoint even on the last row.
      const depth=ranged?Math.max(4,1+Math.ceil(n/rows)*1.5):1
      const x=field.zone-depth-rank*1.5
      const y=field.height/2+(row-(Math.min(rows,n-i+row)-1)/2)*1.65
      roster.push({side,role,x:side==='left'?x:field.width-x,y})
    }
  }
  group('left',left)
  group('right',right)
  return Math.max(left.length,right.length)>30?gridScene({seed,roster}):{seed,roster}
}
export function mirror(s:Scene):Scene {
  return {seed:s.seed,roster:s.roster.map(p=>({...p,x:field.width-p.x,side:p.side==='left'?'right':'left'}))}
}
export const scenes={
  duel,
  pair:sceneOf(['shield_guard','archer'],['swordsman','mage']),
  squad:sceneOf(['shield_guard','great_axe_warrior','archer'],['assassin','swordsman','mage']),
  outnumbered:sceneOf(['great_axe_warrior','mage'],['swordsman','swordsman','swordsman']),
  solo:sceneOf(['great_axe_warrior'],Array(5).fill('swordsman')),
  clash:sceneOf(['shield_guard','assassin','swordsman','summoner','archer'],
    ['swordsman','great_axe_warrior','healer','mage','archer']),
  crowd:sceneOf(['shield_guard','swordsman','great_axe_warrior','swordsman','shield_guard','assassin','archer','healer','mage','summoner'],
    ['great_axe_warrior','shield_guard','swordsman','swordsman','assassin','shield_guard','healer','archer','summoner','mage'])
}

export function review(y:number):Scene {
  return {seed:7,roster:[
    {side:'left',role:'swordsman',x:11*scale,y:6*scale},
    {side:'left',role:'mage',x:8*scale,y:6*scale},
    {side:'right',role:'great_axe_warrior',x:19*scale,y:y*scale},
    {side:'right',role:'healer',x:21*scale,y:6*scale}
  ]}
}

// Additional viewing cases do not change the original 192-battle suite.
export function backline(y=6) {
  const scene=sceneOf(['assassin','swordsman'],['shield_guard','archer'])
  scene.roster[0].y=y*scale
  scene.roster[1].x=9*scale
  return scene
}
export const spotlights={
  backline:backline(),
  sustain:sceneOf(['shield_guard','healer'],['shield_guard','healer']),
  axeDuel:sceneOf(['great_axe_warrior'],['swordsman'])
}

export const evergreenPair=sceneOf(['great_axe_warrior','healer','healer'],['shield_guard','archer','mage'])

export function largeBattle():Scene {
  const roles=(side:Side)=>scenes.crowd.roster.filter(p=>p.side===side).map(p=>p.role)
  const left=roles('left'),right=roles('right')
  return sceneOf([...left,...right,...left],[...right,...left,...right])
}

export function legion() {
  const group=(side:Side)=> {
    const lineup=scenes.crowd.roster.filter(p=>p.side===side)
    return Array.from({length:teamLimit},(_,i)=>lineup[i%lineup.length].role)
  }
  return sceneOf(group('left'),group('right'))
}
