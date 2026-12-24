import { expect, test } from '@playwright/test'
import type { Project } from '../src/types'

test('choose a corner by the door, inspect either arm, switch models and reopen the saved layout', async ({page})=>{
  page.on('pageerror',err=>{throw err})
  const button = (name:string) => page.getByRole('button',{name,exact:true})
  await page.goto('./')
  await page.locator('header').waitFor()
  const room:Project = await page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
  room.room = {
    ceilingHeightMm:2500,
    walls:[5200,4000,5200,4000].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
    openings:[{kind:'door',id:'door',wallId:'A',offsetMm:3000,widthMm:900,heightMm:2100,bottomMm:0,
      finish:'white',snap:true,leaves:1,glass:false,hinge:'left',swing:'in'}],
  }
  room.couch.removed=true
  room.objects=[]
  room.decor=[]
  await page.locator('input[type=file]').setInputFiles({
    name:'room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(room)),
  })
  await button('Sarokszekrény').tap()
  const corner = page.getByRole('combobox',{name:'Sarok',exact:true})
  const model = page.getByRole('combobox',{name:'Modell',exact:true})
  const dialog = page.getByRole('dialog')
  await expect(corner).toHaveValue('B')
  await expect(dialog.locator('article')).toHaveCount(7)
  await button('Sarokelemek').tap()
  await expect(dialog.locator('article')).toHaveCount(9)
  await expect(dialog.getByRole('searchbox')).toBeVisible()
  await expect(dialog.locator('article').first()).toContainText('19,5 cm marad')
  await button('PAX / FORSAND hozzáadása').tap()
  await expect(model).toHaveValue('396.027.74')
  const wardrobe = page.locator('[data-wardrobe]')
  await expect(wardrobe).toHaveCount(1)
  await button('Szoba').tap()
  await wardrobe.tap()
  await expect(corner).toHaveValue('B')
  await button('Falnézet').tap()
  for (const id of ['A','B']) {
    await button(id+' fal').tap()
    await expect(page.locator('.elevation [data-wardrobe]')).toBeVisible()
    await wardrobe.tap()
    await expect(model).toBeVisible()
  }
  await model.selectOption('038004563D')
  await corner.selectOption('D')
  await expect(button('D fal')).toHaveAttribute('aria-pressed','true')
  await button('Anyaglista').tap()
  await expect(page.getByRole('link',{name:'Rauch ALABAMA'})).toHaveAttribute('href',/00038004563D$/)
  await expect(page.locator('.store-list')).toContainText('XXXLutz')
  await expect(page.locator('.store-list')).not.toContainText('FORSAND')
  await page.reload()
  await button('Falnézet').tap()
  await button('D fal').tap()
  await wardrobe.tap()
  await expect(model).toHaveValue('038004563D')
  await button('Törlés').tap()
  await expect(wardrobe).toHaveCount(0)
  await button('Sarokszekrény').tap()
  await corner.selectOption('A')
  await button('Sarokelemek').tap()
  await button('PAX / GRIMO hozzáadása').tap()
  await button('Katalógus').tap()
  await button('Sarokszekrény').tap()
  await corner.selectOption('A')
  await expect(dialog.locator('.fit-status.conflict')).toHaveCount(7)
  await button('Bezárás').tap()
  await expect(wardrobe).toHaveCount(1)
})
