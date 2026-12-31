import { t } from '../i18n/text.ts'
import { el,input,node } from '../ui/watch.ts'
import { self } from '../ui/score.ts'

type Line={id:number,text:string}
export type ChatPacket={type:'chat',game:string,lines:Line[],muted:number[],seq?:number}|
  {type:'chatDelta',game:string,seq:number,drop?:boolean,line?:Line}|
  {type:'chatRejected',game:string,duplicate:boolean,text:string}

export function distinguish<T extends {name:string}>(seats:T[]) {
  return seats.map((p,id)=>seats.some((q,j)=>j!==id && q.name===p.name)
    ?{...p,name:t('chatSeat',{seat:id+1,name:p.name})}:p)
}

export function chatControls(send:(data:object)=>void) {
  const menu=el('playerMenu') as HTMLDialogElement,action=el('mutePlayer')
  const message=input('message'),notice=el('chatNotice'),lines=el('lines')
  let names:string[]=[],muted=new Set<number>(),target=-1,composing=false
  let seq=0,waiting=false
  const portraits=new Map<number,HTMLElement>()

  const compact=globalThis.matchMedia?.('(orientation:landscape) and (max-height:590px)')
  const chat=el('chat') as HTMLDetailsElement,game=el('game'),toast=node('div')
  toast.id='chatToast'
  game.append(toast,menu)
  let final=false
  function place(post=false) {
    final=post
    toast.replaceChildren()
    const floating=compact?.matches && !post
    const host=post?el('postChat'):floating?game:el('standings')
    host.append(chat)
    chat.open=!floating
  }
  compact?.addEventListener('change',()=>place(final))
  place()
  chat.ontoggle=()=>{
    toast.replaceChildren()
    if(chat.open) lines.scrollTop=lines.scrollHeight
    else message.blur()
  }
  const viewport=window.visualViewport
  function fitKeyboard() {
    if(!viewport) return
    chat.style.setProperty('--visibleTop',viewport.offsetTop+'px')
    chat.style.setProperty('--visibleHeight',viewport.height+'px')
  }
  viewport?.addEventListener('resize',fitKeyboard)
  viewport?.addEventListener('scroll',fitKeyboard)
  fitKeyboard()

  function options(id:number) {
    if(message.disabled) return
    target=id
    el('chatName').textContent=names[id]
    action.textContent=t(muted.has(id)?'chatUnmute':'chatMute')
    menu.showModal()
  }
  function mark(button:HTMLElement,id:number) {
    const active=muted.has(id)
    button.classList.toggle('muted',active)
    button.title=t(active?'chatMuted':'chatPlayer',{name:names[id]})
    button.setAttribute('aria-label',button.title)
  }
  function portrait(id:number,face:HTMLCanvasElement) {
    const button=node('button','','chatPortrait')
    button.append(face)
    button.onclick=()=>options(id)
    portraits.set(id,button)
    mark(button,id)
    return button
  }
  function row({id,text}:Line) {
    const item=node('div')
    const sender=id===self?node('strong',names[id],'mine'):node('button',names[id],'chatSender')
    if(id!==self) sender.onclick=()=>options(id)
    item.append(sender,document.createTextNode('  '+text))
    return item
  }
  function receive(m:ChatPacket) {
    if(m.type==='chatRejected') {
      if(!message.value) message.value=m.text
      notice.textContent=t(m.duplicate?'chatDuplicate':'chatSlow')
      return
    }
    const top=lines.scrollTop,follow=lines.scrollHeight-top<=lines.clientHeight+12
    let removed=0
    if(m.type==='chatDelta') {
      if(waiting || m.seq<=seq) return
      if(m.seq!==seq+1 || (m.drop && !lines.children.length)) {
        waiting=true
        send({type:'chatSnapshot'})
        return
      }
      seq=m.seq
      if(m.drop) {
        const first=lines.children[0]
        removed=first.getBoundingClientRect().height
        first.remove()
      }
      if(m.line) {
        lines.append(row(m.line))
        if(compact?.matches && !final && !chat.open && m.line.id!==self)
          toast.replaceChildren(node('span',names[m.line.id]+'  '+m.line.text))
      }
    } else {
      // A new socket has its own sequence, including after takeover.
      seq=m.seq??0
      waiting=false
      toast.replaceChildren()
      muted=new Set(m.muted)
      for(const [id,button] of portraits) mark(button,id)
      lines.replaceChildren(...m.lines.map(row))
    }
    lines.scrollTop=follow?lines.scrollHeight:Math.max(0,top-removed)
  }
  action.onclick=()=>{
    menu.close()
    if(!message.disabled) send({type:'mute',id:target,muted:!muted.has(target)})
  }
  el('chatCancel').onclick=()=>menu.close()
  message.addEventListener('compositionstart',()=>{composing=true})
  message.addEventListener('compositionend',()=>{composing=false})
  message.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Enter' && (composing || e.isComposing || e.keyCode===229)) return
    if(e.key==='Enter') {
      e.preventDefault()
      submit()
    }
  }
  function submit() {
    if(message.disabled || composing || !message.value.trim()) return
    notice.textContent=''
    send({type:'chat',text:message.value})
    message.value=''
  }
  // Keep the keyboard and send target stationary until the tap completes.
  el('say').querySelector('button')!.onpointerdown=e=>{
    if(compact?.matches && document.activeElement===message) e.preventDefault()
  }
  el('say').onsubmit=e=>{e.preventDefault();submit()}
  function close() {
    if(menu.open) menu.close()
    composing=false
    toast.replaceChildren()
  }
  function reset() {
    close()
    place()
    seq=0
    waiting=false
    muted.clear()
    portraits.clear()
    lines.replaceChildren()
    notice.textContent=message.value=''
  }
  return {portrait,receive,close,reset,post:()=>place(true),roster:(seats:{name:string}[])=>{names=seats.map(p=>p.name)}}
}
