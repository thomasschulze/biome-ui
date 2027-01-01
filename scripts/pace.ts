/**
 * Compares the software frame times of two versions of sketch B, in turn, so that both see the same load of the computer.
 *
 * node scripts/pace.ts <address 1> <address 2> <high|medium|low> <act> <moment 1,moment 2> [rounds]
 */
import { launch } from './browser.ts'

const [one = '', two = '', quality = 'high', act = 'day', moments = '0.6', rounds = '6'] = process.argv.slice(2)
const browser = await launch()
const pages = []
for (const address of [one, two]) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  await page.goto(`${address}/?film&sketch=b&quality=${quality}&act=${act}`)
  for (let i = 0; i < 100; i++) {
    await page.waitForTimeout(200)
    if ((await page.evaluate(() => (window.shoot && document.querySelector('canvas') ? window.shoot(0).length : 0)).catch(() => 0)) > 11000) break
  }
  pages.push(page)
}
for (const t of moments.split(',').map(Number)) {
  const times: number[][] = [[], []]
  for (const page of pages) await page.evaluate((t) => window.shoot?.(t), t)
  for (let i = 0; i < Number(rounds) * 2; i++) {
    const k = i % 2
    // Twice the same number of pictures each, a hundredth of a second apart.
    times[k]?.push(await (pages[k] as (typeof pages)[number]).evaluate(({ t, i }) => {
      const start = performance.now()
      for (let j = 1; j <= 3; j++) window.shoot?.(t + i * 0.03 + j * 0.01)
      return (performance.now() - start) / 3
    }, { t, i: i >> 1 }))
  }
  const middle = times.map((l) => [...l].sort((a, b) => a - b)[l.length >> 1] as number)
  console.log(quality, act, t, middle.map((m) => `${m.toFixed(0)} ms`).join(' / '))
}
await browser.close()
