import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { Table } from './table.mjs'

const identifier=value=>typeof value==='string' && /^[a-f0-9-]{36}$/.test(value)

// Routing uses the current table only. Old sockets never keep a finished simulation alive.
export class Hall {
  constructor(table=new Table()) {
    this.table=table
    this.history=new Map()
    this.offers=new WeakMap()
  }
  retire() {
    const table=this.table
    if(!table.finished) return
    if(table.expires) this.history.set(table.id,table.results())
    this.table=new Table(undefined,undefined,table.ledger)
  }
  guard(action,client) {
    const table=this.table
    if(!this.blocked) {
      try { return action() } catch(error) {
        if(!table.ledger?.broken) throw error
        this.blocked=true
        table.finished=true
        table.cancel?.()
        console.error('Ledger unavailable. Repair storage and restart.')
        for(const socket of table.clients.keys()) socket.close(4005)
        table.clients.clear()
      }
    }
    client?.close(4005)
  }
  tick(now) {
    this.guard(()=>this.update(now))
  }
  update(now) {
    this.table.ledger?.cleanDue()
    for(const [game,result] of this.history) if(now>=result.expires) this.history.delete(game)
    this.table.tick(now)
    this.retire()
  }
  disconnect(client,now) {
    this.guard(()=>{
      this.table.leave(client,now)
      this.retire()
    })
  }
  receive(client,msg,now) {
    this.guard(()=>this.route(client,msg,now),client)
  }
  route(client,msg,now) {
    const table=this.table
    if(table.clients.has(client)) {
      table.receive(client,msg,now)
      this.retire()
      return
    }
    if(msg?.type==='takeover') {
      const offer=this.offers.get(client)
      this.offers.delete(client)
      if(!offer || msg.game!==offer.game) return client.close(4004)
      msg={...offer,confirm:true}
    } else if(msg?.type==='resume') msg={...msg,confirm:false}
    else if(msg?.type==='join' && identifier(msg.guest) && identifier(msg.owner)) {
      if(!table.join(client,msg)) client.close(4001)
      return
    } else return client.close(4004)
    if(!identifier(msg.owner) || !identifier(msg.guest) || !identifier(msg.token)) return client.close(4004)
    if(msg.game===table.id) {
      const status=table.resume(client,msg,now,msg.confirm)
      this.retire()
      if(status==='offer') this.offers.set(client,msg)
      if(status==='joined' || status==='offer') return
      if(status==='moved') return client.close(4002)
    }
    const result=this.history.get(msg.game)
    const record=result?.records.get(msg.token)
    if(!record || record.guest!==msg.guest || now>=result.expires) return client.close(4004)
    for(const raw of record.messages) client.send(raw)
    client.close(1000)
  }
}

export function checkHeartbeat(heartbeat,hall,now) {
  for(const [client,last] of heartbeat) {
    if(now-last>=9000) {
      heartbeat.delete(client)
      hall.disconnect(client,now)
      client.terminate()
    } else if(client.readyState===client.OPEN) client.ping()
  }
}

export function service(html,clock=()=>performance.now(),ledger) {
  const server=createServer((req,res)=>{
    if(req.method!=='GET' || req.url!=='/') return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    res.end(html)
  })
  const sockets=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    const host='127.0.0.1:'+server.address().port
    if(req.url!=='/play' || req.headers.host!==host || req.headers.origin!=='http://'+host)
      return socket.destroy()
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  })
  const hall=new Hall(new Table(undefined,undefined,ledger))
  const heartbeat=new Map()
  sockets.on('connection',client=>{
    heartbeat.set(client,clock())
    client.on('pong',()=>heartbeat.set(client,clock()))
    client.on('error',()=>client.terminate())
    client.on('message',(bytes,binary)=>{
      if(client.readyState!==client.OPEN) return
      if(binary) return client.close(1003)
      let msg
      try {msg=JSON.parse(bytes.toString())} catch {return client.close(1007)}
      hall.receive(client,msg,clock())
    })
    client.on('close',()=>{
      heartbeat.delete(client)
      hall.disconnect(client,clock())
    })
  })
  let pingAt=0
  const timer=setInterval(()=>{
    const now=clock()
    if(now>=pingAt) {
      pingAt=now+3000
      checkHeartbeat(heartbeat,hall,now)
    }
    hall.tick(now)
  },100)
  server.once('close',()=>{clearInterval(timer);sockets.close()})
  return server
}
