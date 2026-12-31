import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

// Group names select a feature. A test file's short name selects just that file.
const groups=new Map([
  ['base',['build','catalog','offline','online-build']],
  ['online',['online','matching','reconnect','ledger','transport','match']],
  ['match',['match','schedule','bots']],
  ['ui',['match-ui','rendering','audio']],
  ['combat',['combat','flow','geometry','healer','hex','mana','melee','rules','skills','report']],
  ['sandbox',['arena','balance','inspect','workshop','mana']],
  ['replay',['replay','report']]
])
const files=new Set(readdirSync('tests').filter(f=>f.endsWith('.test.mjs')))
const selected=new Set()
for(const name of ['base',...process.argv.slice(2)]) {
  for(const part of groups.get(name)??[name]) {
    const file=part.endsWith('.test.mjs')?part:part+'.test.mjs'
    if(!files.has(file)) throw Error('Unknown test group or file: '+part)
    selected.add('tests/'+file)
  }
}

// Both builds reuse the same in-process module and content checks.
await import('./build.mjs')
const {playerBuild}=await import('./player.mjs')
playerBuild(true)
console.log('Tests:',[...selected].map(f=>f.slice(6,-9)).join(', '))
const result=spawnSync(process.execPath,[
  '--experimental-vm-modules','--experimental-strip-types','--test',...selected
],{stdio:'inherit'})
if(result.error) throw result.error
process.exitCode=result.status??1
