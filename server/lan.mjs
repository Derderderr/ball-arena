import { networkInterfaces } from 'node:os'
import { isIPv4 } from 'node:net'

// Bind one physical interface only. Ignore VPNs and virtual bridges by default.
export function lanAddress(requested,interfaces=networkInterfaces()) {
  const choices=[]
  for(const [name,addresses] of Object.entries(interfaces)) {
    if(!requested && !/^(en|eth|wl|wi-fi|ethernet)/i.test(name)) continue
    for(const {internal,address} of addresses) {
      if(internal || !isIPv4(address)) continue
      if(/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) choices.push(address)
    }
  }
  if(requested && choices.includes(requested)) return requested
  if(!requested && choices.length===1) return choices[0]
  throw Error('Select one local private IPv4 address with ARENA_LAN_IP. Candidates: '+choices.join(', '))
}

export function acceptsPlay(req,{address,port}) {
  const host=address+(port===80?'':':'+port)
  return req.url==='/play' && req.headers.host===host && req.headers.origin==='http://'+host
}
