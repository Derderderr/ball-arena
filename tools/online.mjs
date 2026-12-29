import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { imports, modules, read, translate } from './check.mjs'

// Ship only the rendering entry point and its transitive imports.
const selected={}
function include(key) {
  if(selected[key]) return
  if(/^arena\/(bots|debug)\/|^arena\/match\/(schedule|room|battle)\./.test(key)) throw Error(key)
  selected[key]=modules[key]
  imports[key].forEach(include)
}
include('arena/online/client.ts')
const source=read('ui/index.html')
const sound=source.match(/<!-- sound:start -->([\s\S]*?)<!-- sound:end -->/)?.[1]
if(!sound) throw Error('Missing audio controls')
const html=source.slice(0,source.indexOf('<main id="lab"'))+read('online/lobby.html')+
  source.slice(source.indexOf('<section id="game">'),source.indexOf('<dialog id="balance"'))+
  source.slice(source.indexOf('<script type="importmap">'))
const template=translate(html.replaceAll('{{localMatch}}','{{onlineRoom}}').replace('{{lostProgress}}','{{roomExit}}')
  .replace('<section id="game">','<section id="game" hidden>')
  .replace('<div id="gameSound"></div>',sound)
  .replace('<div id="rankRows"></div>','$&'+read('online/chat.html'))
  .replace('arena/ui/main.ts','arena/online/client.ts')
  .replace('/*STYLE*/',()=>['ui/style','ui/match','online/room'].map(f=>read(f+'.css')).join('\n')))
  .replace('/*COURTYARD*/','url(data:image/png;base64,'+readFileSync('src/assets/courtyard.png').toString('base64')+')')
  .replace('/*MAP*/',()=>JSON.stringify({imports:selected}))
mkdirSync('dist',{recursive:true})
writeFileSync('dist/online.html',template)
