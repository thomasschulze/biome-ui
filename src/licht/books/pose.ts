/**
 * One of our books as a body: boards that turn on their joints, a round spine, two blocks of leaves that curve into the
 * fold, and a few single leaves that fall over one after the other. Nothing is played back: each moment follows from how
 * far the book is on its way, so it can turn round anywhere.
 *
 * Metres. Own axes: x across the page, y up along the spine, z out of the page; the back board lies in the plane z = 0
 * and turns at x = 0. Everything is drawn in the plane (x, z) and pulled up to its height.
 */
import { BufferAttribute, BufferGeometry, MathUtils, Quaternion, Vector3, type Object3D } from 'three/webgpu'
import { TITLE } from './pages.ts'
import row from './row.json'

/** Seconds from the shelf to the open book. */
export const WAY = 5.2
/** What a corner of the binding, or of the paper, belongs to. */
export const CLOTH = { board: 0, spine: 1, inside: 2, edge: 3 } as const
export const PAPER = { page: 0, edge: 1, band: 2 } as const

const BOARD = 0.0026
/** How far the boards stand out over the leaves. */
const SQUARE = 0.0035
const JOINT = 0.0055
/** Degrees the book leans back on the row, and the boards are lifted towards the reader: right, left. Also in scripts/room/books.py. */
const LEAN = 18
const LIFT = { right: 4, left: 7 }
/** Where the middle of the open book is. */
const MIDDLE = 0.42
/** Share of the leaves that lies on the left. */
const SHARE = 0.44
/** Where the warm light comes from, seen from the book: beside the lamp, over the table. */
export const FROM = new Vector3(-0.66, 0.30, 0.69).normalize()

/** Corners along a page. A leaf has the same ones as the block, so that it lies close on it. */
const ALONG = 22
const ROWS = 5
/** When each leaf starts, in seconds after the first, and how long it takes. Uneven, as no hand is a machine. */
const LEAVES = [[0, 0.95], [0.20, 0.86], [0.31, 0.82], [0.40, 0.80], [0.52, 0.78], [0.60, 0.80], [0.74, 0.84], [0.95, 0.98]] as const
/** A page with nothing on it. */
export const BLANK = 9
const SKEW = [0.16, -0.10, 0.13, 0.05, -0.12, 0.15, -0.06, 0.18]

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const soft = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a))
  return k * k * k * (k * (k * 6 - 15) + 10)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const turnedBy = (degrees: number) => MathUtils.degToRad(degrees)

interface Point {
  x: number
  z: number
}
interface Curve {
  points: Point[]
  /** Which way the line runs at each point. */
  ways: number[]
}

/** Corners and faces, written anew in the same order each time. */
class Skin {
  readonly geometry = new BufferGeometry()
  private readonly lists = { position: [] as number[], normal: [] as number[], uv: [] as number[], data: [] as number[] }
  private readonly index: number[] = []
  private count = 0
  private built = false

  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, a: number, b: number, c: number, d: number): void {
    const { position, normal, uv, data } = this.lists
    const i = this.count++
    position[i * 3] = x
    position[i * 3 + 1] = y
    position[i * 3 + 2] = z
    normal[i * 3] = nx
    normal[i * 3 + 1] = ny
    normal[i * 3 + 2] = nz
    uv[i * 2] = u
    uv[i * 2 + 1] = v
    data[i * 4] = a
    data[i * 4 + 1] = b
    data[i * 4 + 2] = c
    data[i * 4 + 3] = d
  }
  /** Joins the corners written last, `long` by `rows`, to a cloth. */
  join(long: number, rows: number, flip: boolean): void {
    if (this.built) return
    const first = this.count - long * rows
    for (let i = 0; i < long - 1; i++)
      for (let j = 0; j < rows - 1; j++) {
        const [a, b, c, d] = [first + i * rows + j, first + (i + 1) * rows + j, first + i * rows + j + 1, first + (i + 1) * rows + j + 1]
        if (flip) this.index.push(a, c, b, b, c, d)
        else this.index.push(a, b, c, b, d, c)
      }
  }
  done(): void {
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['data', 4]] as const) {
      const list = this.lists[name]
      const have = this.geometry.getAttribute(name) as BufferAttribute | undefined
      if (have) {
        have.array.set(list)
        have.needsUpdate = true
      } else this.geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size))
    }
    if (!this.built) this.geometry.setIndex(this.index)
    this.built = true
    this.count = 0
  }
}

