/**
 * The scene all three sketches play. Everything on screen is a function of the time in this story, so a film can
 * be computed frame by frame and looks the same on every computer.
 */
import { uniform } from 'three/tsl'
import { Vector3 } from 'three/webgpu'

export type Look = 'a' | 'b' | 'c'

export const LENGTH = 13

/** Where the story waits for the person when it is not filmed, and what it waits for. */
const waits: { at: number; until: 'gesture' | 'lamp' }[] = [
  { at: 0.9, until: 'gesture' },
  { at: 4.9, until: 'lamp' },
  { at: 9.35, until: 'gesture' },
]

const clamp = (x: number) => Math.min(1, Math.max(0, x))
/** Slow, quick, slow between two moments. */
export const ease = (t: number, from: number, to: number): number => {
  const x = clamp((t - from) / (to - from))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
/** Swings a little past its end, as something grown does. */
export const grow = (t: number, from: number, to: number): number => {
  const x = clamp((t - from) / (to - from))
  return x === 0 || x === 1 ? x : 1 - Math.exp(-5.2 * x) * (Math.cos(5 * x) + 0.55 * Math.sin(5 * x)) * (1 - x * x * x)
}

/** What the story says right now. The shaders read the same objects. */
export const now = {
  /** Time in the story, in seconds. It stands still while the story waits. */
  time: uniform(0),
  /** Never stands still: breath, water, drifting. */
  life: uniform(0),
  /** The person is speaking. */
  ask: uniform(0),
  say: uniform(0),
  /** The day is there. */
  day: uniform(0),
  /** The rain has come to the afternoon. */
  rain: uniform(0),
  /** The gaze rests on the lamp. */
  gaze: uniform(0),
  /** How far the light has become warmer. */
  warm: uniform(0),
  /** The assistant warns, unasked. */
  warn: uniform(0),
  /** Ten minutes earlier: the consequence. */
  earlier: uniform(0),
  /** The way to the door, as the share of it that is there. */
  way: uniform(0),
  /** Everything goes back into the room. */
  home: uniform(0),
  /** Where the person looks, on the unit sphere around the eyes. */
  look: uniform(new Vector3(0, 0, -1)),
}

export const tell = (t: number): void => {
  const home = ease(t, 11.7, 12.8)
  now.time.value = t
  now.ask.value = ease(t, 0.95, 1.3) * (1 - ease(t, 2.0, 2.4))
  now.say.value = ease(t, 5.5, 5.8) * (1 - ease(t, 7.1, 7.5))
  now.day.value = grow(t, 1.7, 4.2) * (1 - ease(t, 11.2, 12.5))
  now.rain.value = ease(t, 2.9, 4.0) * (1 - ease(t, 11.0, 11.9))
  now.gaze.value = grow(t, 5.0, 6.2) * (1 - ease(t, 7.2, 8.0))
  now.warm.value = ease(t, 6.0, 7.1)
  now.warn.value = ease(t, 7.7, 8.4) * (1 - ease(t, 10.9, 11.6))
  now.earlier.value = ease(t, 8.6, 9.3)
  now.way.value = ease(t, 9.4, 11.0) * (1 - home)
  now.home.value = home
}

type Key = [t: number, yaw: number, pitch: number, fov: number]
/** Yaw to the right and pitch upwards in degrees, fov vertical. */
const path: Key[] = [
  [0, -3, -10, 43],
  [1.5, -2, -10, 42],
  [3.6, 0, -13.2, 32],
  [4.9, 0.5, -13.2, 31],
  [6.0, -28, -6, 32],
  [7.0, -28.5, -6, 31],
  [8.2, 2, -14.5, 32],
  [9.4, 2.5, -14.5, 31],
  [10.7, 18, -17, 39],
  [11.7, 17, -16, 40],
  [13, -3, -10, 43],
]

/** How much further down each sketch looks while the day is there: B and C write on the table. */
const lower = { a: -1.3, b: -3.6, c: -5.5 } as const
const isDay = ([t]: Key) => (t > 3 && t < 5) || (t > 8 && t < 10)

export const camera = (t: number, look: Look): { yaw: number; pitch: number; fov: number } => {
  const i = Math.max(0, path.findIndex(([at]) => at > t) - 1)
  const last = path[path.length - 1] as Key
  if (t >= last[0]) return { yaw: last[1], pitch: last[2], fov: last[3] }
  const [a, b] = [path[i] as Key, path[i + 1] as Key]
  const k = ease(t, a[0], b[0])
  const of = (key: Key, n: 1 | 2 | 3) => key[n] + (n === 2 && isDay(key) ? lower[look] : 0)
  const at = (n: 1 | 2 | 3) => of(a, n) + (of(b, n) - of(a, n)) * k
  return { yaw: at(1), pitch: at(2), fov: at(3) }
}

/** Runs the story for a person: it waits for the gaze and the small gesture. */
export class Teller {
  private next = 0
  private time = 0

  gesture(): void {
    if (waits[this.next]?.until === 'gesture' && this.waiting) this.next++
  }
  get waiting(): boolean {
    return this.time >= (waits[this.next]?.at ?? Infinity)
  }
  /** @returns the time in the story */
  step(dt: number, gazeOnLamp: boolean): number {
    const wait = waits[this.next]
    if (this.waiting && wait?.until === 'lamp' && gazeOnLamp) this.next++
    this.time = Math.min(this.time + dt, waits[this.next]?.at ?? Infinity)
    if (this.time > LENGTH) this.time = this.next = 0
    return this.time
  }
}
