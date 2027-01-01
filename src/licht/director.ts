/**
 * What happens in the room of light, and when. A person and the film steer it through the same few acts, so what the
 * film shows is what a hand can do. Every change can turn back at any moment: things grow and flow, nothing switches.
 */
import { uniform } from 'three/tsl'
import { MathUtils, Vector3 } from 'three/webgpu'
import { BULB, wayAt } from '../room/places.ts'
import { now } from '../story/story.ts'
import { hours } from './hours.ts'
import { weather } from './weather.ts'
import { bookTides, lights, reading } from './books/reading.ts'
import { Tide } from './tide.ts'

export type Focus = 'rest' | 'day' | 'lamp' | 'way' | 'window' | 'books' | 'read'

export const ASK = 'Wie wird mein Tag?'
export const WEATHER = 'Wie wird das Wetter?'
export const WARMER = 'Mach das etwas wärmer.'

/** These the reading steps itself. */
const own = new Set<Tide>(Object.values(bookTides))

export const tides = {
  /** The stream is there. */
  day: new Tide(2.6, 2.0),
  /** Its weather. */
  rain: new Tide(1.5, 1.0),
  words: new Tide(1.3, 0.8),
  /** The light of the lamp opens to its arc. */
  arc: new Tide(1.3, 1.2),
  warm: new Tide(1.4, 1.6),
  /** The two sentences of the advice: leaving at the usual time, and ten minutes earlier. */
  late: new Tide(0.9, 0.7),
  early: new Tide(1.2, 0.8),
  /** What the water shows of them: 0 the rain on the way, 1 the rain drawn aside. */
  dry: new Tide(2.1, 1.7),
  way: new Tide(3.4, 1.8),
  /** The eyes are at the window, where the day passes as weather. */
  window: new Tide(1.5, 1.3),
  /** What the person says, on the table or on the wall. */
  speech: new Tide(0.9, 0.7),
  ...bookTides,
}

/** Middle of the living light, as a direction from the eyes, and how large it is (radians). */
export const alive = { at: uniform(new Vector3(-0.3, 0.09, -0.95)), size: uniform(0.1), stir: uniform(0) }
/** Where a sentence lies: 0 on the table, 1 on the wall beside the lamp. */
export const speechPlace = uniform(0)

/** While the book comes out and opens, the eyes are close to it; they draw back when it begins to read. */
const close = { yaw: 6.6, pitch: -10.5, fov: 5.4, far: 3.5 }
const places: Record<Focus, { yaw: number; pitch: number; fov: number; far: number }> = {
  rest: { yaw: -7, pitch: -7.5, fov: 40, far: 3.4 },
  day: { yaw: 0, pitch: -19, fov: 34, far: 1.72 },
  lamp: { yaw: -31, pitch: -4.5, fov: 34, far: 3.5 },
  way: { yaw: 21, pitch: -13, fov: 36, far: 3.6 },
  books: { yaw: 5, pitch: -9.3, fov: 17, far: 3.6 },
  read: { yaw: 1.5, pitch: -9.0, fov: 11.4, far: 3.62 },
  window: { yaw: 1.5, pitch: -6.6, fov: 36, far: 4 },
}

/** Glides to its goal without ever starting or stopping suddenly. */
class Glide {
  value: number
  goal: number
  private speed = 0
  private readonly time: number
  constructor(value: number, time: number) {
    this.value = this.goal = value
    this.time = time
  }
  step(dt: number): void {
    const w = 2 / this.time
    const x = w * dt
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
    const d = this.value - this.goal
    const t = (this.speed + w * d) * dt
    this.speed = (this.speed - w * t) * e
    this.value = this.goal + (d + t) * e
  }
}

const eye = new Vector3(0, 1.2, 0)
const spot = new Vector3()

export class Director {
  focus: Focus = 'rest'
  sentence = ''
  /** Told when the sentence on the surface changes. */
  onSentence: (text: string) => void = () => undefined
  /** Told in words what happens, for people who do not see it. */
  onTell: (text: string) => void = () => undefined
  /** Where the person looks, -1 to 1 across the picture, and whether they do so by hand. */
  readonly gaze = { x: 0, y: 0, byHand: false }
  readonly view = { yaw: new Glide(-7, 0.95), pitch: new Glide(-7.5, 0.95), fov: new Glide(40, 1.1), far: new Glide(3.4, 0.7) }
  private readonly light = { x: new Glide(-0.3, 0.55), y: new Glide(0.09, 0.55), z: new Glide(-0.95, 0.55), size: new Glide(0.1, 0.5) }
  private life = 30
  private sinceDay = 0
  private sinceWarn = 0
  private sinceSpeech = 99
  private sinceWay = 0
  private warned = false
  private warming = false
  private stir = 0
  /** For a film of the rain alone: says by hand whether it is drawn aside. */
  aside: boolean | null = null

