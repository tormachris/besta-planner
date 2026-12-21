import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const saved = (page:Page):Promise<Project> => page.evaluate(() => JSON.parse(localStorage.getItem('besta-planner:project')!))
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})

async function load(page:Page, project:Project) {
  await page.locator('input[type=file]').setInputFiles({
    name:'plan.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(project)),
  })
  await expect(page.locator('.plan')).toBeVisible()
  await expect.poll(() => saved(page)).toEqual(project)
}

async function slide(page:Page, x:number, y:number, delta:number) {
  const [start,end] = await page.locator('[data-plan-world]').evaluate((g:SVGGElement,[x,y,delta]) =>
    [x,x+delta].map(a => {
      const p = new DOMPoint(a,y).matrixTransform(g.getScreenCTM()!)
      return { x:p.x, y:p.y }
    }),[x,y,delta])
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(end.x,end.y,{steps:6})
  await page.mouse.up()
}

test.beforeEach(async ({page}) => {
  page.on('pageerror',err => { throw err })
  await page.goto('./')
  await expect(page.locator('header')).toBeVisible()
})

test('rotate via dial and degrees, keep a wall level across edits and restore sofa placement', async ({page}) => {
  await button(page,'Alaprajz').tap()
  const original = await saved(page)
  await button(page,'Szoba szerkesztése').tap()
  await page.getByLabel('D/A szöge').fill('98,53')
  await button(page,'Mentés').tap()
  original.room = (await saved(page)).room
  const dial = (await page.getByRole('slider',{name:'Alaprajz forgatása'}).boundingBox())!
  await page.mouse.move(dial.x+20,dial.y+5)
  await page.mouse.down()
  await page.mouse.move(dial.x+35,dial.y+20,{steps:4})
  await page.mouse.up()
  expect(Math.abs((await saved(page)).plan!.rotationDeg-90)).toBeLessThan(3)
  const input = page.getByLabel('Alaprajz szöge')
  await input.fill('17,5')
  await input.press('Enter')
  await expect(page.locator('[data-plan-world]')).toHaveAttribute('transform','rotate(17.5)')
  await button(page,'Fal igazítása').tap()
  const wall = page.locator('.wall-label').last()
  await wall.locator('.marker').tap()
  const endpoints = () => wall.locator('line').evaluate((line:SVGLineElement) => [
    new DOMPoint(line.x1.baseVal.value,line.y1.baseVal.value).matrixTransform(line.getScreenCTM()!).y,
    new DOMPoint(line.x2.baseVal.value,line.y2.baseVal.value).matrixTransform(line.getScreenCTM()!).y,
  ])
  const [y1,y2] = await endpoints()
  const plan = (await page.locator('.plan').boundingBox())!
  expect(y1).toBeCloseTo(y2,2)
  expect(y1).toBeGreaterThan(plan.y+plan.height/2)
  await button(page,'Átfordítás 180°-kal').tap()
  const [top] = await endpoints()
  expect(top).toBeLessThan(plan.y+plan.height/2)
  expect((await saved(page)).room).toEqual(original.room)
  await button(page,'Szoba szerkesztése').tap()
  await page.getByLabel('D/A szöge').fill('90')
  await button(page,'Mentés').tap()
  await expect(input).toHaveValue('90')
  await button(page,'Kanapé eltávolítása').tap()
  await expect(page.locator('.sofa')).toHaveCount(0)
  await page.reload()
  await button(page,'Alaprajz').tap()
  await expect(page.locator('.sofa')).toHaveCount(0)
  await expect(input).toHaveValue('90')
  expect((await saved(page)).plan).toMatchObject({wallId:'D',flipped:true})
  await button(page,'Kanapé hozzáadása').tap()
  await expect(page.locator('.sofa')).toBeVisible()
  expect((await saved(page)).couch).toEqual({ ...original.couch, removed:false })
  await button(page,'Eredeti tájolás').tap()
  expect((await saved(page)).plan).toEqual({rotationDeg:0})
  await page.locator('.wall-label').last().locator('.marker').tap()
  await expect(page.locator('.elevation')).toHaveAttribute('aria-label','D fal')
})

test('on a rotated plan only visible parts of a floor assembly can be dragged', async ({page}) => {
  const project = await saved(page)
  const [,,bench,panel,,upper] = project.objects
  project.decor = []
  project.objects = [bench,panel,upper]
  project.plan = {rotationDeg:34}
  await load(page,project)
  await slide(page,2350,200,600)
  expect((await saved(page)).objects).toEqual(project.objects)
  await slide(page,3350,200,450)
  const [moved,top,still] = (await saved(page)).objects
  expect(Math.abs(moved.offsetMm-2250)).toBeLessThan(30)
  expect(top.offsetMm).toBe(moved.offsetMm)
  expect(still).toEqual(upper)
  await expect(page.locator('.plan')).toBeVisible()
})

test('slide a transom over a door and measure from the right without changing the saved reference', async ({page}) => {
  const project = await saved(page)
  project.objects = []
  project.decor = []
  project.plan = {rotationDeg:25}
  const [door,window] = project.room.openings!
  Object.assign(door,{wallId:'A',offsetMm:900})
  Object.assign(window,{wallId:'A',offsetMm:2900,bottomMm:2100,heightMm:500})
  project.room.openings = [door,window]
  await load(page,project)
  await slide(page,3350,0,-1970)
  const [fixed,above] = (await saved(page)).room.openings!
  expect(fixed).toEqual(door)
  expect(above).toEqual({...window,offsetMm:900})
  const transom = page.locator('[data-opening="'+window.id+'"]')
  await expect(transom.locator('rect').last()).toHaveAttribute('fill','#b5e3f7')
  await transom.tap()
  await expect(page.locator('.elevation')).toBeVisible()
  await button(page,'Jobb szél').tap()
  await expect(page.getByLabel('Jobb széltől')).toHaveValue('788')
  await page.getByLabel('Jobb széltől').fill('65,5')
  await button(page,'Bal szél').tap()
  expect((await saved(page)).room.openings![1]).toEqual({...window,offsetMm:8125})
  await button(page,'Alaprajz').tap()
  await slide(page,1600,0,350)
  expect(Math.abs((await saved(page)).room.openings![0].offsetMm-1250)).toBeLessThan(30)
  await page.locator('[data-opening="'+door.id+'"]').tap()
  await button(page,'Jobb szél').tap()
  await page.getByLabel('Jobb széltől').fill('-10')
  await page.getByLabel('Jobb széltől').blur()
  expect((await saved(page)).room.openings![0]).toEqual({...door,offsetMm:8280})
})
