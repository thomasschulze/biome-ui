/** The way to the door, as light on the floor. */
import { now } from '../story/story.ts'
import { WAY } from '../room/places.ts'
import { T, type N } from '../tsl.ts'

const { float, smoothstep } = T

export interface OnWay {
  /** Share of the way, 0 at the person. */
  s: N
  /** Metres beside its middle. */
  off: N
  /** 1 where the way is already there, on the floor only. */
  there: N
  /** The moving front of it. */
  head: N
}

export const onWay = (p: N, height = 0.05): OnWay => {
  const s = p.z.sub(WAY.from).div(WAY.to - WAY.from).toVar()
  const k = s.sub(0.25).div(0.55).clamp(0, 1).toVar()
  const middle = float(WAY.x0).add(k.mul(k).mul(float(3).sub(k.mul(2))).mul(WAY.x1 - WAY.x0))
  const floor = smoothstep(height, height * 0.6, p.y)
  const front = now.way.mul(1.15)
  return {
    s,
    off: p.x.sub(middle).toVar(),
    there: smoothstep(front, front.sub(0.12), s).mul(smoothstep(0, 0.06, s)).mul(floor).mul(now.way.min(0.15).div(0.15)).toVar(),
    head: s.sub(front.sub(0.08)).div(0.07).pow(2).negate().exp().mul(floor).mul(smoothstep(0, 0.05, now.way)).toVar(),
  }
}