/** How a leaf lies on its block: it rises out of the fold, bends over and sinks a little to its edge. */
const lying = (fold: Point, base: number, side: 1 | -1, rise: number, full: number, at: readonly number[]): Curve => {
  const wide = at[at.length - 1] as number
  const sink = 0.09 * full
  const reach = Math.max(0.006, Math.abs(rise) / 1.05)
  // A tight bend at the fold and a wide, flat one over the whole page.
  const bend = (s: number) => 0.84 * Math.exp(-s / reach) + 0.16 * Math.exp(-s / (reach * 5))
  const sunk = (s: number) => (sink * s) / wide
  // The bend it needs to end at the height of its block: nearly in line with that height, so a few steps find it.
  const ends = (start: number) => {
    let z = 0
    for (let i = 1; i < at.length; i++) {
      const [s0, s1] = [at[i - 1] as number, at[i] as number]
      const s = (s0 + s1) / 2
      z += Math.sin(start * bend(s) - sunk(s)) * (s1 - s0)
    }
    return z - rise
  }
  let [start, other] = [1, 0]
  let miss = ends(other)
  for (let i = 0; i < 4; i++) {
    const now = ends(start)
    if (Math.abs(now - miss) < 1e-9) break
    const next = MathUtils.clamp(start - (now * (start - other)) / (now - miss), -1.35, 1.35)
    other = start
    miss = now
    start = next
  }
  const way = (s: number) => base + side * (start * bend(s) - sunk(s))
  const points = [fold]
  for (let i = 1; i < at.length; i++) {
    const [s0, s1] = [at[i - 1] as number, at[i] as number]
    const last = points[i - 1] as Point
    const a = (way(s0) + way(s1)) / 2
    points.push({ x: last.x + Math.cos(a) * (s1 - s0), z: last.z + Math.sin(a) * (s1 - s0) })
  }
  return { points, ways: at.map(way) }
}

/** Lines that take light from a point: how much of the sky and of the warm light in the plane is left. */
const BINS = 24
const openness = (p: Point, normal: number, light: number, blockers: readonly Point[][]): [sky: number, key: number] => {
  let taken = 0
  const [cx, cz] = [Math.cos(normal), Math.sin(normal)]
  for (const line of blockers) {
    let [low, high, last, turn] = [9, -9, 0, 0]
    let begun = false
    for (const q of line) {
      const [dx, dz] = [q.x - p.x, q.z - p.z]
      if (dx * dx + dz * dz < 1e-8) continue
      const a = Math.atan2(cx * dz - cz * dx, cx * dx + cz * dz)
      if (begun) {
        if (a - last > Math.PI) turn -= 2 * Math.PI
        else if (a - last < -Math.PI) turn += 2 * Math.PI
      }
      begun = true
      last = a
      low = Math.min(low, a + turn)
      high = Math.max(high, a + turn)
    }
    const from = Math.max(0, Math.round((low / Math.PI + 0.5) * BINS))
    const to = Math.min(BINS, Math.round((high / Math.PI + 0.5) * BINS))
    for (let b = from; b < to; b++) taken |= 1 << b
  }
  let [sky, key, all] = [0, 0, 0]
  const towards = Math.atan2(Math.sin(light - normal), Math.cos(light - normal))
  for (let b = 0; b < BINS; b++) {
    const a = ((b + 0.5) / BINS - 0.5) * Math.PI
    // The warm light is as wide as the lit table: its shadows are soft.
    const near = 1 / (1 + ((a - towards) / 0.2) ** 2) ** 2
    all += near
    if (taken & (1 << b)) continue
    sky += Math.cos(a)
    key += near
  }
  return [(sky * Math.PI) / BINS / 2, all > 0.3 ? key / all : 0]
}

