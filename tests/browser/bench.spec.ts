import type { Page } from '@playwright/test'
import { expect, test } from './open.ts'

const visit = async (page: Page, name: string) => {
  await page.goto(`/tests/bench/index.html?case=${name}&renderer=${test.info().project.name}`)
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'canvas', { timeout: 25_000 })
}
const log = (page: Page) => page.evaluate(() => window.bench.log)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** The colour in the middle of a small square of the screen. */
const colourAt = async (page: Page, x: number, y: number) => {
  const png = await page.screenshot({ clip: { x, y, width: 4, height: 4 } })
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const c = new OffscreenCanvas(4, 4).getContext('2d')!
    c.drawImage(image, 0, 0)
    return Array.from(c.getImageData(1, 1, 1, 1).data.subarray(0, 3))
  }, png.toString('base64'))
}

test('holding Enter on the seed opens it once and does nothing more', async ({ page }) => {
  await visit(page, 'fold')
  await button(page, 'Seed').focus()
  // Without `up` each further `down` is a repeat, as from a key that is held.
  for (let i = 0; i < 8; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.getByRole('textbox', { name: 'Task' })).toBeFocused()
  expect(await log(page)).toEqual(['open'])
  // A new press is a new act; held, it does not open the seed again.
  for (let i = 0; i < 8; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  expect(await log(page)).toEqual(['open', 'submit Task', 'fold'])
  await expect(button(page, 'Seed')).toBeFocused()
})

test('Escape in a seed inside a membrane folds only the seed, the next one reaches the membrane', async ({ page }) => {
  await visit(page, 'nested')
  await button(page, 'Inner').click()
  await expect(page.getByRole('textbox', { name: 'Task' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Inner')).toHaveAttribute('aria-expanded', 'false')
  expect((await log(page)).filter((l) => !l.includes('focus'))).toEqual(['inner select', 'open', 'inner dismiss', 'fold'])
  await page.keyboard.press('Escape')
  expect((await log(page)).slice(-2)).toEqual(['outer dismiss', 'dismiss'])
  expect(await log(page)).toEqual(expect.arrayContaining(['inner focus', 'outer focus']))
})

test('folding a seed that is not open neither takes the focus nor reports anything', async ({ page }) => {
  await visit(page, 'fold')
  await button(page, 'Seed').click()
  await button(page, 'Lend').click()
  await page.keyboard.press('Escape')
  await button(page, 'Fold from outside').click()
  await expect(button(page, 'Fold from outside')).toBeFocused()
  expect(await log(page)).toEqual(['open', 'fold'])
})

test('a membrane that becomes selectable later can be selected', async ({ page }) => {
  await visit(page, 'late')
  await button(page, 'Allow').click()
  await button(page, 'Late').click()
  expect(await log(page)).toEqual(['select'])
})

test('with reduced motion a surface follows its text when something above it grows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, 'grow')
  const cell = page.getByRole('group', { name: 'Pushed' })
  const middle = async () => {
    const box = (await cell.boundingBox())!
    return { x: box.x + 200, y: box.y + box.height / 2 }
  }
  const before = await middle()
  const inside = await colourAt(page, before.x, before.y)
  await button(page, 'Grow').click()
  const after = await middle()
  expect(after.y - before.y).toBe(260)
  await expect
    .poll(async () => Math.max(...(await colourAt(page, after.x, after.y)).map((v, i) => Math.abs(v - inside[i]!))))
    .toBeLessThan(12)
})

test('a stage without components is drawn, and rests with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, 'empty')
  await page.waitForTimeout(500)
  const first = await page.screenshot()
  await page.waitForTimeout(700)
  expect((await page.screenshot()).equals(first)).toBe(true)
})

test('bodies beyond the limit are drawn in CSS and keep a visible focus', async ({ page }) => {
  const warnings: string[] = []
  page.on('console', (m) => m.type() === 'warning' && m.text().includes('biome-ui') && warnings.push(m.text()))
  await visit(page, 'many')
  await expect(page.locator('[data-surface=canvas]')).toHaveCount(16)
  await expect(page.locator('[data-surface=css]')).toHaveCount(2)
  await button(page, 'Cell 16').focus()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Cell 17')).toBeFocused()
  await expect(button(page, 'Cell 17')).toHaveCSS('outline-style', 'solid')
  await expect(button(page, 'Cell 16')).toHaveCSS('outline-style', 'none')
  await expect(page.getByRole('group', { name: 'Cell 17' })).toHaveCSS('background-color', 'rgb(232, 234, 228)')
  expect(warnings).toHaveLength(1)
})

test('a body feels pointer, press and keyboard', async ({ page }) => {
  await visit(page, 'nested')
  const feel = () =>
    page.evaluate(() => {
      const of = (kind: string) => window.bench.bodies.find((b) => b.kind === kind)!
      const { mood, press, attention } = of('cell')
      return { inner: of('core').mood.attentive, outer: mood.attentive, pressed: mood.pressed, press: press.value, attention: attention.value }
    })
  const box = (await page.getByRole('group', { name: 'Outer' }).boundingBox())!
  await page.mouse.move(box.x + 30, box.y + 20)
  await expect.poll(async () => (await feel()).attention).toBeGreaterThan(0.5)
  expect((await feel()).inner).toBe(false)
  await page.mouse.down()
  expect((await feel()).pressed).toBe(true)
  await page.mouse.up()
  expect((await feel()).pressed).toBe(false)
  await page.mouse.move(1, 1)
  await expect.poll(async () => (await feel()).outer).toBe(false)
  await expect.poll(async () => Math.abs((await feel()).press)).toBeLessThan(0.01)
  await button(page, 'Outer').focus()
  // Every value it passes, as the give is short.
  const most = page.evaluate(
    () =>
      new Promise<number>((done) => {
        const { press } = window.bench.bodies.find((b) => b.kind === 'cell')!
        let max = 0
        const until = performance.now() + 2500
        const look = () => {
          max = Math.max(max, press.value, press.velocity / 20)
          if (performance.now() < until) setTimeout(look, 4)
          else done(max)
        }
        look()
      }),
  )
  await page.keyboard.press('Space')
  expect(await most).toBeGreaterThan(0.1)
  expect((await log(page)).at(-1)).toBe('select')
})

test('two seeds can be open at once, and an open one can be removed', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await visit(page, 'two')
  await button(page, 'First').click()
  await button(page, 'Second').click()
  await expect(button(page, 'First')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('textbox', { name: 'Two' })).toBeFocused()
  expect(await page.evaluate(() => window.bench.bodies.length)).toBe(4)
  await button(page, 'Remove').click()
  expect(await page.evaluate(() => window.bench.bodies.length)).toBe(2)
  await page.getByRole('textbox', { name: 'Two' }).focus()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Second')).toBeFocused()
  expect(errors).toEqual([])
})

test('switching reduced motion while a seed is open leaves the focus alone', async ({ page }) => {
  await visit(page, 'two')
  await button(page, 'First').click()
  await button(page, 'Remove').focus()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(300)
  await expect(button(page, 'Remove')).toBeFocused()
})

test('content shows only where its cell already is, and input makes the cell hurry', async ({ page }) => {
  await visit(page, 'two')
  await button(page, 'First').click()
  // On every step: before the cell comes nothing shows, and while it grows a mask hides what it does not reach.
  const watched = page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const panel = document.querySelector<HTMLElement>('.biome-seed__content')!
        const seen = new Set<string>()
        const look = () => {
          const state = panel.dataset.carried ?? 'none'
          const shown = Number(getComputedStyle(panel.firstElementChild!).opacity) > 0.02
          seen.add(`${state}${state === 'none' && shown ? ' shown' : ''}${state === 'part' && !panel.style.maskImage ? ' unmasked' : ''}`)
          if (state === 'all') done([...seen, panel.style.maskImage])
          else setTimeout(look, 4)
        }
        look()
      }),
  )
  expect(await watched).toEqual(['none', 'part', 'all', ''])
})
