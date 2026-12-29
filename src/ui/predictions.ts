import type { Choice, Edit } from '../match/prediction.ts'
import { t } from '../i18n/text.ts'
import { playSound } from './sound.ts'
import { el, fmt, input, node } from './watch.ts'
import { self, avatar, type Snapshot, signed, label, percent } from './score.ts'

export function predictions(send:(action:Edit)=>void) {
  let selected=0
  const slider=input('fraction')
  function setPercent(value:number) {
    selected=value
    send({type:'percent',value})
  }
  slider.oninput=()=>setPercent(Number(slider.value))
  slider.onchange=()=>playSound('tap')
  const picks:Choice[]=['left','draw','right']
  const buttons=picks.map((choice,i)=>{
    const key=['Left','Draw','Right'][i]
    const button=el('pick'+key) as HTMLButtonElement
    button.onclick=()=>send({type:'pick',choice})
    return {choice,button,votes:el('votes'+key)}
  })
  const quick=[25,50,100].map(value=>{
    const button=node('button',value===100?t('allIn'):value+'%') as HTMLButtonElement
    button.onclick=()=>{setPercent(value);playSound('tap')}
    el('quickAmounts').append(button)
    return {button,value}
  })
  el('skipBet').onclick=()=>send({type:'skip'})
  let key='',warned=false,round=0
  return (v:Snapshot|null,restored=false,restoredPercent?:number)=>{
    const d=v?.draft,phase=v?.phase
    const reveal=phase==='reveal'||phase==='waiting'
    const me=v?.players[self],ticket=me?.ticket
    const warning=v?.phase==='hidden' && (v.remainingMs??Infinity)<=5000 && !d?.skipped && !!me?.balance && v.preview===null
    const next=JSON.stringify([phase,v?.round,d,warning,selected,v?.players.map(p=>p.choice)])
    if(next===key && !restored) return
    key=next
    if(round!==(v?.round??0)) {
      round=v?.round??0;warned=false
      selected=0
    }
    el('welcome').hidden=!!v
    el('predictions').hidden=!d && !reveal
    el('personal').hidden=!v || !!d || reveal
    el('stakeEditor').hidden=!d
    el('stakeEditor').classList.toggle('needsPick',warning && !!d?.choice)
    for(const {button,choice,votes} of buttons) {
      button.classList.toggle('needsPick',warning && !d?.choice)
      button.disabled=!d || !me?.balance
      button.setAttribute('aria-pressed',String((d?.choice??ticket?.choice)===choice))
      const ids=v?.players.filter(p=>(reveal?p.ticket?.choice:p.choice)===choice).map(p=>p.id)??[]
      votes.replaceChildren(...ids.map(avatar))
    }
    el('skipBet').hidden=!d
    el('skipBet').setAttribute('aria-pressed',String(!!d?.skipped))
    if(!v || !me) return
    const personal=el('personal')
    const locked=ticket?t('stakeInfo',{choice:label(ticket.choice),amount:fmt(ticket.amount),percent:percent(ticket)}):t('skipBet')
    if(!d) {
      const receipt=me.receipt
      if(receipt) {
        const delta=receipt.previousRank-me.rank
        personal.replaceChildren(node('strong',t('netInfo',{status:t(receipt.status),net:signed(receipt.net),balance:fmt(me.balance)}),
          receipt.net<0?'east':'west'),node('span',t('receiptInfo',{amount:fmt(ticket?.amount??0),returned:fmt(receipt.returned),
            rank:me.rank,change:delta?signed(delta):''})))
      } else personal.replaceChildren(node('strong',phase==='failed'?t('failedHelp'):locked))
      return
    }
    if(warning && !warned) {warned=true;playSound('tap')}
    const enabled=!!d.choice && !!me.balance
    if(restored && me.balance) selected=restoredPercent??Math.min(100,Math.round(100*d.amount/me.balance))
    if(!d.amount) selected=0
    slider.disabled=!enabled
    slider.value=String(selected)
    const display=el('stakeValue')
    display.textContent=t('chosenStake',{percent:selected,amount:fmt(d.amount)})
    display.title=v.preview!==null?t('stakePreview',{amount:fmt(d.amount),net:fmt(v.preview)}):''
    slider.setAttribute('aria-valuetext',display.textContent)
    for(const {button,value} of quick) {
      const pressed=value===selected
      button.disabled=!enabled
      button.setAttribute('aria-pressed',String(pressed))
      button.title=pressed?display.title:''
    }
  }
}
