import { t } from '../i18n/text.ts'
import { HZ } from '../simulation/rules.ts'
import { totals, type Battle, type BattleEvent } from '../simulation/model.ts'
import { playSound } from './sound.ts'
import { el, node, type spectator } from './watch.ts'
import type { Snapshot } from './score.ts'

export function presentation(watch:ReturnType<typeof spectator>,count:number) {
  const dots=Array.from({length:count},()=>node('i'))
  el('roundDots').replaceChildren(...dots)
  let lastStep=-1
  return (v:Snapshot,previous:Snapshot|undefined,b:Battle,recent:BattleEvent[],lesson=false)=>{
    const {phase,round,finish}=v
    const changed=phase!==previous?.phase || round!==previous?.round
    if(round!==previous?.round) {
      watch.reset(true,round===1)
      el('verdict').hidden=true
      el('roundLabel').textContent=lesson?t('tutorial'):t('roundOf',{n:round})
      dots.forEach((dot,i)=>{
        dot.classList.toggle('done',i<round-1)
        dot.classList.toggle('current',i===round-1)
      })
    }
    if(changed) {
      el('phase').textContent=t(phase)
      if(phase==='battle') playSound('start')
      else if(phase!=='final') playSound('tap')
    }

    if(b.step!==lastStep || changed) {
      watch.frame(b,finish?[]:recent)
      lastStep=b.step
      playSound()
    }
    const seconds=v.remainingMs===null?null:Math.ceil(v.remainingMs/1000)
    const timeline=v.timeline
    if(changed) {
      el('topRail').hidden=phase==='failed' || phase==='final'
      for(const prefix of ['top','pick']) {
        const first=el(prefix+'Private'),second=el(prefix+'Lock')
        first.hidden=second.hidden=!timeline
        if(timeline) {
          first.style.left=100*timeline.privateAt+'%'
          second.style.left=100*timeline.lockAt+'%'
        }
      }
    }
    if(timeline) {
      const text=v.lockInMs!==null?t('lockTime',{seconds:Math.ceil(v.lockInMs/1000)}):
        seconds!==null?t('untilBattle',{seconds}):t('waiting')
      if(el('lockTime').textContent!==text) el('lockTime').textContent=text
      el('lockTime').classList.toggle('urgent',v.lockInMs!==null && v.lockInMs<=5000)
      el('pickLine').style.transform='scaleX('+timeline.fraction+')'
    }
    const income=phase==='public' && v.income && v.phaseFraction!>.65?t('roundIncome',{income:v.income}):''
    if(el('incomeNotice').textContent!==income) el('incomeNotice').textContent=income
    const progress=timeline?.fraction??(phase==='battle'?b.step/b.clock!.limit:1-(v.phaseFraction??0))
    el('phaseLine').style.transform='scaleX('+progress+')'
    el('deadline').textContent=seconds!==null?t('phaseTime',{seconds}):
      phase==='battle'?t('phaseTime',{seconds:(b.step/HZ).toFixed(1)}):''
    if(phase==='battle' && b.step>=b.clock!.overtime)
      el('phase').textContent=t(b.step>=b.clock!.limit-5*HZ?'near':'overtime')
    if(finish && changed) {
      const {result,step}=finish
      const winner=result==='leftWin'?'left':result==='rightWin'?'right':null
      el('verdict').hidden=false
      el('verdict').textContent=t(result)+' · '+t('phaseTime',{seconds:(step/HZ).toFixed(1)})+
        (winner?' · '+t('remainingLife',{hp:Math.ceil(totals(b,winner).hp)}):'')
    }
    return changed
  }
}
