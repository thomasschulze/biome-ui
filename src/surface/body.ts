import { advance, motion, snap, spring, type Spring, type SpringConfig } from '../motion/spring.ts'
import type { Point } from '../intents/intents.ts'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** Distances from the four edges, in pixels. */
export interface Room {
  left: number
  top: number
  right: number
  bottom: number
}

/** `cell` holds content, `core` is the dense body of a closed seed, `bud` is what divides from it. */
export type BodyKind = 'cell' | 'core' | 'bud'

/** Which way a seed is going, and for how many seconds. */
export interface Course {
  open: boolean
  since: number
}

/** The first stage of opening and of closing: the bud hangs at the core by a neck. */
export const BUDDING_S = 0.42
const RETURNING_S = 0.2

/**
 * Where the bud of a seed is heading. Only targets change here and the springs
 * keep their speed, so it can be turned round at any moment.
 */
export const budTarget = ({ open, since }: Course, attentive: boolean, core: Rect, content: Rect | null): Rect => {
  const x = core.left + Math.min(core.width * 0.5, 120)
  const low = core.top + core.height
  const hanging: Rect = { left: x - 56, top: low - 26, width: 112, height: 84 }
  if (open) return since < BUDDING_S || !content ? hanging : content
  if (since < RETURNING_S) return hanging
  // Attention lets it bulge a little below the core, as something about to start.
  const inner = attentive ? { w: 66, h: 48, sink: 15 } : { w: 60, h: 24, sink: -16 }
  return { left: x - inner.w / 2, top: low + inner.sink - inner.h, width: inner.w, height: inner.h }
}

/** What the components say about a body. They write it, the canvas reads it every frame. */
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
 * The living state of one body, without any idea of how it looks. Its four
 * edges move on their own springs, so it flows into place instead of being scaled.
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
  /** 0 is clear resin, 1 is the dense shell of a pod. */
  readonly wax: Spring
  /** Sideways push of the current, in pixels. */
  readonly drift = spring(0)
  /** Seconds since `mood.open` last changed. */
  since = Infinity

  private born = false
  private hurried = false
  private wasOpen = false

  constructor(
    readonly kind: BodyKind,
    /** Makes each body a little different, as no two cells are the same. */
    readonly grain: number,
  ) {
    this.wax = spring(kind === 'cell' ? 0 : 1)
  }

  get course(): Course {
    return { open: this.mood.open, since: this.since }
  }

  /** A short give, for a select that has no finger resting on the body. */
  nudge(): void {
    this.press.velocity += 14
  }

  /** Somebody already works with what is inside: unfold at once instead of at leisure. */
  hurry(): void {
    this.hurried = true
    if (this.mood.open) this.since = Math.max(this.since, BUDDING_S)
  }

  /**
   * How far each edge still stays behind its target, in pixels: what is written there would hang outside.
   * @param target the same as for `step`
   */
  lacks(target: Rect): Room {
    return {
      left: Math.max(0, this.left.value - target.left),
      top: Math.max(0, this.top.value - target.top),
      right: Math.max(0, target.left + target.width - this.right.value),
      bottom: Math.max(0, target.top + target.height - this.bottom.value),
    }
  }

  /** Counts the time since it was opened or closed. Call it before asking for a target. */
  age(dt: number, still: boolean): void {
    if (this.mood.open !== this.wasOpen) {
      this.wasOpen = this.mood.open
      this.since = 0
      this.hurried = false
    } else this.since += dt
    if (still) this.since = Infinity
  }

  /**
   * @param target where the body should be, relative to its anchor
   * @param at where attention is, relative to the anchor
   * @param current sideways push of the current at this place, in pixels
   */
  step(target: Rect, at: Point | null, dt: number, still: boolean, current = 0): void {
    const first = !this.born
    this.born = true
    const go = (s: Spring, to: number, how: SpringConfig) => (still ? snap(s, to) : advance(s, to, how, dt))
    const edge = (s: Spring, to: number, haste: number) => {
      if (first) return snap(s, to)
      const base = this.kind !== 'bud' ? motion.growth : this.mood.open && !this.hurried ? motion.unfold : motion.withdraw
      go(s, to, { frequency: base.frequency * haste, damping: base.damping })
    }
    // Upper and near edges lead, the far ones follow: it pours out.
    edge(this.left, target.left, 1)
    edge(this.top, target.top, 1.2)
    edge(this.right, target.left + target.width, 0.86)
    edge(this.bottom, target.top + target.height, 1.06)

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
    go(this.selected, mood.selected ? 1 : 0, motion.light)
    go(this.wax, this.kind === 'core' || (this.kind === 'bud' && !mood.open) ? 1 : 0, mood.open ? motion.light : motion.withdraw)
    go(this.drift, current, motion.current)
  }
}
