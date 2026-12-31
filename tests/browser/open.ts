import { test as base, expect, type Locator, type Page } from '@playwright/test'

interface Garden {
  page: Page
  seed: Locator
  panel: Locator
  fern: Locator
  basil: Locator
}

export const visit = async (page: Page, query = '') => {
  const renderer = base.info().project.name
  await page.goto(`/?renderer=${renderer}&${query}`)
}

/** Opens the demo on the renderer of the project and waits until the canvas is drawn. */
export const open = async (page: Page, query = ''): Promise<Garden> => {
  await visit(page, `timing&${query}`)
  await expect(page.locator('.biome-stage')).toHaveAttribute('data-surfaces', 'canvas', { timeout: 25_000 })
  await expect(page.locator('.timing')).toContainText(String(base.info().project.metadata.backend))
  return {
    page,
    seed: page.getByRole('button', { name: /^Water the/ }),
    panel: page.getByRole('group', { name: /^Water the/ }),
    fern: page.getByRole('button', { name: 'Fern by the window' }),
    basil: page.getByRole('button', { name: 'Basil on the sill' }),
  }
}

export const tabTo = async (page: Page, target: Locator) => {
  for (let i = 0; i < 12; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}

export { base as test, expect }
