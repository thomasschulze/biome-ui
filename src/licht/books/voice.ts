/**
 * The browser's own voice. What the sources say and what follows from it (addresses in docs/sketches.md):
 * the list of voices may be empty at first; a voice need not tell where it is; remote voices may cost time and need a
 * network; Chrome speaks only after a gesture, and ends long utterances of some voices; on Android `pause()` ends the
 * utterance. So short utterances are given one by one, and a pause is an end with a new beginning.
 */
export interface Told {
  start: () => void
  /** The character the voice is at, in the text it was given. */
  at: (char: number) => void
  end: () => void
  /** No voice can be had: go on without. */
  fail: () => void
}

const NATURAL = /natural|neural|premium|enhanced|erweitert|siri/i
const GOOD = /google|katja|conrad|anna|petra|markus|viktor|helena/i
const TOY = /espeak|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i
const bad = new Set<string>()

/** A German voice: one on this computer before one of a service, and among these the natural ones first. */
export const choose = (voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  const worth = (v: SpeechSynthesisVoice) =>
    (v.localService ? 100 : 0) + (NATURAL.test(v.name) ? 20 : 0) + (GOOD.test(v.name) ? 8 : 0) - (TOY.test(v.name) ? 30 : 0) + (/^de[-_]de/i.test(v.lang) ? 4 : 0) + (v.default ? 1 : 0)
  return voices.filter((v) => /^de\b|^de[-_]/i.test(v.lang) && !bad.has(v.voiceURI)).sort((a, b) => worth(b) - worth(a))[0] ?? null
}

const synth = (): SpeechSynthesis | null => ('speechSynthesis' in globalThis ? speechSynthesis : null)
// Asked once early, as Chrome only begins to gather its voices then.
synth()?.getVoices()

let turn = 0
/** Kept, as Chrome has dropped events of an utterance nobody holds any more. */
const held: { u: SpeechSynthesisUtterance | null } = { u: null }
let timers: ReturnType<typeof setTimeout>[] = []
const clear = () => {
  timers.forEach(clearTimeout)
  timers = []
}

export const germanVoice = (): SpeechSynthesisVoice | null => choose(synth()?.getVoices() ?? [])

export const hush = (): void => {
  turn++
  clear()
  held.u = null
  synth()?.cancel()
}

/** `seconds` is about how long it should take, to notice a voice that never ends. */
export const speak = (text: string, seconds: number, told: Told): void => {
  hush()
  const s = synth()
  const voice = germanVoice()
  if (!s || !voice) {
    told.fail()
    return
  }
  const mine = turn
  const u = new SpeechSynthesisUtterance(text)
  held.u = u
  u.voice = voice
  u.lang = voice.lang
  u.rate = 0.9
  const now = (act: () => void) => () => {
    if (mine === turn) act()
  }
  let begun = false
  const begin = now(() => {
    if (begun) return
    begun = true
    clear()
    timers.push(setTimeout(now(done), (seconds * 2.5 + 5) * 1000))
    told.start()
  })
  const done = () => {
    turn++
    clear()
    told.end()
  }
  const broken = () => {
    bad.add(voice.voiceURI)
    speak(text, seconds, told)
  }
  u.onstart = begin
  u.onboundary = (e) => {
    if (mine !== turn) return
    begin()
    if (e.name !== 'sentence') told.at(e.charIndex)
  }
  u.onend = now(done)
  u.onerror = now(broken)
  // Right after an end Chrome sometimes swallows what is said next: a short breath between.
  timers.push(
    setTimeout(now(() => {
      // The paused state is shared by all pages and outlasts a cancel.
      s.resume()
      s.speak(u)
    }), 60),
    setTimeout(now(broken), 4000),
  )
}
