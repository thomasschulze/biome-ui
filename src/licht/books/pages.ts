/**
 * The printed pages of the open book, set as an old volume of poems: verse on its own axis, prose justified, wide margins,
 * numbers at the foot. One sheet of eight pages is drawn for the book that is open, and where each word stands on them.
 */
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu'
import type { Book } from './texts.ts'

/** Pages beside and above each other in the picture, and pixels of one. */
export const SHEETS = { across: 4, down: 2 } as const
const CELL = { wide: 880, high: 1280 }
/** Tenths of a millimetre. */
const MARGIN = { inner: 170, outer: 200, top: 250, foot: 290 }
/** Which page of the picture is what: the text begins at 0, the title page and pages that only fly by are at the end. */
export const TITLE = 7
const FILL = 6

export interface Spot {
  page: number
  /** From the left and from the foot of the page, 0 to 1. */
  u: number
  v: number
}
export interface Printed {
  /** For each word that is read, in order. */
  words: Spot[]
  /** Pages with text, always an even number: what lies open together. */
  pages: number
  /** What the falling leaves show. */
  fill: number[]
}

interface Line {
  words: string[]
  x: number
  size: number
  font: string
  /** Stretched to the full width. */
  full: number
  drop: number
}

const serif = (size: number) => `400 ${size}px Newsreader`

let sheet: { g: CanvasRenderingContext2D; map: CanvasTexture } | null = null
const surface = () => {
  if (sheet) return sheet
  const canvas = document.createElement('canvas')
  canvas.width = CELL.wide * SHEETS.across
  canvas.height = CELL.high * SHEETS.down
  const g = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
  g.textRendering = 'geometricPrecision'
  const map = new CanvasTexture(canvas)
  map.colorSpace = NoColorSpace
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 16
  return (sheet = { g, map })
}
export const pageMap = (): CanvasTexture => surface().map

