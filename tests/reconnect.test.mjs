import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Hall, checkHeartbeat } from '../server/service.mjs'
import { Table } from '../server/table.mjs'
import { compute } from '../server/frames.mjs'

// A fixed 21s timeline for the examples in 001 §8.2. No game simulation in this stub.
function result(seconds=21) {
  const finish={step:seconds*60,result:'leftWin'}
  const frames=Array.from({length:seconds*10+1},(_,i)=>JSON.stringify({step:i*6}))
  return {finish,frames}
}
function socket() {
  return {messages:[],send(raw){this.messages.push(JSON.parse(raw))},close(code){this.code=code},
    get last(){return this.messages.at(-1)},get view(){return this.last.view}}
}
function setup(count=2,run=(_,done)=>done(result())) {
  const hall=new Hall({create:()=>new Table(run,()=>7)})
  let game
  const join=()=>({type:'join',guest:randomUUID(),owner:randomUUID(),name:'Alias',role:'archer'})
  const send=(c,msg,t)=>hall.receive(c,{game,...msg},3000+t)
  const tick=t=>hall.tick(3000+t)
  const drop=(c,t)=>hall.disconnect(c,3000+t)
  const connect=(msg,t)=>{
    const c=socket()
    send(c,msg,t)
    return c
  }
  const seats=Array.from({length:count},()=>{
    const profile=join()
    const c=connect(profile,-3000)
    const {token}=c.messages[0]
    game=c.messages[0].game
    return {c,profile,auth:{type:'resume',game,token,guest:profile.guest,owner:profile.owner,retry:true}}
  })
  const [a,b]=seats.map(p=>p.c)
  const [aa,bb]=seats.map(p=>p.auth)
  const edit=(c,seq,action,t,round=1)=>send(c,{type:'edit',seq,action,round},t)
  const bet=(c,t=1,round=1)=>{
    edit(c,1,{type:'pick',choice:'left'},t,round)
    edit(c,2,{type:'percent',value:50},t+1,round)
  }
  const table=hall.rooms.get(game)
  const start=()=>{table.lock(0);tick(0)}
  return {table,hall,game,join,tick,send,connect,drop,a,b,aa,bb,edit,bet,start}
}

test('N01 • lobby release, partial countdown resume, empty countdown cancellation',()=>{
  const {hall,table,drop,a,b,aa,send,connect,tick}=setup()
  drop(a,-2900)
  assert.equal(b.last.self,0)
  assert.equal(connect(aa,-2800).code,4004)
  table.lock(300)
  drop(b,-1)
  assert.equal(hall.rooms.size,0)
  assert.equal(table.room,undefined)
  tick(1000)
  assert.equal(hall.rooms.size,0)
  const r=setup()
  r.table.lock(0)
  r.drop(r.b,-2000)
  assert.equal(r.connect(r.bb,-1000).last.type,'chat')
  r.drop(r.a,-500)
  r.tick(0)
  assert.equal(r.table.room.phase,'public')
  assert.equal(r.table.room.view(0).players[0].bot,false)
})

test('N02–03 • hidden resume recovers accepted draft and bounded chat, including invalid input',()=>{
  const {start,bet,edit,send,tick,connect,drop,a,b,aa,table}=setup(3)
  const third=table.seats[2].client
  start()
  bet(a);bet(b,3)
  drop(a,10)
  for(let i=0;i<31;i++) send(i%2?third:b,{type:'chat',text:String(i)},100+i*610)
  const back=connect(aa,19000)
  assert.equal(back.messages.find(m=>m.type==='chat').lines[0].text,'1')
  assert.equal(back.last.ack,2)
  assert.equal(back.view.draft.amount,500)
  assert.ok(back.view.players.every(p=>!('choice' in p) && !('ticket' in p)))
  assert.ok(!JSON.stringify(b.messages).includes(aa.token))
  edit(back,3,{type:'percent',value:0},19500)
  drop(back,19501)
  tick(20000)
  assert.equal(b.view.players[0].ticket,null)
  assert.equal(b.view.players[1].ticket.amount,500)
})

