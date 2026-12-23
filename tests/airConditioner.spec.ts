import { expect, test } from '@playwright/test'
import type { Project } from '../src/types'

test('mount, move and save an indoor AC without adding it to the shopping list',async({page})=>{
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
  }
  room.couch.removed=true
  room.objects=[]
  room.decor=[]
  room.wardrobes=[]
  await page.locator('input[type=file]').setInputFiles({
    name:'empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(room)),
  })
  await expect.poll(saved).toEqual(room)
  await button('Falnézet').tap()
  await button('Klíma').tap()
  const ac=await last()
  expect(ac).toMatchObject({kind:'ac',wallId:'A',x:2700,y:2151})
  const body=page.locator(`[data-decor="${ac.id}"]`)
  await expect(page.locator('aside')).toContainText('MSZ-AY35VGKP')
  await expect(body.locator('rect[width="798"][height="299"]').first()).toBeVisible()
  await expect(field('Bal széltől')).toHaveValue('230,1')
  await button('Jobbról').tap()
  await field('Jobb széltől').fill('100')
  await expect(field('Mennyezettől')).toHaveValue('15')
  await field('Mennyezettől').fill('20')
  await expect(field('Padlótól')).toHaveValue('210,1')
  await field('Padlótól').fill('200')
  await expect(field('Mennyezettől')).toHaveValue('30,1')
  expect(await last()).toMatchObject({x:4001,y:2000})
  await button('Másolat').tap()
  await expect(page.locator('.elevation [data-decor]')).toHaveCount(2)
  await expect(page.locator('aside .conflict')).toHaveCount(0)
  await field('Bal széltől').fill('360,2')
  await expect(page.locator('aside .conflict')).toBeVisible()
  await expect(page.locator('.elevation [data-decor] [fill="#fa2032af"]')).toHaveCount(2)
  await button('Törlés').tap()
  await expect(page.locator('.elevation [data-decor] [fill="#fa2032af"]')).toHaveCount(0)

  const drag=async()=>{
    const box=(await body.boundingBox())!
    const x=box.x+box.width/2,y=box.y+box.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x-50,y+40,{steps:5})
    await page.mouse.up()
  }
  await drag()
  const moved=await last()
  expect(moved.x).toBeLessThan(4001)
  expect(moved.y).toBeLessThan(2000)
  await button('Alaprajz').tap()
  await expect(body.locator('rect[width="798"][height="245"]').first()).toBeVisible()
  await drag()
  expect((await last()).x).toBeLessThan(moved.x)
  expect((await last()).y).toBe(moved.y)
  await field('Fal').selectOption('B')
  const expected=await last()
  expect(expected.wallId).toBe('B')
  await button('Szoba').tap()
  await button('Klíma').tap()
  await expect(page.locator('.plan [data-kind=ac]')).toHaveCount(2)
  expect(await last()).toMatchObject({wallId:'B',y:2151})
  await button('Törlés').tap()
  await button('Anyaglista').tap()
  await expect(page.locator('.materials-list')).toContainText('Az anyaglista üres')
  await page.reload()
  await page.locator('.scene-host canvas').waitFor()
  expect((await saved()).decor).toEqual([expected])
})
