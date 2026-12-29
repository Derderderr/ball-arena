import assert from 'node:assert/strict'
import { ranks, settlePrediction } from '../src/match/prediction.ts'

export function inspect(db,game) {
  const rows=db.prepare('SELECT round,phase,data FROM entries WHERE game=? ORDER BY rowid').all(game)
  return rows.map(({round,phase,data})=>({round,phase,...JSON.parse(data)}))
}

// Rebuild balances from locked tickets, not from reported closing balances.
export function audit(rows,status) {
  const scores=Array.from({length:8},()=>({balance:0,hits:0,rank:1,ticket:null}))
  let round=0,last='',settled=0
  assert.ok(rows.length && rows.length%8===0)
  for(let n=0;n<rows.length;n+=8) {
    const block=rows.slice(n,n+8)
    const {phase,result,step}=block[0]
    const allowed={'':['public'],public:['reveal','failed'],reveal:['battle','failed'],
      battle:['settlement'],settlement:['public','final']}
    assert.ok(allowed[last]?.includes(phase))
    if(phase==='public') assert.ok(++round<=8)
    block.forEach((row,id)=>{
      const p=scores[id]
      assert.deepEqual([row.round,row.id,row.phase],[round,id,phase])
      if(phase==='public') {
        assert.equal(row.income,round===1?1000:100)
        p.balance+=row.income
      } else if(phase==='reveal') {
        p.ticket=row.ticket
        if(p.ticket) {
          assert.equal(p.ticket.balance,p.balance)
          assert.ok(['left','right','draw'].includes(p.ticket.choice))
          assert.ok(Number.isSafeInteger(p.ticket.amount) && p.ticket.amount>0 && p.ticket.amount<=p.balance)
        }
      } else if(phase==='battle') {
        assert.equal(row.debit,p.ticket?.amount??0)
        p.balance-=row.debit
      } else if(phase==='settlement') {
        assert.ok(['leftWin','rightWin','timeout','mutual'].includes(result))
        const payment=settlePrediction(p.ticket,result)
        p.balance+=payment.returned
        if(payment.status==='hit') p.hits++
        assert.deepEqual(row,{round,phase,id,result,step,...payment,ticket:p.ticket,
          afterDebit:p.balance-payment.returned,opening:p.balance-payment.net,
          income:round===1?0:100,previousRank:p.rank,rank:row.rank,balance:p.balance,hits:p.hits})
      }
      assert.equal(row.balance,p.balance)
    })
    if(phase==='settlement') {
      settled++
      ranks(scores).forEach((rank,i)=>{
        assert.equal(block[i].rank,rank)
        scores[i].rank=rank
      })
    }
    last=phase
  }
  if(last==='final') assert.equal(status,round===8?'complete':'early')
  else if(last==='failed') assert.equal(status,'failed')
  else assert.ok(['active','interrupted'].includes(status))
  return settled
}
