import { Bots } from '../bots/strategy.ts'
import { stream } from './random.ts'
import { HZ } from '../simulation/rules.ts'
import { schedule, roundCount, type Plan } from './schedule.ts'
import { blank, edit, lock, payout, ranks, settlePrediction, type Edit, type Ticket } from './prediction.ts'
import { track } from '../simulation/report.ts'
import { step } from '../simulation/battle.ts'
import type { Battle } from '../simulation/model.ts'
import { beginMatchBattle, prepare, matchClock, type Finish, type Prepare } from './battle.ts'

type Phase='public'|'hidden'|'reveal'|'waiting'|'battle'|'settlement'|'final'|'failed'
const defaults={publicMs:10000,hiddenMs:10000,revealMs:3000,settlementMs:5000,income:100}
type Rules=typeof defaults
type Receipt=ReturnType<typeof settlePrediction>&Finish&{
  round:number,income:number,opening:number,ticket:Ticket|null,afterDebit:number,
  balance:number,hits:number,rank:number,previousRank:number
}
function player(id:number, humans:number) {
  return {id,bot:id>=humans,balance:1000,hits:0,rank:1,draft:blank(),
    ticket:null as Ticket|null,history:[] as Receipt[]}
}
type Player=ReturnType<typeof player>

function highlight(players:Player[]) {
  const hits=players.filter(p=>p.history.at(-1)?.status==='hit')
  if(hits.length===1) return {id:hits[0].id,kind:hits[0].ticket?.choice==='draw'?'onlyDraw':'onlyHit'}
  const last=Math.max(...players.map(p=>p.history.at(-1)!.previousRank))
  const winners=players.filter(p=>p.rank===1)
  if(last>1 && winners.length===1 && winners[0].history.at(-1)!.previousRank===last)
    return {id:winners[0].id,kind:'comeback'}
  return null
}

// One instance per match. Time is monotonic milliseconds since the first preview.
// Each transition owns its ledger action. No external result or balance writes.
export class LocalMatch {
  #record?: (round:number,phase:Phase,seats:object[])=>void
  #bots?:Bots
  #turns:{id:number,at:number}[]=[]
  #plans:Plan[]
  #rules:Rules
  #players:Player[]
  #index=0
  #now=0
  #phase:Phase='public'
  #start=0
  #end=0
  #attempts=0
  #prepare:Prepare
  #poll:(()=>Finish|null)|null=null
  #finish:Finish|null=null
  #screen?:Battle

