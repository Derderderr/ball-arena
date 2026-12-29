// Compare encoded app shells and chat payloads without opening a port.
import {readFileSync} from 'node:fs'
import {brotliDecompressSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {servePage} from '../server/page.mjs'
import {Table} from '../server/table.mjs'
import {compute} from '../server/frames.mjs'

const html=readFileSync(new URL('../dist/online.html',import.meta.url))
const serve=servePage(html)
for(const [format,decode] of [['identity',data=>data],['gzip',gunzipSync],['br',brotliDecompressSync]]) {
  const headers={'accept-encoding':format}
  const request=()=>serve({method:'GET',url:'/',headers},{
    writeHead(status,meta){this.status=status;this.etag=meta.ETag;return this},
    end(body){return {status:this.status,etag:this.etag,body}}
  })
  const first=request()
  assert.deepEqual(decode(first.body),html)
  headers['if-none-match']=first.etag
  const repeat=request()
  assert.equal(repeat.status,304)
  assert.equal(repeat.body,undefined)
  console.log({format,bytes:first.body.length,repeat:repeat.status})
}

const table=new Table((scene,done)=>{done(compute(scene))},()=>7)
const bytes=[0,0],lines=[]
for(let i=0;i<8;i++) {
  table.join({send(raw){
    if(i>1) return
    const m=JSON.parse(raw)
    if(m.type==='chatDelta') {
      if(m.drop) lines.shift()
      lines.push(m.line)
    } else if(m.type==='chat') assert.deepEqual(lines,m.lines)
    else return
    bytes[i]+=Buffer.byteLength(raw)
  }},{name:'Guest'+i,role:'archer',chatDelta:i===0?1:0})
}
const send=(i,msg,t)=>table.receive(table.seats[i].client,{game:table.id,...msg},t)
send(0,{type:'start'},0)
for(let i=0;i<300;i++){
  const t=3000+i*1000
  table.tick(t)
  send(i%8,{type:'chat',text:'这场我觉得右方会赢'+String(i).padStart(3,'0')},t)
  if([29,99,299].includes(i)) console.log({roomMessages:i+1,full:bytes[1],delta:bytes[0]})
}
assert.ok(bytes[0]<bytes[1])
