/**
 * The weather of today, and the hour of it that the window shows. Everything outside and the light in the room follow from
 * `TODAY`: real data only has to fill this list.
 */
import { uniform } from 'three/tsl'
import { Color, Vector2, Vector3 } from 'three/webgpu'

export interface Hour {
  hour: number
  /** 0 clear, 1 covered. */
  clouds: number
  /** 0 dry, 1 a heavy shower. */
  rain: number
  /** Celsius. */
  degrees: number
}

/** Invented, and fitting the story: wet at 14:30, dry for somebody who leaves at 14:20. The first entry is now. */
export const TODAY: readonly Hour[] = [
  { hour: 9, clouds: 0.3, rain: 0, degrees: 11 },
  { hour: 11.5, clouds: 0.4, rain: 0, degrees: 14 },
  { hour: 13, clouds: 0.62, rain: 0, degrees: 15 },
  { hour: 14, clouds: 0.92, rain: 0, degrees: 13 },
  { hour: 14.35, clouds: 1, rain: 0.1, degrees: 11 },
  { hour: 14.5, clouds: 1, rain: 1, degrees: 10 },
  { hour: 15, clouds: 0.95, rain: 0.7, degrees: 10 },
  { hour: 15.4, clouds: 0.72, rain: 0, degrees: 11 },
  { hour: 16.2, clouds: 0.42, rain: 0, degrees: 12 },
  { hour: 17, clouds: 0.25, rain: 0, degrees: 12 },
  { hour: 18, clouds: 0.2, rain: 0, degrees: 10 },
]
export const NOW = (TODAY[0] as Hour).hour
export const END = (TODAY[TODAY.length - 1] as Hour).hour

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k

export const weatherAt = (hour: number): Hour => {
  const i = Math.max(1, TODAY.findIndex((h) => h.hour >= hour))
  const [a, b] = [TODAY[i - 1] as Hour, TODAY[i] as Hour]
  const k = clamp((hour - a.hour) / (b.hour - a.hour))
  return { hour, clouds: mix(a.clouds, b.clouds, k), rain: mix(a.rain, b.rain, k), degrees: mix(a.degrees, b.degrees, k) }
}

/** What follows from the list, every three minutes: water left on the pane, and showers seen from afar before they are here. */
const STEP = 0.05
const derived = Array.from({ length: Math.round((END - NOW) / STEP) + 2 }, () => ({ wet: 0, veil: 0 }))
derived.forEach((d, i) => {
  const hour = NOW + i * STEP
  const before = derived[i - 1]?.wet ?? 0
  // It dries in about an hour, once the rain is over.
  d.wet = Math.max(Math.min(1, before + weatherAt(hour).rain * 0.45), before - STEP / 1.1)
  for (let off = -0.7; off <= 0.5; off += STEP) d.veil = Math.max(d.veil, weatherAt(Math.max(NOW, hour - off)).rain * (1 - Math.abs(off) / 0.75))
})
const derivedAt = (hour: number, of: 'wet' | 'veil') => {
  const x = clamp((hour - NOW) / (END - NOW)) * ((END - NOW) / STEP)
  const i = Math.floor(x)
  return mix(derived[i]?.[of] ?? 0, derived[i + 1]?.[of] ?? 0, x - i)
}

/** Where the sun stands, degrees to the right and up: as the light of the room was rendered, before and after the clouds. */
const DAY = { right: 2.1, up: 31.8 }
const EVENING = { right: 9, up: 11 }
/** Seen outside it stands a little lower than in the room, where the rendered light cannot sink with it. */
const LOWER = 3

