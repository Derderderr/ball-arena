import { Worker } from 'node:worker_threads'
import { capacity } from './capacity.mjs'

const spawn=scene=>new Worker(new URL('./worker.mjs',import.meta.url),{workerData:scene})

// One FIFO for all tables in this process. A posted result may be used immediately,
// but the slot stays occupied until the thread actually exits (also on terminate).
export function workerQueue(limit,create=spawn) {
  if(!Number.isSafeInteger(limit) || limit<1) throw RangeError('Invalid worker limit')
  const pending=[]
  let active=0
  function pump() {
    while(active<limit && pending.length) {
      const item=pending.shift()
      try {item.job=create(item.scene)}
      catch {item.fail();continue}
      active++
      let settled=false
      function finish(callback,data) {
        if(settled || item.cancelled) return
        settled=true
        callback(data)
      }
      item.job.once('message',data=>finish(item.done,data))
      item.job.once('error',()=>finish(item.fail))
      item.job.once('exit',()=>{
        item.job=undefined
        active--
        finish(item.fail)
        pump()
      })
    }
  }
  return (scene,done,fail)=>{
    const item={scene,done,fail}
    pending.push(item)
    pump()
    return ()=>{
      if(item.cancelled) return
      item.cancelled=true
      const index=pending.indexOf(item)
      if(index!==-1) pending.splice(index,1)
      else item.job?.terminate()
    }
  }
}
export const workerLimit=capacity().workers
export const launchBattle=workerQueue(workerLimit)
