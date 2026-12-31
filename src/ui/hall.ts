import { starters } from '../content/catalog.ts'
import { t } from '../i18n/text.ts'
import { draw } from '../rendering/arena.ts'
import { step } from '../simulation/battle.ts'
import { cells, columns, matchWidth, resize } from '../simulation/hex.ts'
import { begin, type Scene } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'
import { player, savePlayer } from './profile.ts'
import { el, input } from './watch.ts'

// Avoid summons so that the six-unit limit also holds mid-fight.
const cast=starters.filter(role=>role!=='summoner')
export function exhibition() {
  resize(matchWidth)
  const seed=crypto.getRandomValues(new Uint32Array(1))[0]
  const roster:Scene['roster']=[]
  const row=Math.random()<.5?2:6
  for(const side of ['left','right'] as const) {
    const count=1+Math.floor(Math.random()*3)
    for(let i=0;i<count;i++) {
      const col=3+Math.floor(Math.random()*4)
      const {x,y}=cells[(row+[0,1,-1][i])*columns+(side==='left'?col:columns-1-col)]
      roster.push({x,y,side,role:cast[Math.floor(Math.random()*cast.length)]})
    }
  }
  return begin({seed,roster})
}

export function hall(online:boolean) {
  const game=el('game'),panel=el('hall'),settings=el('gameSettings') as HTMLDetailsElement
  const entrance=el('access')
  let ctx:CanvasRenderingContext2D|undefined
  const tabs=['shop','heroes','betting','roguelike','more'] as const
  const hosted=online || (location.protocol==='http:' && location.pathname==='/local')
  let previous=0,battle:ReturnType<typeof exhibition>|undefined
  input('lowMotion').checked=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
  let scheduled=false
  function frame(now:number) {
    if(panel.hidden || entrance.hidden) {scheduled=false;return}
    requestAnimationFrame(frame)
    if(document.hidden || !el('library').hidden || !el('replayBar').hidden) {previous=now;return}
    if(battle && (input('lowMotion').checked || now-previous<1000/24)) return
    if(!battle || battle.result) {
      battle=exhibition()
      previous=now
    }
    const ticks=Math.min(6,Math.floor((now-previous)*HZ/1000))
    previous=Math.max(now-1000/HZ,previous+ticks*1000/HZ)
    for(let i=0;i<ticks && !battle.result;i++) step(battle)
    ctx??=(el('exhibition') as HTMLCanvasElement).getContext('2d')!
    draw(ctx,battle,[],true,false,false,false,input('colorHelp').checked,true,false)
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
  el('chooseOffline').onclick=()=>location.assign('/local')
  el('createProfile').onclick=()=>{
    player.introduced=player.online=true
    savePlayer()
    show()
  }
  function show(access=false,queue=false) {
    game.classList.toggle('inQueue',queue)
    game.hidden=game.inert=false
    game.classList.toggle('inHall',true)
    settings.open=false
    el('leaveGame').hidden=true
    panel.hidden=false
    entrance.hidden=!access
    el('modes').hidden=access
    tab('betting')
    if(access) {
      el('bettingActions').hidden=true
      el('modeTitle').textContent=t('chooseMode')
      if(!scheduled) {scheduled=true;requestAnimationFrame(frame)}
    } else battle=undefined
  }
  function hide() {
    settings.open=false
    game.classList.toggle('inQueue',false)
    game.classList.toggle('inHall',false)
    panel.hidden=true
    battle=undefined
  }
  return {show,hide}
}