test('N04 • recover reveal, in-progress battle and settlement without replaying ledger',()=>{
  const {start,bet,tick,connect,drop,a,aa}=setup()
  start();bet(a);drop(a,9999)
  const reveal=connect(aa,21000)
  assert.equal(reveal.view.players[0].balance,1000)
  assert.equal(reveal.view.players[0].ticket.amount,500)
  drop(reveal,22999)
  const battle=connect(aa,28000)
  assert.equal(battle.view.players[0].balance,500)
  assert.equal(battle.view.battleStep,300)
  assert.equal(battle.last.battle.step,300)
  assert.equal(battle.view.finish,null)
  drop(battle,43000)
  const settled=connect(aa,45500)
  assert.equal(settled.view.remainingMs,3500)
  assert.equal(settled.view.players[0].balance,1625)
  assert.equal(settled.view.players[0].hits,1)
  tick(49000)
  assert.equal(settled.view.players[0].balance,1725)
})

test('N05 • explicit withdrawal before and exactly at lock, no bot substitution',()=>{
  for(const t of [5000,19999,20000,27000]) {
    const {start,bet,tick,connect,send,a,b,aa}=setup()
    start();bet(a)
    send(a,{type:'leave'},t)
    assert.equal(a.code,4003)
    assert.equal(connect(aa,t+1).code,4004)
    tick(t+2)
    assert.equal(b.last.presence[0],'left')
    if(t===5000) assert.equal(b.view.players[0].choice,null)
    if(t===19999) assert.ok(!('choice' in b.view.players[0]))
    tick(49000)
    assert.equal(b.view.players[0].balance,t<20000?1100:1725)
    tick(69000)
    assert.equal(b.view.players[0].ticket,null)
    assert.equal(b.view.players[0].bot,false)
  }
})

test('N06 • one live human keeps the room running past 60s',()=>{
  const {start,drop,a,aa,b,connect,tick}=setup()
  start();drop(a,1);tick(62000)
  assert.equal(b.last.presence[0],'offline')
  assert.equal(connect(aa,62001).view.round,2)
  tick(62002)
  assert.equal(b.last.presence[0],'online')
})

test('N07 • fourth round empty at 14s, resume at 55s or expire at exactly 74s',()=>{
  for(const t of [55000,74000]) {
    const {start,drop,a,b,aa,bb,connect,tick,table}=setup()
    const at=3*49000
    start();tick(at);drop(a,at+14000);drop(b,at+14000);tick(at+49000)
    assert.equal(table.room.betweenRounds,true)
    assert.equal(table.room.view(0).players[0].balance,1300)
    const back=connect(aa,at+t)
    if(t===55000) {
      assert.equal(back.view.round,5)
      assert.equal(back.view.remainingMs,10000)
      assert.equal(connect(bb,at+t+1).view.players[0].balance,1400)
      drop(back,at+t+2)
    } else {
      assert.equal(back.code,4004)
      assert.equal(table.room.view(0).history.length,4)
      assert.equal(table.room.phase,'final')
    }
  }
})

test('N08 • offline timeout does not fabricate a draw during long combat',()=>{
  const {start,drop,a,aa,bet,connect,tick,table}=setup(1,(_,done)=>done(result(60)))
  start();bet(a);drop(a,2000);tick(62000)
  assert.equal(connect(aa,62000).code,4004)
  assert.equal(table.room.phase,'battle')
  tick(83000)
  assert.equal(table.room.view(0).history.length,1)
  assert.equal(table.room.view(0).players[0].balance,1625)
})

test('N09–10 • last explicit exit with and without a disconnected human, repeated grace',()=>{
  for(const mixed of [false,true]) {
    const {start,drop,a,b,aa,send,connect,tick,table}=setup()
    start()
    if(mixed) drop(a,44200)
    else send(a,{type:'leave'},44200)
    send(b,{type:'leave'},44300)
    assert.equal(table.finished,!mixed)
    if(!mixed) continue
    tick(70000)
    const back=connect(aa,80000)
    assert.equal(back.view.round,2)
    assert.equal(back.view.players[0].balance,1100)
    drop(back,81000)
    assert.equal(connect(aa,105000).view.round,2)
  }
  const r=setup(1)
  r.start();r.bet(r.a);r.send(r.a,{type:'leave'},23000)
  assert.equal(r.table.finished,false)
  r.tick(44000)
  assert.equal(r.table.room.view(0).players[0].balance,1625)
  assert.equal(r.table.finished,true)
})

