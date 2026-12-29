import { decode, Incompatible, type Replay } from './record.ts'

const key='ball-arena.replays.v1'
const week=7*86400000
type Item={file:Replay,saved:number,star:boolean}
export const same=(a:Replay,b:Replay)=>a.group===b.group && a.round===b.round

// One atomic write per batch. Keep a usable session copy when storage is disabled or full.
export class Library {
  items:Item[]=[]
  temporary=false
  #previous:string|null=null
  constructor() {
    try {
      this.#previous=localStorage.getItem(key)
      const raw:Item[]=JSON.parse(this.#previous??'[]')
      for(const item of raw) {
        if(!Number.isSafeInteger(item.saved) || typeof item.star!=='boolean') throw Error()
        try { decode(JSON.stringify(item.file)) }
        catch(e) { if(!(e instanceof Incompatible)) throw e }
        this.items.push(item)
      }
      if(this.items.some(i=>i.saved<=Date.now()-week)) this.#write()
    } catch { this.temporary=true }
  }
  #write() {
    this.items=this.items.filter(i=>i.saved>Date.now()-week).sort((a,b)=>b.saved-a.saved)
    let size=2
    const keep=new Set<Item>()
    for(const item of [...this.items].sort((a,b)=>Number(b.star)-Number(a.star))) {
      const n=JSON.stringify(item).length+1
      if(size+n<=1000000) {keep.add(item);size+=n}
    }
    this.items=this.items.filter(i=>keep.has(i))
    try {
      if(this.temporary || localStorage.getItem(key)!==this.#previous) throw Error()
      const next=JSON.stringify(this.items)
      localStorage.setItem(key,next)
      this.#previous=next
    } catch { this.temporary=true }
  }
  add(files:Replay[]) {
    const fresh:Item[]=[]
    for(const file of files) {
      if(!this.items.some(i=>same(i.file,file))) fresh.push({file,saved:Date.now(),star:false})
    }
    if(!fresh.length) return false
    this.items.unshift(...fresh.reverse())
    this.#write()
    return fresh.every(i=>this.items.includes(i))
  }
  toggle(file:Replay) {
    const item=this.items.find(i=>same(i.file,file))
    if(item) {item.star=!item.star;this.#write()}
  }
}
