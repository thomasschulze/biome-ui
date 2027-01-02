/**
 * Reading aloud: which book the eyes are on, which one is open, and which word is spoken. The director steps it and
 * asks it first what a sentence means; the pictures read its tides and lights.
 */
import { uniform } from 'three/tsl'
import { Vector2 } from 'three/webgpu'
import type { Director } from '../director.ts'
import { Tide } from '../tide.ts'
import type { Printed } from './pages.ts'
import { WAY } from './pose.ts'
import { play, position, ready, recorded, stop } from './record.ts'
import row from './row.json'
import { layOut, spoken, wordAt, type Script } from './script.ts'
import { BOOKS, type Book } from './texts.ts'
import { germanVoice, hush, speak } from './voice.ts'
import { ROWS, TEXT, wide, writeLine, writeNote } from './writing.ts'

export const bookTides = {
  /** The eyes are at the books: the room steps back a little, light gathers on the spines. */
  near: new Tide(1.5, 1.4),
  /** The chosen book leaves the row and opens. */
  open: new Tide(WAY, 3.9),
  /** The words on the wall. */
  script: new Tide(0.9, 1.2),
  /** The newest line of them. */
  fresh: new Tide(0.7, 0.01),
  note: new Tide(0.55, 0.3),
  /** The eyes are elsewhere: the light goes down, the voice goes on. */
  away: new Tide(1.2, 0.5),
}

/** What the shaders need to know. Metres on the wall and on the board. */
export const lights = {
  /** Where the light on the spines is. */
  beam: uniform(0.35),
  /** The line that is read, the newest one that is written, both counted from 0. */
  line: uniform(0),
  last: uniform(0),
  /** The spoken word: its line, its start and its end. */
  word: uniform(new Vector2()),
  at: uniform(-9),
  note: uniform(0.38),
}

export const spotOf = (book: Book): { x: number; t: number; h: number; d: number } => row.books[book.name]
const nearest = (x: number): number => BOOKS.reduce((best, b, i) => (Math.abs(spotOf(b).x - x) < Math.abs(spotOf(BOOKS[best] as Book).x - x) ? i : best), 0)
const word = (list: string) => new RegExp(`(^|[^a-zäöüß])(${list})`, 'i')
const READ = word('lies|les|vorles|buch|bücher|geschichte|märchen|gedicht|erzähl')
const STOP = word('stop|pause|halt|warte|still|moment')
const ON = word('weiter|fortsetz|los')
const SHUT = word('schlie|klapp|zumach|mach.* zu|genug|schluss|ende|zurück')

const SILENT = 'Keine deutsche Stimme gefunden.\nIch zeige die Worte still.'

export class Reading {
  /** The book the eyes are on, and the one that is out of the row; -1 for none. */
  pick = -1
  chosen = -1
  paused = false
  /** Chosen with the arrow keys: eyes that stay where they are do not choose again. */
  keyed = false
  /** How far each book is out of the row, 0 to 1. */
  readonly out = BOOKS.map(() => 0)
  /** Where the gaze was when Escape closed everything: until it moves, it opens nothing again while the view turns back below it. */
  dropped = ''
  /** Nothing else is written on the wall. */
  free = true
  /** Without a voice, as in a film. */
  mute = false
  word = -1
  script: Script | null = null
  /** What stands on the pages, and which two of them lie open: in between, a leaf is turning. */
  printed: Printed | null = null
  spread = 0
  private next = -1
  private since = 0
  private wait = 0
  /** The eyes have not gone over to the chosen book yet. */
  private called = false
  private beam = 0.35
  private heard = 0
  private clock = 0
  /** How much faster the voice is than guessed. */
  private pace = 1
  private partTime = 0
  private voice: 'none' | 'asked' | 'speaks' = 'none'
  /** It says by itself where it is. */
  private marks = false
  /** When each word begins, while the recording is played. */
  private starts: number[] | null = null
  private over = 0
  private typed = ''
  private message = ''
  private told = 0
  private shown = ''
  private turned = false

  reset(): void {
    this.hold()
    Object.assign(this, { pick: -1, chosen: -1, paused: false, word: -1, script: null, printed: null, spread: 0, next: -1, called: false, since: 0, wait: 0, beam: 0.35, clock: 0, pace: 1, voice: 'none', over: 0, typed: '', message: '', shown: '', dropped: '' })
    this.out.fill(0)
  }

