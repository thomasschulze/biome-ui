/**
 * Uses the window of sketch B as a person would, on the real clock: asks for the weather, lets the day pass, looks along
 * the panes, goes back. Prints what is there after each act and fails if something does not come.
 *
 * node scripts/window.ts <address> <folder> <ask|look|back> [quality] [webgl]
 */
import { mkdir } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:5173', folder = 'film', part = 'ask', quality = 'low', renderer = ''] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const SIZE = { width: 256, height: 144 }
const browser = await launch()
const page = await browser.newPage({ viewport: SIZE })
page.on('pageerror', (e) => console.log('page:', e.message))
page.on('console', (m) => {
  // A shader the card refuses leaves the rest running: the picture is wrong, the state is not.
  if (m.type() === 'error') process.exitCode = 1
  if (m.type() === 'error' || m.type() === 'warning') console.log(`${m.type()}:`, m.text().slice(0, 400))
})
await page.goto(`${address}/?sketch=b&quality=${quality}&renderer=${renderer}`)
type State = Record<string, string | number>
const until = async (what: string, test: (s: State) => boolean) => {
  const from = Date.now()
  for (;;) {
    const s = await page.evaluate(() => window.licht?.() ?? {})
    if (test(s)) {
      console.log(what, `${((Date.now() - from) / 1000).toFixed(1)} s`, s.focus, s.hour, s.written, '| told:', (await page.locator('[aria-live]').innerText()).slice(0, 110))
      await page.screenshot({ path: `${folder}/window-${what}.png` })
      return
    }
    if (Date.now() - from > 50_000) throw new Error(`${what} did not come: ${JSON.stringify(s)}`)
    await page.waitForTimeout(150)
  }
}
/** Looks at a place in the picture, 0 to 1 across and down. */
const look = (x: number, y: number) => page.mouse.move(x * SIZE.width, y * SIZE.height)
await page.waitForSelector('canvas')
await until('ready', (s) => s.window === 0)
if (part === 'ask') {
  // Asked: the day passes once and comes back to now.
  await page.keyboard.type('Wie wird das Wetter?')
  await page.keyboard.press('Enter')
  await until('asked', (s) => s.focus === 'window' && s.window === 1)
  await until('shower', (s) => Number(s.hour) > 14.4)
  await until('evening', (s) => Number(s.hour) > 17.3)
  await until('now-again', (s) => s.hour === 9 && String(s.written).startsWith('Jetzt'))
  await until('left-alone', (s) => s.focus === 'rest')
} else if (part === 'look') {
  // Looked at: the gaze opens it and is the time.
  await look(0.62, 0.22)
  await until('looked', (s) => s.focus === 'window')
  await look(0.58, 0.28)
  await until('chosen', (s) => Number(s.hour) > 11)
  await look(0.66, 0.28)
  await until('later', (s) => Number(s.hour) > 15)
  await look(0.46, 0.28)
  await until('earlier', (s) => Number(s.hour) < 13)
  await look(0.98, 0.75)
  await until('looked-away', (s) => s.focus === 'rest')
} else {
  // Closed by hand it stays closed under a gaze that has not moved. The day on the table stays what the other words open.
  await look(0.62, 0.22)
  await until('looked', (s) => s.focus === 'window')
  await page.keyboard.press('Escape')
  await until('escape', (s) => s.focus === 'rest' && s.window === 0 && s.hour === 9)
  await page.waitForTimeout(1500)
  await until('stays-shut', (s) => s.focus === 'rest')
  await page.keyboard.type('Wie wird mein Tag?')
  await page.keyboard.press('Enter')
  await until('day', (s) => s.focus === 'day' && Number(s.day) > 0.3)
}
await browser.close()
