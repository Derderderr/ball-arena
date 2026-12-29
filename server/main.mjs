import { readFileSync } from 'node:fs'
import { service } from './service.mjs'

const server=service(readFileSync(new URL('../dist/online.html',import.meta.url)))
server.listen(Number(process.env.PORT??48113),'127.0.0.1',()=>{
  console.log('Ball Arena • http://127.0.0.1:'+server.address().port+'/')
})
