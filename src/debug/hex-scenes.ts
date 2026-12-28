import type { Scene, Spawn } from '../simulation/model.ts'
import { cells, columns, rows } from '../simulation/hex.ts'
import type { Starter } from '../content/catalog.ts'

export const hexPresets=['hexColumn','hexWide','hexGuard','hexSummon','hexCrowd','hexRoster'] as const
type Preset=typeof hexPresets[number]

export function hexScene(preset:Preset):Scene {
  const roster:Spawn[]=[]
  function pair(col:number,row:number,role:Starter,other=role) {
    const a=cells[row*columns+col],z=cells[cells.length-1-a.id]
    roster.push({x:a.x,y:a.y,side:'left',role},{x:z.x,y:z.y,side:'right',role:other})
  }
  if(preset==='hexColumn'||preset==='hexWide') {
    const n=preset==='hexWide'?8:2
    for(let i=0;i<8;i++) pair(7-Math.floor(i/n),(rows-n)/2+i%n,'swordsman')
  } else if(preset==='hexRoster') {
    pair(7,3,'shield_guard')
    pair(7,4,'swordsman')
    pair(7,5,'great_axe_warrior')
    pair(6,6,'assassin')
    pair(4,3,'archer','mage')
    pair(4,4,'healer','summoner')
    pair(4,5,'summoner','healer')
    pair(4,6,'mage','archer')
  } else if(preset==='hexCrowd') {
    for(let i=0;i<rows;i++) {
      pair(7,i,i%3?'swordsman':'shield_guard')
      pair(5,i,i%2?'archer':'great_axe_warrior')
    }
  } else {
    for(let i=3;i<=6;i++) {
      pair(7,i,'shield_guard',i%2?'great_axe_warrior':'swordsman')
      pair(4,i,i===4&&preset==='hexSummon'?'summoner':'archer',
           i===5&&preset==='hexSummon'?'summoner':i%2?'mage':'archer')
    }
  }
  return {seed:7,roster}
}
