import { advance, motion, snap, spring, type Spring } from '../motion/spring.ts'
import type { Point } from '../intents/intents.ts'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export type SurfaceKind = 'leaf' | 'husk'

/** top left, top right, bottom right, bottom left, in pixels */
export type Radii = readonly [number, number, number, number]

const cap = (v: number, max: number) => Math.min(v, max)

/**
 * A leaf is pointed where it grows from (top left) and at its tip (bottom
 * right), and round at the two other corners. A husk is round all over, but
 * not evenly.
 */
export const radiiOf = (kind: SurfaceKind, width: number, height: number): Radii => {
  const m = Math.max(0, Math.min(width, height) / 2)
  return kind === 'leaf'
    ? [cap(m * 0.3, 22), cap(m, 128), cap(m * 0.2, 13), cap(m, 112)]
    : [m * 0.94, m, m * 0.8, m]
}

/** Where the leaf of a closed seed waits: hidden behind the husk, or peeking out below it. */
export const sproutOf = (husk: Rect, peeking: boolean): Rect =>
  peeking
    ? { left: husk.left + husk.width * 0.62, top: husk.top + husk.height - 22, width: 74, height: 62 }
    : { left: husk.left + husk.width * 0.62, top: husk.top + husk.height * 0.4, width: 12, height: 10 }

/** What the components say about a surface. They write it, the canvas reads it every frame. */
export interface Mood {
  attentive: boolean
  /** Where attention is, in viewport pixels. */
  at: Point | null
  pressed: boolean
  selected: boolean
  /** Whether to draw the ring that shows keyboard focus. */
  ringed: boolean
  open: boolean
}

/**
 * The living state of one surface. Its four edges move on their own springs,
 * so it unfolds from its base to its tip instead of being scaled.
 */
export class Body {
  readonly mood: Mood = { attentive: false, at: null, pressed: false, selected: false, ringed: false, open: false }

  readonly left = spring(0)
  readonly top = spring(0)
  readonly right = spring(0)
  readonly bottom = spring(0)
  readonly attention = spring(0)
  readonly atX = spring(0)
  readonly atY = spring(0)
  readonly press = spring(0)
  readonly ring = spring(0)
  readonly selected = spring(0)
  readonly open = spring(0)

  private born = false

  constructor(
    readonly kind: SurfaceKind,
    /** Makes each surface a little different, as no two leaves are the same. */
    readonly grain: number,
  ) {}

  /** A short give, for a select that has no finger resting on the surface. */
  nudge(): void {
    this.press.velocity += 14
  }

  /**
   * @param target where the surface should be, relative to its anchor
   * @param at where attention is, relative to the anchor
   */
  step(target: Rect, at: Point | null, dt: number, still: boolean): void {
    const first = !this.born
    this.born = true
    const go = (s: Spring, to: number, how: (typeof motion)[keyof typeof motion]) =>
      still ? snap(s, to) : advance(s, to, how, dt)
    const edge = (s: Spring, to: number, haste: number) => {
      if (first || still) return snap(s, to)
      // Folding back is calmer than growing and must not undershoot.
      const growing = this.mood.open || this.kind === 'husk'
      const base = growing ? motion.growth : motion.withdraw
      advance(s, to, { frequency: base.frequency * haste, damping: base.damping }, dt)
    }
    edge(this.left, target.left, 1.25)
    edge(this.top, target.top, 1.25)
    edge(this.right, target.left + target.width, 0.85)
    edge(this.bottom, target.top + target.height, 1)

    const { mood } = this
    if (at) {
      // Attention that has just arrived starts where it is, instead of travelling there.
      const fresh = this.attention.value < 0.02
      for (const [s, to] of [[this.atX, at.x], [this.atY, at.y]] as const)
        if (fresh) snap(s, to)
        else go(s, to, motion.attention)
    }
    go(this.attention, mood.attentive ? 1 : 0, motion.attention)
    go(this.press, mood.pressed ? 1 : 0, motion.touch)
    go(this.ring, mood.ringed ? 1 : 0, motion.withdraw)
    go(this.selected, mood.selected ? 1 : 0, motion.attention)
    go(this.open, mood.open ? 1 : mood.attentive ? 0.55 : 0, motion.growth)
  }
}
