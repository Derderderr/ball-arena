import assert from 'node:assert/strict'
import { Table } from '../server/table.mjs'
import { compute } from '../server/frames.mjs'
import { Ledger } from '../server/ledger.mjs'
import { audit,inspect } from '../server/audit.mjs'
import { decoder } from '../src/online/delta.ts'

// Same table, same seat and tick. A second output sink captures the reference packet.
const ledger=new Ledger(':memory:')
ledger.start()
const room=new Table((scene,done)=>{done(compute(scene))},()=>7,ledger)
let bytes=0,full=0,count=0,deltas=0,decoded
const decode=decoder(()=>assert.fail('Unexpected gap'))
const client={send(raw){
  if(!room.room) return
  bytes+=Buffer.byteLength(raw)
  count++
  const packet=JSON.parse(raw)
  if(packet.type==='delta') deltas++
  decoded=decode(packet)
}}
const reference={send(raw){
  full+=Buffer.byteLength(raw)
  assert.deepEqual(decoded,JSON.parse(raw))
}}
room.join(client,{name:'Sample',role:'archer',delta:1})
room.receive(client,{game:room.id,type:'start'},0)
for(let now=3000;!room.finished && now<1500000;now+=100) {
  room.tick(now)
  room.state(reference,room.seats[0],room.sequence)
}
assert.ok(bytes<full)
console.log({count,deltas,full,bytes,rounds:audit(inspect(ledger.db,room.id),'complete')})
ledger.db.close()
