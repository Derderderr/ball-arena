import { replays } from './replays.ts'
import { resize } from '../simulation/hex.ts'
import { step } from '../simulation/battle.ts'
import { player, profileEditor, savePlayer } from './profile.ts'
import { Lesson } from './lesson.ts'
import { t } from '../i18n/text.ts'
import { hall } from './hall.ts'
import { applySettings, defaults } from '../debug/balance.ts'
import { LocalMatch } from '../match/room.ts'
import { presentation } from './presentation.ts'
import { roundCount } from '../match/schedule.ts'
import { begin, type Scene, type Battle, type BattleEvent } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'
import { hear, playSound, silence, unlock } from './sound.ts'
import { predictions } from './predictions.ts'
import { finalBoard, scoreboard, type Snapshot } from './score.ts'
import { el, input, spectator } from './watch.ts'

export function matchScreen(dev?:{enter:()=>void,scene:Scene}) {
  const menu=dev?undefined:hall(false)
  const hosted=!dev && location.protocol==='http:' && location.pathname==='/local'
  const intro=hosted && location.hash==='#intro'
  const training=hosted && location.hash==='#practice'
  let first=intro || (!hosted && !dev && !player.introduced)
  let lesson:Lesson|undefined
  const scores=scoreboard()
  const watch=spectator(()=>{
    if(lesson && previous?.phase==='public') {
      lesson.inspected=true
      lesson.show(previous)
    }
  })
  const archive=replays(watch,()=>{if(dev && !room) watch.replayFrame(demo,recent,true)})
  profileEditor(()=>scores(null,0))
  const prompt=el('leavePrompt') as HTMLDialogElement
  const present=presentation(watch,roundCount)
  if(dev) input('lowMotion').checked=input('reduced').checked
  let room:LocalMatch|undefined, previous:Snapshot|undefined
  let origin=0,last=0,recent:BattleEvent[]=[]
  let demo:Battle,demoTime=0,restartAt=0
  const controls=predictions(action=>{
    if(!room || !previous?.draft) return
    const now=Math.max(performance.now(),last)
    room.submit(0,previous.round,lesson?.time??now-origin,action)
    if(action.type!=='percent') playSound('tap')
    update(now)
  })
  function resetBoard() {
    previous=undefined;recent=[]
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
    if(dev) el('openReplays').hidden=el('toLab').hidden=!menu
    el('lesson').hidden=el('leaveLesson').hidden=!lesson
    el('leaveGame').hidden=menu || !!lesson
    el('roundDots').hidden=menu || !!lesson
  }
  function home() {
    lesson=undefined
    room=undefined
    mode(true)
    if(dev) el('lab').hidden=true
    el('game').hidden=false
    el('gameSound').append(el('sharedSound'))
    resetBoard()
    el('roundLabel').textContent=t('demo')
    el('phase').textContent=t('openPreview')
    el('deadline').textContent=''
    el('topRail').hidden=true
    el('roundDots').hidden=true
    scores(null,0);controls(null)
    if(!dev) return menu!.show()
    resize(defaults.arena.width)
    demo=begin(dev.scene)
    demoTime=performance.now();restartAt=0
    watch.frame(demo,[])
  }
  function exhibition(time:number) {
    if(input('lowMotion').checked || time-demoTime<1000/30) return
    if(demo.result) {
      if(time<restartAt) return
      demo=begin(dev!.scene);recent=[];watch.reset()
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
    menu?.hide()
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
  function exitLesson() {
    if(first) {
      first=false
      player.introduced=true
      savePlayer()
      if(hosted) return location.replace('/#profile')
    }
    home()
  }
  el('leaveLesson').onclick=exitLesson
  el('lessonNext').onclick=()=>{
    if(!lesson || !previous) return
    const action=lesson.next(previous)
    if(action==='start') return first?exitLesson():start()
    if(action==='inspect') return watch.inspectFirst()
    update(performance.now())
  }
  el('leaveGame').onclick=()=>{
    settings.open=false
    prompt.showModal()
  }
  el('stay').onclick=()=>prompt.close()
  el('backHome').onclick=el('abandon').onclick=()=>training?location.replace('/'):home()
  if(dev) {
    el('toLab').onclick=()=>{
      if(room) return
      silence()
      el('game').hidden=true;el('lab').hidden=false
      el('labSound').append(el('sharedSound'))
      dev.enter()
    }
    el('toMatch').onclick=()=>{
      applySettings(defaults)
      home()
    }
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
    if(v.round!==previous?.round) recent=[]
    const changed=present(v,previous,room.playback(collect),recent,!!lesson)
    const {phase}=v
    scores(v,last);controls(v)
    if(lesson && (changed || v.draft)) {
      lesson.show(v)
      if(phase==='settlement') {
        if(first) el('lessonNext').textContent=t('finishIntro')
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
  if(first || training) {
    el('game').hidden=false
    if(training) el('matchMode').textContent=t('practiceMode')
    start(first)
  } else home()
  return (time:number)=>{
    if(archive.update(time)) return
    if(!room) return dev?exhibition(time):undefined
    if(lesson) {
      if(previous?.phase==='battle') lesson.time+=Math.max(0,Math.min(250,time-last))
      else if(previous?.phase==='settlement') {scores(previous,time);return}
      else return
    }
    update(time)
  }
}
