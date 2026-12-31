import { expect, open, tabTo, test } from './open.ts'

for (const key of ['Enter', 'Space'])
  test(`the seed opens with ${key}, takes the focus inside, and gives it back on Escape`, async ({ page }) => {
    const { seed, panel } = await open(page)
    await tabTo(page, seed)
    await expect(seed).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toBeHidden()

    await page.keyboard.press(key)
    await expect(seed).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('radio', { name: 'A glass' })).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(seed).toBeFocused()
    await expect(seed).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toBeHidden()
  })

test('the whole task can be done with the keyboard', async ({ page }) => {
  const { seed, panel } = await open(page)
  await tabTo(page, seed)
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'A good soak' })).toBeChecked()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Water it' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('A good soak for the fern. Thank you.')
  await expect(seed).toBeFocused()
  await expect(panel).toBeHidden()
})

test('focus can leave an open seed: it is no trap', async ({ page }) => {
  const { seed } = await open(page)
  await tabTo(page, seed)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radio', { name: 'A glass' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(seed).toBeFocused()
  await expect(seed).toHaveAttribute('aria-expanded', 'true')
})

test('a membrane is chosen with Space and let go with Escape', async ({ page }) => {
  const { fern, basil, seed } = await open(page)
  await expect(fern).toHaveAttribute('aria-pressed', 'true')
  await tabTo(page, basil)
  await page.keyboard.press('Space')
  await expect(basil).toHaveAttribute('aria-pressed', 'true')
  await expect(fern).toHaveAttribute('aria-pressed', 'false')
  await expect(seed).toHaveText('Water the basil')
  await page.keyboard.press('Escape')
  await expect(basil).toHaveAttribute('aria-pressed', 'false')
  await expect(basil).toBeFocused()
})

test('keyboard focus is drawn round the surface, and a click draws none', async ({ page }) => {
  // Nothing moves on its own here, so only the focus can change the picture.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { basil } = await open(page)
  const box = await basil.boundingBox()
  if (!box) throw new Error('no box')
  // A strip below the lower edge of the cell, where the ring runs.
  const clip = { x: box.x + box.width * 0.4, y: box.y + box.height - 10, width: 40, height: 34 }
  const ring = () =>
    page.screenshot({ clip }).then((png) =>
      page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
        const c = new OffscreenCanvas(image.width, image.height).getContext('2d')!
        c.drawImage(image, 0, 0)
        const { data: px } = c.getImageData(0, 0, image.width, image.height)
        let dark = 0
        for (let i = 0; i < px.length; i += 4) if (px[i]! < 50 && px[i + 1]! < 85) dark++
        return dark
      }, png.toString('base64')),
    )
  expect(await ring()).toBe(0)
  await basil.click()
  await page.waitForTimeout(500)
  expect(await ring()).toBe(0)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(basil).toBeFocused()
  await expect.poll(ring).toBeGreaterThan(40)
})
