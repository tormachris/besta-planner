import { expect, test } from '@playwright/test'
import { article, finish, ft, size, supportLeg } from '../src/catalog'

test('duplicate a BESTÅ frame, reload it and see the estimated and in-stock costs', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('./')
  await button('Projekt').tap()
  await button('Új projekt').tap()
  await button('Tervezés indítása').tap()
  await button('Falnézet').tap()

  const frame = article('305.385.89')
  const legs = article('102.935.64')
  await page.locator('.frame-colours').getByTitle(finish(frame.finish).nameHu).tap()
  const card = page.locator('.cards button').filter({ hasText: size(frame) })
  if (!frame.available) await expect(card).toContainText('Nincs készleten')
  await card.tap()
  await page.getByRole('combobox', { name: 'Láb', exact: true }).selectOption(legs.articleNumber)
  await button('Másolat').tap()
  await page.reload()
  await button('Anyaglista').tap()

  const parts = [frame, legs, supportLeg()]
  const quantities = [2, 4, 2]
  let estimate = 0
  let stocked = 0
  for (const [index, part] of parts.entries()) {
    const row = page.getByRole('row').filter({ hasText: part.articleNumber })
    const value = part.priceHuf * quantities[index]
    await expect(row.locator('td').nth(3)).toHaveText(String(quantities[index]))
    await expect(row.locator('td').last()).toHaveText(ft(value))
    estimate += value
    if (part.available) stocked += value
    else await expect(row).toContainText('Nincs készleten')
  }
  const summary = page.locator('.grand-total')
  if (stocked === estimate) {
    await expect(summary).toHaveText('Összesen ' + ft(estimate))
  } else {
    await expect(summary).toHaveText(['Készleten lévő tételek ' + ft(stocked), 'Becsült végösszeg ' + ft(estimate)])
    await expect(page.locator('tfoot')).toContainText('Becsült részösszeg')
  }
})
