import { uniform } from 'three/tsl'

const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)

/** Something that comes and goes in its own time. */
export class Tide {
  readonly node = uniform(0)
  want = 0
  private at = 0
  private readonly up: number
  private readonly down: number
  constructor(up: number, down = up) {
    this.up = up
    this.down = down
  }
  step(dt: number): void {
    this.at = this.at < this.want ? Math.min(this.want, this.at + dt / this.up) : Math.max(this.want, this.at - dt / this.down)
    this.node.value = smooth(this.at)
  }
  get value(): number {
    return this.node.value as number
  }
  /** Unsmoothed, for what has to wait until something has begun or ended. */
  get raw(): number {
    return this.at
  }
}
