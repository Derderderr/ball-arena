export type Point = { x: number, y: number }
export type Segment = { a: Point, b: Point, radius: number }
// For half-grid contacts, nearest-even is invariant under horizontal
// reflection. Allow only roundoff around a tie (less than 2e-13 units).
export function snap(n:number) {
  const scaled=n*60000
  const lower=Math.floor(scaled)
  if(Math.abs(scaled-lower-.5)<1e-8) return (lower+(lower&1))/60000
  return Math.round(scaled)/60000
}
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi,n))
export const add = (p: Point, v: Point, s = 1): Point => ({x:p.x+v.x*s,y:p.y+v.y*s})
export const sub = (p: Point, q: Point): Point => ({x:p.x-q.x,y:p.y-q.y})
export const dot = (p: Point, q: Point) => p.x*q.x+p.y*q.y
export const length = (p: Point) => Math.sqrt(dot(p,p))
export const distance = (p: Point,q: Point) => length(sub(p,q))
export function direction(p: Point,q: Point): Point {
  const v = sub(q,p)
  const d = length(v)
  return d ? {x:v.x/d,y:v.y/d} : {x:1,y:0}
}

// Rotate by a signed half-turn at most. Fixed arithmetic avoids relying on
// platform-specific library approximations for persistent combat state.
export function rotate(v: Point, radians: number): Point {
  let angle = radians / 4
  const a = angle * angle
  let s = angle * (1 - a/6*(1-a/20*(1-a/42*(1-a/72*(1-a/110*(1-a/156))))))
  let c = 1 - a/2*(1-a/12*(1-a/30*(1-a/56*(1-a/90*(1-a/132)))))
  for (let j=0; j<2; j++) [s,c] = [2*s*c, c*c-s*s]
  return {x:v.x*c-v.y*s, y:v.x*s+v.y*c}
}

export function segmentDistance(p: Point, a: Point, b: Point) {
  const v = sub(b,a)
  const f = dot(v,v) ? clamp(dot(sub(p,a),v)/dot(v,v),0,1) : 0
  return distance(p, add(a,v,f))
}

// Earliest contact of two translating circles, represented in relative space.
// Return time within this step, not the nearest target at the end of the step.
export function contact(delta: Point, motion: Point, radius: number): number | null {
  const c = dot(delta,delta)-radius*radius
  if (c<=0) return 0
  const a = dot(motion,motion), b = dot(delta,motion)
  if (b>=0 || !a) return null
  const disc = b*b-a*c
  if (disc<0) return null
  const time = c/(-b+Math.sqrt(disc))
  return time<=1 ? time : null
}

export function intercept(delta: Point, velocity: Point, speed: number) {
  const a = dot(velocity,velocity)-speed*speed, b = dot(delta,velocity)
  const c = dot(delta,delta), disc = b*b-a*c
  if (disc < 0) return delta
  const denom = -b+Math.sqrt(disc)
  return denom>0 ? add(delta,velocity,c/denom) : delta
}

// Bound how far either endpoint can move in half an interval. Recursively
// refine only intervals which could reach the target. The blade and the body
// are evaluated at the same instant, even for a fast crossing between ticks.
export function sweptHit(
  blade: (fraction: number) => Segment, start: Point, motion: Point,
  radius: number, bladeTravel: number
): boolean {
  const relativeSpeed = length(motion) + bladeTravel
  function check(mid: number, half: number): boolean {
    const {a,b,radius: thickness} = blade(mid)
    const clearance = segmentDistance(add(start,motion,mid),a,b) - thickness - radius
    if (clearance<=0) return true
    if (clearance>half*relativeSpeed) return false
    if (half*relativeSpeed<1/60000) return true
    const next = half/2
    return check(mid-next,next) || check(mid+next,next)
  }
  return check(.5,.5)
}
