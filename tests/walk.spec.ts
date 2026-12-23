import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const button = (page: Page, name: string) => page.getByRole('button',{ name, exact:true })
const project = (page: Page): Promise<Project> => page.evaluate(() => JSON.parse(localStorage.getItem('besta-planner:project')!))

async function screen(page: Page, x: number, y: number) {
  return page.locator('[data-walk-world]').evaluate((g,[x,y]) => {
    const point = new DOMPoint(x,y).matrixTransform((g as SVGGElement).getScreenCTM()!)
    return { x:point.x, y:point.y }
  },[x,y])
}
async function tapPoint(page: Page, x: number, y: number) {
  const pos = await screen(page,x,y)
  await page.touchscreen.tap(pos.x,pos.y)
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror',err => { throw err })
  await page.goto('./')
  await expect(page.locator('header')).toBeVisible()
})

test('placement, look around, zoom, eye height, map relocation and saved viewpoint', async ({ page }) => {
  await button(page,'Bejárás').tap()
  await expect(page.getByLabel('Szemmagasság',{ exact:true })).toHaveValue('185')
  await tapPoint(page,2150,3120)
  await expect(page.getByRole('status')).toContainText('nincs elég hely')
  await expect(page.locator('[data-walk-placement]')).toBeVisible()
  await tapPoint(page,2000,1100)
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible({ timeout:20000 })
  const before = (await project(page)).walk!
  expect(before.eyeMm).toBe(1850)
  expect(Math.abs(before.x-2000)).toBeLessThan(25)
  const marker = page.locator('[data-walk-person]')
  const heading = marker.locator('g').first()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x+box.width*.7,box.y+box.height*.5)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width*.6,box.y+box.height*.4,{ steps:5 })
  await page.mouse.up()
  const turned = (await project(page)).walk!
  expect(turned.pitchDeg).toBeLessThan(0)
  expect(turned.yawDeg).not.toBe(before.yawDeg)
  await expect(heading).toHaveAttribute('transform',`rotate(${turned.yawDeg})`)
  const cone = heading.locator('path').first()
  const initialCone = await cone.getAttribute('d')
  await button(page,'Nagyítás').tap()
  expect((await project(page)).walk!.fovDeg).toBeLessThan(turned.fovDeg)
  await expect(cone).not.toHaveAttribute('d',initialCone!)
  await button(page,'Nézet alaphelyzetbe').tap()
  await expect(cone).toHaveAttribute('d',initialCone!)
  expect((await project(page)).walk).toMatchObject({ pitchDeg:0, fovDeg:68 })
  const height = page.getByLabel('Szemmagasság',{ exact:true })
  await height.fill('162,5')
  await height.press('Enter')
  expect((await project(page)).walk!.eyeMm).toBe(1625)
  const areas = page.getByRole('switch',{ name:'Területek megjelenítése' })
  await expect(areas).toHaveAttribute('aria-checked','true')
  await areas.tap()
  await expect(areas).toHaveAttribute('aria-checked','false')
  await button(page,'Térkép nagyítása').tap()
  await tapPoint(page,2000,3100)
  expect((await project(page)).walk!.x).toBe(turned.x)
  await tapPoint(page,3500,1000)
  const moved = (await project(page)).walk!
  expect(Math.abs(moved.x-3500)).toBeLessThan(25)
  expect(moved.yawDeg).toBe(turned.yawDeg)
  expect(await marker.getAttribute('transform')).toContain(`translate(${moved.x} ${moved.y})`)
  await button(page,'Térkép elrejtése').tap()
  await expect(page.locator('[data-walk-map]')).toHaveCount(0)
  await button(page,'Térkép megjelenítése').tap()
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  await page.reload()
  await button(page,'Bejárás').tap()
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  await expect(height).toHaveValue('162,5')
  expect((await project(page)).walk).toEqual(moved)
})

