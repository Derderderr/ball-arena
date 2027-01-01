import { starters } from '../content/catalog.ts'
import { t } from '../i18n/text.ts'
import { draw } from '../rendering/arena.ts'
import { prepareBody } from '../rendering/sprites.ts'
import { step } from '../simulation/battle.ts'
import { cells, columns, matchWidth, resize } from '../simulation/hex.ts'
import { begin, type Scene } from '../simulation/model.ts'
import { clockRules, HZ } from '../simulation/rules.ts'
import { el, input } from './watch.ts'

// This clock belongs only to the local backdrop. Timeout precedes any Storm.
const demoClock=clockRules(Infinity,300,0,0)
// Avoid summons so that the 8v8 limit also holds mid-fight.
const cast=starters.filter(role=>role!=='summoner')
export function exhibition() {
  resize(matchWidth)
  const seed=crypto.getRandomValues(new Uint32Array(1))[0]
  const roster:Scene['roster']=[]
  for(const side of ['left','right'] as const) {
    for(let row=0;row<8;row++) {
      const col=3+Math.floor(Math.random()*4)
      const {x,y}=cells[row*columns+(side==='left'?col:columns-1-col)]
      roster.push({x,y,side,role:cast[Math.floor(Math.random()*cast.length)]})
    }
  }
  return begin({seed,roster},demoClock)
}

// Hold only the next opening state, never a second running simulation.
export function exhibitionLoop() {
  let current=exhibition(),next:typeof current|undefined
  function prepare(assist:boolean) {
    if(next) return
    next=exhibition()
    step(next)
    for(const u of next.units) prepareBody(u.role,u.side,'idle',assist)
  }
  function advance(ticks:number) {
    for(let i=0;i<ticks;i++) {
      step(current)
      if(current.result) {
        current=next??exhibition()
        next=undefined
        break
      }
    }
    return current
  }
  return {prepare,advance}
}

