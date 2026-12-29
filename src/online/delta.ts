// A singleton array replaces a value. Objects patch existing keys. Deletion
// replaces the parent, so optional fields cannot linger on the client.
type Patch=[unknown] | {[key:string]:Patch}
type Fields=Record<string,unknown>
export function difference(before:unknown,after:unknown):Patch|undefined {
  if(before===after) return
  if(!before || !after || typeof before!=='object' || typeof after!=='object' ||
     Array.isArray(before)!==Array.isArray(after)) return [after]
  if(Array.isArray(before) && before.length!==(after as unknown[]).length) return [after]
  for(const key of Object.keys(before)) if(!Object.hasOwn(after,key)) return [after]
  let changes:Record<string,Patch>|undefined
  for(const [key,value] of Object.entries(after)) {
    const part=difference((before as Fields)[key],value)
    if(part) (changes??={})[key]=part
  }
  return changes
}

function apply(before:unknown,patch:Patch):unknown {
  if(Array.isArray(patch)) return patch[0]
  const next=Array.isArray(before)?before.slice():{...before as Fields}
  for(const [key,part] of Object.entries(patch)) {
    ;(next as Fields)[key]=apply((before as Fields)[key],part)
  }
  return next
}

type State={type:'state',game:string,seq:number,view:{phase:string,round:number}}
type Delta={type:'delta',game:string,seq:number,base:number,patch:Patch}
export function decoder(request:()=>void) {
  let last:State|undefined,waiting=false
  return (packet:State|Delta)=>{
    if(last && (packet.game!==last.game || packet.seq<=last.seq)) return
    if(packet.type==='delta') {
      if(!last || packet.base!==last.seq || waiting) {
        if(!waiting) request()
        waiting=true
        return
      }
      last=apply(last,packet.patch) as State
    } else {
      last=packet
      waiting=false
    }
    return last
  }
}
