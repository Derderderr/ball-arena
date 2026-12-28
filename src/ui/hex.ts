import { t } from '../i18n/text.ts'
import type { Battle } from '../simulation/model.ts'
import { HZ } from '../simulation/rules.ts'

export class Participation {
  first=new Map<number,number>()
  displayed=-1
  observe(b:Battle) {
    for(const e of b.events) if(e.kind==='hit'&&!this.first.has(e.source)) this.first.set(e.source,b.step)
  }
  show(b:Battle) {
    if(this.displayed===this.first.size) return
    this.displayed=this.first.size
    const root=document.getElementById('hexStats')!
    const time=(step:number)=>Number.isFinite(step)?t('hexSeconds',{seconds:(step/HZ).toFixed(2)}):t('hexEmpty')
    root.replaceChildren(...(['left','right'] as const).map(side=>{
      const team=b.units.filter(u=>!u.owner&&u.side===side)
      const times=team.flatMap(u=>this.first.has(u.id)?[this.first.get(u.id)!]:[])
      const span=document.createElement('span')
      span.textContent=t('hexStats',{side:t(side),first:time(Math.min(...times)),
        last:time(Math.max(...times)),count:times.length,total:team.length})
      return span
    }))
  }
}
