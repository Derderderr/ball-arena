import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { Table } from './table.mjs'

export function service(html,clock=()=>performance.now()) {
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
  let table=new Table()
  sockets.on('connection',client=>{
    let joined
    client.on('error',()=>client.terminate())
    client.on('message',(bytes,binary)=>{
      if(binary) return client.close(1003)
      let msg
      try {msg=JSON.parse(bytes.toString())} catch {return client.close(1007)}
      if(joined) return joined.receive(client,msg,clock())
      if(msg?.type!=='join' || !table.join(client,msg)) return client.close(4001)
      joined=table
    })
    client.on('close',()=>{
      joined?.leave(client)
      if(joined===table && !table.clients.size) table=new Table()
    })
  })
  const timer=setInterval(()=>{
    if(!table.clients.size) return
    table.tick(clock())
    if(table.finished) table=new Table()
  },100)
  server.once('close',()=>{clearInterval(timer);sockets.close()})
  return server
}