/** What the shaders read. */
export const sky = {
  clouds: uniform(0.3),
  rain: uniform(0),
  /** Curtains of rain over the land. */
  veil: uniform(0),
  /** Water on the pane. */
  wet: uniform(0),
  /** How far the clouds have moved, kilometres. */
  drift: uniform(0),
  /** Share of the sunny day in the light of the room; the rest is that of a grey sky. */
  day: uniform(1),
  /** Strength of the low sun in the room. */
  evening: uniform(0),
  /** Light from the grey sky: less under the shower, warmer towards the evening. */
  grey: uniform(new Color(1, 1, 1)),
  /** Towards the sun for the light in the room. */
  into: uniform(new Vector3(0, 1, 0)),
  /** Towards the sun outside, how strong it is between the clouds and its colour. */
  sun: uniform(new Vector3(0, 1, 0)),
  /** The same place in degrees to the right and up. */
  place: uniform(new Vector2(2, 32)),
  shine: uniform(1),
  colour: uniform(new Color(1, 0.95, 0.86)),
  /** 0 by day, 1 when the sun is low. */
  late: uniform(0),
  /** The eyes are used to the light outside, so the room is darker to them. */
  used: uniform(0),
}

interface Mood {
  clouds: number
  rain: number
  veil: number
  wet: number
  day: number
  evening: number
  shine: number
  late: number
  right: number
  up: number
  lower: number
}
const moodAt = (hour: number, drift: number): Mood => {
  const { clouds, rain } = weatherAt(hour)
  // Single clouds pass before the sun, until they close.
  const passing = smooth(-0.35, 0.5, Math.sin(drift * 1.9) + 1.5 - clouds * 1.9)
  const shine = (1 - smooth(0.55, 0.9, clouds)) * mix(1, passing, smooth(0.32, 0.5, clouds))
  const turned = smooth(13.9, 15, hour)
  return {
    clouds, rain, shine,
    veil: derivedAt(hour, 'veil'),
    wet: derivedAt(hour, 'wet'),
    day: shine * (1 - turned),
    evening: shine * turned * (1 - 0.35 * smooth(17, 18.5, hour)),
    late: smooth(15, 17, hour),
    right: mix(DAY.right, EVENING.right, turned),
    up: mix(DAY.up, EVENING.up, turned),
    lower: turned * LOWER + 1.6 * smooth(17, 18, hour),
  }
}

/** The day as it passes by itself: seconds, hour. */
const PASS: readonly [number, number][] = [[0, NOW], [0.3, NOW], [1.9, 12.6], [3.0, 14.1], [3.4, 14.42], [4.7, 14.9], [5.6, 15.8], [6.6, 17], [7.5, 17.5], [8.1, 17.5]]
const PASSED = (PASS[PASS.length - 1] as [number, number])[0]
/** Kilometres the clouds move in an hour. Far slower than true, as the hours run so fast. */
const WIND = 1.1

const clock = (hour: number) => {
  const quarters = Math.round(hour * 4)
  return `${Math.floor(quarters / 4)}:${String((quarters % 4) * 15).padStart(2, '0')}`
}
const wordFor = ({ hour, clouds, rain }: Hour) => (rain > 0.08 ? 'Regen' : clouds > 0.8 ? 'bedeckt' : clouds > 0.5 ? 'wolkig' : hour < 15 ? 'sonnig' : clouds > 0.35 ? 'heiter' : 'klar')

export class Hours {
  hour = NOW
  /** The hour and its few words, as they lie in the room. */
  words: [string, string] = ['', '']
  /** Closed by hand: the gaze has to leave the window before it opens it again. */
  shut = false
  /** Seconds since nothing happens any more: the day has passed, nobody looks along it. */
  idle = 0
  private goal = NOW
  private speed = 0
  private drift = 0
  private pass = -1
  /** From the hour shown back to now, 0 to 1. */
  private back = 0
  private home = true
  private told = ''
  /** Seconds the same words have been there. */
  private still = 0

  reset(): void {
    Object.assign(this, { hour: NOW, goal: NOW, speed: 0, drift: 0, pass: -1, back: 0, home: true, idle: 0, shut: false })
  }
  /** The day passes once by itself. */
  play(): void {
    this.pass = 0
    this.home = this.back > 0
    this.idle = 0
  }
  /** The gaze rests on a place along the window, 0 its left edge, 1 its right. */
  look(share: number): void {
    this.pass = -1
    this.home = false
    this.idle = 0
    this.goal = mix(NOW, END, clamp(share))
  }
  /** Back to now. */
  leave(): void {
    this.pass = -1
    this.home = true
  }
  /** The hour the gaze has come to rest on, in words, once for each. */
  chosen(): string | null {
    const words = this.words.join(' ')
    if (this.pass >= 0 || this.home || Math.abs(this.hour - this.goal) > 0.05 || this.still < 0.7 || words === this.told) return null
    this.told = words
    return words
  }