export function hall(online:boolean) {
  const game=el('game'),panel=el('hall'),settings=el('gameSettings') as HTMLDetailsElement
  const white=input('whiteHall'),light=input('hallLight'),field=el('hallField')
  // One desktop layout for both player builds. Scale the entire page together,
  // including menus, standings and chat, instead of floating panels over play.
  function fitPage() {
    if(!document.body) return
    const w=window.innerWidth,h=window.innerHeight
    if(!w || !h) return
    const scale=w<=1100 || h<=590 ? Math.min(w/1280,h/720) : 1
    const style=document.body.style
    style.zoom=String(scale)
    style.setProperty('--page-scale',String(scale))
    style.setProperty('--page-height',scale===1?'100dvh':Math.floor(h/scale)+'px')
  }
  fitPage()
  window.addEventListener('resize',fitPage)
  fullscreen(settings)
  // Equal pixel speeds produce a 45° pan. Each axis bounces on its own edge.
  if(typeof ResizeObserver!=='undefined') {
    const camera=new ResizeObserver(()=>{
      if(!field.clientWidth || !panel.clientWidth) return
      const speed=panel.clientWidth*.012
      field.style.setProperty('--travel-x',(field.clientWidth-panel.clientWidth)/speed+'s')
      field.style.setProperty('--travel-y',(field.clientHeight-panel.clientHeight)/speed+'s')
    })
    camera.observe(panel)
    camera.observe(field)
  }
  let ctx:CanvasRenderingContext2D|undefined
  const tabs=['shop','heroes','betting','roguelike','more'] as const
  const hosted=online || (location.protocol==='http:' && location.pathname==='/local')
  let previous=0,loop:ReturnType<typeof exhibitionLoop>|undefined
  input('lowMotion').checked=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
  let scheduled=false
  function frame(now:number) {
    if(panel.hidden || white.checked) {scheduled=false;return}
    requestAnimationFrame(frame)
    if(document.hidden || !el('library').hidden || !el('replayBar').hidden ||
        (loop && input('lowMotion').checked)) {previous=now;return}
    const assist=input('colorHelp').checked
    if(!loop) {
      loop=exhibitionLoop()
      previous=now
    } else {
      // Usually the intervening RAF at 60 Hz. Also works on 30 Hz devices.
      loop.prepare(assist)
      if(now-previous<1000/30-.5) return
    }
    const ticks=Math.min(6,Math.floor((now-previous+.5)*HZ/1000))
    previous=Math.max(now-1000/HZ,previous+ticks*1000/HZ)
    const battle=loop.advance(ticks)
    ctx??=(el('exhibition') as HTMLCanvasElement).getContext('2d')!
    draw(ctx,battle,[],true,false,false,false,assist,true,false)
  }
  function tab(key:typeof tabs[number]) {
    el('modeTitle').textContent=t(key)
    el('bettingActions').hidden=key!=='betting'
    el('unavailable').hidden=key==='betting'
    for(const id of tabs) el(id).setAttribute('aria-pressed',String(id===key))
  }
  for(const id of tabs) el(id).onclick=()=>tab(id)
  el('switchMode').hidden=!hosted
  el('switchMode').textContent=t(online?'playOffline':'switchOnline')
  el('switchMode').onclick=()=>location.assign(online?'/local':'/')
  el('beginLesson').hidden=online
  el('practice').hidden=!online
  el('practice').onclick=()=>location.assign('/local#practice')
  el('playLabel').textContent=t(online?'playOnline':'playLocal')
  if(online) {
    el('openReplays').textContent=t('onlineReplays')
    input('openReplays').disabled=true
  }
  const key='ball-arena.background.v1'
  let preference:{white?:boolean,brightness?:number}|undefined
  try { preference=JSON.parse(localStorage.getItem(key)??'null') } catch { /* Session defaults. */ }
  white.checked=preference?.white===true
  const value=preference?.brightness
  light.value=String(typeof value==='number' && Number.isInteger(value) && value>=0 && value<=100?value:35)
  function background(save=false) {
    const brightness=Number(light.value)
    panel.classList.toggle('white',white.checked)
    light.disabled=white.checked
    field.hidden=white.checked
    field.style.filter='brightness('+brightness+'%)'
    el('lightValue').textContent=brightness+'%'
    if(white.checked) loop=undefined
    else if(!panel.hidden && !scheduled) {scheduled=true;requestAnimationFrame(frame)}
    if(save) {
      try {localStorage.setItem(key,JSON.stringify({brightness,white:white.checked}))} catch { /* In memory only. */ }
    }
  }
  white.onchange=()=>background(true)
  light.oninput=()=>background(true)
  function show(queue=false) {
    game.classList.toggle('inQueue',queue)
    game.hidden=game.inert=false
    game.classList.toggle('inHall',true)
    settings.open=false
    el('leaveGame').hidden=true
    panel.hidden=false
    el('hallOptions').hidden=false
    tab('betting')
    background()
  }
  function hide() {
    settings.open=false
    game.classList.toggle('inQueue',false)
    game.classList.toggle('inHall',false)
    panel.hidden=true
    el('hallOptions').hidden=true
    loop=undefined
  }
  return {show,hide}
}

// Request the whole document so that matchmaking, chat and dialogs stay visible.
function fullscreen(settings:HTMLDetailsElement) {
  const root=document.documentElement
  const shortcut=el('expandHall'),toggle=el('fullscreen'),hint=el('fullscreenHint')
  const supported=document.fullscreenEnabled && typeof root?.requestFullscreen==='function' && typeof document.exitFullscreen==='function'
  if(!supported) {
    hint.hidden=!matchMedia('(pointer: coarse)').matches
    return
  }
  function sync() {
    shortcut.hidden=!!document.fullscreenElement
    toggle.textContent=t(document.fullscreenElement?'exitFullscreen':'enterFullscreen')
  }
  toggle.hidden=false
  shortcut.onclick=toggle.onclick=async()=>{
    hint.hidden=true
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await root.requestFullscreen({navigationUI:'hide'})
      settings.open=false
    } catch {
      settings.open=true
      hint.hidden=false
    }
    sync()
  }
  document.addEventListener('fullscreenchange',sync)
  sync()
}
