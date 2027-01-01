/** Where the stream is, for the processor: the same curves as `middle` and `thick` in water.ts. Keep both alike. */
import { TABLE } from '../room/places.ts'
import { CAST, DEPTH, EVENTS, HALF, HEIGHT, xOf } from './day.ts'

const { sin, min, max } = Math
const smooth = (a: number, b: number, x: number): number => {
  const k = min(1, max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** Height and depth of its middle. */
export const middleAt = (x: number, life: number, open: number): [y: number, z: number] => {
  const up = smooth(0, 0.4, open)
  const low = TABLE.y + 0.004
  return [
    low + (HEIGHT - low) * up + (sin(x * 4 + life * 0.7) * 0.014 + sin(x * 9.3 - life) * 0.006) * up,
    DEPTH + sin(x * 3.1 + 1 + life * 0.3) * 0.03 * open + (1 - up) * (CAST.z - DEPTH),
  ]
}

/** Half its thickness. */
export const bodyAt = (x: number, life: number, open: number): number => {
  const slow = sin(x * 13 - life * 0.9 + sin(x * 5.3 + life * 0.31) * 1.4)
  let r = 0.0235 + slow * 0.0062 + sin(x * 29 - life * 2.1) * 0.003 + sin(x * 52 - life * 3.3 + slow) * 0.0016
  for (const e of EVENTS) r += Math.exp(-(((x - xOf(e.hour)) / (e.r * 1.15)) ** 2)) * (e.r - 0.022) * smooth(0.35, 0.95, open)
  const half = HALF * open
  const end = max(0, half - Math.abs(x))
  const body = smooth(0, 0.3, end + slow * 0.03)
  const bead = (sin(end * 74 + life * 1.2) * 0.5 + 0.5) ** 3 * 0.0042
  return (r * body * 0.95 + (0.0022 + bead) * (1 - body)) * smooth(0, 0.02, end) * smooth(0, 0.12, open)
}
