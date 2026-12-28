// Address each stream independently, so changing one draw cannot shift battle seeds.
export function stream(seed:number,index:number) {
  let state=(seed+Math.imul(index,0x9e3779b9))>>>0
  return ()=>{
    state=(state+0x6d2b79f5)>>>0
    let x=Math.imul(state^(state>>>15),1|state)
    x^=x+Math.imul(x^(x>>>7),61|x)
    return ((x^(x>>>14))>>>0)/4294967296
  }
}
