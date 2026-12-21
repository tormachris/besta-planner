import { expect, test, type Page } from '@playwright/test'
import type { FloorArea, Point, Project } from '../src/types'

const button = (page: Page, name: string) => page.getByRole('button',{ name, exact: true })
const areas = (page: Page): Promise<FloorArea[]> => page.evaluate(() => {
  const project: Project = JSON.parse(localStorage.getItem('besta-planner:project')!)
  return project.room.areas ?? []
})

async function screen(page: Page, point: Point) {
  return page.locator('svg.plan').evaluate((el,p) => {
    const world = el.querySelector<SVGGElement>('[data-plan-world]')!
    const { x, y } = new DOMPoint(p.x,p.y).matrixTransform(world.getScreenCTM()!)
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

test('draw and move an area in rotated screen coordinates', async ({ page }) => {
  await page.getByLabel('Alaprajz szöge').fill('90')
  await button(page,'Sokszög').tap()
  await button(page,'Illesztés').tap()
  for (const [x,y] of [[1000,1000],[2700,1000],[2700,2400],[1000,2400]]) await tapPoint(page,x,y)
  await button(page,'Befejezés').tap()
  const [before] = await areas(page)
  expect(Math.abs(before.points[0].x-1000)).toBeLessThan(20)
  expect(Math.abs(before.points[0].y-1000)).toBeLessThan(20)
  await expect(page.locator('[data-area-label="0"]')).toHaveAttribute('transform',/rotate\(-90\)/)
  await drag(page,'[data-area-move]',30,0)
  const [moved] = await areas(page)
  expect(moved.points[0].x).toBeCloseTo(before.points[0].x)
  expect(moved.points[0].y).toBeLessThan(before.points[0].y)
})

test('create a measured triangle, check invalid input, then change the editing mode', async ({ page }) => {
  await button(page,'Méretek megadása').tap()
  await page.getByLabel('Élek száma',{exact:true}).fill('3')
  const field = page.getByLabel('B él hossza',{exact:true})
  await field.fill('200')
  await expect(page.locator('[data-preview-edge="B"]')).toHaveAttribute('data-highlighted','true')
  await expect(field).toHaveAttribute('aria-invalid','true')
  await expect(button(page,'Alkalmaz')).toBeDisabled()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await areas(page)).toEqual([])
  await field.fill('150,5')
  await page.getByLabel('Rögzített csúcs').selectOption('1')
  await button(page,'Alkalmaz').tap()
  const [triangle] = await areas(page)
  expect(triangle).toMatchObject({shape:'polygon', mode:'locked', reference:1})
  const [,b,c] = triangle.points
  expect(Math.hypot(c.x-b.x,c.y-b.y)).toBeCloseTo(1505)
  await expect(page.locator('[data-area-vertex]')).toHaveCount(0)
  await button(page,'Szabad').tap()
  await expect(page.locator('[data-area-vertex]')).toHaveCount(3)
  await button(page,'Fix élhossz').tap()
  await expect(page.locator('[data-area-vertex]')).toHaveCount(0)
  await expect(page.locator('[data-area-edge]')).toHaveCount(0)
  await button(page,'Rögzített').tap()
  await button(page,'Élek és szögek').tap()
  await expect(field).toHaveValue('150,5')
  await field.fill('140.5')
  await expect(button(page,'Alkalmaz')).toBeDisabled()
  await button(page,'Mégse').tap()
  expect((await areas(page))[0].points).toEqual(triangle.points)
})

test('enter a concave floor area and flex a joint without altering lengths', async ({page}) => {
  await button(page,'Méretek megadása').tap()
  await page.getByLabel('Élek száma',{exact:true}).fill('6')
  const lengths = [300,60,200,140,100,200]
  for (const [i,length] of lengths.entries())
    await page.getByLabel('ABCDEF'[i]+' él hossza',{exact:true}).fill(String(length))
  for (const [i,angle] of [90,90,270].entries()) {
    await page.getByLabel(['A/B','B/C','C/D'][i]+' szög',{exact:true}).focus()
    await button(page,angle+'°').tap()
  }
  await expect(page.locator('.dimension-result')).toContainText('3,2 m²')
  await button(page,'Alkalmaz').tap()
  await button(page,'Fix élhossz').tap()
  await page.getByRole('switch',{name:'Illesztés'}).tap()
  const [before] = await areas(page)
  await drag(page,'[data-area-vertex="2"]',-12,16)
  const [after] = await areas(page)
  expect(after.points[2]).not.toEqual(before.points[2])
  for (const [i,p] of after.points.entries()) {
    const q = after.points[(i+1)%after.points.length]
    expect(Math.hypot(p.x-q.x,p.y-q.y)).toBeCloseTo(lengths[i]*10,5)
  }
  await page.reload()
  await expect.poll(() => areas(page)).toEqual([after])
})

test('link opposite rectangle edges, pin a corner and scale oversized dimensions to fit', async ({page}) => {
  await button(page,'Téglalap').tap()
  const [original] = await areas(page)
  await button(page,'Élek és szögek').tap()
  await page.getByLabel('Rögzített csúcs').selectOption('2')
  await page.getByLabel('A él hossza',{exact:true}).fill('142.7')
  await expect(page.getByLabel('C él hossza',{exact:true})).toHaveValue('142,7')
  await button(page,'Alkalmaz').tap()
  const [smaller] = await areas(page)
  expect(smaller.points[2]).toEqual(original.points[2])
  await button(page,'Élek és szögek').tap()
  await page.getByLabel('A él hossza',{exact:true}).fill('1234')
  await expect(page.getByText(/kicsinyítettük/)).toBeVisible()
  await button(page,'Alkalmaz').tap()
  const [{points:[a,b,c]}] = await areas(page)
  expect((b.x-a.x)/(c.y-b.y)).toBeCloseTo(1234/120,6)
})
