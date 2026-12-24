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

test('a two-pixel drag into snap range approaches the next joint gradually',async({page})=>{
  await tightWall(page,'floor')
  const target = page.locator('[data-item="cabinet-2"]')
  const start = await position(target)
  const box = (await target.boundingBox())!
  const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2)
  await page.mouse.move(x,y)
  await page.mouse.down()
  const joint = 600*start.scale
  await page.mouse.move(x+Math.floor(joint-13),y)
  await expect.poll(async()=>Math.round((await position(target)).x-start.x)).toBe(Math.floor(joint-13))
  const before = await position(target)
  await page.mouse.move(x+Math.floor(joint-11),y)
  await expect.poll(async()=>(await position(target)).x-before.x).toBeGreaterThan(0)
  expect((await position(target)).x-before.x).toBeLessThan(5)
  await page.mouse.move(x+Math.round(joint-2),y)
  await page.mouse.up()
  expect((await read(page)).objects[2].offsetMm).toBe(1800)
})

test('short slides on the plan break free of the starting joint and keep the sidebar closed',async({page})=>{
  await tightWall(page,'floor')
  await button(page,'Alaprajz').tap()
  await button(page,'Oldalsáv bezárása').tap()
  const target = page.locator('[data-object="cabinet-2"]')
  await target.hover()
  const box = (await target.boundingBox())!
  const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+8,y)
  await expect.poll(async()=>Math.round((await target.boundingBox())!.x-box.x)).toBe(8)
  await page.mouse.up()
  expect(Math.round((await target.boundingBox())!.x-box.x)).toBe(8)
  await expect(page.locator('aside')).toHaveCount(0)
})

async function grab(page:Page,x:number,y:number) {
  const drawing = page.locator('svg.drawing')
  await drawing.evaluate(svg=>svg.addEventListener('pointerdown',event=>{
    svg.setAttribute('data-pointer',String((event as PointerEvent).pointerId))
  },{once:true}))
  await page.mouse.move(x,y)
  await page.mouse.down()
  return {drawing,pointerId:Number(await drawing.getAttribute('data-pointer'))}
}

for (const view of ['Falnézet','Alaprajz']) {
  test(view+' uses the last finger position even when the browser coalesces the final move',async({page})=>{
    await tightWall(page,'floor')
    if(view==='Alaprajz') await button(page,view).tap()
    const target = page.locator(view==='Alaprajz'?'[data-object="cabinet-2"]':'[data-item="cabinet-2"]')
    await target.hover()
    const box = (await target.boundingBox())!
    const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2)
    const start = await position(target)
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem
      let saves=0
      Storage.prototype.setItem=function(key,value) {
        if (key==='besta-planner:project') document.documentElement.dataset.saves=String(++saves)
        write.call(this,key,value)
      }
    })
    const {drawing,pointerId} = await grab(page,x,y)
    await page.mouse.move(x+5,y)
    await expect.poll(async()=>Math.round(view==='Falnézet' ? (await position(target)).x-start.x :
      (await target.boundingBox())!.x-box.x)).toBe(5)
    // The true endpoint is delivered on release instead of a separate move.
    await drawing.dispatchEvent('pointerup',{
      pointerId,pointerType:'touch',isPrimary:true,clientX:x+15,clientY:y,
    })
    await page.mouse.up()
    await expect.poll(async()=>Math.round(((await read(page)).objects[2].offsetMm-1200)*start.scale)).toBe(15)
    await expect(page.locator('html')).toHaveAttribute('data-saves','1')
    await page.reload()
    await button(page,view).tap()
    await expect.poll(async()=>Math.round(view==='Falnézet' ? (await position(target)).x-start.x :
      (await target.boundingBox())!.x-box.x)).toBe(15)
  })
}

test('capture loss and cancellation stop wall drags without applying stale movement',async({page})=>{
  await tightWall(page,'floor')
  const target = page.locator('[data-item="cabinet-2"]')
  const box = (await target.boundingBox())!
  const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2)
  const start = await position(target)
  const {drawing,pointerId} = await grab(page,x,y)
  await page.mouse.move(x+20,y)
  await expect.poll(async()=>Math.round((await position(target)).x-start.x)).toBe(20)
  await drawing.evaluate((el,pointerId)=>el.releasePointerCapture(pointerId),pointerId)
  await page.mouse.move(x+55,y)
  await page.mouse.up()
  expect(Math.round((await position(target)).x-start.x)).toBe(20)
  const second = await grab(page,x+20,y)
  await drawing.evaluate((el,{x,y,pointerId})=>{
    const sample = {clientX:x+60,clientY:y,pointerId,pointerType:'touch',isPrimary:true,bubbles:true}
    el.dispatchEvent(new PointerEvent('pointermove',sample))
    el.dispatchEvent(new PointerEvent('pointercancel',sample))
  },{x,y,pointerId:second.pointerId})
  await page.mouse.up()
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(Math.round((await position(target)).x-start.x)).toBe(20)
  await page.mouse.move(x+20,y)
  await page.mouse.down()
  await page.mouse.move(x+35,y)
  await page.mouse.up()
  await expect.poll(async()=>Math.round((await position(target)).x-start.x)).toBe(35)
})
