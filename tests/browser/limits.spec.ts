import { expect, open, test, visit } from './open.ts'

test('with reduced motion the picture stands still, yet follows every state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Without the frame time, whose numbers change.
  await visit(page)
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'canvas', { timeout: 25_000 })
  await page.waitForTimeout(1000)
  const closed = await page.screenshot()
  await page.waitForTimeout(1200)
  expect((await page.screenshot()).equals(closed)).toBe(true)

  const seed = page.getByRole('button', { name: /^Water the/ })
  await seed.click()
  await page.waitForTimeout(800)
  const opened = await page.screenshot()
  expect(opened.equals(closed)).toBe(false)
  await page.waitForTimeout(800)
  expect((await page.screenshot()).equals(opened)).toBe(true)

  await page.getByLabel('Dusk').click()
  await page.waitForTimeout(800)
  expect((await page.screenshot()).equals(opened)).toBe(false)
})

test('without WebGPU and WebGL the surfaces are drawn in CSS and everything still works', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined })
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await visit(page)
  const seed = page.getByRole('button', { name: /^Water the/ })
  await seed.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radio', { name: 'A glass' })).toBeFocused()
  await page.waitForTimeout(1500)
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'css')
  await expect(seed).toHaveCSS('background-color', 'rgb(233, 223, 198)')
  await expect(page.locator('.biome-seed__content')).toHaveCSS('background-color', 'rgb(232, 234, 228)')
})

test('when the graphics context is lost, CSS takes over', async ({ page }) => {
  // WebGPU offers no way to lose a device on purpose, so the page gets one that says so when it is told.
  await page.addInitScript(() => {
    if (!('GPUDevice' in window)) return
    const lost = new Promise((lose) => addEventListener('lose-device', () => lose({ reason: 'unknown', message: 'test' })))
    Object.defineProperty((window.GPUDevice as { prototype: object }).prototype, 'lost', { get: () => lost })
  })
  await open(page)
  await page.evaluate(() => {
    dispatchEvent(new Event('lose-device'))
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  })
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'css')
})

test('quality steps down on its own when frames are slow', async ({ page }) => {
  // Every frame is late here, on any computer.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (draw) => request((now) => void setTimeout(() => draw(now), 40))
  })
  await visit(page, 'timing')
  await expect(page.locator('.timing')).toContainText('high quality', { timeout: 25_000 })
  await expect(page.locator('.timing')).toContainText('medium quality', { timeout: 40_000 })
})

test('the picture keeps its share of the pixels when the window moves to a denser screen', async ({ page }) => {
  await open(page, 'quality=high')
  const share = () => page.evaluate(() => { const c = document.querySelector('canvas')!; return c.width / c.clientWidth })
  expect(await share()).toBeCloseTo(1, 2)
  const devtools = await page.context().newCDPSession(page)
  await devtools.send('Emulation.setDeviceMetricsOverride', { width: 700, height: 500, deviceScaleFactor: 2, mobile: false })
  await expect.poll(share).toBeCloseTo(1.5, 2)
})

test('after forced colours CSS draws until the new canvas is ready', async ({ page }) => {
  await open(page)
  const stage = page.locator('.biome-stage')
  await page.emulateMedia({ forcedColors: 'active' })
  await expect(stage).toHaveAttribute('data-surfaces', 'css')
  // Every state it passes, as it is short.
  await stage.evaluate((el) => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => seen.push(`${el.getAttribute('data-surfaces')} ${!!el.querySelector('canvas')?.width}`)).observe(el, { attributes: true })
  })
  await page.emulateMedia({ forcedColors: 'none' })
  await page.waitForTimeout(30)
  await expect(stage).toHaveAttribute('data-surfaces', 'css')
  await expect(stage).toHaveAttribute('data-surfaces', 'canvas', { timeout: 25_000 })
})
