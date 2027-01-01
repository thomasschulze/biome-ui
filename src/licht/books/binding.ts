/** What is stamped in gold on the binding: the spine and, beside it, the front board. */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu'
import type { Book } from './texts.ts'

/** How much of the picture belongs to the spine. */
export const SPINE = 0.25
const WIDE = 768
const HIGH = 1024

export const stamp = (book: Book, t: number, h: number, d: number): CanvasTexture => {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = HIGH
  const g = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
  g.textRendering = 'geometricPrecision'
  g.fillStyle = '#000'
  g.fillRect(0, 0, WIDE, HIGH)
  g.fillStyle = g.strokeStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const [T, H, D] = [t * 10000, h * 10000, d * 10000]

  // Spine: fine double rules at head and foot, the title read from below as on German spines, a small star between.
  g.setTransform((WIDE * SPINE) / T, 0, 0, HIGH / H, 0, 0)
  for (const at of [95, 110, 260, 268]) {
    g.fillRect(0, at, T, at === 110 ? 9 : 4)
    g.fillRect(0, H - at, T, at === 110 ? 9 : 4)
  }
  const star = (x: number, y: number, r: number) => {
    g.beginPath()
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      const q = i % 4 === 0 ? r : i % 2 ? r * 0.22 : r * 0.55
      g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q)
    }
    g.fill()
  }
  star(T / 2, 188, 48)
  star(T / 2, H - 184, 48)
  g.save()
  g.translate(T / 2, H / 2)
  g.rotate(-Math.PI / 2)
  const size = Math.min(135, T * 0.47)
  g.font = `400 ${size}px Newsreader`
  const line = book.title === book.short ? book.title : `${book.short}  ·  ${book.title}`
  const room = H - 660
  const long = g.measureText(line).width
  // Stamped type is heavy: it has to hold in cloth.
  g.lineWidth = size * 0.035
  const narrow = Math.min(1, room / long)
  g.scale(narrow, 1)
  g.fillText(line, 0, size * 0.06)
  g.strokeText(line, 0, size * 0.06)
  g.restore()

  // Front board: a frame, the title and the author.
  g.setTransform((WIDE * (1 - SPINE)) / D, 0, 0, HIGH / H, WIDE * SPINE, 0)
  const [l, r] = [150, D - 90]
  g.lineWidth = 9
  g.strokeRect(l, 90, r - l, H - 180)
  g.lineWidth = 3.5
  g.strokeRect(l + 28, 118, r - l - 56, H - 236)
  for (const [x, y] of [[l + 75, 165], [r - 75, 165], [l + 75, H - 165], [r - 75, H - 165]] as const) star(x, y, 30)
  const middle = (l + r) / 2
  const put = (text: string, y: number, size: number) => {
    g.font = `400 ${size}px Newsreader`
    g.lineWidth = size * 0.025
    const narrow = Math.min(1, (r - l - 170) / g.measureText(text).width)
    g.font = `400 ${size * narrow}px Newsreader`
    g.fillText(text, middle, y)
    g.strokeText(text, middle, y)
  }
  put(book.title, H * 0.33, 125)
  put(book.author, H * 0.33 + 130, 60)
  star(middle, H * 0.62, 95)
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 8
  return map
}
