import { config } from '../content/config.ts'
import type { Snapshot } from '../ui/score.ts'
import type { Battle } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'

// Estimate the two rails between packets, without advancing the authoritative phase.
export function progressAt(v:Snapshot,elapsedMs:number) {
  const {phase,timeline,remainingMs}=v
  const start=timeline?.fraction??1-(v.phaseFraction??0)
  if(!remainingMs) return start
  const end=phase==='public'?timeline!.privateAt:phase==='hidden'?timeline!.lockAt:1
  return start+(end-start)*Math.min(1,Math.max(0,elapsedMs)/remainingMs)
}

// Interpolate only between samples the server has already made public.
export class Playback {
  frames:Battle[]=[]
  position=0
  last=0
  catching=false
  push(frame:Battle,now:number) {
    if(!this.frames.length || frame.step-this.position>=2*HZ) {
      this.position=frame.step
      this.frames=[]
      this.last=now
    }
    if(this.frames.at(-1)?.step!==frame.step) this.frames.push(frame)
  }
  sample(now:number) {
    const end=this.frames.at(-1)!.step
    this.catching=end-this.position>.3*HZ
    const elapsed=Math.max(0,now-this.last)
    this.position=Math.min(end,this.position+elapsed*HZ/1000*(this.catching?1.25:1))
    this.last=Math.max(this.last,now)
    // Snap round-off at exact tick boundaries before choosing the event sample.
    const step=Math.floor(this.position+1e-8)
    this.position=Math.max(step,this.position)
    while(this.frames[1]?.step<=step) this.frames.shift()
    const [a,b]=this.frames
    if(!b) return a
    const ratio=(this.position-a.step)/(b.step-a.step)
    const units=a.units.map((u,i)=>{
      const to=b.units[i]
      if(!to || !u.hp || Math.hypot(to.x-u.x,to.y-u.y)>2) return u
      const pose={...u,x:u.x+(to.x-u.x)*ratio,y:u.y+(to.y-u.y)*ratio}
      // A blade may start or finish its swing between snapshots. Use the published
      // attack tick, never advance simulated combat or reveal the next hit early.
      const c=config[u.role]
      if(c.weapon.kind!=='shot') {
        const first=u.phase==='active'?a.step-u.age+1:
          b.events.find(e=>e.kind==='attack' && e.source===u.id && e.step>a.step)?.step
        if(first!==undefined && first<=step) {
          const age=step-first+1
          pose.phase=age<c.active?'active':'recover'
          pose.age=age<c.active?age:age-c.active
          if(age>=c.active) pose.lastStrike=first+c.active-1
        }
      }
      return pose
    })
    const shots=a.shots.map(s=>{
      const to=b.shots.find(t=>t.source===s.source && t.target===s.target && t.remaining<s.remaining)
      return to?{...s,x:s.x+(to.x-s.x)*ratio,y:s.y+(to.y-s.y)*ratio}:s
    })
    return {...a,units,shots,step,meteors:a.meteors.filter(m=>m.due>step),
      events:a.events.filter(e=>step-e.step<24)}
  }
}
