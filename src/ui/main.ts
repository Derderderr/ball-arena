import { saveSandbox } from './replays.ts'
import { matchScreen } from './match.ts'
import { pickCell } from '../rendering/hex.ts'
import { Participation } from './hex.ts'
import { unlock, silence, hear, playSound } from './sound.ts'
import { t } from '../i18n/text.ts'
import { deploymentCapacity } from '../simulation/hex.ts'
import { version } from '../content/config.ts'
import { settings } from './settings.ts'
import { editor } from './editor.ts'
import { scenes } from '../debug/scenes.ts'
import { Playback } from '../debug/playback.ts'
import { begin, totals, type BattleEvent } from '../simulation/model.ts'
import { track } from '../simulation/report.ts'
import { diagnostics } from './diagnostics.ts'
import { HZ, LIMIT, OVERTIME } from '../simulation/rules.ts'
import { draw } from '../rendering/arena.ts'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const canvas=document.querySelector('canvas')!
const ctx=canvas.getContext('2d')!
const play=el<HTMLButtonElement>('play'), next=el<HTMLButtonElement>('step')
const speed=el<HTMLSelectElement>('speed')
const labGrid=el<HTMLInputElement>('labGrid')
const soft=el<HTMLInputElement>('softEffects'), numbers=el<HTMLInputElement>('numbers')
const assist=el<HTMLInputElement>('assist'), reduced=el<HTMLInputElement>('reduced')
reduced.checked=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
const bars=el<HTMLInputElement>('bars'), lines=el<HTMLInputElement>('lines'), collision=el<HTMLInputElement>('collision')
for(const n of [.25,.5,1,2,4]) speed.add(new Option(t('multiplier',{speed:n}),String(n)))
speed.value='1'
el('version').textContent=t('sandbox',{version:version.contentVersion})

let stats=new Participation()
let scene=scenes.hexRoster
let b=track(begin(scene)), clock=new Playback()
let recent:BattleEvent[]=[]
let hover=-1, tail=0
let running=false, last=0, frames=0, measured=0
const debug=diagnostics(()=>b,render)
function collect() {
  hear(b)
  stats.observe(b)
  recent=recent.filter(e=>b.step-e.step<24).concat(b.events)
  if(b.result) running=false
}
function render() {
  // Let the last hit fade without advancing combat or mutating replay events.
  const events=tail?recent.filter(e=>b.step+tail-e.step<24).map(e=>({...e,step:e.step-tail})):recent
  const overlay=debug.overlay()
  draw(ctx,b,events,bars.checked,collision.checked,lines.checked,reduced.checked,assist.checked,soft.checked,numbers.checked,hover,overlay?.id?[overlay.id]:[],labGrid.checked,overlay)
  debug.show(b,running)
  el('court').classList.toggle('storm', b.step>OVERTIME || (b.step===OVERTIME && !b.result))
  document.querySelector('main')!.classList.toggle('assist',assist.checked)
  for(const side of ['left','right'] as const) {
    const {hp,max,fraction,shield,count,summons}=totals(b,side)
    const root=el(side)
    root.querySelector('i')!.style.transform='scaleX('+fraction+')'
    root.querySelector('b')!.textContent=t('health',{hp:Math.ceil(hp),max})
    root.querySelector('small')!.textContent=t('alive',{n:count+summons})+(shield?' · '+t('shields',{n:Math.ceil(shield)}):'')
  }
  el('time').textContent=t('time',{seconds:(b.step/HZ).toFixed(2)})
  el('status').textContent=t(b.result?'ended':!running&&!b.step?'ready':b.step>=LIMIT-5*HZ?'near':b.step>=OVERTIME?'overtime':running?'live':b.step?'paused':'ready')
  el('saveLabReplay').hidden=el('result').hidden=!b.result
  el('result').textContent=b.result?t(b.result):''
  play.textContent=t(running?'pause':b.result?'replay':b.step?'resume':'start')
  next.disabled=running || !!b.result
  const locked=running || b.step>0
  el<HTMLFieldSetElement>('setup').disabled=locked
  el('editNote').textContent=locked?t('editNote'):t('limit',{max:deploymentCapacity()})
  stats.show(b)
  canvas.style.cursor=locked?'pointer':'grab'
}
canvas.onclick=e=>{
  if(!running && !b.step) return
  const id=pickCell(canvas.getBoundingClientRect(),e.clientX,e.clientY)?.id
  const u=b.units.find(u=>u.hp && b.hex.cell[u.id]===id)
  if(u) debug.choose(u.id)
}
canvas.onpointermove=e=>{
  if(running||b.step) return
  const id=pickCell(canvas.getBoundingClientRect(),e.clientX,e.clientY)?.id??-1
  if(id!==hover) {hover=id;render()}
}
canvas.onpointerleave=()=>{if(hover!==-1){hover=-1;render()}}
function reset() {
  hover=-1
  el('labSaved').textContent=''
  el<HTMLButtonElement>('saveLabReplay').disabled=false
  tail=0
  silence()
  running=false
  b=track(begin(scene))
  debug.reset()
  stats=new Participation()
  recent=[]
  clock=new Playback()
  render()
}
play.onclick=()=>{
  if(b.result) reset()
  running=!running
  if(running) { unlock(); playSound(b.step?'tap':'start') }
  else { silence(); playSound('tap') }
  last=performance.now()
  render()
}
el('reset').onclick=reset
next.onclick=()=>{unlock();debug.advance(b);collect();playSound();render()}
for(const toggle of [bars,lines,collision,reduced,assist,soft,numbers,labGrid]) toggle.onchange=()=>{playSound('tap');render()}
function loop(now:number) {
  if(el('lab').hidden) {
    updateMatch(now)
    requestAnimationFrame(loop)
    return
  }
  if(running) {
    clock.advance(b,Math.max(0,now-last),Number(speed.value),collect,debug.advance)
    playSound()
    render()
  } else if(b.result && tail<24) {
    tail=Math.min(24,tail+Math.max(0,now-last)*HZ/1000)
    render()
  }
  frames++
  if(now-measured>=600) {
    el('fps').textContent=t('fps',{count:Math.round(frames*1000/(now-measured))})
    measured=now
    frames=0
  }
  last=now
  requestAnimationFrame(loop)
}
const openSettings=settings(()=>{
  if(running) {running=false;silence();render()}
},width=>refit(width))
el('saveLabReplay').onclick=()=>{
  if(!b.result) return
  saveSandbox(scene,b,openSettings.snapshot())
  el<HTMLButtonElement>('saveLabReplay').disabled=true
}
const refit=editor(canvas,s=>{scene=s;reset()},role=>openSettings(role))
const updateMatch=matchScreen({scene:scenes.hexRoster,enter(){
  openSettings.restore()
  running=false
  render()
}})
requestAnimationFrame(loop)