const spaced = (n: number, wide: number, power: number) => Array.from({ length: n }, (_, i) => (i / (n - 1)) ** power * wide)
/** A line with fewer points, for shadows. */
const thin = (line: readonly Point[]): Point[] => line.filter((_, i) => i % 3 === 0 || i === line.length - 1)

export interface Opening {
  /** 0 in the row, 1 open. */
  gone: number
  /** Which two pages lie open; between two numbers a leaf is turning. */
  spread: number
  fill: readonly number[]
}

export class Body {
  readonly binding = new Skin()
  readonly paper = new Skin()
  readonly wide: number
  readonly high: number
  private readonly size: { t: number; h: number; d: number }
  private last = ''
  private readonly along: number[]
  private readonly light = new Vector3()
  private readonly back = new Quaternion()

  constructor(size: { t: number; h: number; d: number }) {
    this.size = size
    this.wide = size.d - 0.0095
    this.high = size.h - SQUARE * 2
    this.along = spaced(ALONG, this.wide, 1.55)
  }

  /** A face pulled up from `low` to `high` along a line. */
  private wall(skin: Skin, line: Curve, side: 1 | -1, [low, high]: readonly [number, number], flip: boolean, corner: (i: number, v: number) => readonly [u: number, v: number, a: number, b: number, c: number, d: number]): void {
    line.points.forEach((p, i) => {
      const a = (line.ways[i] as number) + (side * Math.PI) / 2
      for (const v of [0, 1]) skin.corner(p.x, mix(low, high, v), p.z, Math.cos(a), 0, Math.sin(a), ...corner(i, v))
    })
    skin.join(line.points.length, 2, flip)
  }
  /** The flat end between two lines. */
  private lid(skin: Skin, a: readonly Point[], b: readonly Point[], y: number, up: 1 | -1, flip: boolean, corner: (i: number, v: number) => readonly [u: number, v: number, a: number, b: number, c: number, d: number]): void {
    a.forEach((p, i) => {
      const q = b[i] as Point
      skin.corner(p.x, y, p.z, 0, up, 0, ...corner(i, 0))
      skin.corner(q.x, y, q.z, 0, up, 0, ...corner(i, 1))
    })
    skin.join(a.length, 2, flip)
  }

