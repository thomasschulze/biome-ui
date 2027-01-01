/**
 * Plays a sketch as a person would, with pointer and Enter on the real clock, and reports errors.
 *
 * node scripts/live.ts <address> <a|b|c> <folder> [webgl]
 */
import { mkdir } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:5173', look = 'a', folder = 'film', renderer = ''] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
page.on('pageerror', (e) => console.log('page:', e.message))
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(`${m.type()}:`, m.text().slice(0, 400))
})
await page.goto(`${address}/?sketch=${look}&renderer=${renderer}`)
const reached = async (t: number) => {
  await page.waitForFunction((t) => (window.story?.() ?? 0) >= t, t, { timeout: 80_000, polling: 200 })
  console.log(look, 'reached', t)
}
await reached(0.9)
await page.keyboard.press('Enter')
await reached(4.9)
await page.screenshot({ path: `${folder}/${look}-live-day.png` })
await page.mouse.move(5, 80)
await reached(9.35)
await page.mouse.click(160, 130)
await reached(11)
await page.screenshot({ path: `${folder}/${look}-live-way.png` })
await browser.close()
