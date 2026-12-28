// Offline diagnostics only. No simulation output feeds the schedule.
import { schedule } from '../src/match/schedule.ts'
import { LocalMatch } from '../src/match/room.ts'
import { HZ } from '../src/simulation/rules.ts'
const start=Number(process.argv[2]??0),count=Number(process.argv[3]??50)
if(!Number.isInteger(count) || count<1) throw RangeError('Invalid sample size')
const durations=[]
const totals=Array(8).fill(0), gaps=[0,0,0,0], outcomes={}
let themes=0,mirrors=0,waves=0,largerWins=0,uneven=0,storm=0,seconds=0,longest=0
for(let seed=start;seed<start+count;seed++) {
  const plans=schedule(seed)
  let shrank=false
  const match=new LocalMatch(seed)
  match.advance(2e6)
  const {history}=match.view(0)
  // Model the default 20s prediction, 3s reveal and 5s settlement for each battle.
  durations.push(history.reduce((sum,h)=>sum+28+h.step/HZ,0))
  plans.forEach(({themed,scene:{roster}},i)=>{
    const {step,result}=history[i]
    const roles=side=>roster.filter(p=>p.side===side).map(p=>p.role).sort()
    const a=roles('left'),b=roles('right')
    if(i && roster.length<plans[i-1].scene.roster.length) shrank=true
    totals[i]+=roster.length
    gaps[Math.abs(a.length-b.length)]++
    if(themed) themes++
    if(a.join()===b.join()) mirrors++
    if(a.length!==b.length) {
      uneven++
      if(result===(a.length>b.length?'leftWin':'rightWin')) largerWins++
    }
    if(step>60*HZ) storm++
    outcomes[result]=(outcomes[result]??0)+1
    seconds+=step/HZ
    longest=Math.max(longest,step/HZ)
  })
  if(shrank) waves++
}
console.log({start,count,meanSizes:totals.map(x=>x/count),gaps,themes,mirrors,waves,
  outcomes,uneven,largerWins,storm,meanSeconds:seconds/(count*8),longest})

durations.sort((a,b)=>a-b)
const percentile=p=>Math.round(durations[Math.ceil(count*p)-1])
console.log({matchSeconds:{min:Math.round(durations[0]),median:percentile(.5),p90:percentile(.9),max:percentile(1)}})
