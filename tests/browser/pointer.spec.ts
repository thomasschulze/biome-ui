import { expect, open, test } from './open.ts'

test('a click unfolds the seed and a second one folds it back', async ({ page }) => {
  const { seed, panel } = await open(page)
  await seed.click()
  await expect(panel).toBeVisible()
  await seed.click()
  await expect(panel).toBeHidden()
  await expect(seed).toBeFocused()
})

test('it can be opened again while it still folds back', async ({ page }) => {
  const { seed, panel } = await open(page)
  await seed.click()
  await expect(seed).toHaveAttribute('aria-expanded', 'true')
  await seed.dblclick()
  await expect(seed).toHaveAttribute('aria-expanded', 'true')
  await page.waitForTimeout(700)
  await expect(panel).toBeVisible()
})

test('a click on the text of a membrane chooses it', async ({ page }) => {
  const { basil } = await open(page)
  await page.getByText('Leaning towards the glass.').click({ force: true })
  await expect(basil).toHaveAttribute('aria-pressed', 'true')
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('everything works by touch and fits a narrow screen', async ({ page }) => {
    const { seed, panel, basil } = await open(page)
    await basil.tap()
    await expect(basil).toHaveAttribute('aria-pressed', 'true')
    await seed.tap()
    await expect(panel).toBeVisible()
    await page.getByText('A sip').tap()
    await page.getByRole('button', { name: 'Not now' }).tap()
    await expect(panel).toBeHidden()
    await expect(seed).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})
