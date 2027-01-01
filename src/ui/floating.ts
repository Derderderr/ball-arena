// Pointer coordinates and bounding rectangles are in unzoomed viewport pixels.
export const pageScale=()=>Number(document.body?.style.zoom)||1

// Non-modal: dragging and resizing only capture the pointer on the handles.
export function floating(panel:HTMLElement,move:HTMLElement,resize:HTMLElement,minHeight=116) {
  const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
  function place(rect:DOMRect,dx=0,dy=0,sizing=false) {
    const w=window.innerWidth,h=window.innerHeight
    const scale=pageScale()
    const width=clamp(rect.width+(sizing?dx:0),240*scale,w-(sizing?rect.left:0))
    const height=clamp(rect.height+(sizing?dy:0),minHeight*scale,h-(sizing?rect.top:0))
    const left=clamp(rect.left+(sizing?0:dx),0,w-width)
    const top=clamp(rect.top+(sizing?0:dy),0,h-height)
    Object.assign(panel.style,{left:left/scale+'px',top:top/scale+'px',width:width/scale+'px',height:height/scale+'px'})
  }
  for(const handle of [move,resize]) {
    handle.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary) return
      const rect=panel.getBoundingClientRect()
      handle.setPointerCapture(e.pointerId)
      handle.onpointermove=p=>{
        if(p.pointerId===e.pointerId) place(rect,p.clientX-e.clientX,p.clientY-e.clientY,handle===resize)
      }
    }
    handle.onlostpointercapture=()=>{handle.onpointermove=null}
    handle.onkeydown=e=>{
      const arrows:Record<string,number[]>={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
      if(!arrows[e.key]) return
      e.preventDefault()
      const [x,y]=arrows[e.key]
      place(panel.getBoundingClientRect(),x*10,y*10,handle===resize)
    }
  }
  function fit() {
    if(panel.hidden) return
    const rect=panel.getBoundingClientRect()
    if(rect.width && rect.height) place(rect)
  }
  window.addEventListener('resize',fit)
  return fit
}
