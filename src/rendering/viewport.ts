import { snap } from '../simulation/geometry.ts'
import { field } from '../content/config.ts'

// Transparent bleed for helmets, bars and weapons at arena boundaries.
// Pointer input and drawing share the same origin and units.
export const view={
  get left(){return field.width/30},
  get top(){return this.left*1.5},
  get width(){return this.left*32},
  get height(){return this.left*14.5}
}

export function toField(rect:DOMRect,x:number,y:number) {
  return {
    x:snap((x-rect.left)*view.width/rect.width-view.left),
    y:snap((y-rect.top)*view.height/rect.height-view.top)
  }
}
