import { t } from '../i18n/text.ts'

export function download(name:string,data:unknown) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  link.download='ball-arena-'+name+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export function picker(id:string,status:HTMLElement,accept:(text:string)=>void) {
  const input=document.getElementById(id) as HTMLInputElement
  input.onchange=async()=>{
    const file=input.files?.[0]
    input.value=''
    if(!file) return
    try {
      if(file.size>1000000) throw Error()
      accept(await file.text())
    } catch(e) {
      status.textContent=t(e instanceof RangeError?'tooDense':'invalidFile')
    }
  }
}
