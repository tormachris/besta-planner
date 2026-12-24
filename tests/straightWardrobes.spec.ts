import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const saved=(page:Page):Promise<Project>=>page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
const card=(page:Page,sku:string)=>page.locator('dialog article[data-sku="'+sku+'"]')

test.beforeEach(async({page})=>{
  page.on('pageerror',err=>{throw err})
  await page.goto('./')
  await button(page,'Alaprajz').tap()
  const p=await saved(page)
  p.room={
    ceilingHeightMm:2600,
    walls:[6800,4400,6800,4400].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
  }
  p.objects=[]
  p.decor=[]
  p.couch.removed=true
  await page.locator('input[type=file]').setInputFiles({
    name:'empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p)),
  })
  await expect.poll(saved.bind(null,page)).toEqual(p)
})

test('place, swap and move a single straight wardrobe in both views',async({page})=>{
  await button(page,'Gardrób').tap()
  const dialog=page.getByRole('dialog')
  await expect(dialog.locator('article')).toHaveCount(9)
  await expect(dialog.getByText(/találat/)).toContainText(/[0-9]{3,} találat/)
  await page.getByLabel('Gardrób fala').selectOption('B')
  await button(page,'IKEA').tap()
  await expect(dialog.locator('article')).toHaveCount(9)
  await expect(dialog.locator('article .swatch small').allTextContents()).resolves.toEqual(Array(9).fill('IKEA'))
  await expect(card(page,'396.073.33')).toContainText('fogantyúk külön')
  await card(page,'396.073.33').getByRole('button').tap()
  const original=(await saved(page)).objects[0]
  expect(original).toMatchObject({kind:'straight',wallId:'B',model:'396.073.33',offsetMm:1025})
  await button(page,'Gardrób cseréje').tap()
  await card(page,'896.234.82').getByRole('button').tap()
  await expect(page.locator('aside .stand')).toContainText('Sötétszürke')
  await button(page,'Gardrób cseréje').tap()
  await card(page,'996.303.78').getByRole('button').tap()
  expect((await saved(page)).objects).toEqual([{...original,model:'996.303.78',offsetMm:1200}])
  await button(page,'Falnézet').tap()
  await expect(page.locator('.elevation [data-item]')).toHaveCount(1)
  await page.getByLabel('Bal széltől',{exact:true}).fill('50')
  await button(page,'Másolat').tap()
  await expect(page.locator('aside .conflict')).toBeVisible()
  await expect(page.locator('.elevation [data-item] [fill="#fa2032af"]')).toHaveCount(1)
  await button(page,'Törlés').tap()
  await button(page,'Egyenes gardrób').tap()
  await button(page,'Mömax').tap()
  await card(page,'1787067201').getByRole('button').tap()
  await expect(page.locator('aside .conflict')).toHaveCount(0)
  const state=await saved(page)
  expect(state.objects).toMatchObject([{id:original.id,offsetMm:500},{model:'1787067201',wallId:'B'}])
  expect(state.wardrobes??[]).toEqual([])
  await button(page,'3D').tap()
  await expect(page.locator('canvas')).toBeVisible({timeout:20000})
  await page.reload()
  await button(page,'Alaprajz').tap()
  await expect(page.locator('[data-object]')).toHaveCount(2)
  expect((await saved(page)).objects).toEqual(state.objects)
})

test('add both Maravio storage models from the plan and elevation and list them under Butor1',async({page})=>{
  await button(page,'Tárolók').tap()
  await button(page,'Butor1').tap()
  await expect(page.getByRole('dialog').locator('article')).toHaveCount(2)
  await card(page,'672959').getByRole('button').tap()
  await expect(page.locator('aside .stand')).toContainText('Maravio 103 komód')
  await button(page,'Falnézet').tap()
  await button(page,'Katalógus').tap()
  await button(page,'Tárolók').tap()
  await card(page,'673071').getByRole('button').tap()
  await expect(page.locator('aside .stand')).toContainText('Maravio 105 könyvespolc')
  await expect(page.locator('.elevation [data-item]')).toHaveCount(2)
  await expect(page.locator('aside .conflict')).toHaveCount(0)
  await page.reload()
  await button(page,'Alaprajz').tap()
  await expect(page.locator('[data-object]')).toHaveCount(2)
  await button(page,'Anyaglista').tap()
  await expect(page.locator('.store-list h2')).toHaveText(['Butor1'])
  await expect(page.locator('.store-list')).toContainText('Komódok és könyvespolcok')
  for (const sku of ['672959','673071'])
    await expect(page.getByRole('row').filter({hasText:sku}).getByRole('link')).toHaveAttribute('href',/butor-kollekcio-maravio/)
})

test('combine Butor1 furniture and a beanbag in one shopping list',async({page})=>{
  const dialog=page.getByRole('dialog')
  await button(page,'Gardrób').tap()
  await button(page,'Butor1').tap()
  await expect(dialog.locator('article')).toHaveCount(2)
  await card(page,'84583').getByRole('button').tap()
  await button(page,'Szoba').tap()
  await button(page,'TV-állvány').tap()
  await expect(card(page,'405.978.18')).toContainText('kábeleket')
  await button(page,'Butor1').tap()
  await expect(dialog.locator('article')).toHaveCount(3)
  await expect(card(page,'585379')).toContainText('Nincs gyári kábelnyílás')
  await card(page,'585379').getByRole('button').tap()
  await button(page,'OLED TV').tap()
  const project=await saved(page)
  expect(project.decor![0].supportId).toBe(project.objects[1].id)
  await button(page,'Szoba').tap()
  await button(page,'Sarokszekrény').tap()
  await button(page,'Butor1').tap()
  await expect(dialog.locator('article')).toHaveCount(2)
  await page.getByLabel('Sarok',{exact:true}).selectOption('C')
  await button(page,'Veldalo L hozzáadása').tap()
  await button(page,'Szoba').tap()
  await button(page,'Babzsákok').tap()
  await button(page,'Butor1').tap()
  await expect(dialog.locator('article')).toHaveCount(3)
  await card(page,'Butor1/576308').getByRole('button').tap()
  await button(page,'Anyaglista').tap()
  await expect(page.locator('.store-list h2')).toHaveText(['Butor1'])
  for (const sku of ['84583','585379','633958','634182','576308']) {
    await expect(page.getByRole('row').filter({hasText:sku}).getByRole('link')).toHaveAttribute('href',/^https:\/\/www\.butor1\.hu\//)
  }
  await expect(page.getByRole('row').filter({hasText:'634182'}).locator('td').nth(3)).toHaveText('2')
})