  /** The eyes wander along the row: metres from its middle plane, or null when they are elsewhere. */
  lookAt(x: number | null, d: Director): void {
    if (d.focus === 'read') {
      this.turned = x === null
      return
    }
    if (x === null) {
      if (d.focus === 'books') d.away()
      return
    }
    if (d.focus !== 'books') {
      d.focus = 'books'
      d.onTell('Die Bücher. Klick oder Enter liest vor, was im Licht steht.')
    }
    this.beam = Math.min(row.right, Math.max(row.left, x))
    this.turn(nearest(x), d)
  }
  /** One book further, for hands on the keys. */
  along(by: number, d: Director): void {
    if (d.focus !== 'books') return
    this.keyed = true
    const i = Math.min(BOOKS.length - 1, Math.max(0, this.pick + by))
    this.beam = spotOf(BOOKS[i] as Book).x
    this.turn(i, d)
  }
  private turn(i: number, d: Director): void {
    if (i === this.pick) return
    this.pick = i
    const b = BOOKS[i] as Book
    d.onTell(`${b.title}, ${b.author}.`)
  }

  /** What is typed while the eyes are at the books shows there, not on the table. */
  hear(text: string, d: Director): boolean {
    this.typed = d.focus === 'books' || d.focus === 'read' ? text : ''
    return this.typed !== ''
  }

  /** True if it names a book or asks for one. */
  asked(text: string): boolean {
    return READ.test(text) || BOOKS.some((b) => b.called.test(text))
  }

  /** True if the sentence was meant for the books. */
  say(text: string, d: Director): boolean {
    this.typed = ''
    const reads = d.focus === 'read'
    const named = BOOKS.findIndex((b) => b.called.test(text))
    if (reads && STOP.test(text)) {
      this.pause(d)
      return true
    }
    if (reads && SHUT.test(text)) {
      this.shut(d)
      return true
    }
    if (reads && /warm|wärm|kühl|kalt|kälter/i.test(text)) {
      // The lamp does it from where it is: nobody has to look up from the book.
      d.warmth(!/kühl|kalt|kälter/i.test(text))
      return true
    }
    if (reads && named < 0 && (ON.test(text) || (this.paused && READ.test(text)))) {
      this.goOn(d)
      return true
    }
    if (named < 0 && !READ.test(text)) return false
    if (reads && named === this.chosen) this.goOn(d)
    else this.begin(named >= 0 ? named : d.focus === 'books' && this.pick >= 0 ? this.pick : this.heard % BOOKS.length, d)
    return true
  }

  /** The small gesture, with the eyes at the books. */
  yes(d: Director): void {
    if (d.focus === 'books') this.begin(Math.max(0, this.pick), d)
    else if (this.over) this.shut(d)
    else if (this.paused) this.goOn(d)
    else this.pause(d)
  }

  private begin(i: number, d: Director): void {
    const b = BOOKS[i] as Book
    d.onTell(`Ich lese vor: ${b.title}, ${b.author}.`)
    this.hold()
    this.paused = false
    this.over = 0
    this.heard = i + 1
    if (!this.mute) ready(b.name)
    this.next = i
    // What was said at rest is read first, then the eyes go over.
    this.wait = d.focus === 'rest' || d.focus === 'lamp' ? 1.1 : 0
    this.called = true
    this.since = 0
  }
  private hold(): void {
    hush()
    stop()
    this.starts = null
    this.voice = 'none'
  }
  private pause(d: Director): void {
    if (this.paused) return
    this.paused = true
    this.hold()
    d.onTell('Pause. Klick oder Enter liest weiter.')
  }
  private goOn(d: Director): void {
    if (!this.paused) return
    this.paused = false
    d.onTell('Ich lese weiter.')
    // From the start of the line, as somebody does who looks up again.
    const s = this.script
    const here = s?.words[this.word]
    if (!s || !here) return
    while (this.word > 0 && s.words[this.word - 1]?.line === here.line && s.words[this.word - 1]?.part === here.part) this.word--
    this.utter()
  }
  /** The book closes, the eyes stay at the row. */
  private shut(d: Director): void {
    this.close()
    d.focus = 'books'
    d.onTell('Das Buch ist zu.')
  }
  /** Everything flows back. */
  close(): void {
    this.hold()
    this.next = -1
    this.over = 0
    this.called = false
    this.paused = false
    this.typed = ''
    this.message = ''
  }

