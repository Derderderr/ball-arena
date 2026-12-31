import { readFileSync } from 'node:fs'
import { service } from './service.mjs'

import { Ledger, database } from './ledger.mjs'

const ledger=new Ledger(database)
const server=service(readFileSync(new URL('../dist/online.html',import.meta.url)),undefined,ledger,
  readFileSync(new URL('../dist/ball-arena.html',import.meta.url)))
server.listen(Number(process.env.PORT??48113),'127.0.0.1',()=>{
  ledger.start()
  console.log('Ball Arena • http://127.0.0.1:'+server.address().port+'/')
})

// Use SIGTERM for a planned drain. Ctrl+C remains available for local development.
process.on('SIGTERM',()=>{
  console.log('Maintenance: waiting for active matches to finish.')
  server.drain()
})
server.once('close',()=>ledger.db?.close())
