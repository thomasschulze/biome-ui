/**
 * Uses sketch B as a person would, on the real clock: types, looks at the lamp, confirms, goes back. Prints what is
 * there after each act and any error, and takes pictures.
 *
 * node scripts/hand.ts <address> <folder> [quality] [webgl]
 */
import { mkdir } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:5173', folder = 'film', quality = 'low', renderer = ''] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
page.on('pageerror', (e) => console.log('page:', e.message))
page.on('console', (m) => {
  // A shader the card refuses leaves the rest running: the picture is wrong, the state is not.
  if (m.type() === 'error') process.exitCode = 1
  if (m.type() === 'error' || m.type() === 'warning') console.log(`${m.type()}:`, m.text().slice(0, 400))
})
await page.goto(`${address}/?sketch=b&quality=${quality}&renderer=${renderer}`)
const until = async (what: string, name: string, least: number) => {
  await page.waitForFunction(([n, l]) => Number(window.licht?.()[n as string] ?? 0) >= Number(l), [name, least] as const, { timeout: 90_000, polling: 200 })
  console.log(what, JSON.stringify(await page.evaluate(() => window.licht?.()), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)))
  await page.screenshot({ path: `${folder}/hand-${what}.png` })
}
await page.waitForSelector('canvas')
await page.keyboard.type('Wie wird mein Tag?')
await until('typed', 'speech', 1)
await page.keyboard.press('Enter')
await until('day', 'words', 1)
await page.mouse.move(3, 90)
await until('lamp', 'arc', 1)
await page.keyboard.type('Mach das etwas wärmer.')
await page.keyboard.press('Enter')
await until('warm', 'warm', 1)
await page.mouse.move(400, 100)
await until('early', 'early', 1)
await page.mouse.click(240, 100)
await until('way', 'way', 1)
await page.keyboard.press('Escape')
await page.waitForFunction(() => window.licht?.().day === 0 && window.licht?.().way === 0, null, { timeout: 60_000 })
await page.screenshot({ path: `${folder}/hand-home.png` })
console.log('home', await page.locator('form').innerText())
await browser.close()
