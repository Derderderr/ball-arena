import type { Scene } from '../simulation/model.ts'
import type { Starter } from '../content/catalog.ts'
import { cells,nearest } from '../simulation/hex.ts'
import { adjust } from './editor.ts'
import { hexScene,hexPresets } from './hex-scenes.ts'

export function sceneOf(left:Starter[],right:Starter[],seed=7):Scene {
  const scene:Scene={seed,roster:[]}
  for(const [side,team] of [['left',left],['right',right]] as const)
    for(const role of team) if(!adjust(scene,side,role,1)) throw RangeError('Team limit')
  return scene
}
export function mirror(s:Scene):Scene {
  return {seed:s.seed,roster:s.roster.map(p=>{
    const {x,y}=cells[cells.length-1-nearest(p)]
    return {...p,x,y,side:p.side==='left'?'right':'left'}
  })}
}
export const scenes={
  hexRoster:hexScene('hexRoster'),
  ...Object.fromEntries(hexPresets.filter(k=>k!=='hexRoster').map(k=>[k,hexScene(k)])),
  duel:sceneOf(['swordsman'],['swordsman']),
  backline:sceneOf(['assassin'],['shield_guard','archer']),
  sustain:sceneOf(['shield_guard','healer'],['shield_guard','healer']),
  evergreenPair:sceneOf(['great_axe_warrior','healer','healer'],['shield_guard','archer','mage']),
  axeDuel:sceneOf(['great_axe_warrior'],['swordsman'])
}
