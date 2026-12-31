import { starters, type Starter } from '../content/catalog.ts'
import { t } from '../i18n/text.ts'
import { el, icon, input, node } from './watch.ts'

const key='ball-arena.local.v1'
type Profile={name:string,role:Starter,learned:boolean,introduced:boolean,online:boolean}
function load():Profile {
  try {
    const data=JSON.parse(localStorage.getItem(key)??'null')
    if(typeof data?.name==='string' && data.name.trim() && data.name.length<=16 && starters.includes(data.role))
      return {name:data.name.trim(),role:data.role,learned:data.learned===true,
        introduced:data.introduced===true || data.learned===true,online:data.online===true}
  } catch { /* Storage can be unavailable in local files. */ }
  return {name:t('guestName',{n:1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000}),
    role:starters[0],learned:false,introduced:false,online:false}
}
export const player=load()

export function savePlayer() {
  try {localStorage.setItem(key,JSON.stringify(player))} catch { /* Keep the in-memory profile. */ }
  el('myName').textContent=player.name
  el('myAvatar').replaceChildren(icon(player.role))
  el('beginLesson').textContent=t(player.learned?'learnAgain':'learn')
}

export function profileEditor(refresh:()=>void) {
  const dialog=el('profileDialog') as HTMLDialogElement
  const name=input('profileName')
  let chosen=player.role
  const portraits=starters.map(role=>{
    const button=node('button') as HTMLButtonElement
    button.type='button'
    button.title=t(role)
    button.setAttribute('aria-label',t(role))
    button.append(icon(role))
    button.onclick=()=>select(role)
    el('profileChoices').append(button)
    return button
  })
  function select(role:Starter) {
    chosen=role
    portraits.forEach((b,i)=>b.setAttribute('aria-pressed',String(starters[i]===role)))
  }
  el('editPlayer').onclick=()=>{
    name.value=player.name
    el('profileError').textContent=''
    select(player.role)
    dialog.showModal()
  }
  el('cancelProfile').onclick=()=>dialog.close()
  el('profileForm').onsubmit=e=>{
    e.preventDefault()
    if(!name.value.trim() || name.value.trim().length>16) {el('profileError').textContent=t('emptyName');return}
    player.name=name.value.trim()
    player.role=chosen
    savePlayer()
    refresh()
    dialog.close()
  }
  savePlayer()
}
