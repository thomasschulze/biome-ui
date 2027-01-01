/**
 * The little shower, drop by drop. Every drop is born in the cloud, falls freely and lands on the stream or on the
 * table, so none ends in the air, and what it does there (rings, a crown, droplets, a wet spot) follows from it.
 * Nothing repeats: size, place and moment of each one are drawn anew. In a film the same moment is always the same.
 */
import { TABLE } from '../room/places.ts'
import { ASIDE, DEPTH, HEIGHT, RAIN } from './day.ts'
import { bodyAt, middleAt } from './surface.ts'

/** Underside of the cloud, metres. */
export const BASE = HEIGHT + 0.255
/** Half the ground the cloud rains on. */
const WIDE = 0.15
const DEEP = 0.085
const G = 9.81
/** How long the eye of the camera is open, in seconds: 180 degrees at 24 pictures. */
export const SHUTTER = 1 / 48

export interface Drop {
  /** Born and landed, in seconds of `life`. */
  from: number
  to: number
  x: number
  y: number
  z: number
  vx: number
  /** Downwards. */
  vy: number
  vz: number
  /** Diameter in metres. */
  size: number
  phase: number
  onWater: boolean
  /** Thrown up by another one. */
  second: boolean
}
export interface Mark {
  at: number
  x: number
  y: number
  z: number
  size: number
  /** 0 to 1, drawn once. */
  seed: number
}

const ring = (n: number): { list: Mark[]; next: number } => ({ list: Array.from({ length: n }, () => ({ at: -99, x: 0, y: 0, z: 0, size: 0, seed: 0 })), next: 0 })
export const RINGS = 20
export const CROWNS = 36
export const SPOTS = 72

export class Weather {
  drops: Drop[] = []
  readonly rings = ring(RINGS)
  readonly crowns = ring(CROWNS)
  readonly spots = ring(SPOTS)
  life = 0
  /** Middle of the cloud, and how fast it is drawn along. */
  x = RAIN
  speed = 0
  /** Wind across, metres per second. */
  wind = 0
  /** How hard it rains, 0 to 1. */
  strength = 0
  /** Drops born in a second when it rains hard. */
  rate = 7000
  private seed = 1
  private owed = 0

