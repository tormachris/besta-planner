import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const read=(page:Page):Promise<Project>=>page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
const last=async(page:Page)=>(await read(page)).decor!.at(-1)!

test('a bookshelf speaker can stand on the floor, move to a cabinet and return to a stand',async({page})=>{
  await page.goto('./')
  await button(page,'Alaprajz').tap()
  const support=(await read(page)).objects[0]
  await button(page,'Hangtechnika').tap()
  await button(page,'Állványra').tap()
  await page.locator('.add-object').filter({hasText:'S 801'}).tap()
  const speaker=await last(page)
  expect(speaker).toMatchObject({kind:'s801',standHeightMm:600})
  const placement=page.getByLabel('Elhelyezés',{exact:true})
  const height=page.getByLabel('Állvány magassága')
  await expect(placement).toHaveValue('stand')
  await height.selectOption('700')
  await button(page,'90° forgatás').tap()
  await button(page,'Másolat').tap()
  const copy=await last(page)
  expect(copy).toMatchObject({kind:'s801',standHeightMm:700,rotationDeg:90})
  expect(copy.id).not.toEqual(speaker.id)
  expect(copy.y).toBeGreaterThan(speaker.y)
  await placement.selectOption('top/'+support.id)
  await expect(height).toHaveCount(0)
  expect((await last(page)).supportId).toBeDefined()
  expect((await last(page)).standHeightMm).toBeUndefined()
  await placement.selectOption('stand')
  await expect(height).toHaveValue('600')
  expect((await last(page)).supportId).toBeUndefined()
  await expect(page.locator('[data-decor="'+copy.id+'"]')).toBeVisible()
})

test('the centre speaker can be added to an empty room',async({page})=>{
  await page.goto('./')
  await button(page,'Alaprajz').tap()
  const project=await read(page)
  await page.evaluate(p=>localStorage.setItem('besta-planner:project',JSON.stringify(p)),
    {...project,objects:[],decor:[],wardrobes:[],couch:{...project.couch,removed:true}})
  await page.reload()
  await button(page,'Alaprajz').tap()
  await button(page,'Hangtechnika').tap()
  const centre=page.locator('.add-object').filter({hasText:'S 81 CEN'})
  await expect(centre).toContainText('Állványra')
  await centre.tap()
  expect((await read(page)).objects).toEqual([])
  expect(await last(page)).toMatchObject({kind:'s81',standHeightMm:400})
  await expect(page.getByLabel('Állvány magassága')).toHaveValue('400')
})
