/**
 * Has sketch B read aloud as a person would, on the real clock, from the recordings or with a stand-in for the browser's voice
 * that notes what it is given and answers with the events of the Web Speech API. Prints what happened.
 *
 * node scripts/books.ts <address> <folder> <record|marks|plain|none> <hand|speech|all> [quality] [books]
 *
 * hand: gaze, click, keys; speech: everything by sentences; all: each book in turn, looks for its sound, a pause and its last word; [books] picks some, such as 0,1.
 * record: the recordings are played; else the browser cannot play them and its own voice reads:
 * marks: the voice tells each word; plain: only start and end; none: there is no German voice.
 */
import { mkdir } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:5173', folder = 'film', kind = 'record', part = 'hand', quality = 'low', some = '0,1,2,3'] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
// The single file has to do without a network.
if (address.startsWith('file:')) await page.context().setOffline(true)
page.on('pageerror', (e) => console.log('page:', e.message))
page.on('console', (m) => {
  // A shader the card refuses leaves the rest running: the picture is wrong, the state is not.
  if (m.type() === 'error') process.exitCode = 1
  if (m.type() === 'error' || m.type() === 'warning') console.log(`${m.type()}:`, m.text().slice(0, 300))
})
await page.addInitScript((kind) => {
  // The recordings are not in the page: they are caught when they begin.
  const tapes = new Set<HTMLMediaElement>()
  Object.assign(window, { tapes })
  const { play } = HTMLMediaElement.prototype
  HTMLMediaElement.prototype.play = function () {
    tapes.add(this)
    return play.call(this)
  }
  if (kind !== 'record') HTMLMediaElement.prototype.canPlayType = () => ''
  const said: { text: string; voice: string; cut: boolean }[] = []
  Object.assign(window, { said })
  let timers: number[] = []
  const voice = (name: string, lang: string, localService: boolean) => ({ name, lang, localService, voiceURI: name, default: false })
  const voices = [voice('English', 'en-US', true), voice('Katja Online (Natural)', 'de-DE', false), voice('eSpeak Deutsch', 'de', true), voice('Anna', 'de-DE', true)]
  class Utterance {
    voice: { name: string } | null = null
    onstart?: () => void
    onend?: () => void
    onerror?: (e: object) => void
    onboundary?: (e: object) => void
    readonly text: string
    constructor(text: string) {
      this.text = text
    }
  }
  let current: Utterance | null = null
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance })
  Object.defineProperty(window, 'speechSynthesis', {
    value: {
      getVoices: () => (kind === 'none' ? voices.slice(0, 1) : voices),
      resume: () => undefined,
      cancel: () => {
        timers.forEach(clearTimeout)
        timers = []
        const cut = current
        current = null
        if (cut) {
          ;(said.at(-1) as (typeof said)[number]).cut = true
          setTimeout(() => cut.onerror?.({ error: 'interrupted' }), 1)
        }
      },
      speak: (u: Utterance) => {
        current = u
        said.push({ text: u.text, voice: u.voice?.name ?? '', cut: false })
        let at = 30
        const later = (act: () => void) => timers.push(window.setTimeout(act, at))
        later(() => u.onstart?.())
        for (const m of u.text.matchAll(/\S+/g)) {
          if (kind === 'marks') later(() => u.onboundary?.({ name: 'word', charIndex: m.index, charLength: m[0].length }))
          at += 120 + m[0].length * 22
        }
        later(() => {
          current = null
          u.onend?.()
        })
      },
    },
  })
}, kind)
await page.goto(`${address}${address.startsWith('file:') ? '' : '/'}?sketch=b&quality=${quality}`)
const state = () => page.evaluate(() => window.licht?.() ?? {})
const until = async (what: string, test: string) => {
  const ok = await page.waitForFunction(`(() => { const l = window.licht?.(); return l && (${test}) })()`, null, { timeout: 60_000, polling: 100 }).then(() => true, () => false)
  const s = await state()
  if (!ok) process.exitCode = 1
  console.log(ok ? 'ok  ' : 'FAIL', what, JSON.stringify(Object.fromEntries(['focus', 'pick', 'chosen', 'word', 'open', 'script', 'away', 'speech', 'warm'].map((k) => [k, typeof s[k] === 'number' ? Math.round((s[k] as number) * 100) / 100 : s[k]]))), '|', await page.locator('p[aria-live]').innerText())
  await page.screenshot({ path: `${folder}/books-${kind}-${what.replaceAll(' ', '-')}.png` })
}
const said = () => page.evaluate(() => (window as unknown as { said: { text: string; voice: string; cut: boolean }[] }).said)
const say = async (text: string) => {
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}
/** What sounds: which file, where it is, how many at once. */
const sound = () =>
  page.evaluate(() => {
    const on = [...(window as unknown as { tapes: Set<HTMLMediaElement> }).tapes].filter((t) => !t.paused)
    return { on: on.length, at: on[0]?.currentTime ?? -1, file: on[0]?.src.slice(-60) ?? '', length: on[0]?.duration ?? 0 }
  })
