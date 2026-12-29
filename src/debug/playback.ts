import { step } from '../simulation/battle.ts'
import type { Battle } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'

export class Playback {
  private pending=0
  advance(b:Battle,ms:number,speed:number,onStep:(b:Battle)=>void,simulate:typeof step=step) {
    this.pending += ms*HZ*speed
    while(this.pending>=1000 && !b.result) {
      this.pending-=1000
      simulate(b)
      onStep(b)
    }
  }
}
