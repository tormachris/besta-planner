import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const read = (page:Page):Promise<Project> => page.evaluate(() => JSON.parse(localStorage['besta-planner:project']))
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})

const position = (target:Locator) => target.evaluate((el:SVGGElement)=>{
  const {a,e,f} = el.getScreenCTM()!
  return {x:e,y:f,scale:a}
})

async function tightWall(page:Page, mount:'floor'|'wall') {
  await page.goto('./')
  await button(page,'Alaprajz').tap()
  const plan = await read(page)
  const frame = plan.objects.find(o=>o.kind==='unit' && o.mount==='wall' && o.columns.length===1)!
  plan.room.walls[0].lengthMm = plan.room.walls[2].lengthMm = 3050
  plan.room.openings = []
  plan.room.protrusions = []
  plan.room.areas = []
  plan.couch.removed = true
  plan.decor = []
  plan.objects = Array.from({length:5}, (_,i)=>({
    ...frame, id:'cabinet-'+i, mount, snap:true, offsetMm:600*i, bottomMm:mount==='wall'?250:0,
  }))
  await page.locator('input[type=file]').setInputFiles({
    name:'wall.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(plan)),
  })
  await expect.poll(()=>read(page)).toEqual(plan)
  await button(page,'Falnézet').tap()
}

test('a suspended cabinet follows a vertical drag alongside its neighbours with the sidebar closed',async({page,browserName})=>{
  await tightWall(page,'wall')
  await button(page,'Oldalsáv bezárása').tap()
  const target = page.locator('[data-item="cabinet-2"]')
  const start = await position(target)
  const box = (await target.boundingBox())!
  const x = box.x+box.width/2, y = box.y+box.height/2
  const touch = browserName==='chromium' ? await page.context().newCDPSession(page) : null
  if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  else {
    await page.mouse.move(x,y)
    await page.mouse.down()
  }
  for (const dy of [40,100]) {
    if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-dy}]})
    else await page.mouse.move(x,y-dy)
    await expect.poll(async()=>Math.round(start.y-(await position(target)).y)).toBe(dy)
  }
  const held = await position(target)
  if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else await page.mouse.up()
  await expect(page.locator('aside')).toHaveCount(0)
  expect(await position(target)).toEqual(held)
  expect((await read(page)).objects[2]).toMatchObject({offsetMm:1200,bottomMm:250+Math.round(100/start.scale)})
  await target.tap()
  await expect(button(page,'Másolat')).toBeVisible()
})

test('a short drag can use the last few centimetres of a wall and return to the original edge',async({page})=>{
  await tightWall(page,'floor')
  await button(page,'Nagyítás').tap()
  const target = page.locator('[data-item="cabinet-4"]')
  const start = await position(target)
  const box = (await target.boundingBox())!
  const x = box.x+box.width/2, y = box.y+box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+8,y)
  await expect.poll(async()=>Math.round((await position(target)).x-start.x)).toBe(8)
  await page.mouse.up()
  expect((await read(page)).objects[4].offsetMm).toBe(2400+Math.round(8/start.scale))
  await page.mouse.down()
  await page.mouse.move(x+28,y)
  await page.mouse.move(x+1,y)
  await page.mouse.up()
  expect((await read(page)).objects[4].offsetMm).toBe(2400)
})
