import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const saved = (page: Page): Promise<Project> => page.evaluate(() => JSON.parse(localStorage.getItem('besta-planner:project')!))
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const preview = (page: Page) => page.getByRole('region', { name: 'Megosztott terv' })

async function openShare(page: Page) {
  await button(page, 'Megosztás').tap()
  const field = page.getByRole('dialog', { name: 'Terv megosztása' }).getByLabel('Megosztási hivatkozás')
  await expect(field).toHaveValue(/#plan=[\w-]+$/)
  return field.inputValue()
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', err => { throw err })
  await page.goto('./')
  await expect(button(page, 'Megosztás')).toBeVisible()
})

test('copy and native sharing use the same snapshot without navigating', async ({ page }) => {
  const start = page.url()
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      clipboard: { value: { writeText: async (text: string) => { document.body.dataset.copied = text } } },
      canShare: { value: (data: ShareData) => !!data.url },
      share: { value: async (data: ShareData) => { document.body.dataset.shared = data.url } },
    })
  })
  const link = await openShare(page)
  await button(page, 'Hivatkozás másolása').tap()
  await expect(page.getByRole('status')).toHaveText('Hivatkozás másolva.')
  await expect(page.locator('body')).toHaveAttribute('data-copied', link)
  await button(page, 'Megosztás az eszközön').tap()
  await expect(page.locator('body')).toHaveAttribute('data-shared', link)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(page.url()).toBe(start)
})

test('manual copy remains available on a phone without sharing or clipboard access', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.evaluate(() => {
    Object.defineProperties(navigator, { share: { value: undefined }, clipboard: { value: undefined } })
    Object.defineProperty(document, 'execCommand', { value: () => false })
  })
  const link = await openShare(page)
  await expect(button(page, 'Megosztás az eszközön')).toHaveCount(0)
  expect((await button(page, 'Hivatkozás másolása').boundingBox())!.width).toBeGreaterThan(200)
  await button(page, 'Hivatkozás másolása').tap()
  await expect(page.getByRole('status')).toHaveText('Másold ki a kijelölt hivatkozást.')
  const field = page.getByLabel('Megosztási hivatkozás')
  await expect(field).toBeFocused()
  expect(await field.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([0, link.length])
})