test('N11/13 • eighth round ends offline, 60s read-only result does not occupy new room',()=>{
  const {start,drop,a,aa,connect,send,tick,game,join,hall}=setup(1)
  start();drop(a,390000);tick(392000)
  assert.ok(!hall.rooms.has(game))
  const next=connect(join(),392001)
  const newRoom=hall.rooms.get(next.last.game)
  assert.equal(next.last.type,'lobby')
  const result=connect(aa,451999)
  const view=result.messages.find(m=>m.type==='state').view
  assert.equal(view.phase,'final')
  assert.equal(view.history.length,8)
  assert.equal(result.last.seconds,0)
  send(next,{type:'start'},451999)
  assert.equal(newRoom.start,undefined)
  assert.equal(connect(aa,452000).code,4004)
  tick(452000)
  assert.equal(hall.history.size,0)
  const restart=new Hall()
  const old=socket()
  restart.receive(old,aa,0)
  assert.equal(old.code,4004)
})

test('N17/A10 • preview is private, explicit takeover fences old actions, stale close and retries',()=>{
  const {start,bet,edit,send,connect,tick,drop,aa,a,b,table}=setup()
  start();bet(a)
  const request={...aa,retry:false,owner:randomUUID(),confirm:true}
  assert.equal(connect({...request,guest:randomUUID()},10000).code,4004)
  const tab=connect(request,10001)
  assert.equal(tab.last.type,'offer')
  assert.deepEqual(Object.keys(tab.last).sort(),['balance','game','phase','round','type'])
  assert.equal(table.clients.size,2)
  const second=connect({...request,owner:randomUUID()},10002)
  send(tab,{type:'takeover'},10003)
  assert.equal(a.code,4002)
  assert.equal(tab.view.draft.amount,500)
  send(second,{type:'takeover'},10004)
  assert.equal(second.code,4004)
  edit(a,3,{type:'skip'},10005)
  drop(a,10006)
  assert.equal(connect(aa,10007).code,4004)
  edit(tab,3,{type:'pick',choice:'right'},10008)
  tick(20000)
  assert.equal(b.view.players[0].ticket.choice,'right')
  assert.equal(table.clients.size,2)
})

test('N18–19 • retry exact scene once and ignore late data from failed worker',()=>{
  for(const success of [false,true]) {
    const attempts=[]
    const r=setup(1,(scene,done,fail)=>{attempts.push({scene,done,fail})})
    r.start();r.bet(r.a);r.tick(23000)
    assert.equal(r.a.view.phase,'waiting')
    attempts[0].fail()
    r.tick(24000)
    assert.deepEqual(attempts[0].scene,attempts[1].scene)
    attempts[0].done(result(60))
    if(success) attempts[1].done(result())
    else attempts[1].fail()
    r.tick(25000)
    assert.equal(attempts.length,2)
    assert.equal(r.a.view.phase,success?'battle':'failed')
    assert.equal(r.a.view.players[0].balance,success?500:1000)
    if(!success) assert.deepEqual(r.a.view.history,[])
  }
})

async function browser(peer=false,matching=false,landscape=false,lan=false) {
  const {openSample}=await import('./packed.mjs')
  const data=new Map(),sockets=[]
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
  class Socket {
    static OPEN=1
    readyState=1
    out=[]
    constructor(){sockets.push(this)}
    send(raw){this.out.push(JSON.parse(raw))}
    close(){this.readyState=3}
    deliver(obj){this.onmessage({data:JSON.stringify(obj)})}
    drop(code=1006){this.close();this.onclose({code})}
  }
  const url=new URL(lan?'http://192.168.1.21:48113/':'http://127.0.0.1:48113/')
  const open=()=>openSample('dist/online.html',undefined,'online',lan?7:undefined,storage,url,Socket,landscape)
  storage.setItem('ball-arena.local.v1',JSON.stringify({name:'Alias',role:'archer',introduced:true}))
  const page=await open()
  page.get('beginMatch').click()
  const ws=sockets[0]
  ws.onopen()
  const hall=new Hall({create:()=>new Table((scene,done)=>{done(compute(scene))},()=>7)})
  const transport=ws=>({send:raw=>ws.deliver(JSON.parse(raw)),close:code=>ws.drop(code)})
  const c=transport(ws)
  hall.receive(c,ws.out.at(-1),0)
  const other=socket()
  if(peer) hall.receive(other,{...ws.out.at(-1),guest:randomUUID(),owner:randomUUID()},0)
  if(!matching) {
    hall.routes.get(c).lock(0)
    hall.tick(3000)
  }
  return {open,page,hall,ws,c,sockets,transport,other}
}

