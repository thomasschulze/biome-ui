/** What the person says, as letters for the surface it lies on. Redrawn when it changes. */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu'
import { speechPlace } from './director.ts'
import type { Slope } from '../parts/print.ts'
import { T, type N } from '../tsl.ts'

const { vec2, texture, step } = T

const WIDE = 1024
const HIGH = 420
const SIZE = 104
let made: { g: CanvasRenderingContext2D; map: CanvasTexture } | null = null

const board = () => {
  if (made) return made
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = HIGH
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 8
  made = { g: canvas.getContext('2d') as CanvasRenderingContext2D, map }
  writeSpeech('')
  return made
}

export const writeSpeech = (text: string): void => {
  const { g, map } = board()
  g.fillStyle = '#000'
  g.fillRect(0, 0, WIDE, HIGH)
  g.fillStyle = '#fff'
  g.font = `600 ${SIZE}px "Hanken Grotesk"`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // The sunny pane on the table and the free wall beside the lamp are not equally wide.
  const wide = speechPlace.value ? 620 : 830
  const lines: string[] = []
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && g.measureText(`${last} ${word}`).width < wide) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  const shown = lines.slice(-3)
  shown.forEach((l, i) => g.fillText(l, WIDE / 2, HIGH / 2 + (i - (shown.length - 1) / 2) * SIZE * 1.2, WIDE - 20))
  map.needsUpdate = true
}

/** `size` is the height of a letter's line in metres, `stretch` its length on a surface seen at a flat angle. */
export const speech = (p: N, x: number, y: number, size: number, stretch: number, slope: Slope): N => {
  const px = size / SIZE
  const scale = vec2(WIDE * px, HIGH * px * stretch)
  const q = p.sub(vec2(x, y)).div(scale).add(0.5).toVar()
  const inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1))
  return texture(board().map, q.clamp(0, 1)).grad(slope.x.div(scale), slope.y.div(scale)).r.mul(inside)
}
