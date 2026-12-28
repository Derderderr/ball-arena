import type { Result, Side } from '../simulation/rules.ts'

export type Choice=Side|'draw'
export type Edit={type:'pick',choice:Choice}|{type:'amount',value:string|number}|
  {type:'percent',value:number}|{type:'skip'}
export type Draft={choice:Choice|null,amount:number,skipped:boolean}
export type Ticket={choice:Choice,amount:number,balance:number}
export const blank=():Draft=>({choice:null,amount:0,skipped:false})

export function edit(draft:Draft,input:Edit,balance:number):Draft {
  if(input.type==='skip') return {...blank(),skipped:true}
  if(!balance) return draft
  if(input.type==='pick') {
    if(!['left','right','draw'].includes(input.choice)) return draft
    return {...draft,choice:draft.choice===input.choice?null:input.choice,skipped:false}
  }
  if(!draft.choice) return draft
  let amount=0
  if(input.type==='percent') {
    if(input.value>0 && input.value<=100) amount=Math.max(1,Math.round(balance*input.value/100))
  } else if(input.type==='amount') {
    const n=typeof input.value==='number'?input.value:/^\d+$/.test(input.value)?Number(input.value):0
    if(Number.isSafeInteger(n) && n>0 && n<=balance) amount=n
  }
  return {...draft,amount}
}

export function lock(draft:Draft,balance:number):Ticket|null {
  const {choice,amount}=draft
  return choice && Number.isSafeInteger(amount) && amount>0 && amount<=balance
    ?{choice,amount,balance}:null
}

// Only the final payout is rounded. The square can exceed Number.MAX_SAFE_INTEGER.
export function payout({amount,balance,choice}:Ticket) {
  const s=BigInt(amount), b=BigInt(balance)
  const numerator=choice==='draw'?20n*s*b+10n*s*s:4n*s*b+s*s
  return Number((numerator+b)/(2n*b))
}

export function settlePrediction(ticket:Ticket|null,result:Result) {
  const winner:Choice=result==='leftWin'?'left':result==='rightWin'?'right':'draw'
  const status=!ticket?'skip':ticket.choice===winner?'hit':winner==='draw'?'refund':'miss'
  const returned=ticket?(status==='hit'?payout(ticket):status==='refund'?ticket.amount:0):0
  return {status,returned,net:returned-(ticket?.amount??0)} as const
}

type Score={balance:number,hits:number}
export function ranks(scores:Score[]) {
  return scores.map(a=>1+scores.filter(b=>b.balance>a.balance ||
    (b.balance===a.balance && b.hits>a.hits)).length)
}