test('N25 • packed Play, cancel, rejoin and automatic countdown start with seven bots',async()=>{
  const {page,hall,ws,c,sockets,transport}=await browser(false,true)
  const {get}=page
  assert.match(get('roomHint').textContent,/15s/)
  hall.tick(14000)
  assert.match(get('roomHint').textContent,/\b1s/)
  get('leaveLobby').click()
  hall.receive(c,ws.out.at(-1),14001)
  assert.equal(hall.rooms.size,0)
  assert.equal(get('lobby').hidden,true)
  assert.equal(get('hall').hidden,false)
  get('beginMatch').click()
  const next=sockets.at(-1)
  next.onopen()
  assert.equal(next.out.at(-1).type,'join')
  hall.receive(transport(next),next.out.at(-1),15000)
  assert.match(get('roomHint').textContent,/15s/)
  hall.tick(30000)
  assert.equal(get('guests').children.length,8)
  assert.match(get('roomHint').textContent,/3s/)
  hall.tick(33000)
  assert.equal(get('lobby').hidden,true)
  assert.equal(get('roundLabel').textContent,'Round 1 / 8')
})

test('N16 • packed client stops edits, shows timed recovery, rejects stale socket and restores locked value',async()=>{
  const {page,hall,ws,c,sockets,transport}=await browser()
  const get=page.get
  get('pickLeft').click()
  hall.receive(c,ws.out.at(-1),3200)
  get('quickAmounts').children[1].click()
  hall.receive(c,ws.out.at(-1),3300)
  hall.tick(4000)
  get('pickRight').click() // never delivered
  hall.disconnect(c,4000)
  ws.drop()
  assert.equal(get('predictions').inert,true)
  assert.equal(get('connecting').hidden,true)
  page.poll(1000)
  assert.equal(get('connecting').hidden,false)
  page.poll(5000)
  assert.equal(get('reconnect').hidden,false)
  const back=sockets.at(-1)
  back.onopen()
  assert.equal(back.out.at(-1).retry,true)
  hall.receive(transport(back),back.out.at(-1),24000)
  assert.equal(get('reconnect').hidden,true)
  assert.equal(get('message').disabled,false)
  assert.equal(get('votesLeft').children.length>=1,true)
  ws.drop(4002)
  assert.equal(get('game').hidden,false)
})

test('N17 • packed tabs share one seat, transfer, restore slider, edit and leave with confirmation',async()=>{
  const {page,open,hall,ws,c,sockets,transport}=await browser()
  page.get('pickLeft').click()
  hall.receive(c,ws.out.at(-1),3400)
  page.get('quickAmounts').children[1].click()
  hall.receive(c,ws.out.at(-1),3500)
  hall.tick(4000)
  const other=await open()
  const tab=sockets.at(-1),d=transport(tab)
  tab.onopen()
  hall.receive(d,tab.out.at(-1),16000)
  assert.equal(other.get('takeover').hidden,false)
  assert.equal(ws.readyState,1)
  other.get('takeover').click()
  hall.receive(d,tab.out.at(-1),16100)
  assert.equal(page.get('game').hidden,true)
  assert.equal(other.get('fraction').value,'50')
  assert.equal(other.get('votesLeft').children.length,0)
  other.get('pickRight').click()
  assert.equal(tab.out.at(-1).seq,3)
  hall.receive(d,tab.out.at(-1),17000)
  const table=hall.routes.get(d)
  assert.equal(table.room.view(0).draft.choice,'right')
  other.get('leaveGame').click()
  assert.equal(other.get('leavePrompt').open,true)
  other.get('abandon').click()
  hall.receive(d,tab.out.at(-1),18000)
  assert.equal(other.get('hall').hidden,false)
  assert.equal(other.get('lobby').hidden,true)
  assert.equal(table.room.view(0).draft.amount,0)
})