  private shape({ gone, spread, fill }: Opening): void {
    const { t, h, d } = this.size
    const block = t - BOARD * 2
    const time = gone * WAY
    // The cover swings open, its weight pulls the spine along; then the leaves follow.
    const cover = soft(2.35, 3.45, time)
    const fallen = LEAVES.map(([at, long], i) => {
      const x = (time - 3.0 - at) / long
      if (x <= 0) return 0
      if (x < 1) return x * x * (3 - 2 * x) * 0.75 + x * 0.25 * x
      // The last one springs a little before it lies still.
      return i < LEAVES.length - 1 ? 1 : 1 - 0.035 * Math.exp((1 - x) * 5) * Math.sin((x - 1) * 9) ** 2
    })
    const base = Math.floor(spread)
    const turning = spread - base
    const share = (fallen.reduce((n, p) => n + p, 0) / LEAVES.length) * SHARE
    const flat = soft(0, 1, share / SHARE)
    const tilt = turnedBy(90) * (0.34 * cover + 0.56 * flat)
    const hinge: Point = { x: -block * Math.sin(tilt), z: block * Math.cos(tilt) }
    const right = turnedBy(LIFT.right) * flat
    const settle = time > 3.45 ? 0.03 * Math.exp((3.45 - time) * 5) * Math.sin((time - 3.45) * 11) ** 2 : 0
    const left = (Math.PI + Math.asin(Math.min(0.9, hinge.z / d)) - turnedBy(LIFT.left) * mix(0.4, 1, flat)) * (cover - settle)
    // Where the leaves that lie open come out of the back of the block.
    const fold: Point = { x: mix(0.0004, hinge.x * 0.50, soft(0, 0.8, share / SHARE)), z: mix(block, block * 0.13, Math.sqrt(clamp(share / SHARE)) * 0.25 + 0.75 * flat) }

    const rise = (from: Point, a: number, side: 1 | -1) => (fold.x - from.x) * -Math.sin(a) * side + (fold.z - from.z) * Math.cos(a) * side
    // The block on the left grows as leaves land on it.
    const landed = fallen.reduce((n, p) => n + soft(0.7, 1, p), 0) / LEAVES.length
    const thick = { right: block * (1 - share), left: block * SHARE * (gone < 1 ? landed : 1) }
    const flatTo = (q: number) => clamp(q / 0.006) * clamp(share / SHARE + 0.02)
    const page = {
      right: lying(fold, right, 1, thick.right - rise({ x: 0, z: 0 }, right, 1), flatTo(thick.right), this.along),
      left: lying(fold, left, -1, thick.left - rise(hinge, left, -1), flatTo(thick.left), this.along),
    }

    // --- leaves in the air ---
    interface Flying {
      curves: Curve[]
      front: number
      back: number
    }
    const flying: (Flying | null)[] = LEAVES.map(() => null)
    const first = fallen.findIndex((p) => p <= 0)
    // How far each corner of the leaf after this one is: an earlier leaf is never behind a later one.
    let after: number[][] = []
    const bend = (w: number, skew: number, over: readonly [number, number]): Curve[] => {
      const before = after
      after = []
      return Array.from({ length: ROWS }, (_, j) => {
        const row = j / (ROWS - 1) - 0.5
        const lift = Math.sin(Math.PI * clamp(w))
        // Picked up at its outer edge, which leads; then the air holds that edge back.
        const lead = 0.62 * lift * Math.cos(Math.PI * (w * 0.75 + 0.16))
        const share = this.along.map((s, k) => {
          const u = s / this.wide
          return Math.max(before[j]?.[k] ?? 0, clamp(w + lead * (u - 0.30) + skew * lift * row * (0.35 + u)))
        })
        after.push(share)
        const ways = share.map((k, i) => mix(page.right.ways[i] as number, page.left.ways[i] as number, k))
        const points = [fold]
        for (let i = 1; i < ways.length; i++) {
          const a = ((ways[i - 1] as number) + (ways[i] as number)) / 2
          const step = (this.along[i] as number) - (this.along[i - 1] as number)
          const p = points[i - 1] as Point
          points.push({ x: p.x + Math.cos(a) * step, z: p.z + Math.sin(a) * step })
        }
        // It lies on the others: a hair's breadth above them, on the side that looks out.
        const above = points.map((p, i) => {
          const k = share[i] as number
          const [a, high] = [(ways[i] as number) + Math.PI / 2, mix(over[0], -over[1], k)]
          return { x: p.x + Math.cos(a) * high, z: p.z + Math.sin(a) * high }
        })
        return { points: above, ways }
      })
    }
    const shown = { left: base * 2, right: base * 2 + 1 }
    if (gone < 1 && gone > 0) {
      // An even number of them, so that left pages stay left.
      const fills = fill.length & ~1 || 1
      const backOf = (i: number) => (i < 0 ? BLANK : i === LEAVES.length - 1 ? base * 2 : (fill[(i * 2) % fills] as number))
      shown.left = backOf(fallen.findLastIndex((p) => p >= 0.97))
      for (let i = LEAVES.length - 1; i >= 0; i--) {
        const p = fallen[i] as number
        const settled = p >= 0.9999 && (fallen[i + 1] ?? 0) >= 0.97
        if ((p <= 0 && i !== first) || settled) continue
        flying[i] = {
          curves: bend(p, SKEW[i] as number, [0.00014 * (LEAVES.length - i), 0.00014 * (i + 1)]),
          front: i ? (fill[(i * 2 - 1) % fills] as number) : TITLE,
          back: backOf(i),
        }
      }
    }
    else if (turning > 0) {
      flying[0] = { curves: bend(soft(0, 1, turning), 0.20, [0.0003, 0.0003]), front: shown.right, back: shown.left + 2 }
      shown.right += 2
    }

    // --- light and shadow between the leaves ---
    const towards = Math.atan2(this.light.z, this.light.x)
    const middle = ROWS >> 1
    const board = (from: Point, a: number): Point[] => [from, { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d }]
    const shadows = {
      right: thin(page.right.points),
      left: thin(page.left.points),
      cover: board(hinge, left),
      leaves: flying.map((f) => f && thin((f.curves[middle] as Curve).points)),
    }
    const closed = cover <= 0
    const light = (line: Curve, side: 1 | -1, others: Point[][], every = 1) => {
      const found = (i: number): [number, number] => (closed ? [0.25, 0] : openness(line.points[i] as Point, (line.ways[i] as number) + (side * Math.PI) / 2, towards, others))
      // In the air every third corner will do.
      const some = Array.from({ length: (ALONG - 1) / every + 1 }, (_, i) => found(i * every))
      let lit = line.points.map((_, i): [number, number] => {
        const [a, b, k] = [some[Math.floor(i / every)] as [number, number], some[Math.ceil(i / every)] as [number, number], (i / every) % 1]
        return [mix(a[0], b[0], k), mix(a[1], b[1], k)]
      })
      // Paper passes light on: the shade in the fold has no hard border.
      for (let n = 0; n < 2; n++)
        lit = lit.map(([a, b], i) => {
          const [l, r] = [lit[Math.max(0, i - 1)] as [number, number], lit[Math.min(ALONG - 1, i + 1)] as [number, number]]
          return [a / 2 + (l[0] + r[0]) / 4, b / 2 + (l[1] + r[1]) / 4]
        })
      return lit
    }
    const air = (but: number) => shadows.leaves.filter((l, i): l is Point[] => l !== null && i !== but)

    const [low, high] = [SQUARE, h - SQUARE]
    const { paper, binding } = this
    const has = thick.left > 0.0002
    for (const side of ['right', 'left'] as const) {
      const r = side === 'right'
      const s = r ? 1 : -1
      const from = r ? { x: 0, z: 0 } : hinge
      const a = r ? right : left
      const line = page[side]
      const lit = light(line, s, [r ? shadows.left : shadows.right, ...(r || cover < 1 ? [shadows.cover] : []), ...air(-1)])
      const here = r || has
      const top: Curve = here ? line : { points: line.points.map(() => from), ways: line.ways }
      // Before the first leaf falls, the left side is only the inside of the cover.
      this.wall(paper, top, s, [low, high], !r, (i, v) => {
        const u = (this.along[i] as number) / this.wide
        const [sky, key] = lit[i] as [number, number]
        return [r ? u : 1 - u, v, PAPER.page, shown[side], sky, key]
      })
      const under = this.along.map((q): Point => (here ? { x: from.x + Math.cos(a) * (q + 0.0006), z: from.z + Math.sin(a) * (q + 0.0006) } : from))
      const end = top.points[ALONG - 1] as Point
      const foot = under[ALONG - 1] as Point
      const slope = Math.atan2(end.z - foot.z, end.x - foot.x)
      this.wall(paper, { points: [foot, end], ways: [slope, slope] }, r ? -1 : 1, [low, high], r, (i, v) => [v * this.high, i * thick[side], PAPER.edge, r ? 0 : 1, 0.72, 0.9])
      for (const up of [-1, 1] as const)
        this.lid(paper, under, top.points, up < 0 ? low : high, up, up > 0 === r, (i, v) => [this.along[i] as number, v * thick[side], PAPER.edge, r ? 2 : 3, 0.7, up > 0 ? 0.6 : 0.15])
    }
    flying.forEach((f, i) => {
      for (const s of [1, -1] as const) {
        const lit = f && light(f.curves[middle] as Curve, s, [shadows.right, ...(has ? [shadows.left] : []), shadows.cover, ...air(i)], 3)
        for (let k = 0; k < ALONG; k++)
          for (let j = 0; j < ROWS; j++) {
            if (!f) {
              paper.corner(0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0)
              continue
            }
            const curve = f.curves[j] as Curve
            const p = curve.points[k] as Point
            const a = (curve.ways[k] as number) + (s * Math.PI) / 2
            const [above, below] = [(f.curves[Math.min(ROWS - 1, j + 1)] as Curve).points[k] as Point, (f.curves[Math.max(0, j - 1)] as Curve).points[k] as Point]
            // The leaf is a little twisted: its normal leans out of the plane.
            const rows = ((Math.min(ROWS - 1, j + 1) - Math.max(0, j - 1)) / (ROWS - 1)) * this.high
            const ny = -((above.x - below.x) * Math.cos(a) + (above.z - below.z) * Math.sin(a)) / rows
            const n = Math.hypot(1, ny)
            const u = (this.along[k] as number) / this.wide
            const [sky, key] = (lit as [number, number][])[k] as [number, number]
            // 10 and more: a single leaf, through which light falls.
            paper.corner(p.x, mix(low, high, j / (ROWS - 1)), p.z, Math.cos(a) / n, ny / n, Math.sin(a) / n, s > 0 ? u : 1 - u, j / (ROWS - 1), PAPER.page, 10 + (s > 0 ? f.front : f.back), sky, key)
          }
        paper.join(ALONG, ROWS, s < 0)
      }
    })

    // --- binding ---
    const still: Point = { x: 0, z: 0 }
    const both = [
      { from: still, a: right, s: 1 as const },
      { from: hinge, a: left, s: -1 as const },
    ]
    const off = (from: Point, a: number, s: number, along: number, up: number): Point => ({
      x: from.x + Math.cos(a) * along - Math.sin(a) * s * up,
      z: from.z + Math.sin(a) * along + Math.cos(a) * s * up,
    })
    for (const { from, a, s } of both) {
      const r = s > 0
      const on = (along: number, up: number) => off(from, a, s, along, up)
      // Round edges: the line goes once around the board.
      const e = 0.0007
      const outline: [along: number, up: number, turn: number][] = [[JOINT, 0, 90], [d - e, 0, 90], [d, -e, 20], [d, e - BOARD, -20], [d - e, -BOARD, -90], [JOINT, -BOARD, -90]]
      outline.forEach(([along, up, turn], i) => {
        const p = on(along, up)
        const n = a + s * turnedBy(turn)
        const part = i < 2 ? CLOTH.inside : i > 3 ? CLOTH.board : CLOTH.edge
        for (const v of [0, 1]) binding.corner(p.x, v * h, p.z, Math.cos(n), 0, Math.sin(n), along / d, v, part, r ? 1 : 0, i < 2 ? (r ? 0.5 : cover * 0.75) : 1, along)
      })
      binding.join(6, 2, r)
      for (const [y, up] of [[0, -1], [h, 1]] as const)
        this.lid(binding, [on(JOINT, 0), on(d, 0)], [on(JOINT, -BOARD), on(d, -BOARD)], y, up, false, (i, v) => [i, v, CLOTH.edge, 0, 1, i * d])
    }
    // The cloth between the boards: down into the joint, round over the back, down into the other joint.
    const [b0, b1] = [off(still, right, 1, 0, -BOARD), off(hinge, left, -1, 0, -BOARD)]
    const chord = Math.atan2(b1.z - b0.z, b1.x - b0.x)
    const long = Math.hypot(b1.x - b0.x, b1.z - b0.z)
    const bulge = Math.min(0.24 * t, 0.006) * (1 - 0.72 * flat)
    const skin: Point[] = [off(still, right, 1, JOINT, -BOARD), off(still, right, 1, JOINT * 0.5, -BOARD + 0.0013)]
    const us = [-0.1, -0.05]
    for (let i = 0; i <= 12; i++) {
      const k = i / 6 - 1
      const out = bulge * Math.sqrt(Math.max(0, 1 - (k * 0.93) ** 2)) + 0.0002
      const s = ((k + 1) / 2) * long
      skin.push({ x: b0.x + Math.cos(chord) * s - Math.sin(chord) * out, z: b0.z + Math.sin(chord) * s + Math.cos(chord) * out })
      us.push(i / 12)
    }
    skin.push(off(hinge, left, -1, JOINT * 0.5, -BOARD + 0.0013), off(hinge, left, -1, JOINT, -BOARD))
    us.push(1.05, 1.1)
    const ways = skin.map((_, i) => {
      const [p, q] = [skin[Math.max(0, i - 1)] as Point, skin[Math.min(skin.length - 1, i + 1)] as Point]
      return Math.atan2(q.z - p.z, q.x - p.x)
    })
    this.wall(binding, { points: skin, ways }, 1, [0, h], false, (i, v) => [us[i] as number, v, CLOTH.spine, 0, 1, 0])
    const inner = skin.map((p, i): Point => ({ x: p.x + Math.sin(ways[i] as number) * 0.0016, z: p.z - Math.cos(ways[i] as number) * 0.0016 }))
    this.wall(binding, { points: inner, ways }, -1, [0, h], true, (_, v) => [0.5, v, CLOTH.inside, 0, 0.45, 0])
    this.lid(binding, skin, inner, h, 1, false, (i) => [us[i] as number, 1, CLOTH.edge, 0, 1, 0])
    this.lid(binding, skin, inner, 0, -1, true, (i) => [us[i] as number, 0, CLOTH.edge, 0, 1, 0])
    // Headband: a thin striped roll at the back of the leaves, head and foot.
    const back: Point[] = [{ x: 0.0003, z: 0.0004 }, { x: fold.x * 0.55 - 0.0004, z: mix(0, fold.z, 0.5) }, fold, { x: mix(fold.x, hinge.x, 0.5), z: mix(fold.z, hinge.z, 0.5) }, hinge]
    for (const [y, up] of [[high, 1], [low, -1]] as const)
      this.lid(paper, back, back.map((p) => ({ x: p.x + 0.0022 * Math.cos(tilt * 0.9), z: p.z + 0.0022 * Math.sin(tilt * 0.9) })), y + up * 0.001, up, up < 0, (i, v) => [(i / 4) * block, v, PAPER.band, 0, 0.6, 0.5])
    paper.done()
    binding.done()
  }

