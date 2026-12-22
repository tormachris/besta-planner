import { expect, test } from '@playwright/test'
import type { Project } from '../src/types'

test('replace a BESTÅ row with one long wardrobe and switch ready-made TV stands', async ({page})=>{
  page.on('pageerror',err=>{throw err})
  const button = (name:string) => page.getByRole('button',{name,exact:true})
  const saved = ():Promise<Project> => page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
  await page.goto('./')
  await button('Alaprajz').tap()
  const room = await saved()
  room.room = {
    ceilingHeightMm:2700,
    walls:[6400,5100,6400,5100].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
    openings:[{kind:'door',id:'door',wallId:'D',offsetMm:2400,widthMm:900,heightMm:2100,bottomMm:0,
      finish:'white',snap:true,leaves:1,glass:false,hinge:'left',swing:'in'}],
  }
  room.couch.removed=true
  room.decor=[]
  const column=room.objects.find(o=>o.kind==='unit' && o.frame==='002.458.42')!
  room.objects=[0,600,1200].map(offsetMm=>({...column,id:'column-'+offsetMm,wallId:'A',offsetMm}))
  await page.locator('input[type=file]').setInputFiles({
    name:'room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(room)),
  })
  await button('Sarokszekrény').tap()
  const dialog=page.getByRole('dialog')
  const replace=dialog.getByRole('checkbox',{name:'A fal · 3 BESTÅ elem cseréje'})
  await expect(replace).not.toBeChecked()
  await expect(dialog.locator('.fit-status.conflict')).toHaveCount(5)
  await replace.check()
  await expect(dialog.locator('.fit-status.conflict')).toHaveCount(0)
  await expect((await saved()).objects).toHaveLength(3)
  await button('PAX / GRIMO L csere').tap()
  await expect(page.getByLabel('Modell',{exact:true})).toHaveValue('grimo-3105')
  expect((await saved()).objects).toHaveLength(0)
  await expect(page.locator('[data-wardrobe]')).toHaveCount(1)
  await button('Szoba').tap()
  await button('TV-állvány').tap()
  await expect(dialog.locator('article')).toHaveCount(10)
  await button('Mömax').tap()
  await expect(dialog.locator('article')).toHaveCount(3)
  await button('Belfort hozzáadása').tap()
  await button('TV-állvány cseréje').tap()
  const [stand]=(await saved()).objects
  expect(stand).toMatchObject({kind:'stand',model:'0834015203'})
  await button('STOCKHOLM 2025 csere').tap()
  await expect(page.locator('aside .stand')).toContainText('STOCKHOLM 2025')
  expect((await saved()).objects).toMatchObject([{id:stand.id,model:'405.865.08'}])
  await button('Anyaglista').tap()
  await expect(page.getByRole('row').filter({hasText:'894.968.51'}).locator('td').nth(3)).toHaveText('2')
  await expect(page.getByRole('link',{name:'STOCKHOLM 2025'})).toHaveAttribute('href',/40586508\/$/)
  await expect(page.locator('.store-list')).not.toContainText('Belfort')
  await page.reload()
  await page.locator('header').waitFor()
  expect((await saved()).wardrobes).toMatchObject([{model:'grimo-3105',wallId:'A'}])
  expect((await saved()).objects).toMatchObject([{id:stand.id,model:'405.865.08'}])
})
