import { unlock, silence, hear, playSound } from './sound.ts'
import { t } from '../i18n/text.ts'
import { teamLimit, version } from '../content/config.ts'
import { settings } from './settings.ts'
import { editor } from './editor.ts'
import { review } from '../debug/scenes.ts'
import { Playback } from '../debug/playback.ts'
import { begin, totals, type BattleEvent } from '../simulation/model.ts'
import { step } from '../simulation/battle.ts'
import { HZ, LIMIT, OVERTIME } from '../simulation/rules.ts'
import { draw } from '../rendering/arena.ts'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const canvas=document.querySelector('canvas')!
const ctx=canvas.getContext('2d')!
const play=el<HTMLButtonElement>('play'), next=el<HTMLButtonElement>('step')
const speed=el<HTMLSelectElement>('speed')
const soft=el<HTMLInputElement>('softEffects'), numbers=el<HTMLInputElement>('numbers')
const assist=el<HTMLInputElement>('assist'), reduced=el<HTMLInputElement>('reduced')
reduced.checked=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
const bars=el<HTMLInputElement>('bars'), lines=el<HTMLInputElement>('lines'), collision=el<HTMLInputElement>('collision')
for(const n of [.25,.5,1,2,4]) speed.add(new Option(t('multiplier',{speed:n}),String(n)))
speed.value='1'
el('version').textContent=t('sandbox',{version:version.contentVersion})

let scene=review(6)
let b=begin(scene), clock=new Playback()
let recent:BattleEvent[]=[]
let running=false, last=0, frames=0, measured=0
function collect() {
  hear(b)
  recent=recent.filter(e=>b.step-e.step<24).concat(b.events)
  if(b.result) running=false
}
function render() {
  draw(ctx,b,recent,bars.checked,collision.checked,lines.checked,reduced.checked,assist.checked,soft.checked,numbers.checked)
  el('court').classList.toggle('storm', b.step>OVERTIME || (b.step===OVERTIME && !b.result))
  el('court').classList.toggle('still', reduced.checked || !running)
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
  el('result').hidden=!b.result
  el('result').textContent=b.result?t(b.result):''
  play.textContent=t(running?'pause':b.result?'replay':b.step?'resume':'start')
  next.disabled=running || !!b.result
  const locked=running || b.step>0
  el<HTMLFieldSetElement>('setup').disabled=locked
  el('editNote').textContent=locked?t('editNote'):t('limit',{max:teamLimit})
  canvas.style.cursor=locked?'default':'grab'
}
function reset() {
  silence()
  running=false
  b=begin(scene)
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
next.onclick=()=>{unlock();step(b);collect();playSound();render()}
for(const toggle of [bars,lines,collision,reduced,assist,soft,numbers]) toggle.onchange=()=>{playSound('tap');render()}
function loop(now:number) {
  if(running) {
    clock.advance(b,Math.max(0,now-last),Number(speed.value),collect)
    playSound()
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
  if(running) { running=false; silence(); render() }
},width=>refit(width))
const refit=editor(canvas,s=>{scene=s;reset()},role=>openSettings(role))
requestAnimationFrame(loop)
