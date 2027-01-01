import { t } from '../i18n/text.ts'

// Foreground animation callbacks only. No network reporting or persistent samples.
export function frameMeter(label:HTMLElement) {
  let last=0,elapsed=0,frames=0,peak=0
  const reset=()=>{
    last=elapsed=frames=peak=0
    label.textContent=''
  }
  document.addEventListener('visibilitychange',reset)
  return (now:number,playing:boolean)=>{
    if(!playing || document.hidden) {
      if(last) reset()
      return
    }
    if(last && now>last) {
      elapsed+=now-last
      peak=Math.max(peak,now-last)
      frames++
      if(elapsed>=1000) {
        label.textContent=t('frameSample',{fps:Math.round(1000*frames/elapsed),ms:Math.round(peak)})
        elapsed=frames=peak=0
      }
    }
    last=now
  }
}
