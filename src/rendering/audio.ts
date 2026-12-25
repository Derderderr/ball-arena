import { field } from '../content/config.ts'
import type { Battle, BattleEvent } from '../simulation/model.ts'

// Seconds, initial/final Hz, noise fraction, peak, priority. Short one-shots
// use a swept fundamental and a second resonator for the material's attack.
const patches={
  blade: [.13,1140,1070,.48,.19,1],
  axe: [.19,123,60,.44,.28,2],
  shield: [.14,354,318,.29,.22,2],
  arrow: [.09,480,330,.62,.22,1],
  dagger: [.09,1830,1460,.57,.17,2],
  magic: [.15,578,390,.27,.12,1],
  dash: [.17,240,980,.72,.17,3],
  power_arrow: [.21,1180,560,.67,.15,3],
  meteor: [.32,220,540,.09,.16,4],
  blast: [.26,129,39,.53,.26,3],
  heal: [.16,650,880,.02,.09,1],
  evergreen: [.32,520,1040,.04,.14,3],
  summon: [.29,180,720,.16,.17,3],
  break: [.21,1580,1150,.48,.19,4],
  death: [.22,220,96,.48,.12,2],
  overtime: [.59,185,92,.18,.31,5],
  finish: [.55,392,784,.03,.25,5],
  start: [.26,196,392,.18,.22,5],
  tap: [.065,670,880,.01,.11,5]
} as const
type Cue=keyof typeof patches
type Channel='battle'|'alerts'|'ui'
function channel(c:Cue):Channel {
  return c==='tap'?'ui':patches[c][5]===5?'alerts':'battle'
}
export function cue(b:Battle,e:BattleEvent):Cue|undefined {
  switch(e.kind) {
    case 'hit':
      switch(b.units[e.source-1].role) {
        case 'great_axe_warrior': return 'axe'
        case 'shield_guard': return 'shield'
        case 'archer': return 'arrow'
        case 'assassin': return 'dagger'
        case 'swordsman': case 'summoned_swordsman': return 'blade'
        default: return 'magic'
      }
    case 'break': case 'dash': case 'power_arrow': case 'meteor': case 'blast':
    case 'evergreen': case 'heal': case 'summon': case 'death': case 'overtime': return e.kind
  }
}

export function waveform(c:Cue,rate:number) {
  const [duration,from,to,noise,peak]=patches[c]
  const samples=new Float32Array(Math.ceil(duration*rate))
  let phase=0,seed=73,air=0
  const metal=c==='blade'||c==='break'||c==='shield'||c==='dagger'
  const impact=metal||c==='axe'||c==='arrow'
  const ratio=metal?2.73:c==='arrow'?3.4:2
  for(let i=0;i<samples.length;i++) {
    const t=i/rate,u=i/samples.length
    phase+=2*Math.PI*from*(to/from)**u/rate
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const grit=seed/2147483648-1
    air=.55*air+.45*grit
    const tone=.7*Math.sin(phase)+.3*Math.sin(phase*ratio)*(1-u)
    // Short contact transient followed by a pitched ring or wooden thud.
    const texture=impact?(metal?grit-air:air)*1.65*Math.exp(-t*65):air
    const envelope=Math.min(1,t/(impact ? .001 : .004))*(1-u)**2
    samples[i]=peak*envelope*((1-noise)*tone+noise*texture)
  }
  return samples
}

