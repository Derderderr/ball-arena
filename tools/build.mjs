import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { playerBuild } from './player.mjs'
import { shell, modules, read } from './check.mjs'

playerBuild(false)
const offline=Object.fromEntries(Object.entries(modules).filter(([key])=>!key.startsWith('arena/online/')))
const template = shell.replace('/*STYLE*/', () => read('ui/style.css')+'\n'+read('ui/match.css'))
  .replace('/*MAP*/', () => JSON.stringify({ imports: offline }))
if (/<(?:link|script|img|audio)\b[^>]*(?:src|href)\s*=|@import|url\(/i.test(template)) throw Error('External resource')
const sky = readFileSync('src/assets/courtyard.png').toString('base64')
const html = template.replace('/*COURTYARD*/','url(data:image/png;base64,'+sky+')')
mkdirSync('dist', {recursive:true})
const path='dist/developer.html'
writeFileSync(path, html)
console.log(path, Buffer.byteLength(html), 'bytes')