  /**
   * Puts the book where it is when somebody looks at it (`out`, 0 to 1: it tips a finger's breadth out of the row) and when
   * it is `gone` on its way. Returns the shadow it casts on the board: middle, half its width, how far it stands out of the
   * row, how high above the board.
   */
  place(thing: Object3D, home: number, out: number, opening: Opening): [number, number, number, number] {
    const { t, h, d } = this.size
    const block = t - BOARD * 2
    const time = opening.gone * WAY
    // A finger at the head of the spine tips it; the hand draws it out, turns it on its back board and lets it lean.
    const tipped = Math.max(out * 0.42, soft(0, 0.75, time))
    const pulled = soft(0.45, 1.45, time)
    const turned = soft(1.05, 2.15, time)
    const down = soft(1.55, 2.30, time)
    const leant = soft(1.60, 2.55, time)
    const lean = turnedBy(mix(13 * tipped * (1 - pulled * 0.75), -LEAN, leant))
    const yaw = turnedBy(90 - 90 * turned)
    const rest = { x: MIDDLE + block * 0.48, z: row.front + 0.0015 + h * Math.sin(turnedBy(LEAN)) + BOARD }
    const z = row.front - 0.0052 + 0.004 * tipped + pulled * (d + 0.040)
    thing.position.set(mix(home - block / 2, rest.x, soft(0.95, 2.25, time)), row.board + 0.0004 + 0.030 * pulled * (1 - down), mix(z, rest.z, soft(1.35, 2.35, time)))
    thing.rotation.set(lean, yaw, 0.030 * Math.sin(Math.PI * soft(0.9, 2.3, time)), 'XYZ')
    thing.updateMatrixWorld()

    const key = [opening.gone.toFixed(5), opening.spread.toFixed(4), opening.fill.length].join()
    if (key !== this.last) {
      this.last = key
      this.light.copy(FROM).applyQuaternion(this.back.copy(thing.quaternion).invert())
      this.shape(opening)
    }
    const swung = soft(2.35, 3.45, time)
    const half = mix(mix(t / 2, d / 2, turned), d, swung)
    return [mix(mix(home, thing.position.x + d / 2, turned), MIDDLE, swung), half, thing.position.z - row.front + 0.004, thing.position.y - row.board]
  }
}
