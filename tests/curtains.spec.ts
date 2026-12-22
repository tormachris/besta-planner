import { expect, test } from '@playwright/test'
import type { Project, RoomWindow } from '../src/types'

test('dress a window, draw the layers independently and remove the rail',async({page})=>{
  page.on('pageerror',err=>{throw err})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const window=async()=>{
    const p:Project=await page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
    return p.room.openings!.find(o=>o.wallId==='C') as RoomWindow
  }
  const pick=async(sku:string)=>{
    const card=page.locator('[data-sku="'+sku+'"]')
    await card.getByRole('button',{name:'Kiválasztás'}).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.goto('./')
  await button('Falnézet').tap()
  await button('C fal').tap()
  await page.locator('.elevation [data-opening]').tap()
  await button('Függönyök').tap()
  await button('Karnis hozzáadása').tap()
  await expect(page.locator('.curtain-controls').first()).toContainText('176 cm')
  await page.getByLabel('Faltól',{exact:true}).fill('16')
  await page.getByLabel('Túlnyúlás',{exact:true}).fill('12,5')
  await button('Fényáteresztő választása').tap()
  await button('Mömax').tap()
  await pick('7696037301')
  await button('Padlóig').tap()
  await expect(page.locator('.short-fabric')).toHaveText('20 cm hiányzik')
  await page.locator('.fabric-choice').tap()
  await expect(page.locator('[data-sku="7696037301"]')).toHaveCount(0)
  await button('XXXLutz').tap()
  await pick('4789049308')
  await button('Sötétítő választása').tap()
  await button('IKEA').tap()
  await pick('705.390.68')
  await page.getByRole('group',{name:'Sötétítő állása'}).getByText('Behúzva').tap()
  const dressed=await window()
  expect(dressed.curtains).toEqual({drop:'floor',gapMm:160,overhangMm:125,
    sheer:{sku:'4789049308',open:false},dark:{sku:'705.390.68',open:false}})
  await expect(page.locator('[data-opening] [fill="#364e42"]')).toHaveCount(2)
  await button('Anyaglista').tap()
  for (const name of ['Modern Living kétsínes karnis','Esposa','ROSENMANDEL']) {
    await expect(page.getByRole('link',{name:new RegExp(name)}).first()).toBeVisible()
  }
  await page.reload()
  await expect(page.locator('canvas')).toBeVisible({timeout:20000})
  expect(await window()).toEqual(dressed)
  await button('Alaprajz').tap()
  await expect(page.locator('[data-opening] [stroke="#364e42"]')).toHaveCount(2)
  await button('Kétszárnyú ablak, C fal').tap()
  await button('Függönyök').tap()
  await button('Sötétítő eltávolítása').tap()
  expect((await window()).curtains?.sheer).toEqual(dressed.curtains!.sheer)
  await button('Karnis és függönyök törlése').tap()
  expect((await window()).curtains).toBeUndefined()
  await button('Ablak').tap()
  await expect(page.getByLabel('Szélesség',{exact:true})).toHaveValue('150')
})
