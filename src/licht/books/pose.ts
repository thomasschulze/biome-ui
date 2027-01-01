/**
 * One of our books as a body that can open. Closed it stands in the row with its spine to the person; on its way it turns
 * half round, so that it opens towards them, and comes to rest leaning on the row. Metres; own axes: x across the spine,
 * y up, the closed book lies from 0 towards -z.
 */
import { BufferAttribute, BufferGeometry, MathUtils, type Mesh } from 'three/webgpu'
import { landed } from '../../room/shelf.ts'
import row from './row.json'

/** What a corner belongs to. */
export const PART = { cloth: 0, page: 1, edge: 2, spine: 3, inside: 4 } as const
const CURVE = 22
const BOARD = 0.0025
/** Half the angle the open book lacks to lie flat, and how far it leans back. The same in scripts/room/books.py. */
const LACK = 12
const LEAN = -17
const REST = { x: 0.42, z: -3.463 }

const soft = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * k * (k * (k * 6 - 15) + 10)
}

type P2 = [x: number, z: number]

export class Body {
  readonly geometry = new BufferGeometry()
  private readonly size: { t: number; h: number; d: number }
  private at = -1
  private position: number[] = []
  private normal: number[] = []
  private uv: number[] = []
  private part: number[] = []
  private index: number[] = []

  constructor(size: { t: number; h: number; d: number }) {
    this.size = size
    this.shape(0)
    this.geometry.setAttribute('part', new BufferAttribute(new Float32Array(this.part), 1))
    this.geometry.setIndex(this.index)
  }

