import { player } from './profile.ts'
import { t } from '../i18n/text.ts'
import { starters, type Starter } from '../content/catalog.ts'
import type { LocalMatch } from '../match/room.ts'
import type { Choice, Ticket } from '../match/prediction.ts'
import { el, fmt, icon, input, node } from './watch.ts'

export type Snapshot=ReturnType<LocalMatch['view']>
type Seat=Snapshot['players'][number]
const names=['',...t('botNames').split('|')]
type Profile={name:string,role:Starter}
let humans:Profile[]=[player]
export let self=0
export function setSeats(seats:Profile[],id:number) {
  humans=seats
  self=id
}
export const playerName=(id:number)=>humans[id]?.name??names[id]+t('botMarker')
export const label=(choice:Choice)=>t(choice)
export const percent=(ticket:Ticket)=>fmt(ticket.amount*100/ticket.balance)
export const signed=(n:number)=>(n>0?'+':'')+fmt(n)
const shift=(p:Seat)=>{
  const d=(p.receipt?.previousRank??p.rank)-p.rank
  return d?t('rankShift',{arrow:d>0?'↑':'↓',value:Math.abs(d)}):''
}
export function avatar(id:number) {
  const face=icon(humans[id]?.role??(starters[id]===humans[0].role?starters[0]:starters[id]))
  face.title=playerName(id)
  face.setAttribute('aria-label',playerName(id))
  return face
}
function identity(p:Seat) {
  const tag=node('strong',playerName(p.id))
  tag.title=playerName(p.id)
  if(p.id===self) tag.append(node('small',t('you')))
  return tag
}
export type Presence='online'|'offline'|'left'
export function scoreboard(action?:(id:number,face:HTMLCanvasElement)=>HTMLElement) {
  const portrait=(id:number)=>action && humans[id] && id!==self?action(id,avatar(id)):avatar(id)
  const balances=Array<number>(8).fill(1000)
  const rows=names.map((_,id)=>{
    const row=node('div','',id!==self?'seat':'seat me')
    const position=node('b','','place'), money=node('b','','cash'), info=node('span','','pickInfo')
    const title=node('div','','seatName')
    row.append(position,portrait(id),title,money,info)
    el('rankRows').append(row)
    return {row,position,title,money,info}
  })
  let key='',since=0,from=balances.slice(),lastRole=player.role
  const badges:(Presence|undefined)[]=[]
  return (v:Snapshot|null,now:number,presence?:Presence[],restored=false)=>{
    const players=v?.players??names.map((_,id):Seat=>({id,bot:id>0,balance:1000,hits:0,rank:1}))
    if(lastRole!==player.role) {
      rows.forEach(({row,position,title,money,info},id)=>row.replaceChildren(position,portrait(id),title,money,info))
      lastRole=player.role
    }
    const next=player.name+'/'+(v?.round??0)+'/'+(v?.phase??'')+'/'+players.map(p=>p.choice??'').join(',')
    if(next!==key) {
      key=next;from=balances.slice()
      since=!restored && v?.phase==='settlement'?now:-10000
      const sorted=[...players].sort((a,b)=>a.rank-b.rank)
      for(const [i,p] of sorted.entries()) {
        const {row,title,position,info}=rows[p.id]
        row.style.transform='translateY('+(i*100)+'%)'
        if(title.title!==playerName(p.id)) {
          title.title=playerName(p.id)
          title.replaceChildren(identity(p))
          badges[p.id]=undefined
        }
        position.textContent=t('rank',{rank:p.rank})
        const ticket=p.ticket
        row.title=t('hitCount',{value:p.hits})+(ticket?' · '+t('stakeInfo',{choice:label(ticket.choice),amount:fmt(ticket.amount),percent:percent(ticket)}):'')
        row.classList.toggle('largeCash',p.balance>=1000000)
        row.classList.toggle('allIn',!!ticket && ticket.amount===ticket.balance)
        row.classList.toggle('highStake',!!ticket && ticket.amount/ticket.balance>=.75)
        row.classList.toggle('featured',v?.highlight?.id===p.id)
        info.replaceChildren()
        if(p.receipt) {
          const event=v?.highlight?.id===p.id?t(v.highlight.kind as 'onlyDraw'|'onlyHit'|'comeback'):''
          info.append(node('b',signed(p.receipt.net),p.receipt.net<0?'east':'west'),
            node('span',shift(p)))
          if(event) info.append(node('span',event))
          else if(!p.receipt.net) info.append(node('span',t(p.receipt.status)))
        } else if(ticket) {
          info.textContent=t('stakeInfo',{choice:label(ticket.choice),amount:fmt(ticket.amount),percent:percent(ticket)})
        } else if(ticket===null) info.textContent=t('skipBet')
        else info.textContent=p.choice?label(p.choice):''
        balances[p.id]=p.balance
      }
    }
    if(presence) for(const [id,status] of presence.entries()) {
      if(badges[id]===status) continue
      const {title}=rows[id]
      badges[id]=status
      title.replaceChildren()
      if(status!=='online') {
        const badge=node('i',status==='left'?'↪':'◌','presence '+status)
        badge.title=t(status==='left'?'seatLeft':'seatAway')
        badge.setAttribute('aria-label',badge.title)
        title.append(badge)
      }
      title.append(identity(players[id]))
    }
    const f=input('lowMotion').checked?1:Math.min(1,(now-since)/600)
    for(const p of players) {
      const value=Math.round(p.balance+(from[p.id]-p.balance)*(1-f)**3)
      const text=fmt(value)
      if(rows[p.id].money.textContent!==text) rows[p.id].money.textContent=text
    }
  }
}

export function finalBoard(v:Snapshot,review?:(round:number)=>void,mark?:(id:number,row:HTMLElement)=>void) {
  const sorted=[...v.players].sort((a,b)=>a.rank-b.rank)
  const winners=sorted.filter(p=>p.rank===1)
  el('champions').textContent=t(winners.length>1?'joint':'champion',{names:winners.map(p=>playerName(p.id)).join(' · ')})
  el('finalRanks').replaceChildren(...sorted.map(p=>{
    const row=node('div','',p.rank===1?'winner':'')
    row.append(node('b',t('rank',{rank:p.rank})),avatar(p.id),identity(p),
      node('span',t('hitCount',{value:p.hits})),node('b',fmt(p.balance)))
    mark?.(p.id,row)
    return row
  }))
  const table=node('table')
  const line=(cells:string[],tag='td')=>{
    const row=node('tr')
    row.append(...cells.map(text=>node(tag,text)))
    table.append(row)
    return row
  }
  line([t('historyRound'),t('historyPick'),t('stake'),t('historyResult'),t('historyIncome'),t('historyNet'),t('historyBalance'),...(review?[t('replay')]:[])],'th')
  for(const h of v.history??[]) {
    const row=line([String(h.round),h.ticket?label(h.ticket.choice):t('skipBet'),
      fmt(h.ticket?.amount??0),t(h.result),signed(h.income),signed(h.net),fmt(h.balance)])
    if(!review) continue
    const cell=node('td'),button=node('button',t('replay'))
    button.onclick=()=>review(h.round)
    cell.append(button)
    row.append(cell)
  }
  el('history').replaceChildren(table)
  ;(el('recap') as HTMLDetailsElement).open=false
  el('finalScreen').hidden=false
}