  /** Words lie on the surface while they are still being said. */
  hear(text: string): void {
    if (reading.hear(text, this)) text = ''
    if (tides.speech.raw < 0.05) speechPlace.value = this.focus === 'lamp' ? 1 : 0
    this.onSentence(text)
    this.sentence = text
    this.sinceSpeech = text ? -600 : 99
    tides.speech.want = text ? 1 : 0
  }

  say(text: string): boolean {
    // The weather comes before the small words of reading, such as "still" or "zu", but not before the name of a book.
    const outside = /fenster|regen|regnet|draußen|draussen|wetter/i.test(text) && !reading.asked(text)
    if (!outside && (this.focus === 'books' || this.focus === 'read') && reading.say(text, this)) return true
    if (tides.speech.raw < 0.05) speechPlace.value = this.focus === 'lamp' ? 1 : 0
    this.sentence = text
    this.onSentence(text)
    this.sinceSpeech = 0
    tides.speech.want = 1
    if (!outside && reading.say(text, this)) return true
    if (outside) {
      this.openWindow()
      return true
    }
    if (/tag|heute|termin/i.test(text)) {
      this.openDay()
      return true
    }
    if (/kühl|kälter|kalt/i.test(text)) {
      tides.warm.want = 0
      this.warming = false
      this.focus = 'lamp'
      this.onTell('Das Licht der Lampe wird kühler.')
      return true
    }
    if (/warm|wärm/i.test(text)) {
      this.warming = true
      this.focus = 'lamp'
      this.onTell('Das Licht der Lampe wird wärmer.')
      return true
    }
    // Not understood: the light trembles.
    this.stir = 1
    this.onTell('Das habe ich nicht verstanden. Frag nach dem Tag oder dem Wetter, sag, dass das Licht wärmer werden soll, oder lass dir vorlesen.')
    return false
  }

  private openDay(): void {
    reading.close()
    this.focus = 'day'
    this.sinceDay = 0
    this.warned = false
    this.onTell('Dein Tag: 9:30 Zahnarzt, Mittag mit Anna, 15 Uhr Besprechung. Um 14:30 regnet es.')
  }

  /** The day passes outside once; the gaze along the window then chooses the hour. */
  openWindow(): void {
    reading.close()
    this.focus = 'window'
    hours.play()
    this.onTell(hours.tell())
  }
  /** The gaze stays away from it: back to now. */
  leaveWindow(): void {
    if (this.focus !== 'window') return
    this.focus = tides.day.want ? 'day' : 'rest'
    this.onTell('')
  }

  /** The small movement of the hand: yes. */
  gesture(): void {
    if (this.focus === 'rest') this.say(ASK)
    else if (this.focus === 'books' || this.focus === 'read') reading.yes(this)
    else if (this.focus === 'lamp') this.say(WARMER)
    else if (this.focus === 'window') this.openWindow()
    else if (this.focus === 'day' && tides.early.want && tides.early.raw > 0.5) {
      this.focus = 'way'
      this.sinceWay = 0
      this.onTell('Der Weg zur Tür liegt im Licht.')
    }
  }

  /** The lamp changes without anybody looking up at it. */
  warmth(more: boolean): void {
    tides.warm.want = more ? 1 : 0
    this.onTell(more ? 'Das Licht der Lampe wird wärmer.' : 'Das Licht der Lampe wird kühler.')
  }

  lookAtLamp(yes: boolean): void {
    if (yes && this.focus !== 'way') this.focus = 'lamp'
    else if (!yes && this.focus === 'lamp') this.away()
  }
  /** The eyes leave a thing: back to the day if it is there, else to the room. */
  away(): void {
    this.focus = tides.day.want ? 'day' : 'rest'
  }

  /** Everything flows back into the room. */
  home(): void {
    this.focus = 'rest'
    reading.close()
    reading.dropped = `${this.gaze.x} ${this.gaze.y}`
    hours.shut = true
    this.sinceSpeech = 99
    for (const t of Object.values(tides)) if (t !== tides.warm) t.want = 0
    this.warned = false
    this.onTell('')
  }