  /** A line drawn up from `low` to `high`, with the way it looks at each of its points. */
  private wall(line: P2[], ways: P2[], low: number, high: number, part: number, us: number[]): void {
    const first = this.position.length / 3
    line.forEach(([x, z], i) => {
      const [nx, nz] = ways[i] as P2
      const n = Math.hypot(nx, nz) || 1
      for (const [y, v] of [[low, 0], [high, 1]] as const) {
        this.position.push(x, y, z)
        this.normal.push(nx / n, 0, nz / n)
        this.uv.push(us[i] as number, v)
        this.part.push(part)
      }
      if (i) this.index.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2, first + i * 2 - 1, first + i * 2 + 1)
    })
  }
  /** The flat end between two lines. */
  private lid(a: P2[], b: P2[], y: number, up: number, part: number): void {
    const first = this.position.length / 3
    a.forEach((p, i) => {
      for (const [[x, z], v] of [[p, 0], [b[i] as P2, 1]] as const) {
        this.position.push(x, y, z)
        this.normal.push(0, up, 0)
        this.uv.push(i / (a.length - 1), v)
        this.part.push(part)
      }
      if (i) this.index.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2, first + i * 2 - 1, first + i * 2 + 1)
    })
  }

  /** `open` from 0, closed, to 1. */
  shape(open: number): void {
    if (Math.abs(open - this.at) < 1e-4) return
    this.at = open
    this.position = []
    this.normal = []
    this.uv = []
    this.part = []
    this.index = []
    const { t, h, d } = this.size
    const block = t / 2 - BOARD
    const wide = d - 0.0085
    const angle = MathUtils.degToRad(open * (90 - LACK))
    for (const s of [-1, 1]) {
      const a: P2 = [s * Math.sin(angle), -Math.cos(angle)]
      const n: P2 = [-s * Math.cos(angle), -Math.sin(angle)]
      const hinge = s * block
      const on = (along: number, up: number): P2 => [hinge + a[0] * along + n[0] * up, a[1] * along + n[1] * up]
      const line: P2[] = []
      const under: P2[] = []
      for (let i = 0; i <= CURVE; i++) {
        // Denser at the fold, where the page bends.
        const u = (i / CURVE) ** 1.6
        const bent = block * (0.30 + 0.78 * (1 - Math.exp(-u * 8))) * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 1.5)
        const p = on(u * wide, block + (bent - block) * open)
        p[0] -= hinge * open * (1 - soft(0, 0.3, u))
        line.push(p)
        const q = on(u * wide, 0)
        q[0] -= hinge * open * (1 - soft(0, 0.3, u))
        under.push(q)
      }
      // Print keeps its width where the page bends.
      const us = [0]
      for (let i = 1; i <= CURVE; i++) us.push((us[i - 1] as number) + Math.hypot((line[i] as P2)[0] - (line[i - 1] as P2)[0], (line[i] as P2)[1] - (line[i - 1] as P2)[1]))
      const whole = us[CURVE] as number
      const ways = line.map((_, i): P2 => {
        const [p, q] = [line[Math.max(0, i - 1)] as P2, line[Math.min(CURVE, i + 1)] as P2]
        const w: P2 = [q[1] - p[1], p[0] - q[0]]
        return w[0] * n[0] + w[1] * n[1] < 0 ? [-w[0], -w[1]] : w
      })
      const [low, high] = [0.0035, h - 0.0045]
      // Seen open, the half on the left is the one with positive x, as the book has turned round.
      this.wall(line, ways, low, high, PART.page, us.map((u) => 0.5 - (s * u) / whole / 2))
      this.wall([under[CURVE] as P2, line[CURVE] as P2], [a, a], low, high, PART.edge, [0, 1])
      this.lid(under, line, high, 1, PART.edge)
      this.lid(under, line, low, -1, PART.edge)
      const inner = [on(0, 0), on(d, 0)]
      const outer = [on(0, -BOARD), on(d, -BOARD)]
      const out: P2 = [-n[0], -n[1]]
      this.wall(outer, [out, out], 0, h, PART.cloth, [0, 1])
      this.wall(inner, [n, n], 0, h, PART.inside, [0, 1])
      this.wall([inner[1] as P2, outer[1] as P2], [a, a], 0, h, PART.cloth, [0, 1])
      this.lid(inner, outer, h, 1, PART.cloth)
      this.lid(inner, outer, 0, -1, PART.cloth)
    }
    // The spine is round while the book is closed and lies flat when it is open.
    const back: P2[] = []
    const round: P2[] = []
    const us: number[] = []
    for (let i = 0; i <= 8; i++) {
      const k = i / 4 - 1
      back.push([(k * t) / 2, 0.0005 + (1 - k * k) * 0.0036 * (1 - open * 0.8)])
      round.push([k * 0.55 * (1 - open * 0.8), 1])
      us.push(i / 8)
    }
    this.wall(back, round, 0, h, PART.spine, us)
    const front = back.map(([x]): P2 => [x, -0.001])
    this.lid(front, back, h, 1, PART.cloth)
    this.lid(front, back, 0, -1, PART.cloth)
    this.wall(front, front.map((): P2 => [0, -1]), 0, h, PART.inside, us)
    for (const [name, list, n] of [['position', this.position, 3], ['normal', this.normal, 3], ['uv', this.uv, 2]] as const) {
      const have = this.geometry.getAttribute(name) as BufferAttribute | undefined
      if (have) {
        have.array.set(list)
        have.needsUpdate = true
      } else this.geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), n))
    }
  }

  /**
   * Puts the book where it is when it has come `out` of the row (0 to 1, a finger's breadth) and is `gone` on its way to
   * lie open (0 to 1).
   */
  place(mesh: Mesh, home: number, out: number, gone: number): void {
    const { d } = this.size
    const pulled = soft(0, 0.36, gone)
    const turned = soft(0.2, 0.74, gone)
    const settled = soft(0.52, 1, gone)
    this.shape(soft(0.34, 0.94, gone))
    mesh.rotation.set(MathUtils.degToRad(LEAN) * settled, Math.PI * turned, 0, 'XYZ')
    const z = row.front - 0.004 + Math.max(out * 0.02 * (1 - pulled), pulled * (d + 0.045))
    mesh.position.set(home + (REST.x - home) * soft(0.16, 0.8, gone), row.board + 0.0004 + 0.034 * pulled * (1 - settled) * (1 - settled), z + (REST.z - z) * settled)
    if (gone > 0) landed.value = soft(0.72, 1, gone)
  }
}
