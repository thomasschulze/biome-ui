/**
 * Films a sketch with a fixed clock: every frame is computed on its own, so the film has the intended speed on any
 * computer, also without a graphics card, and says nothing about the frame rate that computer reaches.
 *
 * node scripts/film.ts <address> <a|b|c> <folder> <moments: 4.6,6.8 or 0-13@24> [width] [height] [part: 1/4] [more]
 *
 * `more` goes to the address, for B such as 'act=shower&view=8,-15,10,1.9' (yaw, pitch, field of view, sharp at).
 *
 * Frames that are already in the folder are kept, so a long film can be made in several rounds and by several at once.
 */
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { launch } from './browser.ts'

const [address = 'http://localhost:5173', look = 'a', folder = 'film', moments = '4.6', width = '1280', height = '720', part = '1/1', more = ''] = process.argv.slice(2)
const range = /^([\d.]+)-([\d.]+)@(\d+)$/.exec(moments)
const times = range
  ? Array.from({ length: Math.round((Number(range[2]) - Number(range[1])) * Number(range[3])) }, (_, i) => ({
      name: String(Math.round(Number(range[1]) * Number(range[3])) + i).padStart(4, '0'),
      t: Number(range[1]) + i / Number(range[3]),
    }))
  : moments.split(',').map((m) => ({ name: `${look}_${m}`, t: Number(m) }))

const [mine = 1, parts = 1] = part.split('/').map(Number)
const open = range ? times.filter(({ name }, i) => i % parts === mine - 1 && !existsSync(`${folder}/${name}.jpg`)) : times
if (!open.length) process.exit(0)
await mkdir(folder, { recursive: true })
const browser = await launch()
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } })
page.on('pageerror', (e) => console.log('page:', e.message))
page.on('console', (m) => {
  if (m.type() === 'error' || (m.type() === 'warning' && /TSL|shader|Node/i.test(m.text()))) console.log('console:', m.text().slice(0, 900))
})
await page.goto(`${address}/?film&sketch=${look}&${more}`)
// Pictures, geometry and shaders arrive in real time: draw until the picture is no longer black.
let ready = false
for (let i = 0; i < 100 && !ready; i++) {
  await page.waitForTimeout(250)
  const size = await page.evaluate(() => (window.shoot && document.querySelector('canvas') ? window.shoot(0).length : 0)).catch(() => 0)
  ready = size > (Number(width) * Number(height)) / 20
}
if (!ready) console.log('the picture stayed black')
const started = Date.now()
for (const { name, t } of open) {
  const url = await page.evaluate((t) => window.shoot?.(t) ?? '', t)
  await writeFile(`${folder}/${name}.jpg`, url.slice(url.indexOf(',') + 1), 'base64')
}
console.log(`${look}: ${open.length} frames, ${((Date.now() - started) / 1000 / open.length).toFixed(2)} s each`)
await browser.close()
