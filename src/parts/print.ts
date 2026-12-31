/** Words that lie on a surface: as ink for its shader, 0 to 1. */
import { letter } from './Word.tsx'
import { T, type N } from '../tsl.ts'

const { vec2, texture, step } = T

export interface Print {
  text: string
  font: string
  spacing?: number
  /** Middle of the words on the surface, in its own two axes, and the height of a line across them. */
  x: N
  y: N
  size: number
  /** How much longer the letters are across than along, against the flat angle they are seen at. */
  stretch: number
  shown: N
}

/** How the place changes from pixel to pixel: has to be given where the words are drawn only in part of the picture. */
export interface Slope {
  x: N
  y: N
}

/** `p` in metres on the surface: x along the words, y from their foot to their head. */
export const printed = (p: N, { text, font, spacing = 0, x, y, size, stretch, shown }: Print, shift: N = vec2(0, 0), slope?: Slope): N => {
  const { map, ratio } = letter(text, font, { spacing })
  const lines = text.split('\n').length
  const height = (size * (1.2 * lines + 0.45)) / 1.2
  const q = p.add(shift).sub(vec2(x, y)).div(vec2(height * ratio, height * stretch)).add(0.5).toVar()
  const inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1))
  const ink = texture(map, q.clamp(0, 1))
  const scale = vec2(height * ratio, height * stretch)
  return (slope ? ink.grad(slope.x.div(scale), slope.y.div(scale)) : ink).r.mul(inside).mul(shown)
}
