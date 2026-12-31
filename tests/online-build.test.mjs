import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('B1.2 • packed client excludes room, scheduler, bots and debug tools',()=>{
  const html=readFileSync('dist/online.html','utf8')
  const keys=Object.keys(JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]).imports)
  assert.ok(keys.includes('arena/online/client.ts'))
  assert.doesNotMatch(keys.join(','),/arena\/(bots|debug)\/|match\/(room|battle|schedule)\.ts/)
  assert.doesNotMatch(html,/\{\{\w+\}\}/)
  assert.doesNotMatch(readFileSync('dist/ball-arena.html','utf8'),/arena\/online\//)
})

test('B1.2 • file URLs offer launch instructions, only the local service enables joining',async()=>{
  const {openSample}=await import('./packed.mjs')
  const open=url=>openSample('dist/online.html',undefined,'online',7,undefined,new URL(url))
  const file=await open('file:///dist/online.html')
  assert.equal(file.get('startHelp').hidden,false)
  assert.equal(file.get('game').hidden,true)
  let target
  await openSample('dist/online.html',undefined,'online',7,undefined,
    {protocol:'http:',hostname:'127.0.0.1',replace:url=>{target=url}})
  assert.equal(target,'/local#intro')
})

test('B2.1 • no workshop in either player build, developer tools retained separately',()=>{
  for(const file of ['online','ball-arena']) {
    const html=readFileSync('dist/'+file+'.html','utf8')
    const ids=Array.from(html.matchAll(/ id="(\w+)"/g),m=>m[1])
    assert.equal(ids.length,new Set(ids).size)
    assert.doesNotMatch(html,/id="(lab|balance|toLab|debugWindow|configFile)"|arena\/(debug|ui)\/(editor|scenes|diagnostics|settings)\.ts/)
    for(const id of ['shop','heroes','betting','roguelike','more','exhibition']) assert.ok(ids.includes(id))
  }
  assert.match(readFileSync('dist/developer.html','utf8'),/id="toLab"/)
})

test('B2.1 • skip, profile choice, five tabs, saved identity, offline and practice routing',async()=>{
  const {openSample}=await import('./packed.mjs')
  const data=new Map()
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  let target
  const go=url=>{target=url}
  const page=(online,hash='')=>openSample('dist/'+(online?'online':'ball-arena')+'.html',
    undefined,online?'online':'player',7,storage,{protocol:'http:',hostname:'127.0.0.1',pathname:online?'/':'/local',hash,replace:go,assign:go})
  const first=await page(false,'#intro')
  assert.equal(first.get('lesson').hidden,false)
  first.get('leaveLesson').click()
  assert.equal(target,'/#profile')
  const {get,tick,draws}=await page(true,'#profile')
  assert.equal(get('access').hidden,false)
  const before=draws()
  tick(0)
  assert.ok(draws()>before)
  const paused=draws()
  get('lowMotion').checked=true
  tick(100)
  assert.equal(draws(),paused)
  get('lowMotion').checked=false
  tick(200)
  assert.ok(draws()>paused)
  get('chooseOffline').click()
  assert.equal(target,'/local')
  const offline=await page(false)
  assert.equal(offline.get('lesson').hidden,true)
  assert.equal(offline.get('access').hidden,true)
  const localDraws=offline.draws()
  offline.tick(100)
  assert.equal(offline.draws(),localDraws)
  get('editPlayer').click()
  get('profileName').value='  Kai  '
  get('profileChoices').children[2].click()
  get('profileForm').onsubmit({preventDefault(){}})
  get('createProfile').click()
  assert.equal(get('access').hidden,true)
  assert.equal(get('beginLesson').hidden,true)
  assert.equal(get('openReplays').disabled,true)
  const lobbyDraws=draws()
  tick(300)
  assert.equal(draws(),lobbyDraws)
  for(const tab of ['shop','heroes','roguelike','more']) {
    get(tab).click()
    assert.equal(get('unavailable').hidden,false)
    assert.equal(get('bettingActions').hidden,true)
  }
  get('betting').click()
  assert.equal(get('bettingActions').hidden,false)
  tick(400)
  assert.equal(draws(),lobbyDraws)
  const returning=await page(true)
  assert.equal(returning.get('access').hidden,true)
  const savedDraws=returning.draws()
  returning.tick(100)
  assert.equal(returning.draws(),savedDraws)
  get('practice').click()
  assert.equal(target,'/local#practice')
  const practice=await page(false,'#practice')
  assert.equal(practice.get('myName').textContent,'Kai')
  assert.equal(practice.get('roundLabel').textContent,'Round 1 / 8')
  assert.equal(practice.get('rankRows').children.length,8)
  practice.tick(2e6)
  assert.equal(practice.get('history').children[0].children.length,9)
  practice.get('backHome').click()
  assert.equal(target,'/')
})

test('B2.1 • finishing first tutorial leads to profile choice without starting a match',async()=>{
  const {openSample}=await import('./packed.mjs')
  let target
  const {get,tick}=await openSample('dist/ball-arena.html',undefined,'player',7,undefined,
    {protocol:'http:',pathname:'/local',hash:'#intro',replace:url=>{target=url}})
  get('lessonNext').click()
  get('pickLeft').click()
  get('quickAmounts').children[1].click()
  for(let i=0;i<3;i++) get('lessonNext').click()
  for(let i=1;i<=40;i++) tick(i*250)
  assert.equal(get('lessonNext').textContent,'Continue')
  get('lessonNext').click()
  assert.equal(target,'/#profile')
})
