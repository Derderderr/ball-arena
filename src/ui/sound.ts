import { Mixer } from '../rendering/audio.ts'
import type { Battle } from '../simulation/model.ts'

const input=(id:string)=>document.getElementById(id) as HTMLInputElement
const mute=input('mute'),stereo=input('stereo')
const levels=['masterVolume','battleVolume','uiVolume','alertVolume'].map(input)
const preset=document.getElementById('mix') as HTMLSelectElement
let ctx:AudioContext|undefined,mixer:Mixer|undefined
function unavailable() {
  document.getElementById('noAudio')!.hidden=false
  mixer?.clear()
  mixer=undefined
}
function update() {
  const [master,battle,ui,alerts]=levels.map(n=>Number(n.value))
  mixer?.levels(master,battle,ui,alerts,stereo.checked)
}
export function unlock() {
  if(mute.checked || !globalThis.AudioContext) {
    if(!globalThis.AudioContext) unavailable()
    return
  }
  try {
    ctx??=new AudioContext()
    mixer??=new Mixer(ctx)
    update()
    if(ctx.state!=='running') void ctx.resume().catch(unavailable)
    document.getElementById('noAudio')!.hidden=true
  } catch { unavailable() }
}
export function silence() { mixer?.clear() }
export function hear(b:Battle) { if(!mute.checked) mixer?.collect(b) }
export function playSound(action?:'tap'|'start') {
  if(!mute.checked) {
    try { mixer?.flush(action) } catch { unavailable() }
  }
}
mute.onchange=()=>{
  if(mute.checked) silence()
  else { unlock(); playSound('tap') }
}
for(const slider of levels) slider.oninput=()=>{preset.value='manual';update()}
stereo.onchange=update
preset.onchange=()=>{
  if(preset.value==='manual') return
  const values=preset.value==='quiet'?[45,35,45,85]:[70,80,65,90]
  levels.forEach((n,i)=>n.value=String(values[i]))
  update()
}