  private random(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  reset(): void {
    this.drops = []
    for (const r of [this.rings, this.crowns, this.spots]) for (const m of r.list) m.at = -99
    this.seed = 1
    this.owed = this.strength = this.speed = 0
    this.x = RAIN
  }

  private mark(into: { list: Mark[]; next: number }, d: Drop, x: number, y: number, z: number): void {
    Object.assign(into.list[into.next] as Mark, { at: d.to, x, y, z, size: d.size, seed: this.random() })
    into.next = (into.next + 1) % into.list.length
  }

  /** Finds where and when it lands, before it sets out. */
  private launch(d: Drop, open: number): void {
    const reach = (y: number) => (-d.vy + Math.sqrt(Math.max(0, d.vy * d.vy + 2 * G * (d.y - y)))) / G
    let t = reach(HEIGHT + 0.03)
    for (let i = 0; i < 2; i++) {
      const x = d.x + d.vx * t
      const [y, z] = middleAt(x, d.from + t, open)
      const r = bodyAt(x, d.from + t, open)
      const off = (d.z + d.vz * t - z) * 0.82
      d.onWater = Math.abs(off) < r && open > 0.5
      if (!d.onWater) break
      t = reach(y + Math.sqrt(r * r - off * off) - 0.001)
    }
    if (!d.onWater) t = reach(TABLE.y)
    d.to = d.from + t
  }

  private land(d: Drop, open: number): void {
    const t = d.to - d.from
    const x = d.x + d.vx * t
    const y = d.y - d.vy * t - (G / 2) * t * t
    const z = d.z + d.vz * t
    if (!d.onWater) {
      if (x > TABLE.right || z < TABLE.far || z > TABLE.near) return
      if (d.size > (d.second ? 0.0009 : 0.0016)) this.mark(this.spots, d, x, TABLE.y, z)
    }
    if (d.second) return
    if (d.onWater && d.size > 0.0022) this.mark(this.rings, d, x, y, z)
    const big = d.size > 0.0016 && this.random() < 0.45
    if (d.onWater && big) this.mark(this.crowns, d, x, y, z)
    // A crown breaks up into droplets; a small drop throws up one or none.
    const n = big ? 1 + Math.floor(this.random() * 4) : this.random() < 0.05 ? 1 : 0
    const from = this.random() * 6.28
    for (let i = 0; i < n; i++) {
      const a = from + ((i + this.random() * 0.6) / n) * 6.28
      const out = (0.10 + 0.26 * this.random()) * (d.onWater ? 1 : 1.5)
      const up = (0.35 + 0.75 * this.random() ** 1.5) * (d.onWater ? 1 : 0.6)
      this.throwUp(d, x, y, z, Math.cos(a) * out + d.vx * 0.3, up, Math.sin(a) * out, d.size * (0.22 + 0.25 * this.random()), open)
    }
    // The jet in the middle, once the hole has closed.
    if (d.onWater && d.size > 0.0023) this.throwUp({ ...d, to: d.to + 0.05 }, x, y, z, 0, 0.55 + 0.35 * this.random(), 0, d.size * 0.55, open)
  }

  private throwUp(d: Drop, x: number, y: number, z: number, vx: number, up: number, vz: number, size: number, open: number): void {
    const s: Drop = { from: d.to, to: 0, x, y: y + 0.001, z, vx, vy: -up, vz, size, phase: this.random(), onWater: false, second: true }
    this.launch(s, open)
    this.drops.push(s)
  }

  /** One step of weather: `rain` and `dry` as in the tides, `open` how much of the stream is there. */
  step(life: number, dt: number, rain: number, dry: number, open: number): void {
    this.life = life
    if (dt <= 0) return
    const x = RAIN + ASIDE * dry
    this.speed += ((x - this.x) / dt - this.speed) * Math.min(1, dt * 20)
    this.x = x
    const slow = Math.sin(life * 0.83) * 0.5 + Math.sin(life * 2.17 + 1.3) * 0.3 + Math.sin(life * 4.9 + 0.6) * 0.2
    this.wind = 0.17 + 0.17 * slow - this.speed * 0.5
    // First the cloud, then a few drops, then the shower. Density comes in waves.
    const k = Math.min(1, Math.max(0, (rain - 0.35) / 0.65))
    const waves = 0.68 + 0.32 * (Math.sin(life * 1.9 + Math.sin(life * 0.7) * 2) * 0.6 + Math.sin(life * 5.3 + 2) * 0.4)
    this.strength = k * k * (1 - 0.3 * dry) * waves
    this.owed += this.strength * this.rate * dt
    for (; this.owed >= 1; this.owed--) this.bear(life - this.random() * dt, open)
    const landed = this.drops.filter((d) => d.to <= life)
    if (!landed.length) return
    this.drops = this.drops.filter((d) => d.to > life)
    for (const d of landed) this.land(d, open)
  }

  private bear(from: number, open: number): void {
    const r = () => this.random()
    const a = r() * 6.28
    const out = Math.sqrt(r())
    const near = r() < 0.02
    const ox = Math.cos(a) * out * (0.75 + 0.35 * r())
    const oz = near ? 2.6 + r() * 2.6 : Math.sin(a) * out
    // Sheets of denser rain wander through the shower.
    if (!near && Math.sin(ox * 5.1 - from * 3.1 + Math.sin(oz * 3 + from) * 1.5) < r() * 2.2 - 1.5) return
    // Many small, few large (Marshall and Palmer 1948); the larger, the faster (Atlas and others 1973).
    const mm = Math.min(3.1, 0.45 - Math.log(1 - r()) / 1.55)
    const limit = 9.65 - 10.3 * Math.exp(-0.6 * mm)
    const z = DEPTH + oz * DEEP
    const d: Drop = {
      from, to: 0,
      x: this.x + ox * WIDE,
      // A drop nearer to the eye sets out higher, where the cloud covers its beginning.
      y: near ? 1.2 + (1.2 - BASE) * (z / -DEPTH) : BASE + 0.035 * r() - 0.02 * ox * ox,
      z,
      vx: this.wind + (r() - 0.5) * 0.07, vy: 0.3 * limit * (0.85 + 0.3 * r()), vz: (r() - 0.5) * 0.07,
      size: mm / 1000, phase: r(), onWater: false, second: false,
    }
    this.launch(d, open)
    this.drops.push(d)
  }
}

export const weather = new Weather()