const check = (ok: boolean, ...what: unknown[]) => {
  if (!ok) process.exitCode = 1
  console.log(ok ? 'ok  ' : 'FAIL', ...what)
}
/** In a pause neither the word nor the sound goes on. */
const holds = async (what: string) => {
  const [w, s] = [await word(), await sound()]
  await page.waitForTimeout(1500)
  check((await word()) === w && s.on === 0 && (await sound()).on === 0, what, 'holds at word', w)
  return w
}
const word = async () => (await state())['word'] as number

await page.waitForSelector('canvas')
await until('there', 'l.focus === "rest"')
await page.waitForTimeout(1500)
if (part === 'hand') {
  // The row at rest: a little right of the middle, below it.
  await page.mouse.move(321, 153)
  await until('looked at', 'l.focus === "books" && l.pick >= 0 && l.near === 1')
  const before = (await state())['pick'] as number
  const other = before ? before - 1 : 1
  await page.keyboard.press(before ? 'ArrowLeft' : 'ArrowRight')
  await until('another book', `l.focus === "books" && l.pick === ${other}`)
  await page.keyboard.press('Enter')
  await until('reads', `l.chosen === ${other} && l.word >= 3`)
  await page.mouse.click(240, 120)
  await page.waitForTimeout(700)
  const held = await holds('pause by click')
  await page.mouse.click(240, 120)
  await until('goes on', `l.word > ${held + 2}`)
  await page.mouse.move(478, 120)
  await until('eyes away, voice goes on', `l.away === 1 && l.word > ${held + 4}`)
  await page.mouse.move(240, 120)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  check((await sound()).on === 0, 'Escape ends the sound')
  await until('everything back', 'l.focus === "rest" && l.open === 0 && l.script === 0 && l.near === 0')
} else if (part === 'all') {
  for (const [i, name] of ['Mondnacht', 'Sterntaler', 'Panther', 'Lattenzaun'].entries()) {
    if (!some.includes(String(i))) continue
    await say(`Lies ${name}`)
    await until(`${name} begins`, `l.chosen === ${i} && l.word >= 2`)
    const a = await sound()
    await page.waitForTimeout(1000)
    const b = await sound()
    if (kind === 'record') check(b.on === 1 && b.at > a.at, name, 'sounds', a.at.toFixed(2), 'to', b.at.toFixed(2), 'of', b.length.toFixed(1), 's')
    await page.mouse.click(240, 120)
    await page.waitForTimeout(700)
    const held = await holds(`${name}, pause by click`)
    await page.mouse.click(240, 120)
    await until(`${name} goes on`, `l.word > ${held + 1}`)
    // Near its end, to hear it out.
    await page.evaluate(() => {
      for (const t of (window as unknown as { tapes: Set<HTMLMediaElement> }).tapes) if (!t.paused) t.currentTime = t.duration - 4
    })
    if (kind === 'record') await until(`${name} ends`, 'l.chosen === -1 && l.open === 0 && l.focus === "books"')
  }
} else {
  await say('Lies mir etwas vor')
  await until('read by speech', 'l.focus === "read" && l.word >= 2')
  await say('Stopp')
  await page.waitForTimeout(700)
  const again = await holds('pause by "Stopp"')
  await say('weiter')
  await until('weiter', `l.word > ${again + 1}`)
  await say('Mach das etwas wärmer.')
  await until('warmer while reading', 'l.warm === 1 && l.focus === "read"')
  await say('Lies mir den Panther vor')
  await until('another book by name', 'l.chosen === 2 && l.word >= 1')
  await say('Wie wird mein Tag?')
  await until('the day instead', 'l.focus === "day" && l.open === 0 && l.day === 1')
}
const all = await said()
console.log(`${all.length} utterances, longest ${Math.max(0, ...all.map((s) => s.text.length))} characters, voice ${[...new Set(all.map((s) => s.voice))].join()}, cut off ${all.filter((s) => s.cut).length}`)
console.log(all.slice(0, 5).map((s) => `  ${s.text}`).join('\n'))
await browser.close()
