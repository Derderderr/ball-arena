import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { modules, imports, read, translate } from './check.mjs'

// Both player builds start from the shared spectator UI, without the workshop.
export function playerBuild(online) {
  const selected={}
  function include(key) {
    if(selected[key]) return
    if(/\/(ui\/(main|editor|settings|diagnostics|hex)|debug\/(editor|scenes|playback|hex-scenes))\.ts$/.test(key)) throw Error(key)
    if(online && /^arena\/(bots\/|debug\/|match\/(schedule|room|battle)\.)/.test(key)) throw Error(key)
    if(!online && key.startsWith('arena/online/')) throw Error(key)
    selected[key]=modules[key]
    imports[key].forEach(include)
  }
  const entry=online?'arena/online/client.ts':'arena/ui/local.ts'
  include(entry)
  const source=read('ui/index.html')
  const sound=source.match(/<!-- sound:start -->([\s\S]+?)<!-- sound:end -->/)[1]
  const edit=source.match(/<button id="editPlayer".*?<\/button>/)[0]
  const hall=read('ui/hall.html').replace('<!-- profile -->',edit)
  const styles=['ui/style','ui/match','ui/hall',...(online?['online/room']:[])]
  let html=source.slice(0,source.indexOf('<main id="lab"'))+(online?read('online/lobby.html'):'')+
    source.slice(source.indexOf('<section id="game">'),source.indexOf('<dialog id="balance"'))+
    source.slice(source.indexOf('<script type="importmap">'))
  html=html
    .replace(/<div id="welcome">[\s\S]*?<div id="observatory"/,'<div id="welcome"></div><div id="observatory"')
    .replace(/<button id="openReplays"[\s\S]*?<button id="leaveLesson"/,'<button id="leaveLesson"')
    .replace('<section id="game">','<section id="game" hidden>'+hall)
    .replace('<div id="gameSound"></div>','<div id="gameSound">'+sound+'</div>')
    .replace('arena/ui/main.ts',entry)
    .replace('/*STYLE*/',()=>styles.map(f=>read(f+'.css')).join('\n'))
  if(online) html=html.replaceAll('{{localMatch}}','{{onlineRoom}}').replace('{{lostProgress}}','{{roomExit}}')
    .replace('<div id="rankRows"></div>','$&'+read('online/chat.html'))
    .replace('<button id="again" class="primary">{{again}} →</button>',
      '<span id="windowTime" role="status"></span><button id="ready" class="primary" hidden>{{roomContinue}}</button>')
    .replace('<div id="finalRanks"></div>','$&<div id="postChat"></div>')
  if(/<(?:link|script|img|audio)\b[^>]*(?:src|href)\s*=|@import|url\(/i.test(html)) throw Error('External resource')
  const output=translate(html)
    .replace('/*COURTYARD*/','url(data:image/png;base64,'+readFileSync('src/assets/courtyard.png').toString('base64')+')')
    .replace('/*MAP*/',()=>JSON.stringify({imports:selected}))
  mkdirSync('dist',{recursive:true})
  const path=online?'dist/online.html':'dist/ball-arena.html'
  writeFileSync(path,output)
  console.log(path,Buffer.byteLength(output),'bytes')
}
