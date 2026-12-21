import { expect, test } from '@playwright/test'

test('returning to 3D preserves the last image and redraws after a plan edit', async ({ page }) => {
  const view = (name: string) => page.getByRole('button', { name, exact: true }).tap()
  await page.goto('./')
  const canvas = page.locator('.scene-host canvas')
  await expect(canvas).toBeVisible({ timeout: 20_000 })
  await expect.poll(async () => (await canvas.screenshot()).length, { timeout: 20_000 }).toBeGreaterThan(30_000)
  const before = await canvas.screenshot()
  const calls = await page.evaluateHandle(() => {
    const stats = { draws: 0 }
    const draw = WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      stats.draws++
      draw.apply(this, args)
    }
    return stats
  })

  await view('Alaprajz')
  await expect(canvas).toBeHidden()
  await view('3D')
  expect((await canvas.screenshot()).equals(before)).toBe(true)
  expect(await calls.evaluate(s => s.draws)).toBe(0)

  await view('Alaprajz')
  await view('Kanapé eltávolítása')
  await view('3D')
  await expect.poll(() => calls.evaluate(s => s.draws)).toBeGreaterThan(0)
  const edited = await canvas.screenshot()
  expect(edited.length).toBeGreaterThan(30_000)
  expect(edited.equals(before)).toBe(false)
})