  private utter(): void {
    const s = this.script
    const w = s?.words[this.word]
    if (!s || !w) return
    this.clock = this.partTime = 0
    const { name } = BOOKS[this.chosen] as Book
    this.starts = this.mute ? null : recorded(name, s.words.length)
    if (this.starts) {
      this.voice = 'asked'
      // A little before the word, so that its first sound is whole.
      play(name, (this.starts[this.word] as number) - 0.08, {
        start: () => (this.voice = 'speaks'),
        end: () => this.after(s.words.length - 1),
        fail: () => this.utter(),
      })
      return
    }
    if (this.mute || !germanVoice()) {
      if (!this.mute && !this.message) this.message = SILENT
      this.voice = 'none'
      return
    }
    const from = this.word
    const part = s.parts[w.part] as Script['parts'][number]
    const guess = s.words.slice(from, part.last + 1).reduce((n, x) => n + x.time, 0)
    this.voice = 'asked'
    const text = spoken(s, from)
    if (!/[\p{L}\d]/u.test(text)) {
      this.after(part.last)
      return
    }
    speak(text, guess / this.pace, {
      start: () => (this.voice = 'speaks'),
      at: (char) => {
        this.marks = true
        this.reach(wordAt(s, from, char))
      },
      end: () => {
        if (this.partTime > 1) this.pace = Math.min(1.8, Math.max(0.5, this.pace * 0.5 + (0.5 * guess) / this.partTime))
        this.after(part.last)
      },
      fail: () => {
        this.message = SILENT
        this.voice = 'none'
      },
    })
  }
  private reach(i: number): void {
    if (i <= this.word) return
    this.word = i
    this.clock = 0
  }
  /** The recording is ahead: on to the word it has begun. */
  private follow(starts: number[]): void {
    const t = position()
    let i = this.word
    while (i + 1 < starts.length && (starts[i + 1] as number) <= t) i++
    this.reach(i)
    this.clock = t - (starts[this.word] as number)
  }
  private after(last: number): void {
    const s = this.script
    if (!s) return
    if (last + 1 < s.words.length) {
      this.word = last + 1
      this.utter()
    } else {
      this.voice = 'none'
      this.over = 0.001
    }
  }

  step(dt: number, d: Director): void {
    const t = bookTides
    this.since += dt
    if (this.called && (this.wait -= dt) <= 0) {
      this.called = false
      d.focus = 'read'
    }
    const here = d.focus === 'books' || d.focus === 'read'
    if (d.focus !== 'read' && !this.called && (this.next >= 0 || this.chosen >= 0)) {
      // The eyes were called somewhere else.
      if (this.next >= 0 || this.voice !== 'none') this.close()
    }
    const wanted = this.next
    if (this.chosen !== wanted && t.open.raw === 0) {
      this.chosen = wanted
      this.script = null
      this.word = -1
      this.spread = 0
      if (wanted >= 0) this.since = Math.min(this.since, 0)
    }
    const reads = d.focus === 'read' && this.chosen >= 0 && this.chosen === wanted
    if (reads) this.pick = this.chosen
    if (!here) this.pick = -1
    t.near.want = here ? 1 : 0
    t.open.want = reads && this.since > 1.0 ? 1 : 0
    if (reads && !this.script && t.open.raw > 0.9) {
      this.script = layOut(BOOKS[this.chosen] as Book, wide, TEXT.room)
      this.word = 0
      lights.last.value = -1
      lights.line.value = 0
      if (!this.paused) this.utter()
    }
    t.script.want = reads && this.script && this.free ? 1 : 0
    t.away.want = d.focus === 'read' && this.turned ? 1 : 0
    this.read(dt)
    this.leaf(dt)
    if (this.over) {
      this.over += dt
      if (this.over > 4.5) {
        this.over = 0
        this.shut(d)
        d.onTell('Zu Ende gelesen.')
      }
    }
    for (const tide of Object.values(t)) if (tide !== t.note && tide !== t.fresh) tide.step(dt)
    this.light(dt)
    this.note(dt, reads)
  }

