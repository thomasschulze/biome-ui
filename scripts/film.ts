/**
 * Films the demo with a fixed clock: every frame is computed, drawn and
 * captured on its own. The film shows the intended speed on any computer and
 * says nothing about the frame rate that computer reaches.
 *
 * node scripts/film.ts <address> <folder for frames> [light] [renderer] [fps] [quality]
 */
import { mkdir, writeFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { launch } from './browser.ts'

const [address = 'http://localhost:4173', folder = 'test-results/film', light = 'daylight', renderer = 'webgl', fps = '30', quality = 'high'] = process.argv.slice(2)
const step = 1000 / Number(fps)

const point = async (page: Page, x: number, y: number) => page.mouse.move(x, y)

/** What happens when, in seconds. */
const script: [at: number, act: (page: Page) => Promise<void>][] = [
  // Until then only the current moves.
  [2.6, (p) => p.getByLabel('Dusk').focus()],
  [2.9, (p) => p.keyboard.press('Tab')],
  [3.1, (p) => p.keyboard.press('Tab')],
  [3.6, (p) => p.keyboard.press('Tab')],
  [4.1, (p) => p.keyboard.press('Tab')],
  [5.0, (p) => p.keyboard.press('Enter')],
  [7.4, (p) => p.keyboard.press('ArrowDown')],
  [8.4, (p) => p.keyboard.press('Escape')],
  [9.7, (p) => point(p, 330, 480)],
  [10.3, (p) => p.mouse.down()],
  [10.42, (p) => p.mouse.up()],
]
const seconds = 12.6
/** Frames before this second are computed but not captured. */
const from = Number(process.env.FROM ?? 0)
const until = Number(process.env.UNTIL ?? seconds)

await mkdir(folder, { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 1180, height: 700 } })
page.on('pageerror', (e) => console.log(e.message))
await page.clock.install({ time: 0 })
// Installed, the clock still runs by itself, and would ask for frames faster than software can draw them.
await page.clock.pauseAt(1000)
// One picture for each step, whatever the rate.
await page.addInitScript((ms) => {
  window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), ms)
  window.cancelAnimationFrame = (id) => window.clearTimeout(id)
}, Math.floor(step))
await page.goto(`${address}/?light=${light}&renderer=${renderer}&quality=${quality}`)
// The renderer is loaded in real time; only then does the page's clock begin to step.
const canvas = page.locator('[data-surfaces=canvas]')
for (let i = 0; i < 300 && !(await canvas.count()); i++) {
  await page.clock.runFor(step)
  await page.waitForTimeout(30)
}

// Playwright's own screenshot waits for a frame of the page, whose clock stands still.
const devtools = await page.context().newCDPSession(page)
let next = 0
const started = Date.now()
for (let frame = 0; frame < until * Number(fps); frame++) {
  while (script[next] && script[next]![0] * 1000 <= frame * step) await script[next++]![1](page)
  await page.clock.runFor(step)
  // CSS keeps its own time, so it is moved by hand.
  await page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      if (a.playState !== 'paused') a.pause()
      a.currentTime = Number(a.currentTime ?? 0) + ms
      if (a.currentTime >= Number(a.effect?.getComputedTiming().endTime)) a.finish()
    }
  }, step)
  if (frame < from * Number(fps)) continue
  const { data } = await devtools.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 })
  await writeFile(`${folder}/${String(frame).padStart(4, '0')}.jpg`, data, 'base64')
}
console.log(`${light}: ${Math.round((Date.now() - started) / 1000)} s`)
await browser.close()