  static withBots(seed:number,botSeed=Math.floor(stream(seed,-1)()*4294967296)) {
    return new LocalMatch(seed,{},prepare,new Bots(botSeed))
  }
  constructor(seed:number,rules:Partial<Rules>={},runner:Prepare=prepare,bots?:Bots,humans=1,
    record?:(round:number,phase:Phase,seats:object[])=>void) {
    this.#record=record
    if(!Number.isInteger(humans) || humans<1 || humans>8) throw RangeError('Invalid seats')
    this.#players=Array.from({length:8},(_,i)=>player(i,humans))
    this.#bots=bots
    this.#rules={...defaults,...rules}
    for(const [key,n] of Object.entries(this.#rules)) {
      if(!Number.isSafeInteger(n) || n<(key==='income'?0:1)) throw RangeError(key)
    }
    this.#prepare=runner
    this.#plans=schedule(seed)
    this.#open(0)
  }
  #enter(phase:Phase,at:number,duration=Infinity) {
    if(this.#record && phase!=='hidden' && phase!=='waiting') {
      const seats=this.#players.map(p=>{
        const {id,balance}=p
        if(phase==='public') return {id,balance,bot:p.bot,income:this.#index?this.#rules.income:balance}
        if(phase==='reveal') return {id,balance,ticket:p.ticket}
        if(phase==='battle') return {id,balance,debit:p.ticket?.amount??0}
        if(phase==='settlement') return {id,...p.history.at(-1)!}
        return {id,balance}
      })
      this.#record(this.#index+1,phase,seats)
    }
    this.#phase=phase
    this.#start=at
    this.#end=at+duration
    this.#turns=this.#bots && this.#editable()?this.#bots.times(at,duration).filter(turn=>this.#players[turn.id].bot):[]
  }
  #open(at:number) {
    for(const p of this.#players) {
      if(this.#index) p.balance+=this.#rules.income
      p.draft=blank()
      p.ticket=null
    }
    this.#screen=undefined
    this.#enter('public',at,this.#rules.publicMs)
    this.#attempts=0
    this.#finish=null
    this.#poll=null
    this.#compute(at)
  }
  #compute(at:number) {
    while(!this.#finish) {
      try {
        if(!this.#poll) {
          this.#attempts++
          this.#poll=this.#prepare(structuredClone(this.#plans[this.#index].scene))
        }
        const result=this.#poll()
        if(result) {
          if(!Number.isInteger(result.step) || result.step<1 || result.step>matchClock.limit ||
             !['leftWin','rightWin','mutual','timeout'].includes(result.result)) throw Error('Invalid finish')
          this.#finish={...result}
          this.#poll=null
        }
        return
      } catch {
        this.#poll=null
        if(this.#attempts>=2) {
          this.#enter('failed',at)
          return
        }
      }
    }
  }
  #startBattle(at:number) {
    if(!this.#finish) return this.#enter('waiting',at)
    for(const p of this.#players) p.balance-=p.ticket?.amount??0
    this.#enter('battle',at,this.#finish.step*1000/HZ)
  }
  #settle(at:number) {
    const finish=this.#finish!
    const income=this.#index?this.#rules.income:0
    for(const p of this.#players) {
      const afterDebit=p.balance, opening=afterDebit+(p.ticket?.amount??0)
      const payment=settlePrediction(p.ticket,finish.result)
      p.balance+=payment.returned
      if(payment.status==='hit') p.hits++
      p.history.push({...finish,...payment,round:this.#index+1,income,opening,ticket:p.ticket,
        afterDebit,balance:p.balance,hits:p.hits,previousRank:p.rank,rank:0})
    }
    const next=ranks(this.#players)
    for(const p of this.#players) p.history.at(-1)!.rank=p.rank=next[p.id]
    this.#enter('settlement',at,this.#rules.settlementMs)
    this.#bots?.learn(this.view(1).players)
  }
  get phase() { return this.#phase }
  #between=false
  get betweenRounds() { return this.#between }
  // An empty online table can close after settlement without opening the next roster.
  closeSettled() {
    if(this.#phase!=='settlement') throw Error('Unsettled round')
    this.#between=false
    this.#enter('final',this.#now)
  }
  advance(now:number,holdNext=false) {
    if(!Number.isFinite(now) || now<this.#now) throw RangeError('Invalid match time')
    // Process every due decision before crossing its phase boundary, even on a long frame.
    while(true) {
      while(this.#bots && this.#turns[0]?.at<=now) {
        const {at,id}=this.#turns.shift()!
        this.#now=at
        for(const input of this.#bots.act(id,this.view(id))) this.#apply(id,input)
      }
      if(now<this.#end) break
      if(this.#phase==='settlement' && this.#index+1<roundCount && holdNext) {
        this.#between=true
        break
      }
      const at=this.#between?now:this.#end
      this.#between=false
      switch(this.#phase) {
        case 'public':
          this.#bots?.remember(this.view(1).players)
          this.#enter('hidden',at,this.#rules.hiddenMs)
          break
        case 'hidden':
          for(const p of this.#players) p.ticket=lock(p.draft,p.balance)
          this.#enter('reveal',at,this.#rules.revealMs)
          break
        case 'reveal': this.#startBattle(at); break
        case 'battle': this.#settle(at); break
        case 'settlement':
          if(this.#index+1===roundCount) this.#enter('final',at)
          else { this.#index++; this.#open(at) }
          break
      }
    }
    this.#now=now
    // Never backdate a debit when readiness is first observed after the reveal.
    if(this.#poll) {
      this.#compute(now)
      if(this.#phase==='waiting' && this.#finish) this.#startBattle(now)
    }
  }
  submit(id:number,round:number,now:number,input:Edit) {
    if(now<this.#now) return false
    this.advance(now)
    if(round!==this.#index+1 || (this.#bots && this.#players[id]?.bot)) return false
    return this.#apply(id,input)
  }
  #apply(id:number,input:Edit) {
    const p=this.#players[id]
    if(!p || !this.#editable()) return false
    const next=edit(p.draft,input,p.balance)
    if(next===p.draft) return false
    p.draft=next
    return true
  }
  #editable() { return this.#phase==='public' || this.#phase==='hidden' }

  #visibleStep() {
    if(this.#phase==='battle') return Math.min(this.#finish!.step-1,Math.floor((this.#now-this.#start)*HZ/1000))
    return this.#phase==='settlement' || this.#phase==='final'?this.#finish!.step:0
  }

  // Local archive only. Include rounds crossed in a background tab, never future scenes.
  completed(from:number) {
    return this.#players[0].history.slice(from).map(h=>({
      scene:structuredClone(this.#plans[h.round-1].scene),receipt:structuredClone(h)
    }))
  }
  // Trusted renderer only. Seat views never receive simulation state or seeds.
  playback(observe?:(battle:Battle)=>void) {
    const b=this.#screen??=track(beginMatchBattle(this.#plans[this.#index].scene))
    const target=this.#visibleStep()
    while(b.step<target && !b.result) {
      step(b)
      observe?.(b)
    }
    const revealed=this.#phase==='settlement' || this.#phase==='final'
    if(b.step!==target || b.result!==(revealed?this.#finish!.result:null))
      throw Error('Playback divergence')
    return b
  }
  view(id:number) {
    const me=this.#players[id]
    if(!me) throw RangeError('Invalid seat')
    const phase=this.#phase
    const remaining=Math.max(0,this.#end-this.#now)
    const editable=this.#editable(), settled=phase==='settlement' || phase==='final'
    const revealed=!editable && phase!=='failed'
    const {publicMs,hiddenMs,revealMs}=this.#rules
    const lockMs=publicMs+hiddenMs, totalMs=lockMs+revealMs
    const elapsed=phase==='public'?publicMs:phase==='hidden'?lockMs:totalMs
    const timeline=editable || phase==='reveal' || phase==='waiting'?{
      privateAt:publicMs/totalMs,lockAt:lockMs/totalMs,
      fraction:phase==='waiting'?1:(elapsed-(this.#end-this.#now))/totalMs
    }:null
    const own=editable?lock(me.draft,me.balance):revealed?me.ticket:null
    const players=this.#players.map(p=>({
      id:p.id,bot:p.bot,balance:p.balance,rank:p.rank,hits:p.hits,
      ...(phase==='public'?{choice:p.draft.choice}:{}),
      ...(revealed?{ticket:p.ticket}:{}),
      ...(settled?{receipt:p.history.at(-1)}:{})
    }))
    return structuredClone({
      phase,round:this.#index+1,players,timeline,
      roster:this.#plans[this.#index].scene.roster,
      income:this.#index?this.#rules.income:0,
      lockInMs:editable?this.#end-this.#now+(phase==='public'?this.#rules.hiddenMs:0):null,
      phaseFraction:editable || phase==='reveal' || phase==='settlement'?remaining/(this.#end-this.#start):null,
      remainingMs:editable || phase==='reveal' || phase==='settlement'?remaining:null,
      battleStep:phase==='battle'?this.#visibleStep():null,
      draft:editable?me.draft:null,
      preview:own && !settled?payout(own)-own.amount:null,
      finish:settled?this.#finish:null,
      highlight:settled?highlight(this.#players):null,
      history:phase==='final' || phase==='failed'?me.history:undefined
    })
  }
}
