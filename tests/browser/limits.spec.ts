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
  await expect(seed).toHaveCSS('background-color', 'rgb(232, 179, 108)')
  await expect(page.locator('.biome-seed__content')).toHaveCSS('background-color', 'rgb(232, 242, 234)')
})

test('when the graphics context is lost, CSS takes over', async ({ page }) => {
  test.skip(test.info().project.name !== 'webgl', 'only WebGL has a way to lose the context on purpose')
  await open(page)
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  })
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'css')
})
