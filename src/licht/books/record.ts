/**
 * The recorded voice: one file for each book, and the second at which each of its words begins. Both are made by
 * `scripts/voice/`, from the same words that `layOut` counts. Where it cannot be played, `voice.ts` reads instead.
 */
import type { Name } from './texts.ts'
import times from './times.json'

export interface Played {
  start: () => void
  end: () => void
  /** It cannot be played here. */
  fail: () => void
}

const starts: Partial<Record<Name, number[]>> = times
const tapes = new Map<Name, HTMLAudioElement>()
const broken = new Set<Name>()
/** A file that has not begun after this many seconds is given up. */
const PATIENCE = 8

/** When each word begins, or null if there is no recording of this book that fits its `words` and can be played. */
export const recorded = (name: Name, words: number): number[] | null => {
  const s = starts[name]
  return s?.length === words && !broken.has(name) && new Audio().canPlayType('audio/webm; codecs=opus') ? s : null
}

/** Loads it, so that it is there when the book is open. */
export const ready = (name: Name): HTMLAudioElement => {
  const there = tapes.get(name)
  if (there) return there
  const tape = new Audio(`${import.meta.env.BASE_URL}voice/${name}.webm`)
  tape.preload = 'auto'
  tapes.set(name, tape)
  return tape
}

let playing: HTMLAudioElement | null = null
let turn = 0
let timer: ReturnType<typeof setTimeout> | undefined

export const stop = (): void => {
  turn++
  clearTimeout(timer)
  playing?.pause()
  playing = null
}

/** Where the voice is, in seconds. */
export const position = (): number => playing?.currentTime ?? 0

export const play = (name: Name, from: number, told: Played): void => {
  stop()
  const mine = turn
  const now = (act: () => void) => () => {
    if (mine === turn) act()
  }
  const tape = ready(name)
  const fail = now(() => {
    broken.add(name)
    tapes.delete(name)
    stop()
    told.fail()
  })
  playing = tape
  tape.onplaying = now(() => {
    clearTimeout(timer)
    told.start()
  })
  tape.onended = now(() => {
    stop()
    told.end()
  })
  tape.onerror = fail
  timer = setTimeout(fail, PATIENCE * 1000)
  tape.currentTime = Math.max(0, from)
  tape.play().catch(fail)
}