test('a shared plan survives reload and only replaces the local design after adoption', async ({ page }) => {
  const link = await openShare(page)
  const shared = await saved(page)
  await button(page, 'Bezárás').tap()
  await button(page, 'Projekt').tap()
  await button(page, 'Új projekt').tap()
  await button(page, 'Tervezés indítása').tap()
  const local = await saved(page)
  expect(local.objects).toEqual([])
  expect(shared.objects.length).toBeGreaterThan(0)

  await page.goto(link)
  await expect(preview(page)).toBeVisible()
  expect(await saved(page)).toEqual(local)
  await page.reload()
  await expect(preview(page)).toBeVisible()
  await expect(button(page, '3D')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Projekt')).toHaveCount(0)
  await button(page, 'Alaprajz').tap()
  await expect(button(page, '90° forgatás').and(page.locator(':enabled'))).toHaveCount(0)
  await button(page, 'Falnézet').tap()
  await expect(page.locator('[data-item]').first()).toBeVisible()
  await expect(page.locator('.cards button:enabled')).toHaveCount(0)
  await button(page, 'Anyaglista').tap()
  await expect(button(page, 'CSV letöltése')).toBeEnabled()
  await expect(page.locator('td button').first()).toBeVisible()
  await button(page, 'Vissza a tervhez').tap()
  await button(page, 'Vissza a saját tervemhez').tap()
  await expect(button(page, 'Projekt')).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  expect(await saved(page)).toEqual(local)

  await page.goto(link)
  page.once('dialog', dialog => dialog.accept())
  await button(page, 'Terv átvétele').tap()
  await expect(button(page, 'Projekt')).toBeVisible()
  expect(new URL(page.url()).hash).toBe('')
  await expect.poll(() => saved(page)).toEqual(shared)
  await page.reload()
  await expect(button(page, 'Projekt')).toBeVisible()
  expect(await saved(page)).toEqual(shared)
})

test('malformed fragments and history navigation preserve the local project', async ({ page }) => {
  const start = page.url()
  const link = await openShare(page)
  const local = await saved(page)
  await button(page, 'Bezárás').tap()
  await page.goto(link)
  await expect(preview(page)).toBeVisible({ timeout: 15_000 })
  await page.goto('./#plan=broken')
  await expect(button(page, 'Vissza a saját tervemhez')).toBeVisible()
  await expect(button(page, 'Terv átvétele')).toHaveCount(0)
  expect(await saved(page)).toEqual(local)
  await page.goBack()
  await expect(page).toHaveURL(link)
  await expect(preview(page)).toBeVisible({ timeout: 15_000 })
  await page.goBack()
  await expect(page).toHaveURL(start)
  await expect(button(page, 'Projekt')).toBeVisible({ timeout: 15_000 })
  expect(await saved(page)).toEqual(local)
})

test('leaving a shared link preserves changes saved in another tab', async ({ page, context }) => {
  const link = await openShare(page)
  await button(page, 'Bezárás').tap()
  const recipient = await context.newPage()
  await recipient.goto(link)
  await expect(preview(recipient)).toBeVisible()
  await button(page, 'Alaprajz').tap()
  await button(page, 'Téglalap').tap()
  await page.getByLabel('Név',{ exact: true }).fill('Étkező')
  const local = await saved(page)
  expect(local.room.areas?.at(-1)?.name).toBe('Étkező')
  await button(recipient, 'Alaprajz').tap()
  await expect(recipient.locator('.plan')).not.toContainText('Étkező')
  await button(recipient, 'Vissza a saját tervemhez').tap()
  await button(recipient, 'Alaprajz').tap()
  await expect(recipient.locator('.plan')).toContainText('Étkező')
  expect(await saved(page)).toEqual(local)
  await recipient.close()
})

test('preview orientation and first-person exploration are private to the viewer', async ({page}) => {
  const local = await saved(page)
  const shared:Project = {
    ...local, plan:{rotationDeg:40}, couch:{ ...local.couch, removed:true },
    walk:{x:2000,y:1700,yawDeg:90,pitchDeg:0,fovDeg:65,eyeMm:1750},
  }
  await page.locator('input[type=file]').setInputFiles({
    name:'plan.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(shared)),
  })
  await expect(page.getByLabel('Alaprajz szöge')).toHaveValue('40')
  const link = await openShare(page)
  await button(page,'Bezárás').tap()
  await page.locator('input[type=file]').setInputFiles({
    name:'local.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(local)),
  })
  await expect.poll(() => saved(page)).toEqual(local)
  await page.goto(link)
  await expect(preview(page)).toBeVisible()
  await button(page,'Alaprajz').tap()
  await expect(page.locator('.sofa')).toHaveCount(0)
  await expect(button(page,'Kanapé hozzáadása')).toHaveCount(0)
  await expect(page.getByLabel('Alaprajz szöge')).toHaveValue('40')
  await button(page,'Átfordítás 180°-kal').tap()
  await button(page,'Bejárás').tap()
  await expect(page.locator('[data-walk-world]')).toHaveAttribute('transform','rotate(220)')
  await expect(page.getByLabel('Szemmagasság')).toHaveValue('175')
  await page.getByLabel('Szemmagasság').fill('151')
  await page.getByLabel('Szemmagasság').blur()
  await expect(page.getByLabel('Szemmagasság')).toHaveValue('151')
  expect(await saved(page)).toEqual(local)
  expect(await openShare(page)).toBe(link)
  await button(page,'Bezárás').tap()
  page.once('dialog',dialog => dialog.accept())
  await button(page,'Terv átvétele').tap()
  await expect.poll(() => saved(page)).toEqual(shared)
})
