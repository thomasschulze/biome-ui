/** Letters of light on the wall beside the books: the lines that are read, and a short note above the row. */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu'

/** Metres on the wall. `room` is how long a line may be, `x` where it begins, `top` where the uppermost line has its head. */
export const TEXT = { x: -0.452, top: 0.767, pitch: 0.0525, size: 0.029, room: 0.585 } as const
export const ROWS = 8
/** Pixels for a metre. */
const FINE = 1820
const PAD = 14
export const SHEET = { wide: 1120, high: Math.round(TEXT.pitch * FINE) * ROWS }
export const NOTE = { wide: 960, high: 200, y: 0.716 } as const
export const metres = (px: number): number => px / FINE
export const LEFT = metres(PAD)
const font = (size: number, weight = 600) => `${weight} ${size * FINE}px "Hanken Grotesk"`

const make = (wide: number, high: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = wide
  canvas.height = high
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  const g = canvas.getContext('2d') as CanvasRenderingContext2D
  g.fillRect(0, 0, wide, high)
  return { g, map }
}
let boards: Record<'sheet' | 'note', ReturnType<typeof make>> | null = null
export const board = () => (boards ??= { sheet: make(SHEET.wide, SHEET.high), note: make(NOTE.wide, NOTE.high) })

export const wide = (text: string): number => {
  const { g } = board().sheet
  g.font = font(TEXT.size)
  return metres(g.measureText(text).width)
}

export const writeLine = (line: number, text: string): void => {
  const { g, map } = board().sheet
  const high = SHEET.high / ROWS
  const y = (line % ROWS) * high
  g.fillStyle = '#000'
  g.fillRect(0, y, SHEET.wide, high)
  g.fillStyle = '#fff'
  g.font = font(TEXT.size)
  g.textBaseline = 'middle'
  g.fillText(text, PAD, y + high / 2)
  map.needsUpdate = true
}

/** One or two lines, the second one smaller. Returns how wide they are. */
export const writeNote = (text: string): number => {
  const { g, map } = board().note
  g.fillStyle = '#000'
  g.fillRect(0, 0, NOTE.wide, NOTE.high)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const lines = text.split('\n')
  let widest = 0
  lines.forEach((l, i) => {
    g.font = i ? font(0.0235, 500) : font(0.032)
    widest = Math.max(widest, Math.min(NOTE.wide - 20, g.measureText(l).width))
    g.fillText(l, NOTE.wide / 2, NOTE.high * (lines.length === 1 ? 0.5 : i ? 0.74 : 0.29), NOTE.wide - 20)
  })
  map.needsUpdate = true
  return metres(widest)
}