test('N16 • near lock shows immediate warning, return during outage does not submit leave',async()=>{
  const {page,hall,ws}=await browser()
  hall.tick(22500)
  ws.drop()
  assert.equal(page.get('connecting').hidden,false)
  page.poll(5000)
  page.get('goHome').click()
  assert.equal(page.get('hall').hidden,false)
  assert.ok(!ws.out.some(m=>m.type==='leave'))
})

test('N06 • heartbeat removes dead sockets once and starts grace only when the last human times out',()=>{
  const {hall,start,a,b,table}=setup()
  start()
  let pings=0
  for(const c of [a,b]) Object.assign(c,{ping(){pings++},terminate(){this.dead=true}})
  const heartbeat=new Map([[a,3000],[b,6000]])
  checkHeartbeat(heartbeat,hall,12000)
  assert.equal(a.dead,true)
  assert.equal(pings,1)
  assert.equal(table.deadline,Infinity)
  checkHeartbeat(heartbeat,hall,15000)
  assert.equal(b.dead,true)
  hall.disconnect(b,16000)
  assert.equal(table.deadline,75000)
  assert.equal(heartbeat.size,0)
})

test('delta stream resets on hidden, takeover and lost base, ignores old packets',async()=>{
  const {decoder}=await import('../src/online/delta.ts')
  const {a,b,aa,start,tick,bet,edit,connect,send,table}=setup()
  table.streams.set(a,{})
  table.streams.set(b,{})
  let requests=0
  const decode=decoder(()=>{requests++;send(a,{type:'snapshot'},10400)})
  start()
  decode(a.last)
  bet(b)
  tick(100)
  const old=a.last
  assert.equal(old.type,'delta')
  assert.equal(decode(old).view.players[1].choice,'left')
  tick(10000)
  assert.equal(a.last.type,'state')
  assert.equal(decode(a.last).view.players[1].choice,undefined)
  assert.equal(decode(old),undefined)
  edit(b,3,{type:'pick',choice:'right'},10001)
  tick(10100)
  assert.equal(a.last.patch.view.players,undefined)
  assert.equal(decode(a.last).view.players[1].choice,undefined)
  tick(10200)
  tick(10300)
  assert.equal(decode(a.last),undefined)
  assert.equal(requests,1)
  tick(10500)
  assert.equal(a.last.type,'state')
  assert.equal(decode(a.last).view.players[1].choice,undefined)
  const next=connect({...aa,owner:randomUUID(),retry:false,delta:1},10600)
  send(next,{type:'takeover'},10700)
  assert.equal(next.last.type,'state')
  assert.equal(next.view.players[1].choice,undefined)
  tick(10800)
  assert.equal(next.last.type,'delta')
  tick(20000)
  assert.equal(next.last.type,'state')
  assert.equal(next.view.players[1].ticket.choice,'right')
})

test('B1.6 • six-message burst, exact refill, private feedback and seat limits across takeover',()=>{
  const {start,send,a,b,aa,connect,table,drop}=setup()
  start()
  const say=(c,text,at)=>send(c,{type:'chat',text},at)
  say(a,' ',0)
  say(a,'x'.repeat(161),0)
  say(a,'0',0)
  say(a,'0',0)
  assert.equal(a.last.duplicate,true)
  for(let i=1;i<6;i++) say(a,String(i),0)
  assert.equal(b.last.lines.length,6)
  const count=b.messages.length
  say(a,'6',999)
  assert.equal(a.last.type,'chatRejected')
  assert.equal(a.last.duplicate,false)
  assert.equal(b.messages.length,count)
  drop(a,999)
  const back=connect(aa,999)
  say(back,'6',999)
  assert.equal(back.last.type,'chatRejected')
  say(back,'6',1000)
  assert.equal(b.last.lines.at(-1).text,'6')
  const tab=connect({...aa,owner:randomUUID(),retry:false},1001)
  send(tab,{type:'takeover'},1002)
  say(tab,'7',1999)
  assert.equal(tab.last.type,'chatRejected')
  say(tab,'7',2000)
  for(let i=0;i<7;i++) say(tab,'idle'+i,12000)
  assert.equal(table.chat.at(-1).text,'idle5')
  assert.equal(tab.last.type,'chatRejected')
})

