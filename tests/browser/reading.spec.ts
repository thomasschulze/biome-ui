import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, open, test } from './open.ts'

/**
 * Lowest contrast between each text and any pixel really drawn behind it. Tools
 * such as axe cannot see the canvas, so this one looks at a picture without the text.
 */
const lowestContrast = async (page: Page) => {
  const texts = await page.evaluate(() => {
    const found: { text: string; rgb: number[]; x: number; y: number; w: number; h: number }[] = []
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement
      if (!walk.currentNode.textContent?.trim() || !el?.checkVisibility()) continue
      const range = document.createRange()
      range.selectNode(walk.currentNode)
      const rgb = getComputedStyle(el).color.match(/[\d.]+/g)!.slice(0, 3).map(Number)
      for (const r of range.getClientRects()) found.push({ text: walk.currentNode.textContent.trim(), rgb, x: r.x, y: r.y, w: r.width, h: r.height })
    }
    return found
  })
  const style = await page.addStyleTag({ content: '* { color: transparent !important; transition: none !important }' })
  const png = (await page.screenshot()).toString('base64')
  await style.evaluate((el) => (el as HTMLElement).remove())
  return page.evaluate(
    async ({ texts, png }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      c.drawImage(image, 0, 0)
      const luminance = (rgb: ArrayLike<number>) => {
        const [r, g, b] = Array.from(rgb, (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
      }
      return texts.map(({ text, rgb, x, y, w, h }) => {
        const ink = luminance(rgb)
        const { data } = c.getImageData(x, y, Math.ceil(w), Math.ceil(h))
        let low = 21
        for (let i = 0; i < data.length; i += 4) {
          const ground = luminance(data.subarray(i, i + 3))
          low = Math.min(low, (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05))
        }
        return { text, contrast: Number(low.toFixed(2)) }
      })
    },
    { texts, png },
  )
}

for (const light of ['daylight', 'dusk'])
  test(`all text is readable in ${light}, closed and open`, async ({ page }) => {
    const { seed, panel } = await open(page, `light=${light}&quality=high`)
    const closed = await lowestContrast(page)
    await page.waitForTimeout(1500)
    closed.push(...(await lowestContrast(page)))
    await seed.click()
    await expect(panel).toBeVisible()
    await page.waitForTimeout(3000)
    const opened = await lowestContrast(page)
    const all = [...closed, ...opened].sort((a, b) => a.contrast - b.contrast)
    console.log(light, test.info().project.name, all[0])
    expect(opened.length).toBeGreaterThan(closed.length / 2)
    expect(all.filter((t) => t.contrast < 4.5)).toEqual([])
  })

test('axe finds nothing, closed and open', async ({ page }) => {
  const { seed, panel } = await open(page)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await seed.click()
  await expect(panel).toBeVisible()
  await page.waitForTimeout(1000)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
