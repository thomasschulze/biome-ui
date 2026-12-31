/**
 * Pictures of the demo in every state, light and renderer.
 * node scripts/screenshots.ts <address> <folder>
 */
import { mkdir } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:4173', folder = 'test-results/screenshots'] = process.argv.slice(2)
await mkdir(folder, { recursive: true })
const browser = await launch()

const shoot = async (light: string, renderer: string) => {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 } })
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(light, renderer, m.text().slice(0, 600)))
  page.on('pageerror', (e) => console.log(light, renderer, e.message))
  await page.goto(`${address}/?light=${light}&renderer=${renderer}&quality=high`)
  await page.locator('[data-surfaces=canvas]').waitFor({ timeout: 25_000 })
  const seed = page.locator('.biome-seed__core')
  const shot = async (state: string) => {
    // Software draws a few frames a second and the cell takes its time to settle.
    if (state === 'open') await page.locator('[data-carried=all]').waitFor({ timeout: 25_000 })
    await page.waitForTimeout(state === 'open' ? 7500 : 1500)
    await page.screenshot({ path: `${folder}/${light}-${state}-${renderer}.png` })
  }
  await shot('closed')
  for (let i = 0; i < 9 && !(await seed.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
  await shot('focused')
  await page.keyboard.press('Enter')
  await shot('open')
  await page.close()
}

// Two at a time, as software rendering takes all the cores it gets.
for (const renderer of (process.env.RENDERER ?? 'webgpu,webgl').split(',')) await Promise.all(['daylight', 'dusk'].map((light) => shoot(light, renderer)))
await browser.close()