  warn(): void {
    this.warned = true
    this.sinceWarn = 0
    this.onTell('Um 14:30 wirst du nass. Geh um 14:20, dann bleibst du trocken.')
  }

  step(dt: number, calm = 1): void {
    this.life += dt * calm
    now.life.value = this.life
    this.sinceSpeech += dt
    const { day, rain, words, arc, warm, late, early, dry, way, speech } = tides
    if (this.sinceSpeech > (this.sentence === ASK || this.sentence === WARMER ? 1.7 : 2.4)) speech.want = 0
    const asked = this.focus === 'day' || this.focus === 'way' || ((this.focus === 'lamp' || this.focus === 'window') && day.want > 0)
    if (this.focus !== 'rest') {
      // The stream begins when the light has arrived on the table and the words are read.
      day.want = asked && this.sinceDay > 0.75 ? 1 : day.want
      this.sinceDay += dt
    }
    rain.want = day.want && day.raw > 0.62 ? 1 : 0
    words.want = day.want && day.raw > 0.55 ? 1 : 0
    arc.want = this.focus === 'lamp' ? 1 : 0
    if (this.warming && arc.raw > 0.75 && this.sinceSpeech > 0.5) {
      warm.want = 1
      this.warming = false
    }
    // Unasked, once the day has been read, and after the lamp.
    if (this.focus === 'day' && rain.raw >= 1 && !this.warned && (warm.raw >= 1 || this.sinceDay > 9)) this.warn()
    if (this.warned) this.sinceWarn += dt
    const advice = this.warned && this.focus !== 'way'
    late.want = advice && this.sinceWarn > 0.5 ? 1 : 0
    early.want = advice && this.sinceWarn > 2.3 ? 1 : 0
    // By hand both can be compared: the water follows the gaze from one sentence to the other.
    const atLate = this.focus === 'day' && this.gaze.byHand && this.sinceWarn > 5 && this.gaze.x > 0.12 && this.gaze.y < 0.1
    dry.want = (this.aside ?? (this.warned && this.sinceWarn > 2.3 && !atLate)) ? 1 : 0
    way.want = this.focus === 'way' && this.sinceWay > 0.25 ? 1 : 0
    if (this.focus === 'way') this.sinceWay += dt
    if (this.focus === 'way' && this.sinceWay > 11) this.home()
    // Hour and weather stand on the same piece of wall as the lines of a book: the one waits until the other has gone.
    reading.free = tides.window.raw === 0
    reading.step(dt, this)
    tides.window.want = this.focus === 'window' && bookTides.script.raw === 0 && bookTides.note.raw === 0 ? 1 : 0
    if (this.focus !== 'window') hours.leave()
    // Nobody looks along the window any more: the eyes come back into the room.
    else if (hours.idle > 5) this.leaveWindow()
    for (const t of Object.values(tides)) if (!own.has(t)) t.step(dt)
    hours.step(dt, calm, tides.window.value)
    const chosen = this.focus === 'window' ? hours.chosen() : null
    if (chosen) this.onTell(chosen)
    now.warm.value = warm.value
    now.rain.value = rain.value
    now.day.value = day.value
    now.way.value = way.value
    weather.step(this.life, dt * calm, rain.value, dry.value, day.value)

    this.steer(dt, calm)
  }

