import { expect, test, type Page } from '@playwright/test'
import type { FloorArea, Point, Project } from '../src/types'

const button = (page: Page, name: string) => page.getByRole('button',{ name, exact: true })
const areas = (page: Page): Promise<FloorArea[]> => page.evaluate(() => {
  const project: Project = JSON.parse(localStorage.getItem('besta-planner:project')!)
  return project.room.areas ?? []
})

async function screen(page: Page, point: Point) {
  return page.locator('svg.plan').evaluate((el,p) => {
    const { x, y } = new DOMPoint(p.x,p.y).matrixTransform((el as SVGSVGElement).getScreenCTM()!)
    return { x, y }
  },point)
}

async function tapPoint(page: Page, x: number, y: number) {
  const p = await screen(page,{ x, y })
  await page.touchscreen.tap(p.x,p.y)
}

async function drag(page: Page, selector: string, dx: number, dy: number) {
  const box = (await page.locator(selector).boundingBox())!
  const x = box.x+box.width/2, y = box.y+box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+dy,{ steps: 6 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', err => { throw err })
  await page.goto('./')
  await button(page,'Projekt').tap()
  await button(page,'Új projekt').tap()
  await button(page,'Tervezés indítása').tap()
})

test('edit, turn, move and save a rectangular floor annotation', async ({ page }) => {
  await button(page,'Téglalap').tap()
  await page.getByLabel('Név',{ exact: true }).fill('Konyhasarok')
  await page.getByLabel('Szélesség',{ exact: true }).fill('185,5')
  await page.getByLabel('Mélység',{ exact: true }).fill('95')
  await button(page,'Lila').tap()
  await expect(page.locator('[data-area]')).toHaveAttribute('fill','#9061c4')
  await page.getByLabel('Egyéni szín').fill('#168d55')
  await page.getByRole('switch',{ name: 'Illesztés' }).tap()
  await button(page,'90° forgatás').tap()
  await expect(page.locator('.plan')).toContainText('1,76 m²')
  const [area] = await areas(page)
  expect(area).toMatchObject({ name: 'Konyhasarok', color: '#168d55', shape: 'rectangle', snap: false })
  const [a,b,,d] = area.points
  expect(b.y-a.y).toBeCloseTo(1855)
  expect(a.x-d.x).toBeCloseTo(950)
  await drag(page,'[data-area-move]',44,-23)
  const [moved] = await areas(page)
  expect(moved.points[0].x).toBeGreaterThan(a.x)
  expect(moved.points[0].y).toBeLessThan(a.y)
  await drag(page,'[data-area-rotation] circle',27,28)
  const [rotated] = await areas(page)
  expect(rotated.points).not.toEqual(moved.points)
  await drag(page,'[data-area-vertex="0"]',14,8)
  await button(page,'Kész').tap()
  await expect(page.locator('[data-area-move]')).toHaveCount(0)
  const saved = await areas(page)
  expect(saved[0].points[0]).not.toEqual(rotated.points[0])
  await expect(page.locator('[data-area]')).toHaveAttribute('points',saved[0].points.map(p => p.x+','+p.y).join(' '))
  await page.reload()
  await button(page,'Alaprajz').tap()
  await expect(page.locator('.plan')).toContainText('Konyhasarok')
  expect(await areas(page)).toEqual(saved)
  await page.locator('aside').getByRole('button',{ name: /Konyhasarok/ }).tap()
  await button(page,'Törlés').tap()
  await expect(page.locator('[data-area]')).toHaveCount(0)
})

test('draw a polygon over furniture, reject crossing edges and edit vertices', async ({ page }) => {
  await button(page,'Sokszög').tap()
  await tapPoint(page,1000,700)
  await button(page,'Mégse').tap()
  expect(await areas(page)).toEqual([])
  await button(page,'Sokszög').tap()
  await tapPoint(page,1000,700)
  await tapPoint(page,2500,720)
  await expect(button(page,'Befejezés')).toBeDisabled()
  await tapPoint(page,2500,2050)
  await button(page,'Visszavonás').tap()
  await expect(page.locator('[data-area-drawing] circle')).toHaveCount(2)
  await tapPoint(page,2500,2050)
  await tapPoint(page,1000,2050)
  await tapPoint(page,1900,450)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('[data-area-drawing] circle')).toHaveCount(4)
  await button(page,'Befejezés').tap()
  const [polygon] = await areas(page)
  expect(polygon).toMatchObject({ shape: 'polygon', snap: true })
  expect(polygon.points[0].y).toEqual(polygon.points[1].y)
  await tapPoint(page,1750,700)
  await expect(page.locator('[data-area-vertex]')).toHaveCount(5)
  await drag(page,'[data-area-vertex="1"]',0,30)
  const [edited] = await areas(page)
  expect(edited.points[1].y).toBeGreaterThan(edited.points[0].y)
  await button(page,'Csúcs törlése').tap()
  expect((await areas(page))[0].points).toEqual(polygon.points)
  await drag(page,'[data-area-move]',0,-140)
  const [limited] = await areas(page)
  expect(limited.points[0].y).toBeGreaterThanOrEqual(-1e-6)
  expect(limited.points[0].y).toBeLessThan(1)
})

test('draw with the sidebar closed on a phone and close by tapping the first point', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  if (!await page.locator('aside').isVisible()) await button(page,'Oldalsáv megnyitása').tap()
  await button(page,'Sokszög').tap()
  await expect(page.locator('aside')).toHaveCount(0)
  await button(page,'Illesztés').tap()
  await tapPoint(page,750,800)
  await tapPoint(page,3350,950)
  await tapPoint(page,2500,2850)
  await tapPoint(page,750,800)
  await expect(page.locator('[data-area]')).toHaveCount(1)
  const [area] = await areas(page)
  expect(area.points).toHaveLength(3)
  expect(area.snap).toBe(false)
})
