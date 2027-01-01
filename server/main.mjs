import { readFileSync } from 'node:fs'
import { service } from './service.mjs'
import { Ledger, database } from './ledger.mjs'
import { lanAddress } from './lan.mjs'

const lan=process.argv.includes('--lan')
const address=lan?lanAddress(process.env.ARENA_LAN_IP):'127.0.0.1'
// The loopback and LAN servers can run independently.
const ledger=new Ledger(lan?database+'.lan':database)
const server=service(readFileSync(new URL('../dist/online.html',import.meta.url)),undefined,ledger,
  readFileSync(new URL('../dist/ball-arena.html',import.meta.url)))
server.listen(Number(process.env.PORT??48113),address,()=>{
  ledger.start()
  console.log('Ball Arena • http://'+address+':'+server.address().port+'/')
})

// Use SIGTERM for a planned drain. Ctrl+C remains available for local development.
process.on('SIGTERM',()=>{
  console.log('Maintenance: waiting for active matches to finish.')
  server.drain()
})
server.once('close',()=>ledger.db?.close())