  /** A leaf turns with the last word of a page, so that the next one is there when it is read. */
  private leaf(dt: number): void {
    const { printed, word } = this
    if (!printed || word < 0) return
    const soon = printed.words[word + 1] ?? printed.words[word]
    const to = soon ? soon.page >> 1 : this.spread
    if (to > this.spread) this.spread = Math.min(to, this.spread + dt / 1.5, Math.floor(this.spread) + 1)
  }

  /** From word to word: as the voice tells, or else as long as each should take. */
  private read(dt: number): void {
    const s = this.script
    if (!s || this.chosen < 0) return
    const silent = this.voice === 'none'
    const { starts } = this
    if (this.voice === 'speaks') this.partTime += dt
    if (starts && this.voice === 'speaks') this.follow(starts)
    else if (!starts && this.chosen === this.next && !this.paused && !this.over && (silent || (this.voice === 'speaks' && !this.marks))) {
      this.clock += dt * (silent ? 1 : this.pace)
      const w = s.words[this.word]
      const part = w && s.parts[w.part]
      if (w && part && this.clock >= w.time) {
        if (this.word < part.last) this.reach(this.word + 1)
        else if (silent) this.after(part.last)
      }
    }
    // The line is there just before its first word.
    const w = s.words[this.word]
    if (!w) return
    const upcoming = s.words[this.word + 1]
    const soon = starts ? (starts[this.word + 1] ?? 1e9) - position() < 0.3 && this.voice === 'speaks' : this.clock > w.time - 0.2 && !this.marks
    const last = upcoming && upcoming.line > w.line && soon ? upcoming.line : w.line
    const { fresh } = bookTides
    if (last > (lights.last.value as number)) {
      for (let l = Math.max(0, (lights.last.value as number) + 1, last - ROWS + 2); l <= last; l++) writeLine(l, s.lines[l] as string)
      lights.last.value = last
      fresh.want = 0
      fresh.step(1)
      fresh.want = 1
    }
    fresh.step(dt)
    const soft = 1 - Math.exp(-dt * 4.5)
    const quick = 1 - Math.exp(-dt * 45)
    lights.line.value = (lights.line.value as number) + (last - (lights.line.value as number)) * soft
    const range = lights.word.value as Vector2
    if (lights.at.value !== w.line) {
      lights.at.value = w.line
      range.set(w.from, w.from + 0.004)
    }
    range.x += (w.from - range.x) * quick
    range.y += (w.to - range.y) * quick
  }

  private light(dt: number): void {
    const { beam } = lights
    const lit = this.chosen >= 0 ? spotOf(BOOKS[this.chosen] as Book).x : this.beam
    if (bookTides.near.raw === 0) beam.value = lit
    beam.value = (beam.value as number) + (lit - (beam.value as number)) * (1 - Math.exp(-dt * 5))
    this.out.forEach((o, i) => {
      const want = i === this.pick && bookTides.near.raw > 0.35 ? 1 : 0
      this.out[i] = o + (want - o) * (1 - Math.exp(-dt * 4))
    })
  }

  private note(dt: number, reads: boolean): void {
    const { note, open } = bookTides
    const b = BOOKS[this.pick]
    if (this.message && reads && this.script) this.told += dt
    else this.told = 0
    let text = ''
    if (!this.free) text = ''
    else if (this.typed) text = this.typed
    else if (this.paused) text = 'Pause'
    else if (this.message && this.told > 0 && this.told < 7) text = this.message
    else if (b && bookTides.near.raw > 0.5 && !(reads && open.raw > 0.26)) text = `${b.title}\n${b.author}`
    // What is typed grows letter by letter; anything else flows out before the next comes.
    const typing = this.typed !== '' && note.raw > 0 && (this.typed.startsWith(this.shown) || this.shown.startsWith(this.typed))
    if (text !== this.shown && (note.raw === 0 || typing) && text) {
      this.shown = text
      const half = writeNote(text) / 2
      const x = b && !this.typed && text !== SILENT ? spotOf(b).x : 0.4
      lights.note.value = Math.min(0.76 - half, Math.max(0.155 + half, x))
    }
    note.want = text !== '' && text === this.shown ? 1 : 0
    note.step(dt)
  }
}

/** One for the room: the film starts it again from the beginning. */
export const reading = new Reading()