test('B1.6 • mute filters history and future by seat over rounds, reconnect and takeover',()=>{
  const {start,send,tick,table,a,b,drop,aa,connect}=setup(3)
  const c=table.seats[2].client
  start()
  const mute={type:'mute',id:1,muted:true}
  const old=b.messages.length
  for(const id of [0,3,-1,'1',null]) send(a,{...mute,id},1)
  assert.equal(table.seats[0].muted.size,0)
  send(b,{type:'chat',text:'old'},2)
  send(a,mute,3)
  assert.equal(b.messages.length,old+1)
  assert.deepEqual(a.last.lines,[])
  tick(49000)
  send(b,{type:'chat',text:'later'},49100)
  send(c,{type:'chat',text:'visible'},49200)
  assert.deepEqual(a.last.lines.map(l=>l.text),['visible'])
  assert.deepEqual(c.last.lines.map(l=>l.text),['old','later','visible'])
  drop(a,49300)
  const back=connect(aa,49400)
  const tab=connect({...aa,retry:false,owner:randomUUID()},49500)
  send(tab,{type:'takeover'},49600)
  for(const client of [back,tab]) {
    const chat=client.messages.find(m=>m.type==='chat')
    assert.deepEqual(chat.muted,[1])
    assert.deepEqual(chat.lines,[{id:2,text:'visible'}])
    assert.equal(client.view.round,2)
  }
  send(tab,{...mute,muted:false},49700)
  assert.deepEqual(tab.last.lines,c.last.lines)
  assert.deepEqual(tab.last.muted,[])
  assert.equal(setup().table.seats[0].muted.size,0)
})

test('B1.6 • packed nickname and portrait share mute, composition, draft recovery and scroll',async()=>{
  const {page,hall,ws,c,other}=await browser(true)
  const get=page.get,lines=get('lines'),message=get('message')
  const send=(who,msg)=>hall.receive(who,{game:hall.routes.get(c).id,...msg},3100)
  Object.assign(lines,{scrollTop:12,scrollHeight:300,clientHeight:90})
  send(other,{type:'chat',text:'<b>你好</b>'})
  assert.equal(lines.scrollTop,12)
  assert.equal(lines.children[0].children[1].textContent.trim(),'<b>你好</b>')
  lines.children[0].children[0].click()
  assert.ok(get('chatName').textContent.startsWith('#2'))
  get('mutePlayer').click()
  send(c,ws.out.at(-1))
  assert.equal(lines.children.length,0)
  get('rankRows').children[1].children[1].click()
  assert.equal(get('mutePlayer').textContent,'Unmute player')
  get('mutePlayer').click()
  send(c,ws.out.at(-1))
  assert.equal(lines.children.length,1)
  const enter={key:'Enter',stopPropagation(){},preventDefault(){}}
  const n=ws.out.length
  message.value='中文'
  message.oncompositionstart()
  message.onkeydown(enter)
  assert.equal(ws.out.length,n)
  message.oncompositionend()
  message.onkeydown(enter)
  assert.equal(ws.out.at(-1).text,'中文')
  send(c,ws.out.at(-1))
  send(c,ws.out.at(-1))
  assert.equal(message.value,'中文')
  assert.equal(get('chatNotice').textContent,'Message already sent.')
})

test('B1.7 • packed chat ignores stale packets and recovers one gap from a filtered snapshot',async()=>{
  const {page,ws,hall,c}=await browser(true)
  const game=hall.routes.get(c).id,lines=page.get('lines')
  const delta=(seq,text)=>ws.deliver({type:'chatDelta',game,seq,line:{id:1,text}})
  delta(1,'first')
  delta(1,'duplicate')
  ws.deliver({type:'chatDelta',game:'old',seq:2,line:{id:1,text:'previous'}})
  delta(3,'gap')
  delta(4,'later')
  assert.equal(lines.children.length,1)
  assert.equal(ws.out.filter(m=>m.type==='chatSnapshot').length,1)
  ws.deliver({type:'chat',game,seq:4,muted:[1],lines:[]})
  assert.equal(lines.children.length,0)
  ws.deliver({type:'chatDelta',game,seq:5,line:{id:0,text:'own test'}})
  assert.equal(lines.children.length,1)
})

