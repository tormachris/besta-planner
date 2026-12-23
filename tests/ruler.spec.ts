import { expect, test, type Page } from '@playwright/test'
import type { Project } from '../src/types'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const saved=(page:Page):Promise<Project>=>page.evaluate(()=>JSON.parse(localStorage.getItem('besta-planner:project')!))
const result=(page:Page)=>page.getByRole('status',{name:'Távolság'})
async function tap(page:Page,selector:string,x:number,y:number) {
  const pos=await page.locator(selector).evaluate((g:SVGGElement,[x,y])=>{
    const point=new DOMPoint(x,y).matrixTransform(g.getScreenCTM()!)
    return {x:point.x,y:point.y}
  },[x,y])
  await page.touchscreen.tap(pos.x,pos.y)
}

test.beforeEach(async({page})=>{
  page.on('pageerror',err=>{throw err})
  await page.goto('./')
  await button(page,'Alaprajz').tap()
  const plan=await saved(page)
  plan.room={
    ceilingHeightMm:2700,
    walls:[5000,4000,5000,4000].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
  }
  plan.objects=[{kind:'stand',id:'bench',model:'405.978.18',wallId:'A',offsetMm:900,snap:true}]
  plan.couch.removed=true
  plan.decor=[]
  plan.wardrobes=[]
  plan.plan={rotationDeg:37}
  plan.walk={x:2500,y:2000,yawDeg:90,pitchDeg:0,fovDeg:68,eyeMm:1600}
  await page.locator('input[type=file]').setInputFiles({
    name:'room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(plan)),
  })
  await expect.poll(()=>saved(page)).toEqual(plan)
})

test('measure exact furniture edges on a rotated plan and zoomed wall without editing',async({page})=>{
  const before=await saved(page)
  const ruler=button(page,'Távolságmérés')
  await expect(ruler).toBeVisible()
  await ruler.tap()
  await expect(result(page)).toBeVisible()
  await tap(page,'[data-plan-world]',905,480)
  await tap(page,'[data-plan-world]',2664,482)
  await expect(result(page)).toHaveText('176,4 cm')
  const line=page.locator('#measurement-line')
  await expect(line).toHaveAttribute('d',/^M.+L/)
  await button(page,'Új mérés').tap()
  await expect(page.locator('.ruler-mark')).toHaveCount(0)
  await expect(line).toHaveAttribute('d','')
  await tap(page,'[data-plan-world]',0,0)
  await tap(page,'[data-plan-world]',5000,0)
  await expect(result(page)).toHaveText('500 cm')
  await page.keyboard.press('Escape')
  await expect(ruler).toHaveAttribute('aria-pressed','false')
  await button(page,'Falnézet').tap()
  await button(page,'Nagyítás').tap()
  await ruler.tap()
  await expect(result(page)).toBeVisible()
  await tap(page,'[data-elevation-world]',900,2039)
  await tap(page,'[data-elevation-world]',900,2700)
  await expect(result(page)).toHaveText('66,1 cm')
  const zoomed=await line.getAttribute('d')
  await button(page,'Nézet alaphelyzetbe').tap()
  await expect.poll(()=>line.getAttribute('d')).not.toBe(zoomed)
  await expect(result(page)).toHaveText('66,1 cm')
  await button(page,'Mérés bezárása').tap()
  expect(await saved(page)).toEqual(before)
})

test('measure on the walk placement map on a phone without placing the visitor',async({page})=>{
  const plan=await saved(page)
  delete plan.walk
  await page.locator('input[type=file]').setInputFiles({
    name:'empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(plan)),
  })
  await expect.poll(()=>saved(page)).toEqual(plan)
  await page.setViewportSize({width:375,height:720})
  await button(page,'Bejárás').tap()
  await button(page,'Távolságmérés').tap()
  await expect(result(page)).toBeVisible()
  await tap(page,'[data-walk-world]',0,0)
  await tap(page,'[data-walk-world]',0,4000)
  await expect(result(page)).toHaveText('400 cm')
  await button(page,'Illesztés élekhez').tap()
  await tap(page,'[data-walk-world]',1500,1000)
  await tap(page,'[data-walk-world]',2250,2000)
  const cm=Number((await result(page).textContent())!.replace(' cm','').replace(',','.'))
  expect(Math.abs(cm-125)).toBeLessThan(4)
  await button(page,'Mérés bezárása').tap()
  await expect(page.locator('[data-walk-placement]')).toBeVisible()
  expect(await saved(page)).toEqual(plan)
})

test('pick visible surfaces in 3D and walk mode without moving the visitor',async({page})=>{
  const before=await saved(page)
  for(const view of ['3D','Bejárás']){
    await button(page,view).tap()
    const canvas=page.locator('.scene-host canvas')
    await expect(canvas).toBeVisible({timeout:20000})
    await button(page,'Távolságmérés').tap()
    await expect(result(page)).toBeVisible()
    const box=(await canvas.boundingBox())!
    const point=(u:number,v:number)=>page.touchscreen.tap(box.x+box.width*u,box.y+box.height*v)
    await point(.42,.52)
    await point(.58,.52)
    await expect(result(page)).toHaveText(/[0-9] cm$/)
    await expect(page.locator('.ruler-mark')).toHaveCount(2)
    if(view==='Bejárás'){
      // Looking straight at a wall 200 cm away with a 68° vertical field of view.
      const cm=Number((await result(page).textContent())!.replace(' cm','').replace(',','.'))
      expect(Math.abs(cm-400*Math.tan(34*Math.PI/180)*.16*box.width/box.height)).toBeLessThan(1.5)
      await point(.44,.8)
      await point(.56,.8)
      await expect(result(page)).toHaveText(/[0-9] cm$/)
      expect((await saved(page)).walk).toEqual(before.walk)
    }
    await button(page,'Mérés bezárása').tap()
  }
  expect(await saved(page)).toEqual(before)
})
