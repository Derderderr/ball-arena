import { t } from '../i18n/text.ts'
import { HZ } from '../simulation/rules.ts'
import type { LocalMatch } from '../match/room.ts'
import type { Scene, Battle } from '../simulation/model.ts'
import type { Settings } from '../debug/balance.ts'
import { capture, decode, groupId, Incompatible, type Replay } from '../replay/record.ts'
import { Library, same } from '../replay/library.ts'
import { openReplay } from '../replay/player.ts'
import { download, picker } from './files.ts'
import { el, input, node, icon, fmt, type spectator } from './watch.ts'
import { hear, playSound, silence, unlock } from './sound.ts'

const library=new Library()
const stamp=(ms:number)=>new Date(ms).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})
const seconds=(n:number)=>t('replayDuration',{n:(n/HZ).toFixed(2)})
const title=(r:Replay)=>r.round?t('replayRound',{n:r.round}):t('openSandbox')
const saveMessage=()=>library.temporary?t('replayMemory'):''
export function saveSandbox(scene:Scene,b:Battle,settings:Settings) {
  if(!b.result) return
  const file=capture(scene,{step:b.step,result:b.result},groupId(),0,undefined,settings)
  const added=library.add([file])
  if(!added) download('sandbox',file)
  el('labSaved').textContent=added?saveMessage()||t('replaySaved'):t('replayFull')
}

function teams(file:Replay,large=false) {
  const box=node('div','','replayTeams')
  for(const side of ['left','right'] as const) {
    const row=node('div','',side==='left'?'west':'east')
    const roles=file.lineup.scene.roster.filter(u=>u.side===side).map(u=>u.role)
    row.append(node('b',large?t(side)+' · '+roles.length:String(roles.length)))
    for(const role of new Set(roles)) {
      const chip=node('span')
      chip.title=t(role)
      chip.append(icon(role,side),node('span',(large?t(role)+' ':'')+'×'+roles.filter(r=>r===role).length))
      row.append(chip)
    }
    box.append(row)
  }
  return box
}