  step(dt: number, calm: number, used: number): void {
    // Coming back, what is shown turns into now. Only then may the day pass again.
    this.back = clamp(this.back + (this.home ? dt / 1.8 : -dt / 0.8))
    if (this.back === 1 || (this.home && Math.abs(this.hour - NOW) < 0.02)) {
      this.goal = this.hour = NOW
      this.back = this.speed = 0
      if (this.pass >= 0) this.home = false
    }
    if (this.pass >= 0 && !this.home) {
      // For those who want little motion the day passes at half the speed.
      this.pass += dt * (calm < 1 ? 0.5 : 1)
      const i = Math.max(1, PASS.findIndex(([at]) => at >= this.pass))
      const [a, b] = [PASS[i - 1] as [number, number], PASS[i] as [number, number]]
      this.goal = mix(a[1], b[1], clamp((this.pass - a[0]) / (b[0] - a[0])))
      if (this.pass > PASSED) this.leave()
    }
    if (!this.home) {
      const w = 7
      const e = Math.exp(-w * dt)
      const d = this.hour - this.goal
      const t = (this.speed + w * d) * dt
      const next = this.goal + (d + t) * e
      this.speed = (this.speed - w * t) * e
      this.drift += (next - this.hour) * WIND * calm
      this.hour = next
    }
    this.drift += dt * calm * 0.006
    this.idle = this.home && this.back === 0 ? this.idle + dt : 0

    const back = this.back * this.back * (3 - 2 * this.back)
    const [a, b] = [moodAt(this.hour, this.drift), moodAt(NOW, this.drift)]
    const m = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, mix(v, b[k as keyof Mood], back)])) as unknown as Mood
    for (const k of ['clouds', 'rain', 'veil', 'wet', 'day', 'evening', 'shine', 'late'] as const) sky[k].value = m[k]
    sky.drift.value = this.drift
    sky.used.value = used
    for (const [to, up] of [[sky.into, m.up], [sky.sun, m.up - m.lower]] as const) {
      ;(to.value as Vector3).setFromSphericalCoords(1, ((90 - up) * Math.PI) / 180, ((180 - m.right) * Math.PI) / 180)
    }
    ;(sky.place.value as Vector2).set(m.right, m.up - m.lower)
    ;(sky.colour.value as Color).setRGB(1, mix(0.95, 0.6, m.late), mix(0.86, 0.27, m.late))
    const dim = 1 - 0.42 * smooth(0.75, 1, m.clouds) - 0.12 * m.rain - 0.3 * m.late
    ;(sky.grey.value as Color).setRGB(mix(0.94, 1.0, m.late) * dim, mix(1, 0.86, m.late) * dim, mix(1.06, 0.74, m.late) * dim)

    const before = this.words.join()
    const shown = weatherAt(this.back > 0.5 ? NOW : this.hour)
    const here = this.back > 0.5 || this.hour < NOW + 0.3
    this.words = [here ? 'Jetzt' : clock(this.hour), `${wordFor(shown)}, ${Math.round(shown.degrees)} Grad`]
    this.still = this.words.join() === before ? this.still + dt : 0
  }

  /** The whole day in words, for those who do not see it. */
  tell(): string {
    const wet = TODAY.filter((h) => h.rain > 0.3)
    const dry = TODAY.find((h) => h.hour > (wet[wet.length - 1]?.hour ?? NOW) && h.rain === 0)
    const [first, last] = [TODAY[0] as Hour, TODAY[TODAY.length - 1] as Hour]
    const rain = wet[0] ? ` Ab ${clock(wet[0].hour)} Uhr regnet es${dry ? `, ab ${clock(dry.hour)} Uhr ist es wieder trocken` : ''}.` : ' Es bleibt trocken.'
    return `Das Wetter heute: jetzt ${wordFor(first)}, ${first.degrees} Grad.${rain} Am Abend ${wordFor(last)}, ${last.degrees} Grad.`
  }
}
export const hours = new Hours()
