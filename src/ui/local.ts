import { matchScreen } from './match.ts'

const update=matchScreen()
function frame(time:number) {
  update(time)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