export function replays(watch:ReturnType<typeof spectator>,restoreDemo:()=>void) {
  const game=el('game'),shelf=el('library'),groups=el('replayGroups'),message=el('replayMessage')
  const actions=el('replayActions'),summary=el('replaySummary'),favorite=el('favoriteReplay')
  const bar=el('replayBar'),slider=input('replaySeek'),speed=el('replaySpeed') as HTMLSelectElement
  const panel=el('replayFloat'),body=el('replayFloatBody')
  let group='',captured:Replay[]=[],selected:Replay|undefined
  let viewing:ReturnType<typeof openReplay>|undefined
  let fromFinal=false,inLibrary=false,playing=false,clean=false,last=0,position=0,scrubbing=false
  for(const n of [.25,.5,1,2,4]) speed.add(new Option(t('multiplier',{speed:n}),String(n)))
  function archive(room:LocalMatch) {
    const files=room.completed(captured.length).map(({scene,receipt:h})=>capture(scene,h,group,h.round,h))
    if(!files.length) return
    captured.push(...files)
    if(!library.add(files)) el('archiveNotice').textContent=t('replayFull')
    else el('archiveNotice').textContent=saveMessage()
  }
  function list() {
    const sets=new Map<string,Replay[]>()
    const stars=new Set(library.items.filter(i=>i.star).map(i=>i.file))
    for(const {file} of library.items) {
      const batch=sets.get(file.group)??[]
      batch.push(file)
      sets.set(file.group,batch)
    }
    groups.replaceChildren()
    const buttons=new Map<Replay,HTMLElement>()
    function preview(file?:Replay) {
      selected=file
      for(const [r,button] of buttons) button.setAttribute('aria-pressed',String(r===file))
      actions.hidden=!file
      summary.replaceChildren()
      summary.scrollTop=0
      message.textContent=saveMessage()
      if(!file) {summary.textContent=t('replayEmpty');return}
      const item=library.items.find(i=>same(i.file,file))
      favorite.hidden=!item
      favorite.setAttribute('aria-pressed',String(!!item?.star))
      const ok=valid(file)
      input('watchReplay').disabled=!ok
      if(!ok) {summary.textContent=t('replayUnavailable');return}
      summary.append(node('span',stamp(file.at),'eyebrow'),node('h2',title(file)+' · '+seconds(file.finish.step)),teams(file,true))
    }
    for(const batch of sets.values()) {
      const details=node('details') as HTMLDetailsElement
      const recent=batch[0]
      details.open=selected?batch.includes(selected):recent===library.items[0].file
      details.append(node('summary',t(recent.round?'replayGroup':'replayLab',{time:stamp(recent.at)})))
      // Collapsed groups do not need a canvas for every portrait.
      const fill=()=>{
        if(!details.open || details.children.length>1) return
        for(const file of batch.sort((a,b)=>a.round-b.round)) {
          const star=stars.has(file)
          const button=node('button')
          if(valid(file)) {
            button.append(node('strong',(star?'★ ':'')+title(file)+' · '+seconds(file.finish.step)),
              node('small',stamp(file.at)),teams(file))
          } else button.textContent=t('replayUnavailable')
          button.onclick=()=>preview(file)
          buttons.set(file,button)
          details.append(button)
        }
      }
      fill()
      details.ontoggle=fill
      groups.append(details)
    }
    preview(selected??library.items[0]?.file)
  }
  const checked=new WeakMap<Replay,boolean>()
  function valid(file:Replay) {
    if(!checked.has(file)) {
      try {decode(JSON.stringify(file));checked.set(file,true)} catch {checked.set(file,false)}
    }
    return checked.get(file)
  }
  function showLibrary(file?:Replay) {
    inLibrary=true
    shelf.hidden=false
    selected=file
    el('finalScreen').hidden=true
    const settings=el('gameSettings') as HTMLDetailsElement
    settings.open=false
    list()
  }
  el('openReplays').onclick=()=>{fromFinal=false;showLibrary()}
  el('closeLibrary').onclick=()=>{
    inLibrary=false
    shelf.hidden=true
    el('finalScreen').hidden=!fromFinal
  }
  favorite.onclick=()=>{if(selected) {library.toggle(selected);list()}}
  el('importReplay').onclick=()=>input('replayFile').click()
  picker('replayFile',message,text=>{
    if(!inLibrary || viewing) return
    try {
      const {data}=decode(text)
      const existing=library.items.find(i=>same(i.file,data))
      if(existing) {selected=existing.file;list();message.textContent=t('replayDuplicate');return}
      if(!library.add([data])) {message.textContent=t('replayFull');return}
      selected=data
      list()
    } catch(e) {message.textContent=t(e instanceof Incompatible?'replayUnavailable':'replayInvalid')}
  })
  el('exportReplay').onclick=()=>{if(selected) download('replay-'+selected.group+'-'+selected.round,selected)}
  function run(on:boolean) {
    playing=on
    last=performance.now()
    if(on) unlock()
    else silence()
    el('playReplay').textContent=t(on?'pause':position===selected?.finish.step?'replay':'replayPlay')
  }
  function render(to:number,jump=false) {
    if(!viewing || !selected) return
    position=Math.min(to,selected.finish.step)
    const b=viewing.seek(position,jump?undefined:hear)
    watch.replayFrame(b,viewing.recent(),jump)
    slider.value=String(b.step)
    el('replayClock').textContent=seconds(b.step)+' / '+seconds(selected.finish.step)
    input('stepReplay').disabled=!!b.result
    if(b.result) run(false)
    else if(!jump) playSound()
  }
  function cleanView(value:boolean) {
    clean=value
    game.classList.toggle('cleanReplay',value)
  }
  function start(file:Replay) {
    selected=file
    try {viewing=openReplay(file)}
    catch(e) {
      showLibrary(file)
      message.textContent=t(e instanceof Incompatible?'replayUnavailable':'replayMismatch')
      return
    }
    shelf.hidden=el('finalScreen').hidden=panel.hidden=true
    bar.hidden=false
    game.classList.toggle('reviewing',true)
    watch.closeDamage();watch.reset()
    slider.max=String(file.finish.step)
    speed.value='1'
    scrubbing=false
    el('replayPick').hidden=!file.personal
    render(0,true)
    run(true)
  }
  el('watchReplay').onclick=()=>{if(selected) start(selected)}
  el('exitReplay').onclick=()=>{
    if(!viewing) return
    run(false);cleanView(false)
    viewing.close()
    viewing=undefined
    watch.closeDamage();watch.reset()
    game.classList.toggle('reviewing',false)
    bar.hidden=panel.hidden=true
    restoreDemo()
    if(inLibrary) showLibrary(selected)
    else el('finalScreen').hidden=false
  }
  el('playReplay').onclick=()=>{
    if(position===selected?.finish.step) render(0,true)
    run(!playing)
  }
  el('restartReplay').onclick=()=>{render(0,true);run(true)}
  el('stepReplay').onclick=()=>{render(Math.floor(position)+1,true);run(false)}
  slider.oninput=()=>{scrubbing=true;el('replayClock').textContent=seconds(+slider.value)}
  slider.onchange=()=>{
    scrubbing=false
    silence();render(+slider.value,true);run(playing)
  }
  slider.onpointercancel=()=>{scrubbing=false;slider.value=String(Math.floor(position))}
  el('hideReplay').onclick=()=>cleanView(true)
  el('ring').onclick=()=>{if(clean) cleanView(false)}
  el('replayStats').onclick=()=>{panel.hidden=true;el('showDamage').click()}
  el('closeReplayFloat').onclick=()=>{panel.hidden=true}
  function popup(key:'replayEvents'|'replayPick') {
    watch.closeDamage()
    panel.hidden=false
    el('replayFloatTitle').textContent=t(key)
    body.replaceChildren()
  }
  el('replayPick').onclick=()=>{
    const p=selected?.personal
    if(!p) return
    popup('replayPick')
    body.textContent=t('replayDetails',{choice:t(p.ticket?.choice??'skipBet'),stake:fmt(p.ticket?.amount??0),
      net:(p.net>0?'+':'')+fmt(p.net),balance:fmt(p.balance)})
  }
  el('replayEvents').onclick=()=>{
    if(!viewing) return
    popup('replayEvents')
    for(const e of viewing.keys) {
      let label=t('replayFinish')
      if(e.kind==='overtime') label=t('overtime')
      else if(e.kind!=='finish') {
        const u=viewing.units[e.source-1]
        const actor=t('fighter',{role:t(u.role),n:u.id})
        label=t(e.kind==='summon'?'replaySpawn':'replayDeath',{actor,n:e.target})
      }
      const button=node('button',seconds(e.step)+' · '+label)
      button.onclick=()=>{panel.hidden=true;silence();render(e.from,true);run(true)}
      body.append(button)
    }
  }
  return {
    reset(){group=groupId();captured=[];el('archiveNotice').textContent=''},
    archive,
    review(round:number) {fromFinal=true;start(captured[round-1])},
    update(now:number) {
      if(viewing && playing && !scrubbing) render(position+Math.min(250,Math.max(0,now-last))*HZ*Number(speed.value)/1000)
      last=now
      return inLibrary || !!viewing
    }
  }
}