type Voice={name:Cue,end:number,node:AudioBufferSourceNode}
export class Mixer {
  private ctx:AudioContext
  private master:GainNode
  private buses:Record<Channel,GainNode>
  private buffers=new Map<Cue,AudioBuffer>()
  private pending=new Map<Cue,{sum:number,count:number}>()
  private voices:Voice[]=[]
  private next=new Map<Cue,number>()
  private spatial=true
  private initialized=false
  private duckUntil=0
  private battleLevel=1
  private alertsEnabled=true
  constructor(ctx:AudioContext) {
    this.ctx=ctx
    this.master=ctx.createGain()
    this.master.connect(ctx.destination)
    this.buses={battle:ctx.createGain(),alerts:ctx.createGain(),ui:ctx.createGain()}
    for(const gain of Object.values(this.buses)) gain.connect(this.master)
  }
  levels(master:number,battle:number,ui:number,alerts:number,spatial:boolean) {
    this.spatial=spatial
    this.battleLevel=battle/100
    this.alertsEnabled=alerts>0
    for(const [node,value] of [[this.master,master],[this.buses.battle,battle],
      [this.buses.ui,ui],[this.buses.alerts,alerts]] as const) {
      if(node===this.buses.battle && this.ctx.currentTime<this.duckUntil) this.duck(this.duckUntil)
      else if(this.initialized) node.gain.setTargetAtTime(value/100,this.ctx.currentTime,.008)
      else node.gain.value=value/100
    }
    this.initialized=true
  }
  private duck(until:number) {
    const now=this.ctx.currentTime, gain=this.buses.battle.gain
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(this.battleLevel*.4,now,.012)
    gain.setTargetAtTime(this.battleLevel,until,.055)
    this.duckUntil=until
  }
  clear() {
    const gain=this.buses.battle.gain
    gain.cancelScheduledValues(this.ctx.currentTime)
    gain.value=this.battleLevel
    this.duckUntil=0
    for(const v of this.voices) v.node.stop()
    this.voices=[]
    this.pending.clear()
    this.next.clear()
  }
  // A merged cue represents the group, independent of unit iteration order.
  private queue(name:Cue,x=0) {
    const group=this.pending.get(name)
    if(group) { group.sum+=x; group.count++ }
    else this.pending.set(name,{sum:x,count:1})
  }
  // Collect only newly simulated steps, never the renderer's trailing events.
  collect(b:Battle) {
    for(const e of b.events) {
      const name=cue(b,e)
      if(name) this.queue(name,channel(name)==='battle'?e.x/field.width*2-1:0)
    }
    if(b.result) this.queue('finish')
  }
  flush(action?:'tap'|'start') {
    if(action) this.queue(action)
    if(!this.pending.size) return
    const now=this.ctx.currentTime
    this.voices=this.voices.filter(v=>v.end>now)
    const ordered=[...this.pending].sort(([a],[b])=>patches[b][5]-patches[a][5])
    this.pending.clear()
    let count=0
    for(const [name,{sum,count:merged}] of ordered) {
      const x=sum/merged
      const [duration,,,,,priority]=patches[name]
      if(now<(this.next.get(name)??0)) continue
      const bus=channel(name)
      if(bus==='battle') {
        // Of five slots, at most three ordinary sounds and four non-warnings.
        const active=this.voices.filter(v=>channel(v.name)==='battle')
        if(count>=3 || active.length>=5) continue
        if(name!=='meteor' && active.filter(v=>v.name!=='meteor').length>=4) continue
        if(priority<3 && active.filter(v=>patches[v.name][5]<3).length>=3) continue
        count++
      }
      let buffer=this.buffers.get(name)
      if(!buffer) {
        const data=waveform(name,this.ctx.sampleRate)
        buffer=this.ctx.createBuffer(1,data.length,this.ctx.sampleRate)
        buffer.getChannelData(0).set(data)
        this.buffers.set(name,buffer)
      }
      const node=this.ctx.createBufferSource()
      node.buffer=buffer
      if(this.spatial && bus==='battle' && this.ctx.createStereoPanner) {
        const pan=this.ctx.createStereoPanner()
        pan.pan.value=Math.max(-.75,Math.min(.75,x*.75))
        node.connect(pan).connect(this.buses[bus])
      } else node.connect(this.buses[bus])
      if(bus==='alerts' && this.alertsEnabled && name!=='start') this.duck(now+.24)
      node.start()
      this.voices.push({name,end:now+duration,node})
      this.next.set(name,now+Math.max(duration,priority===1 ? .16 : .1))
    }
  }
}