test('B2.2 • packed final chat, ready, cancel, transfer and fresh snapshot on the same socket',async()=>{
  const {page,hall,ws,c}=await browser()
  const {get}=page
  const old=hall.routes.get(c)
  const at=2e6
  hall.tick(at)
  assert.equal(get('finalScreen').hidden,false)
  assert.equal(get('ready').hidden,false)
  assert.equal(get('message').disabled,false)
  // A scoreboard gets a countdown each second, without live battle frames.
  for(let ms=1000;ms<=9000;ms+=1000) {
    hall.tick(at+ms)
    page.poll(ms)
    assert.equal(get('connecting').hidden,true)
    assert.equal(get('ready').disabled,false)
    assert.equal(ws.readyState,1)
  }
  for(const flag of [true,false,true]) {
    get('ready').click()
    assert.equal(ws.out.at(-1).ready,flag)
    hall.receive(c,ws.out.at(-1),at+9001)
    assert.equal(get('ready').disabled,false)
  }
  get('message').value='gg'
  get('say').onsubmit({preventDefault(){}})
  hall.receive(c,ws.out.at(-1),at+9002)
  assert.equal(get('lines').children.length,1)
  hall.tick(at+10000)
  const next=hall.routes.get(c)
  assert.notEqual(next.id,old.id)
  assert.equal(get('lines').children.length,0)
  assert.equal(get('finalScreen').hidden,true)
  assert.equal(get('lobby').hidden,false)
  assert.equal(get('leaveLobby').hidden,false)
  hall.tick(at+25000)
  hall.tick(at+28000)
  assert.equal(get('roundLabel').textContent,'Round 1 / 8')
  assert.equal(get('rankRows').children.length,8)
  assert.equal(get('lobby').hidden,true)
  get('pickLeft').click()
  assert.equal(ws.out.at(-1).game,next.id)
  assert.equal(ws.out.at(-1).seq,1)
})

test('M09 • landscape uses the desktop standings chat without floating messages',async()=>{
  const {page,ws,hall,c}=await browser(true,false,true)
  const {get}=page,game=hall.routes.get(c).id
  const chat=get('chat')
  assert.equal(chat.open,true)
  assert.ok(get('standings').children.includes(chat))
  assert.ok(!get('game').children.includes(chat))
  const line={id:1,text:'one'}
  ws.deliver({type:'chat',game,seq:1,muted:[],lines:[line]})
  ws.deliver({type:'chatDelta',game,seq:2,line:{id:1,text:'fresh'}})
  ws.deliver({type:'chatDelta',game,seq:2,line:{id:1,text:'duplicate'}})
  assert.equal(get('lines').children.length,2)
  ws.deliver({type:'chat',game,seq:3,muted:[1],lines:[]})
  assert.equal(get('lines').children.length,0)
})

test('B2.4 • LAN HTTP without randomUUID joins and preserves guest identity',async()=>{
  const {page,open,ws,sockets,hall,c}=await browser(false,false,false,true)
  assert.equal(page.get('startHelp').hidden,true)
  const join=ws.out[0]
  assert.match(join.guest,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.ok(hall.routes.get(c).room)
  await open()
  sockets[1].onopen()
  assert.equal(sockets[1].out[0].type,'resume')
  assert.equal(sockets[1].out[0].guest,join.guest)
})

test('B2.4 • bind one private interface and require exact WebSocket authority and origin',async()=>{
  const {lanAddress,acceptsPlay}=await import('../server/lan.mjs')
  const address='192.168.1.21',port=48113
  const adapters={en0:[{address},{address:'fe80::1'}],bridge100:[{address:'10.1.1.2'}]}
  assert.equal(lanAddress(undefined,adapters),address)
  adapters.en1=[{address:'172.31.2.1'},{address:'172.32.0.1'}]
  assert.throws(()=>lanAddress(undefined,adapters))
  assert.equal(lanAddress(address,adapters),address)
  for(const invalid of ['0.0.0.0','172.32.0.1','192.168.1.22','127.0.0.1'])
    assert.throws(()=>lanAddress(invalid,adapters))
  const host=address+':'+port,origin='http://'+host
  const accepts=(headers,url='/play')=>acceptsPlay({headers,url},{address,port})
  assert.ok(accepts({host,origin}))
  assert.ok(!accepts({host,origin},'/'))
  assert.ok(!accepts({host,origin:'http://127.0.0.1:48113'}))
  assert.ok(!accepts({host:'example.org',origin:'http://example.org'}))
})
