import { decoder } from './delta.ts'
import type { Key } from '../i18n/text.ts'

const identity='ball-arena.guest.v1',key='ball-arena.seat.v1'
type Seat={game:string,token:string}
type Hooks<T>={
  receive:(packet:T)=>void
  pause:(elapsed:number)=>void
  stop:(reason:Key)=>void
}

// Plain HTTP on a private LAN may only expose getRandomValues.
function pageId() {
  if(crypto.randomUUID) return crypto.randomUUID()
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('')
}

function saved():Seat|undefined {
  const s=JSON.parse(localStorage.getItem(key)??'null')
  if(typeof s?.game==='string' && typeof s.token==='string') return s
}

// Each page keeps its own credentials while retrying. Never adopt a replacement
// token from another tab unless the user explicitly returns to the lobby.
export function connection<T>(hooks:Hooks<T>) {
  let ws:WebSocket|undefined,seat:Seat|undefined
  let ticket:string|undefined
  let guest='',owner='',retry=false,pausedAt:number|undefined
  let retryAt=Infinity,timeout=Infinity,timer:number|undefined
  let joining:object|undefined,stream=false

  function send(data:object) {
    if(ws?.readyState===WebSocket.OPEN) ws.send(JSON.stringify({...data,game:seat?.game??ticket}))
  }
  function forget() {
    try {
      if(seat && saved()?.token===seat.token) localStorage.removeItem(key)
    } catch { /* Site storage was disabled after joining. */ }
  }
  function stop() {
    window.clearInterval(timer)
    const old=ws
    ws=undefined
    old?.close()
  }
  function pause(now:number) {
    pausedAt??=now
    hooks.pause(now-pausedAt)
  }
  function lost(now:number) {
    const old=ws
    ws=undefined
    old?.close()
    timeout=Infinity
    stream=false
    if(!seat) {
      stop()
      return hooks.stop('roomUnavailable')
    }
    pause(now)
    retryAt=now+800
  }
  function open() {
    const old=ws
    const socket=ws=new WebSocket('ws://'+location.host+'/play')
    old?.close()
    retryAt=Infinity
    timeout=performance.now()+5000
    socket.onopen=()=>{
      if(ws!==socket) return
      send(seat?{type:'resume',guest,owner,token:seat.token,retry,delta:1,chatDelta:1}:{type:'join',guest,owner,...joining,delta:1,chatDelta:1})
    }
    const fresh=()=>decoder(()=>send({type:'snapshot'}))
    let decode=fresh()
    socket.onmessage=e=>{
      if(ws!==socket) return
      let data=JSON.parse(e.data)
      if(seat && data.game!==seat.game) return
      if(data.type==='transfer') {
        forget()
        seat=undefined
        retry=stream=false
        decode=fresh()
      }
      if(data.type==='waiting') {
        ticket=data.game
        timeout=Infinity
      }
      if(data.type==='state' || data.type==='delta') {
        data=decode(data)
        if(!data) return
      }
      if(data.type==='grant') {
        ticket=undefined
        seat={game:data.game,token:data.token}
        retry=true
        try {localStorage.setItem(key,JSON.stringify(seat))} catch { /* Retry in this page. */ }
        return
      }
      if(data.type==='state' || data.type==='lobby' || data.type==='offer') {
        pausedAt=undefined
        // The final board receives rematch updates, not the live 10 Hz frame stream.
        stream=data.type==='state' && data.view.phase!=='final'
        timeout=stream?performance.now()+2000:Infinity
      }
      hooks.receive(data)
    }
    socket.onclose=e=>{
      if(ws!==socket) return
      const reasons:Record<number,Key>={4001:'roomBusy',4002:'roomMoved',4003:'roomLeft',4004:'roomLost',4005:'ledgerFailed',
        4006:'roomQueueFull',4007:'roomTimedOut',4008:'roomMaintenance'}
      const reason=reasons[e.code]
      if(!reason) return lost(performance.now())
      stop()
      if(e.code>=4003 && e.code<=4008) forget()
      hooks.stop(reason)
    }
  }
  function begin(profile?:object) {
    pausedAt=undefined
    ticket=undefined
    stream=false
    try {
      seat=saved()
      if(!seat && !profile) return
      guest=localStorage.getItem(identity) || pageId()
      localStorage.setItem(identity,guest)
      owner=pageId()
    } catch {
      if(profile) hooks.stop('roomStorage')
      return
    }
    joining=profile
    retry=false
    open()
    timer=window.setInterval(()=>{
      const now=performance.now()
      if(stream && now>=timeout-1000) pause(timeout-2000)
      if(now>=timeout) lost(now)
      if(pausedAt!==undefined) pause(now)
      if(now>=retryAt) open()
    },100)
    return true
  }
  window.addEventListener('pagehide',stop)
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})
  return {begin,send,stop,forget,open}
}
