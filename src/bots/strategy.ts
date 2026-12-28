import { config } from '../content/config.ts'
import type { LocalMatch } from '../match/room.ts'
import type { Choice, Edit } from '../match/prediction.ts'
import { stream } from '../match/random.ts'
import { pitch } from '../simulation/hex.ts'

type View=ReturnType<LocalMatch['view']>
type Players=View['players']
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
// skill, risk, confidence, social influence, adaptability, speed (percent)
const styles={
  cautious:[75,25,60,20,80,45], bold:[60,90,85,20,40,75],
  analyst:[90,50,75,10,90,30], follower:[35,50,30,95,40,20],
  gambler:[15,100,95,10,20,90], regular:[50,50,50,50,50,55],
  opportunist:[70,65,60,55,95,65]
}

export function assessment(roster:View['roster'],skill:number) {
  const power=(left:boolean)=>{
    const team=roster.filter(u=>(u.side==='left')===left)
    const enemy=roster.filter(u=>(u.side==='left')!==left)
    return team.reduce((sum,u)=>{
      if(skill<.25) return sum+1
      const c=config[u.role], skillKind=c.mana?.skill.kind
      let value=(c.health+(c.shield??0)+5*c.defense)/200+c.attack*c.rate/20
      if(skill>=.5) {
        value+=.05*(c.range-1)
        if(c.healingAttack || skillKind==='summon') value+=.25
      }
      if(skill>=.75) {
        const protectedBack=team.some(v=>config[v.role].range===1 && Math.abs(v.y-u.y)<2*pitch &&
          (left?v.x>u.x:v.x<u.x))
        if(c.range>1) value+=protectedBack ? .18 : -.10
        if(skillKind==='meteor' || c.weapon.kind==='sweep') {
          const close=enemy.filter(v=>Math.abs(v.y-u.y)<2*pitch).length
          value+=Math.min(3,Math.max(0,close-1))*(skillKind==='meteor' ? .09 : .045)
        }
      }
      return sum+value
    },0)
  }
  const l=power(true),r=power(false)
  return (l-r)/(l+r)
}

export class Bots {
  readonly profiles
  #memory=Array.from({length:8},()=>({choice:null as Choice|null,trust:1,risk:.45}))
  constructor(seed:number) {
    this.profiles=Object.entries(styles).map(([style,values],i)=>{
      const random=stream(seed,i)
      const [skill,risk,confidence,social,adapt,speed]=values.map(n=>clamp((n+random()*12-6)/100))
      return {id:i+1,style,skill,risk,confidence,social,adapt,speed,random,estimate:0}
    })
  }
  times(start:number,duration:number) {
    return this.profiles.map(({id,speed,random})=>({
      id,at:start+duration*(.08+.6*(1-speed)+.25*random())
    })).sort((a,b)=>a.at-b.at)
  }
  remember(players:Players) {
    for(const p of players) this.#memory[p.id].choice=p.choice??null
  }
  learn(players:Players) {
    for(const {id,ticket,receipt} of players) {
      const m=this.#memory[id]
      const changed=m.choice && m.choice!==ticket?.choice
      m.trust=Math.max(.15,.8*m.trust+.2+(receipt?.status==='hit' ? .35 : 0)-(changed ? .5 : 0))
      m.risk=.6*m.risk+.4*(ticket?ticket.amount/ticket.balance:0)
      m.choice=null
    }
  }
  act(id:number,{phase,players,round,roster,draft}:View):Edit[] {
    const me=players[id], {balance}=me
    if(!balance) return [{type:'skip'}]
    const bot=this.profiles[id-1]
    const {style,random,skill,confidence,social,adapt,risk}=bot
    const visible=phase==='public'
    const others=players.filter(p=>p.id!==id)
    let opinion=0
    for(const p of others) {
      const m=this.#memory[p.id], pick=visible?p.choice:m.choice
      opinion+=m.trust*(pick==='left'?1:pick==='right'?-1:0)
    }
    // Keep the initial read of the board. Only the social signal and a small
    // reconsideration change at lock, even for a misleading public pick.
    if(visible) bot.estimate=assessment(roster,skill)+(random()-.5)*(.44-.34*skill)
    const edge=bot.estimate+social*.055*opinion+(visible?0:(random()-.5)*.065)
    let choice:Choice=edge>=0?'left':'right'
    if(visible) {
      if((style==='opportunist'||style==='bold') && random()<.18)
        choice=choice==='left'?'right':'left'
      return [{type:'pick',choice}]
    }
    const conviction=clamp(Math.abs(edge)*3+.5*confidence)
    let fraction=risk*(.42+.79*conviction)+(random()-.5)*.18
    const rival=others.reduce((a,b)=>a.balance>=b.balance?a:b)
    // Estimate a rival's upside from previous revealed stakes only.
    const pressure=adapt*(round/8)**2
    const target=rival.balance*(1+.5*this.#memory[rival.id].risk)
    const gap=(target-balance)/balance
    if(me.rank===1 && balance>rival.balance) {
      fraction*=1-pressure*clamp((balance-target)/balance+.4)
    } else {
      // Invert regular hit profit B*(f + f²/2) to estimate the stake needed.
      fraction+=pressure*Math.max(0,clamp(Math.sqrt(1+2*Math.max(0,gap))-1)-fraction)
    }
    // Compare possible overtakes against places at risk without simulating rivals.
    const f=clamp(fraction)
    const gain=balance*(1+f+.5*f*f), loss=balance*(1-f)
    for(const p of others) {
      if(p.balance>balance && p.balance<gain) fraction+=.035*pressure
      if(p.balance<balance && p.balance>loss) fraction-=.035*pressure
    }
    if(fraction<.1 || (conviction<.36 && random()>(risk+pressure))) return [{type:'skip'}]
    if(style==='gambler' && random()<.05) choice='draw'
    const actions:Edit[]=draft?.choice===choice?[]:[{type:'pick',choice}]
    actions.push({type:'percent',value:Math.round(100*clamp(fraction))})
    return actions
  }
}
