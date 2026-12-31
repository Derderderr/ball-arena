// Executes exactly the embedded ESM graph with a small DOM substitute.
// No browser, layout engine or real canvas is involved in this test.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext,SourceTextModule } from 'node:vm'

export async function openSample(path,AudioContext,mode="sandbox",seed,localStorage,location,WebSocket,landscape=false) {
  const html=readFileSync(path,'utf8')
  const {imports}=JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1])
  const entry=html.match(/<script type="module">(.+?)<\/script>/)[1]
  const downloads=[]
  const controls=new Map()
  const element=()=>({
    addEventListener(type,fn){this["on"+type]=fn},
    style:{},after(){},clientWidth:0,clientHeight:0,children:[],classList:{toggle(){}},checked:true,validity:{valid:true},
    click(){this.onclick?.()},showModal(){this.open=true},close(){this.open=false},reportValidity(){},
    getContext:()=>g,
    getBoundingClientRect:()=>({left:0,top:0,width:1920,height:870}),setPointerCapture(){},
    set id(value){controls.set(value,this)},
    querySelector(){return element()},append(...kids){this.children.push(...kids)},
    add(x){this.children.push(x)},replaceChildren(...kids){this.children=kids},setAttribute(){}
  })
  for(const [,id] of html.matchAll(/ id="(\w+)"/g)) controls.set(id,element())
  for(const [,id,w,h] of html.matchAll(/<canvas id="(\w+)" width="(\d+)" height="(\d+)"/g)) {
    Object.assign(controls.get(id),{width:Number(w),height:Number(h)})
  }
  for(const [,tag,id] of html.matchAll(/<([^>]*? id="(\w+)"[^>]*)>/g)) controls.get(id).hidden=/\bhidden(?:\s|$)/.test(tag)
  const get=id=>{assert.ok(controls.has(id),id);return controls.get(id)}
  const canvas={...element(),width:1920,height:870,getContext:()=>g,
    getBoundingClientRect:()=>({left:-60,top:-90,width:1920,height:870}),setPointerCapture(){}}
  const g={canvas}
  for(const key of ['clearRect','setTransform','beginPath','arc','stroke','fill','fillRect','strokeRect','moveTo','lineTo',
    'closePath','restore','save','translate','scale','setLineDash','strokeText','fillText']) {
    g[key]=(...args)=>{for(const n of args) if(typeof n==='number') assert.ok(Number.isFinite(n),key)}
  }
  const frames=new Set()
  let now=0,draws=0
  class OffscreenCanvas {
    getContext(){return {fillRect(){}}}
  }
  g.drawImage=(asset,x,y)=>{
    assert.ok(asset instanceof OffscreenCanvas)
    assert.equal(x,-21)
    assert.equal(y,-25)
    draws++
  }
  let interval
  const env=createContext({WebSocket,
    matchMedia:query=>({matches:landscape && query.includes('landscape'),addEventListener(){}}),
    window:{innerWidth:1280,innerHeight:720,addEventListener(){},
    setInterval:fn=>{interval=fn},clearInterval:()=>{interval=undefined}},AudioContext,localStorage,location:location??{protocol:"file:"},history:{replaceState(){}},Blob,URL:{createObjectURL(blob){downloads.push(blob);return "blob:test"},revokeObjectURL(){}},setTimeout:fn=>fn(),structuredClone,crypto,OffscreenCanvas,performance:{now:()=>now},requestAnimationFrame:fn=>frames.add(fn),
    ...(seed===undefined?{}:{crypto:{getRandomValues:values=>values.fill(seed)}}),
    Option:class {constructor(text,value){this.text=text;this.value=value}},
    document:{createTextNode:text=>({textContent:text}),querySelector:()=>canvas,getElementById:get,createElement:element}})
  const cache=new Map()
  const main=new SourceTextModule(entry,{context:env})
  await main.link(name=>{
    assert.ok(imports[name]?.startsWith('data:text/javascript;base64,'),name)
    if(!cache.has(name)) {
      const code=Buffer.from(imports[name].split(',')[1],'base64').toString()
      cache.set(name,new SourceTextModule(code,{context:env,identifier:name}))
    }
    return cache.get(name)
  })
  await main.evaluate()
  if(mode==="sandbox") get("toLab").click()
  if(mode==='match' && controls.has('hall') && !get('lesson').hidden) get('leaveLesson').click()
  if(mode!=='online') assert.ok(draws>=4)
  return {get,canvas,downloads,draws:()=>draws,poll:time=>{now=time;interval?.()},tick:time=>{now=time;const queue=[...frames];frames.clear();queue.forEach(fn=>fn(time))}}
}
