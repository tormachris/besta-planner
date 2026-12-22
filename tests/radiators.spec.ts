import { expect, test } from '@playwright/test'
import type { Project } from '../src/types'

test('add a hot-water radiator under a window, resize and move it on the wall and plan',async({page})=>{
  page.on('pageerror',err=>{throw err})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const field=(name:string)=>page.getByLabel(name,{exact:true})
  const saved=():Promise<Project>=>page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
  const last=async()=>(await saved()).decor!.at(-1)!
  await page.goto('./')
  await button('Alaprajz').tap()
  const room=await saved()
  room.room={
    ceilingHeightMm:2600,
    walls:[5400,4200,5400,4200].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
    openings:[{kind:'window',id:'window',wallId:'A',offsetMm:1300,widthMm:1400,heightMm:1300,
      bottomMm:900,finish:'white',snap:true,panes:['left','right']}],
  }
  room.couch.removed=true
  room.objects=[]
  room.decor=[]
  await page.locator('input[type=file]').setInputFiles({
    name:'room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(room)),
  })
  await expect.poll(saved).toEqual(room)
  await button('Falnézet').tap()
  await button('Radiátor').tap()
  const radiator=await last()
  expect(radiator).toMatchObject({kind:'radiator',wallId:'A',x:2000,y:100,lengthMm:1000,heightMm:600})
  const body=page.locator(`[data-decor="${radiator.id}"]`)
  await expect(body).toBeVisible()
  await expect(field('Hossz').locator('option')).toHaveCount(16)
  await field('Hossz').selectOption('1800')
  await expect(field('Bal széltől')).toHaveValue('110')
  await field('Magasság').selectOption('900')
  await expect(page.locator('aside .conflict')).toBeVisible()
  await field('Magasság').selectOption('500')
  await expect(page.locator('aside .conflict')).toHaveCount(0)
  await field('Padlótól').fill('50')
  await button('Ablak alá igazítás').tap()
  await expect(field('Padlótól')).toHaveValue('40')
  await button('Jobbról').tap()
  await field('Jobb széltől').fill('100')
  expect(await last()).toMatchObject({x:3500,y:400,lengthMm:1800,heightMm:500})
  const slide=async(dx:number,dy:number)=>{
    const box=(await body.boundingBox())!
    const x=box.x+box.width/2,y=box.y+box.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:5})
    await page.mouse.up()
  }
  await slide(-45,55)
  const moved=await last()
  expect(moved.x).toBeLessThan(3500)
  expect(moved.y).toBeLessThan(400)
  expect(moved.y).toBeGreaterThanOrEqual(100)
  await button('Alaprajz').tap()
  await expect(page.locator('svg.plan [data-kind=radiator]')).toBeVisible()
  await slide(-52,50)
  expect((await last()).x).toBeLessThan(moved.x)
  expect((await last()).y).toBe(moved.y)
  await field('Fal').selectOption('B')
  await button('Másolat').tap()
  await expect(page.locator('[data-kind=radiator]')).toHaveCount(2)
  await button('Törlés').tap()
  await expect(page.locator('[data-kind=radiator]')).toHaveCount(1)
  await button('Radiátor').tap()
  await expect(page.locator('[data-kind=radiator]')).toHaveCount(2)
  await button('Törlés').tap()
  const expected=await last()
  expect(expected.wallId).toBe('B')
  await button('Anyaglista').tap()
  await expect(page.locator('.materials-list')).toContainText('Az anyaglista üres')
  await page.reload()
  await page.locator('.scene-host canvas').waitFor()
  expect(await last()).toEqual(expected)
  await button('Falnézet').tap()
  await button('B fal').tap()
  await body.tap()
  await expect(field('Hossz')).toHaveValue('1800')
})
