// Use each real battle once. All comparisons share its finish, never its result as input.
import { LocalMatch } from '../src/match/room.ts'
import { Bots, assessment } from '../src/bots/strategy.ts'
const count=Number(process.argv[2]??100)
if(!Number.isInteger(count) || count<1) throw RangeError('Invalid sample size')
const totals={}
function record(name,{rank,history},joint) {
  const t=totals[name]??={played:0,skips:0,hits:0,stake:0,all:0,wins:0,ties:0}
  if(rank===1) joint?t.ties++:t.wins++
  for(const {status,opening,ticket} of history) {
    if(!ticket) {t.skips++; continue}
    t.played++
    t.stake+=ticket.amount/opening
    if(ticket.amount===opening) t.all++
    if(status==='hit') t.hits++
  }
}
for(let seed=0;seed<count;seed++) {
  const real=new LocalMatch(seed)
  real.advance(2e6)
  const results=real.view(0).history
  for(const style of ['allIn','fixed50','conservative','chase']) {
    let index=0,now=0
    const bots=new Bots(seed)
    const room=new LocalMatch(seed,{},()=>{
      const {step,result}=results[index++]
      return ()=>({step,result})
    },bots)
    for(const {round,step} of results) {
      const {players,roster}=room.view(0)
      const choice=assessment(roster,1)>=0?'left':'right'
      const value={allIn:100,fixed50:50,conservative:25,chase:players[0].rank>1?35+8*round:25}[style]
      room.submit(0,round,now,{type:'pick',choice})
      room.submit(0,round,now,{type:'percent',value})
      now+=23000
      now+=step*1000/60
      now+=5000
      room.advance(now)
    }
    const {players,history}=room.view(0)
    const joint=players.filter(p=>p.rank===1).length>1
    record(style,{rank:players[0].rank,history},joint)
    if(style==='fixed50') for(const {id,style} of bots.profiles)
      record(style,{rank:players[id].rank,history:room.view(id).history},joint)
  }
}
console.table(Object.entries(totals).map(([name,{stake,...t}])=>({name,...t,stakePct:Math.round(100*stake/t.played)})))
