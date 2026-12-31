import { applySettings, defaults } from '../debug/balance.ts'
import { columns } from '../simulation/hex.ts'
import { matchClock } from '../match/battle.ts'
import { begin, type Battle } from '../simulation/model.ts'
import { highlights, track } from '../simulation/report.ts'
import { step } from '../simulation/battle.ts'
import { HZ } from '../simulation/rules.ts'
import { decode, type Replay } from './record.ts'

// The sandbox shares the active config. Only open when the live match has stopped.
export function openReplay(file:Replay) {
  const {scene,settings,data}=decode(JSON.stringify(file))
  const {finish}=data
  const previous={...defaults,arena:{...defaults.arena,width:columns}}
  const interval=5*HZ
  try {
    applySettings(settings)
    const full=track(begin(scene,data.round?matchClock:undefined))
    const snapshots:Battle[]=[]
    function snapshot() {
      const {report,...state}=full
      snapshots.push(structuredClone({...state,report:{...report!,events:[]}}))
    }
    snapshot()
    while(!full.result && full.step<finish.step) {
      step(full)
      if(full.step%interval===0) snapshot()
    }
    if(full.step!==finish.step || full.result!==finish.result) throw Error('Replay divergence')
    const events=full.report!.events
    let current=structuredClone(snapshots[0])
    function seek(to:number,observe?:(b:Battle)=>void) {
      const target=Math.max(0,Math.min(finish.step,Math.floor(to)))
      const index=Math.floor(target/interval)
      if(target<current.step || current.step<index*interval && !observe)
        current=structuredClone(snapshots[index])
      while(current.step<target && !current.result) {
        step(current)
        observe?.(current)
      }
      return current
    }
    function recent() {
      const fx=[]
      for(let i=events.length-1;i>=0;i--) {
        const e=events[i]
        if(e.step<=current.step-24) break
        if(e.kind!=='finish' && e.step<=current.step) fx.push(e)
      }
      return fx.reverse()
    }
    return {seek,recent,keys:highlights(full.report!),units:full.units,close:()=>applySettings(previous)}
  } catch(e) {
    applySettings(previous)
    throw e
  }
}