test('drag to aim, tap the floor to walk, and relocate after the sofa returns', async ({ page }) => {
  await button(page,'Projekt').tap()
  await button(page,'Új projekt').tap()
  await button(page,'Tervezés indítása').tap()
  await button(page,'Kanapé eltávolítása').tap()
  await button(page,'Bejárás').tap()
  const start = await screen(page,550,2000), end = await screen(page,2100,2000)
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(end.x,end.y,{ steps:3 })
  await page.mouse.up()
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible({ timeout:20000 })
  const pose = (await project(page)).walk!
  expect(Math.min(pose.yawDeg,360-pose.yawDeg)).toBeLessThan(1)
  const box = (await canvas.boundingBox())!
  // A walk fills the entire canvas. Resizing the drawing buffer between
  // frames would briefly expose the page background through cleared pixels.
  const trace = await canvas.evaluateHandle((canvas:HTMLCanvasElement) => {
    const gl = canvas.getContext('webgl2')!
    const rgba = new Uint8Array(4)
    const blank: number[] = []
    const observer = new MutationObserver(() => {
      gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      if (!rgba[3]) blank.push(canvas.width)
    })
    observer.observe(canvas,{ attributes:true, attributeFilter:['width','height'] })
    return { blank, observer }
  })
  await page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.91)
  await expect.poll(async () => (await project(page)).walk!.x,{ timeout:10000 }).toBeGreaterThan(3300)
  await expect.poll(() => canvas.evaluate((el:HTMLCanvasElement) =>
    el.width === Math.floor(el.clientWidth*Math.min(devicePixelRatio,2)))).toBe(true)
  expect(await trace.evaluate(({blank,observer}) => { observer.disconnect(); return blank })).toEqual([])
  await trace.dispose()
  const after = (await project(page)).walk!
  expect(after.yawDeg).toBe(pose.yawDeg)
  const { couch } = await project(page)
  await tapPoint(page,couch.xMm,couch.yMm+500)
  const onSeat = (await project(page)).walk!
  await button(page,'Alaprajz').tap()
  await button(page,'Kanapé hozzáadása').tap()
  const relocated = (await project(page)).walk!
  expect(Math.hypot(relocated.x-onSeat.x,relocated.y-onSeat.y)).toBeGreaterThan(300)
  await button(page,'Bejárás').tap()
  await expect(page.locator('[data-walk-map]')).toBeVisible()
})

test('a narrow screen keeps the placement map, controls and minimap reachable', async ({ page }) => {
  await page.setViewportSize({ width:390, height:800 })
  await button(page,'Bejárás').tap()
  await tapPoint(page,2000,1100)
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  await button(page,'Térkép nagyítása').tap()
  await button(page,'Oldalsáv megnyitása').tap()
  await button(page,'Ülő 110 cm').tap()
  await button(page,'Oldalsáv bezárása').tap()
  expect((await project(page)).walk!.eyeMm).toBe(1100)
  await button(page,'Térkép kicsinyítése').tap()
  await button(page,'Kicsinyítés').tap()
  expect((await project(page)).walk!.fovDeg).toBeGreaterThan(68)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('a shared viewpoint opens in 3D and remains temporary while exploring', async ({ page }) => {
  await button(page,'Bejárás').tap()
  await tapPoint(page,2000,1100)
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  const local = await project(page)
  await button(page,'Megosztás').tap()
  const field = page.getByLabel('Megosztási hivatkozás')
  await expect(field).toHaveValue(/#plan=[\w-]+$/)
  const link = await field.inputValue()
  await button(page,'Bezárás').tap()
  await page.goto(link)
  await expect(page.getByRole('region',{ name:'Megosztott terv' })).toBeVisible()
  await expect(button(page,'3D')).toHaveAttribute('aria-pressed','true')
  await button(page,'Bejárás').tap()
  await expect(page.locator('[data-walk-map]')).toBeVisible()
  const start = await screen(page,2000,1100), target = await screen(page,3450,1050)
  const person = page.locator('[data-walk-person]')
  const initial = await person.getAttribute('transform')
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(target.x,target.y,{ steps:4 })
  await page.mouse.up()
  await expect(person).not.toHaveAttribute('transform',initial!)
  await button(page,'Ülő 110 cm').tap()
  await expect(page.getByLabel('Szemmagasság',{ exact:true })).toHaveValue('110')
  expect(await project(page)).toEqual(local)
})