/** Draws the pages of a book of this size, in metres. */
export const print = (book: Book, wide: number, high: number): Printed => {
  const { g, map } = surface()
  const [W, H] = [wide * 10000, high * 10000]
  const room = W - MARGIN.inner - MARGIN.outer
  const words: Spot[] = []
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = '#000'
  g.fillRect(0, 0, g.canvas.width, g.canvas.height)
  g.fillStyle = g.strokeStyle = '#fff'
  g.lineJoin = 'round'
  const on = (page: number) => g.setTransform(CELL.wide / W, 0, 0, CELL.high / H, (page % SHEETS.across) * CELL.wide, Math.floor(page / SHEETS.across) * CELL.high)
  // The inner margin is narrower, and the left page is the even one.
  const left = (page: number) => (page % 2 ? MARGIN.inner : MARGIN.outer)
  const number = (page: number, n: number) => {
    on(page)
    g.textAlign = 'center'
    g.font = serif(36)
    g.fillText(`${n}`, left(page) + room / 2, H - 150)
  }

  let page = -1
  let y = 0
  const numberOf = 36
  const start = () => {
    page++
    y = MARGIN.top
    number(page, numberOf + page)
  }
  const put = (line: Line, read: boolean) => {
    if (y + line.drop > H - MARGIN.foot) start()
    y += line.drop
    on(page)
    g.textAlign = 'left'
    g.font = line.font
    const gap = g.measureText(' ').width
    const long = line.words.reduce((n, w) => n + g.measureText(w).width, 0)
    const between = line.full ? (line.full - long) / Math.max(1, line.words.length - 1) : gap
    let x = left(page) + line.x
    for (const w of line.words) {
      const own = g.measureText(w).width
      g.fillText(w, x, y)
      // Lead type bites into the paper: a little heavier than the same letter on a screen.
      g.lineWidth = line.size * 0.022
      g.strokeText(w, x, y)
      if (read) words.push({ page, u: (x + own / 2) / W, v: 1 - (y - line.size * 0.25) / H })
      x += own + between
    }
  }
  const broken = (text: string, font: string, width: number, indent: number): string[][] => {
    g.font = font
    const lines: string[][] = []
    let now: string[] = []
    for (const w of text.split(' ').filter(Boolean)) {
      if (now.length && g.measureText([...now, w].join(' ')).width > width - (lines.length ? 0 : indent)) {
        lines.push(now)
        now = []
      }
      now.push(w)
    }
    lines.push(now)
    return lines
  }

  for (const piece of book.pieces) {
    start()
    const verses = piece.text.split('\n')
    const prose = !piece.text.includes('\n')
    on(page)
    const title = broken(piece.title, serif(74), room, 0)
    y += 30
    for (const words of title) {
      const text = words.join(' ')
      g.font = serif(74)
      put({ words, x: (room - g.measureText(text).width) / 2, size: 74, font: serif(74), full: 0, drop: 84 }, true)
    }
    // A short rule, as printers set it below a title.
    on(page)
    g.fillRect(left(page) + room / 2 - 75, y + 52, 150, 3)
    y += 92
    if (prose) {
      const size = 47
      const indent = 60
      const lines = broken(piece.text, serif(size), room, indent)
      lines.forEach((words, i) => put({ words, x: i ? 0 : indent, size, font: serif(size), full: i === lines.length - 1 ? 0 : room - (i ? 0 : indent), drop: size * 1.46 }, true))
      continue
    }
    g.font = serif(100)
    const longest = Math.max(...verses.map((v) => g.measureText(v).width)) / 100
    const size = Math.max(43, Math.min(54, room / longest))
    // All verses of a poem begin below each other; the block as a whole stands in the middle.
    const x = Math.max(0, (room - longest * size) / 2)
    for (const [i, verse] of verses.entries()) {
      if (!verse) {
        y += size * 0.85
        // A stanza that would be torn apart goes over the page as a whole.
        const stanza = verses.slice(i + 1).findIndex((v) => !v)
        const rows = stanza < 0 ? verses.length - i - 1 : stanza
        if (y + Math.min(rows, 8) * size * 1.5 > H - MARGIN.foot) y = H
        continue
      }
      for (const [k, words] of broken(verse, serif(size), room - x, 0).entries()) put({ words, x: x + (k ? size * 1.6 : 0), size, font: serif(size), full: 0, drop: size * 1.5 }, true)
    }
  }
  const pages = page + 1 + ((page + 1) % 2)

  // Pages that only fly by: more of the same hand, in another order. Left ones are taken from the first piece and right ones
  // from the others, so that no text stands beside itself when the last leaf falls.
  const fill: number[] = []
  const stanzasOf = (pieces: Book['pieces']) => pieces.flatMap((p) => (p.text.includes('\n') ? p.text.split('\n\n') : (p.text.match(/[^.]+\./g) ?? [])))
  const sides = [stanzasOf(book.pieces.slice(0, 1)), stanzasOf(book.pieces.length > 1 ? book.pieces.slice(1) : book.pieces)]
  for (let at = pages; at <= FILL; at++) {
    const stanzas = sides[fill.length % 2] as string[]
    fill.push(at)
    page = at
    y = MARGIN.top + 40 * (at % 2)
    number(at, 20 + at)
    const font = serif(44)
    for (let k = 0; k < stanzas.length; k++) {
      const lines = (stanzas[(k + at * 2 + 1) % stanzas.length] as string).split('\n').flatMap((v) => broken(v, font, room, 0))
      if (y + lines.length * 65 > H - MARGIN.foot) break
      for (const words of lines) put({ words, x: 0, size: 44, font, full: 0, drop: 65 }, false)
      y += 42
    }
  }
  on(TITLE)
  g.textAlign = 'center'
  g.font = serif(58)
  const middle = left(TITLE) + room / 2
  g.fillText(book.author, middle, H * 0.24, room)
  g.font = serif(112)
  g.fillText(book.title, middle, H * 0.38, room)
  g.fillRect(middle - 110, H * 0.43, 220, 3)
  g.fillRect(middle - 70, H * 0.43 + 12, 140, 3)
  map.needsUpdate = true
  return { words, pages, fill }
}
