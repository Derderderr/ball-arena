import { replays } from './replays.ts'
import { step } from '../simulation/battle.ts'
import { player, profileEditor, savePlayer } from './profile.ts'
import { Lesson } from './lesson.ts'
import { t } from '../i18n/text.ts'
import { scenes } from '../debug/scenes.ts'
import { applySettings, defaults } from '../debug/balance.ts'
import { LocalMatch } from '../match/room.ts'
import { matchClock } from '../match/battle.ts'
import { roundCount } from '../match/schedule.ts'
import { begin, totals, type Battle, type BattleEvent } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'
import { hear, playSound, silence, unlock } from './sound.ts'
import { predictions } from './predictions.ts'
import { finalBoard, scoreboard, type Snapshot } from './score.ts'
import { el, input, node, spectator } from './watch.ts'

export function matchScreen(enterLab:()=>void) {
  let lesson:Lesson|undefined
  const scores=scoreboard()
  const watch=spectator(()=>{
    if(lesson && previous?.phase==='public') {
      lesson.inspected=true
      lesson.show(previous)
    }
  })
  const archive=replays(watch,()=>{if(!room) watch.replayFrame(demo,recent,true)})
  profileEditor(()=>scores(null,0))
  const prompt=el('leavePrompt') as HTMLDialogElement
  const dots=Array.from({length:roundCount},()=>node('i'))
  el('roundDots').replaceChildren(...dots)
  input('lowMotion').checked=input('reduced').checked
  let room:LocalMatch|undefined, previous:Snapshot|undefined
  let origin=0,last=0,lastStep=-1,recent:BattleEvent[]=[]
  let demo:Battle,demoTime=0,restartAt=0
  const controls=predictions(action=>{
    if(!room || !previous?.draft) return
    const now=Math.max(performance.now(),last)
    room.submit(0,previous.round,lesson?.time??now-origin,action)
    if(action.type!=='percent') playSound('tap')
    update(now)
  })
  function resetBoard() {
    previous=undefined;lastStep=-1;recent=[]
    silence();watch.closeDamage();watch.reset()
    el('verdict').hidden=true
    el('finalScreen').hidden=true
    el('incomeNotice').textContent=el('lockTime').textContent=''
    if(prompt.open) prompt.close()
  }
  const settings=el('gameSettings') as HTMLDetailsElement
  el('game').onpointerdown=e=>{
    if(settings.open && !settings.contains(e.target as Node)) settings.open=false
  }
  settings.onkeydown=e=>{
    if(e.key==='Escape') {
      settings.open=false
      settings.querySelector('summary')?.focus()
    }
  }
  function mode(menu:boolean) {
    settings.open=false
    el('game').classList.toggle('home',menu)
    el('game').classList.toggle('learning',!!lesson)
    el('demoTag').hidden=!menu
    el('openReplays').hidden=el('toLab').hidden=!menu
    el('lesson').hidden=el('leaveLesson').hidden=!lesson
    el('leaveGame').hidden=menu || !!lesson
    el('roundDots').hidden=menu || !!lesson
  }
  function home() {
    lesson=undefined
    room=undefined
    mode(true)
    el('lab').hidden=true;el('game').hidden=false
    el('gameSound').append(el('sharedSound'))
    resetBoard()
    el('roundLabel').textContent=t('demo')
    el('phase').textContent=t('openPreview')
    el('deadline').textContent=''
    el('topRail').hidden=true
    el('roundDots').hidden=true
    scores(null,0);controls(null)
    demo=begin(scenes.hexRoster)
    demoTime=performance.now();restartAt=0
    watch.frame(demo,[])
  }
  function exhibition(time:number) {
    if(input('lowMotion').checked || time-demoTime<1000/30) return
    if(demo.result) {
      if(time<restartAt) return
      demo=begin(scenes.hexRoster);recent=[];watch.reset()
    }
    const ticks=Math.min(6,Math.floor((time-demoTime)*HZ/1000))
    demoTime=Math.max(time-16,demoTime+ticks*1000/HZ)
    for(let i=0;i<ticks && !demo.result;i++) {
      step(demo)
      recent=recent.filter(e=>demo.step-e.step<24).concat(demo.events)
    }
    if(demo.result) restartAt=time+2000
    watch.frame(demo,recent)
  }
  function start(practice=false) {
    lesson=practice?new Lesson():undefined
    mode(false)
    resetBoard();unlock()
    if(!practice) archive.reset()
    room=LocalMatch.withBots(practice?8:crypto.getRandomValues(new Uint32Array(1))[0])
    // Pause late in the public window so all seven practice picks are visible.
    if(lesson) lesson.time=room.view(0).remainingMs!*.95
    origin=last=performance.now()
    playSound('tap')
    update(origin)
  }
  el('beginMatch').onclick=el('again').onclick=()=>start()
  el('beginLesson').onclick=()=>start(true)
  el('leaveLesson').onclick=home
  el('lessonNext').onclick=()=>{
    if(!lesson || !previous) return
    const action=lesson.next(previous)
    if(action==='start') return start()
    if(action==='inspect') return watch.inspectFirst()
    update(performance.now())
  }
  el('leaveGame').onclick=()=>{
    settings.open=false
    prompt.showModal()
  }
  el('stay').onclick=()=>prompt.close()
  el('backHome').onclick=el('abandon').onclick=home
  el('toLab').onclick=()=>{
    if(room) return
    silence()
    el('game').hidden=true;el('lab').hidden=false
    el('labSound').append(el('sharedSound'))
    enterLab()
  }
  el('toMatch').onclick=()=>{
    applySettings(defaults)
    home()
  }
  function collect(b:Battle) {
    hear(b)
    recent=recent.filter(e=>b.step-e.step<24).concat(b.events)
  }
  function update(time:number) {
    if(!room || previous?.phase==='final' || previous?.phase==='failed') return
    last=Math.max(last,time)
    room.advance(lesson?.time??last-origin)
    const v=room.view(0)
    if(!lesson && (v.phase==='settlement' || v.phase==='final' || v.round!==previous?.round)) archive.archive(room)
    const {phase,round,finish}=v
    const changed=phase!==previous?.phase || round!==previous?.round
    if(round!==previous?.round) {
      recent=[];lastStep=-1;watch.reset(true,round===1)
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
    const b=room.playback(collect)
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
    const progress=timeline?.fraction??(phase==='battle'?b.step/matchClock.limit:1-(v.phaseFraction??0))
    el('phaseLine').style.transform='scaleX('+progress+')'
    el('deadline').textContent=seconds!==null?t('phaseTime',{seconds}):
      phase==='battle'?t('phaseTime',{seconds:(b.step/HZ).toFixed(1)}):''
    if(phase==='battle' && b.step>=matchClock.overtime)
      el('phase').textContent=t(b.step>=matchClock.limit-5*HZ?'near':'overtime')
    if(finish && changed) {
      const {result,step}=finish
      const winner=result==='leftWin'?'left':result==='rightWin'?'right':null
      el('verdict').hidden=false
      el('verdict').textContent=t(result)+' · '+t('phaseTime',{seconds:(step/HZ).toFixed(1)})+
        (winner?' · '+t('remainingLife',{hp:Math.ceil(totals(b,winner).hp)}):'')
    }
    scores(v,last);controls(v)
    if(lesson && (changed || v.draft)) {
      lesson.show(v)
      if(phase==='settlement') {
        player.learned=true
        savePlayer()
      }
    }
    if(phase==='final') {
      settings.open=false
      if(prompt.open) prompt.close()
      watch.closeDamage()
      finalBoard(v,archive.review)
    }
    previous=v
  }
  home()
  return (time:number)=>{
    if(archive.update(time)) return
    if(!room) return exhibition(time)
    if(lesson) {
      if(previous?.phase==='battle') lesson.time+=Math.max(0,Math.min(250,time-last))
      else if(previous?.phase==='settlement') {scores(previous,time);return}
      else return
    }
    update(time)
  }
}
