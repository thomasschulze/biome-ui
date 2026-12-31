export type Quality = 'high' | 'medium' | 'low'

const steps: readonly Quality[] = ['high', 'medium', 'low']

/** Share of the screen's own pixels that is drawn, with an upper limit. The picture is soft, only text needs all of them. */
export const pixelRatio = (quality: Quality, device: number): number =>
  ({ high: Math.min(device, 1.5), medium: Math.min(device, 1), low: Math.min(device, 1) * 0.7 })[quality]

/** Slower than this, in milliseconds, a frame is late. A healthy screen of 50 Hz takes 20, and some more by chance. */
const SLOW_MS = 22
/** A verdict takes this many frames, or fewer when they already took this long. */
const WATCHED_FRAMES = 45
const WATCHED_MS = 1500
const FEWEST_FRAMES = 10

/**
 * Steps the quality down when frames get slow. It never steps up again: a
 * picture that keeps changing its quality is worse than a slightly plainer one.
 */
export class Governor {
  quality: Quality = 'high'
  private slow = 0
  private seen = 0
  private watched = 0
  /** Frames to let pass while shaders are compiled. */
  private pause = 30

  /** @returns whether the quality has changed */
  note(ms: number): boolean {
    // A hidden tab or a blocked page says nothing about the graphics card.
    if (ms > 1000) return false
    if (this.pause > 0) {
      this.pause--
      return false
    }
    this.seen++
    this.watched += ms
    if (ms > SLOW_MS) this.slow++
    if (this.seen < WATCHED_FRAMES && (this.watched < WATCHED_MS || this.seen < FEWEST_FRAMES)) return false
    const tooSlow = this.slow > this.seen / 2
    this.seen = this.slow = this.watched = 0
    const next = steps[steps.indexOf(this.quality) + 1]
    if (!tooSlow || !next) return false
    this.quality = next
    this.pause = 15
    return true
  }
}