  private steer(dt: number, calm: number): void {
    const { view, light, gaze, life } = this
    const at = this.focus === 'read' && tides.open.want && tides.open.raw < 0.9 ? close : places[this.focus]
    const free = gaze.byHand ? (this.focus === 'rest' ? 3.5 : this.focus === 'books' ? 1.2 : this.focus === 'read' ? 0.4 : 2) : 0
    // Along the way the eyes start at its near end and go with the light to the door.
    const ahead = this.focus === 'way' ? 1 - tides.way.value : 0
    view.yaw.goal = at.yaw - ahead * 4 + gaze.x * free
    view.pitch.goal = at.pitch - ahead * 9 + gaze.y * free * 0.6
    view.fov.goal = at.fov
    view.far.goal = at.far
    for (const g of Object.values(view)) g.step(dt)

    // The light is where the attention is.
    let size: number
    if (this.focus === 'rest') {
      spot.set(-0.315 + 0.022 * Math.sin(life * 0.43) + 0.010 * Math.sin(life * 1.1), 0.088 + 0.014 * Math.sin(life * 0.61 + 1), -0.945)
      if (gaze.byHand) {
        const yaw = MathUtils.degToRad(view.yaw.value + gaze.x * view.fov.value * 0.86)
        const pitch = MathUtils.degToRad(view.pitch.value + gaze.y * view.fov.value * 0.5)
        spot.lerp(new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), 0.75)
      }
      size = 0.115 + 0.010 * Math.sin(life * 0.9)
    } else if (this.focus === 'day') {
      // It lies on the table first, then it has become the stream.
      spot.set(0.12, 0.46, -1.52).sub(eye).normalize()
      size = 0.14 * (1 - tides.day.value) + 0.0001
    } else if (this.focus === 'books' || this.focus === 'read') {
      // There it goes over into the light on the spines.
      spot.set(lights.beam.value as number, 0.56, -3.53).sub(eye).normalize()
      size = 0.05 * (1 - tides.near.value) + 0.0001
    } else if (this.focus === 'lamp') {
      spot.copy(BULB).sub(eye).normalize()
      size = 0.05 * (1 - tides.arc.value) + 0.0001
    } else if (this.focus === 'window') {
      // Under the sill it becomes the hour that is written there.
      spot.set(-0.2, 0.62, -3.9).sub(eye).normalize()
      size = 0.06 * (1 - tides.window.value) + 0.0001
    } else {
      const [x, z] = wayAt(Math.min(1, tides.way.value * 0.95 + 0.04))
      spot.set(x, 0, z).sub(eye).normalize()
      size = 0.055
    }
    light.x.goal = spot.x
    light.y.goal = spot.y
    light.z.goal = spot.z
    light.size.goal = size
    for (const g of Object.values(light)) g.step(dt * (0.6 + 0.4 * calm))
    ;(alive.at.value as Vector3).set(light.x.value, light.y.value, light.z.value).normalize()
    alive.size.value = Math.max(0.0001, light.size.value)
    this.stir *= Math.exp(-dt * 1.6)
    alive.stir.value = this.stir
  }
}

/** The film: the same acts, at fixed moments. */
export const LENGTH = 20
const script: [at: number, act: (d: Director) => void][] = [
  [1.0, (d) => d.say(ASK)],
  [6.0, (d) => d.lookAtLamp(true)],
  [6.7, (d) => d.say(WARMER)],
  [8.7, (d) => d.lookAtLamp(false)],
  [13.6, (d) => d.gesture()],
  [18.0, (d) => d.home()],
]
/** The rain alone: it comes at 3.1, is drawn aside from 5.2 and returns from 7.4. */
const shower: typeof script = [
  [0, (d) => (d.aside = false)],
  [0.1, (d) => d.say(ASK)],
  [3.6, (d) => d.warn()],
  [5.2, (d) => (d.aside = true)],
  [7.4, (d) => (d.aside = false)],
]
/** Steady rain, from 5 on. */
const rain: typeof script = [
  [0, (d) => (d.aside = false)],
  [0.1, (d) => d.say(ASK)],
]
/** The books: looked at from 0.6, chosen at 2.9; the book is open at about 9, and the first words come. */
const books: typeof script = [
  [0.6, (d) => reading.lookAt(0.56, d)],
  [1.5, (d) => reading.lookAt(0.46, d)],
  [2.9, (d) => d.gesture()],
]
/** The day passes outside the window, from 1.6 to 11.5. */
const outside: typeof script = [[0.1, (d) => d.say(WEATHER)]]
const scripts = { day: script, shower, rain, books, window: outside }
export type Act = keyof typeof scripts

/** Computes the director at a moment of the film. Always the same for the same moment. */
export class Film {
  private director: Director
  private time = 0
  private next = 0
  act: Act = 'day'
  private readonly make: () => Director
  constructor(make: () => Director) {
    this.make = make
    this.director = make()
  }
  at(t: number): Director {
    if (t < this.time) {
      for (const tide of Object.values(tides)) {
        tide.want = 0
        tide.step(1000)
      }
      weather.reset()
      reading.reset()
      hours.reset()
      this.director = this.make()
      this.time = this.next = 0
    }
    const dt = 1 / 120
    const script = scripts[this.act]
    while (this.time + dt / 2 < t) {
      while (script[this.next] && (script[this.next] as (typeof script)[number])[0] <= this.time) script[this.next++]?.[1](this.director)
      this.director.step(dt)
      this.time += dt
    }
    if (t === 0) this.director.step(0)
    return this.director
  }
}

/** The director a person steers, and how much things may move of their own: less if the system asks for calm. */
export const stage = { director: new Director(), calm: 1 }
