/** The day as places on the stream, and the sun that shines on it. Metres; see room/places.ts. */
import { Vector3 } from 'three/webgpu'
import { TABLE, WINDOW } from '../room/places.ts'
import { T, type N } from '../tsl.ts'

const { vec3, smoothstep, step } = T

export const HALF = 0.68
export const HEIGHT = 0.63
export const DEPTH = -1.83
/** The three appointments lie where the sun falls through the two panes, beside the shadow of the bar between them. */
export const xOf = (hour: number): number => (hour - 12) * 0.11 - 0.1

export const EVENTS = [
  { hour: 9.5, text: '9:30\nZahnarzt', r: 0.044 },
  { hour: 12, text: 'Mittag\nmit Anna', r: 0.050 },
  { hour: 15.2, text: '15 Uhr\nBesprechung', r: 0.060 },
] as const
export const RAIN = xOf(15.2)
/** How far the rain draws aside for somebody who leaves earlier. */
export const ASIDE = 0.2
/** The day grows from where the living light meets the table. */
export const SEED = 0.12

/** Towards the sun: the same as in scripts/room/room.py. */
export const SUN = new Vector3(0.09, 1.49, -2.4).normalize()
/** Where the light through a point of the stream meets the table. */
export const CAST = { x: (-SUN.x / SUN.y) * (HEIGHT - TABLE.y), z: DEPTH - (SUN.z / SUN.y) * (HEIGHT - TABLE.y) }

/** 1 where the sun (by default that of now) reaches a point through the window, 0 in the shadow of the wall. */
export const inBeam = (p: N, soft = 0.03, sun: N = vec3(SUN.x, SUN.y, SUN.z)): N => {
  const s = p.z.sub(-3.95).div(sun.z.negate())
  const at = p.add(sun.mul(s))
  const x = at.x.sub(WINDOW.x).abs()
  const bar = smoothstep(0.02, 0.02 + soft, x)
  return smoothstep(0.52 + soft, 0.52 - soft, x).mul(smoothstep(0.86 - soft, 0.86 + soft, at.y)).mul(smoothstep(2.12 + soft, 2.12 - soft, at.y)).mul(bar).mul(step(0, s))
}
