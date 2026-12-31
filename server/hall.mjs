import { randomUUID } from 'node:crypto'
import { Table, validProfile } from './table.mjs'
import { capacity } from './capacity.mjs'

const identifier=value=>typeof value==='string' && /^[a-f0-9-]{36}$/.test(value)
const matchMs=15000,waitMs=60000

// Active rooms consume capacity. Result pages and capacity waiters do not.
export class Hall {
  constructor({ledger,limits=capacity(),create=()=>new Table(undefined,undefined,ledger)}={}) {
    this.ledger=ledger
    this.create=create
    this.limits=limits
    this.rooms=new Map()
    this.history=new Map()
    this.queue=new Set()
    this.guests=new Map()
    this.routes=new WeakMap()
    this.offers=new WeakMap()
    this.waiting=0
  }
  guard(action,client) {
    if(!this.blocked) {
      try {return action()} catch(error) {
        if(!this.ledger?.broken) throw error
        this.blocked=true
        console.error('Ledger unavailable. Repair storage and restart.')
        for(const room of [...this.rooms.values(),...this.history.values()]) {
          room.cancel?.()
          for(const peer of room.clients.keys()) peer.close(4005)
        }
        for(const group of this.queue) for(const peer of group.members.keys()) peer.close(4005)
        this.rooms.clear()
        this.history.clear()
        this.guests.clear()
        this.queue.clear()
        this.waiting=0
      }
    }
    client?.close(4005)
  }
  release(guest,source) {
    if(this.guests.get(guest)===source) this.guests.delete(guest)
  }
  // First fit in insertion order. A group is assigned as a whole or not at all.
  place(members,now,ticket) {
    let room
    for(const candidate of this.rooms.values()) {
      if(!candidate.start && now<candidate.matchUntil && candidate.seats.length+members.size<=8) {
        room=candidate
        break
      }
    }
    if(!room) {
      if(this.rooms.size>=this.limits.rooms) return false
      room=this.create()
      room.matchUntil=now+matchMs
      room.remaining=matchMs/1000
      this.rooms.set(room.id,room)
    }
    room.matchTime(now)
    for(const [peer,profile] of members) {
      this.guests.set(profile.guest,room)
      this.routes.set(peer,room)
      if(!room.join(peer,profile)) throw Error('Invalid seat allocation')
      if(ticket) room.clients.get(peer).arrival=ticket
    }
    if(room.seats.length===8) room.lock(now)
    return true
  }
  enqueue(members,now) {
    if(this.draining) return members.forEach((_,peer)=>peer.close(4008))
    if(this.place(members,now)) return
    if(this.waiting+members.size>this.limits.waiting)
      return members.forEach((_,peer)=>peer.close(4006))
    const group={id:randomUUID(),members,since:now}
    this.queue.add(group)
    this.waiting+=members.size
    for(const [peer,profile] of members) {
      this.routes.set(peer,group)
      this.guests.set(profile.guest,group)
    }
    this.notify(group,now)
  }
  notify(group,now) {
    const elapsed=Math.floor((now-group.since)/1000)
    if(elapsed===group.elapsed) return
    group.elapsed=elapsed
    const raw=JSON.stringify({type:'waiting',game:group.id,elapsed})
    for(const peer of group.members.keys()) peer.send(raw)
  }
  remove(group,peer,code) {
    const profile=group.members.get(peer)
    if(!profile) return
    group.members.delete(peer)
    this.waiting--
    this.release(profile.guest,group)
    this.routes.delete(peer)
    if(!group.members.size) this.queue.delete(group)
    if(code) peer.close(code)
  }
  fill(now) {
    for(const group of this.queue) {
      if(this.draining || now-group.since>=waitMs) {
        for(const peer of group.members.keys()) this.remove(group,peer,this.draining?4008:4007)
      } else if(this.place(group.members,now,group.id)) {
        this.queue.delete(group)
        this.waiting-=group.members.size
      } else this.notify(group,now)
    }
  }
  retire(room,now) {
    if(!room.finished || !this.rooms.delete(room.id)) return
    if(room.expires) {
      room.freeze(now)
      this.history.set(room.id,room)
      if(this.draining) this.closeWindow(room,now)
    } else {
      for(const p of room.seats) this.release(p.guest,room)
      for(const peer of room.clients.keys()) peer.close(1000)
    }
  }
  closeWindow(room,now) {
    if(room.closed) return
    room.closed=true
    room.rematchUntil=now
    const members=new Map()
    for(const p of room.seats) {
      this.release(p.guest,room)
      const peer=p.client
      if(!peer) continue
      if(p.ready && !this.draining) {
        const {name,role,guest,owner}=p
        members.set(peer,{name,role,guest,owner,delta:room.streams.has(peer)?1:0,
          chatDelta:room.chatStreams.has(peer)?1:0})
        room.send(peer,{type:'transfer',game:room.id})
        p.token=null
      } else {
        room.status(now,peer)
        peer.close(1000)
      }
      p.client=null
      this.routes.delete(peer)
    }
    room.clients.clear()
    this.fill(now)
    if(members.size) this.enqueue(members,now)
  }
  tick(now) {
    this.guard(()=>{
      this.ledger?.cleanDue()
      for(const room of this.rooms.values()) {
        room.matchTime(now)
        room.tick(now)
        this.retire(room,now)
      }
      this.fill(now)
      for(const room of this.history.values()) {
        if(now>=room.rematchUntil) this.closeWindow(room,now)
        else if(Math.ceil((room.rematchUntil-now)/1000)!==room.remaining) room.status(now)
        if(now>=room.expires) this.history.delete(room.id)
      }
    })
  }
  detach(room,client,now,explicit) {
    const p=room.clients.get(client)
    if(!p) return
    this.routes.delete(client)
    if(!room.finished) {
      room.matchTime(now)
      room.leave(client,now,explicit)
      this.retire(room,now)
    }
    if(room.results && room.clients.delete(client)) {
      p.client=null
      p.ready=false
      if(explicit) {
        p.token=null
        client.close(4003)
      }
      room.status(now)
    }
    if(explicit || !room.start) this.release(p.guest,room)
    if(!room.start && !room.clients.size) this.rooms.delete(room.id)
    this.fill(now)
  }
  disconnect(client,now) {
    this.guard(()=>{
      const target=this.routes.get(client)
      if(!target) return
      if(target.members) {
        this.remove(target,client)
        this.fill(now)
      } else this.detach(target,client,now,false)
    })
  }
  receive(client,msg,now) {
    this.guard(()=>this.route(client,msg,now),client)
  }
  route(client,msg,now) {
    const target=this.routes.get(client)
    if(target) {
      if(!msg) return
      // A waiting client may cancel as the server promotes it, before receiving its grant.
      if(msg.game!==target.id) {
        if(msg.type==='leave' && msg.game && target.clients?.get(client)?.arrival===msg.game)
          this.detach(target,client,now,true)
        return
      }
      if(target.members) {
        if(msg.type==='leave') {
          this.remove(target,client,4003)
          this.fill(now)
        }
        return
      }
      if(!target.clients.has(client)) return
      if(target.results && now>=target.rematchUntil) return this.closeWindow(target,now)
      if(msg.type==='leave') return this.detach(target,client,now,true)
      target.receive(client,msg,now)
      return
    }
    if(msg?.type==='join') {
      if(this.draining) return client.close(4008)
      if(!identifier(msg.guest) || !identifier(msg.owner) || !validProfile(msg)) return client.close(4004)
      this.fill(now)
      if(this.guests.has(msg.guest)) return client.close(4001)
      this.offers.delete(client)
      return this.enqueue(new Map([[client,msg]]),now)
    }
    if(msg?.type==='takeover') {
      const offer=this.offers.get(client)
      this.offers.delete(client)
      if(!offer || msg.game!==offer.game) return client.close(4004)
      msg={...offer,confirm:true}
    } else if(msg?.type==='resume') msg={...msg,confirm:false}
    else return client.close(4004)
    if(!identifier(msg.owner) || !identifier(msg.guest) || !identifier(msg.token)) return client.close(4004)
    const room=this.rooms.get(msg.game)??this.history.get(msg.game)
    if(!room || now>=room.expires) return client.close(4004)
    if(room.results && now>=room.rematchUntil) this.closeWindow(room,now)
    if(room.closed) {
      const p=room.seats.find(p=>p.token===msg.token && p.guest===msg.guest)
      if(!p) return client.close(4004)
      room.lobby(client,p)
      room.chatView(client,p)
      room.state(client,p,++room.sequence)
      room.status(now,client)
      return client.close(1000)
    }
    room.matchTime(now)
    room.advance(now)
    this.retire(room,now)
    const status=room.resume(client,msg,now,msg.confirm)
    if(status==='joined') this.routes.set(client,room)
    else if(status==='offer') this.offers.set(client,msg)
    else client.close(status==='moved'?4002:4004)
  }
  drain(now) {
    this.draining=true
    this.fill(now)
    for(const room of this.rooms.values()) {
      if(room.start) continue
      for(const peer of room.clients.keys()) peer.close(4008)
      for(const p of room.seats) this.release(p.guest,room)
      room.clients.clear()
      this.rooms.delete(room.id)
    }
    for(const room of this.history.values()) this.closeWindow(room,now)
  }
}
