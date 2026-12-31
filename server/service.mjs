import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { servePage } from './page.mjs'
import { Hall } from './hall.mjs'
export { Hall }

export function checkHeartbeat(heartbeat,hall,now) {
  for(const [client,last] of heartbeat) {
    if(now-last>=9000) {
      heartbeat.delete(client)
      hall.disconnect(client,now)
      client.terminate()
    } else if(client.readyState===client.OPEN) client.ping()
  }
}

export function service(html,clock=()=>performance.now(),ledger,local) {
  const server=createServer(servePage(html,local))
  const sockets=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    const host='127.0.0.1:'+server.address().port
    if(closing || req.url!=='/play' || req.headers.host!==host || req.headers.origin!=='http://'+host)
      return socket.destroy()
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  })
  const hall=new Hall({ledger})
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
  let pingAt=0,closing=false
  function finish() {
    if(!hall.draining || hall.rooms.size || closing) return
    closing=true
    for(const peer of heartbeat.keys()) peer.close(4008)
    sockets.close()
    server.close()
  }
  server.drain=()=>{
    hall.drain(clock())
    finish()
  }
  const timer=setInterval(()=>{
    const now=clock()
    if(now>=pingAt) {
      pingAt=now+3000
      checkHeartbeat(heartbeat,hall,now)
    }
    hall.tick(now)
    finish()
  },100)
  server.once('close',()=>{clearInterval(timer);if(!closing) sockets.close()})
  return server
}
