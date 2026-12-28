import { t, type Key } from '../i18n/text.ts'
import type { Snapshot } from './score.ts'
import { el } from './watch.ts'

// The lesson's clock waits at decision points. The match clock is never paused.
export class Lesson {
  time=0
  inspected=false
  show(v:Snapshot) {
    const {phase,draft}=v
    const next=el('lessonNext') as HTMLButtonElement
    const ready=!!draft?.skipped || v.preview!==null
    const inspect=phase==='public' && !this.inspected && !draft?.choice && !draft?.skipped
    let message:[Key,Key]
    if(inspect) message=['guideInspect','inspect']
    else if(phase==='public' && !draft?.choice && !draft?.skipped)
      message=['guidePick','seePrivate']
    else if(phase==='public') message=['guideStake','seePrivate']
    else if(phase==='hidden') message=['guidePrivate','seeReveal']
    else if(phase==='reveal') message=['guideReveal','seeBattle']
    else if(phase==='battle') message=['guideWatch','seeBattle']
    else message=['guideDone','beginMatch']
    const [heading,action]=message
    el('lessonTitle').textContent=t(heading)
    next.textContent=t(action)
    next.hidden=phase==='battle'
    next.disabled=!!draft && !ready && !inspect
    next.title=next.disabled?t('guideSelect'):''
  }
  next(v:Snapshot) {
    if(v.phase==='public' && !this.inspected && !v.draft?.choice && !v.draft?.skipped) return 'inspect'
    if(v.phase==='settlement') return 'start'
    this.time+=v.remainingMs??0
    return 'advance'
  }
}
