import { expect,test,type Locator } from '@playwright/test'

// Check the actual touch targets before Playwright has a chance to scroll them into view.
async function exposedControls(dialog:Locator) {
  return dialog.evaluate(d=>{
    const header=d.querySelector('.shop-controls')!
    const list=d.querySelector('.products')!
    const panel=d.getBoundingClientRect()
    const cards=list.getBoundingClientRect()
    const hidden=[...header.querySelectorAll('h2,button,select,input')].filter(el=>{
      const r=el.getBoundingClientRect()
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
      return !el.contains(hit) || r.top<panel.top-1 || r.bottom>cards.top+1
    })
    return {
      hidden:hidden.map(el=>el.getAttribute('aria-label')||el.textContent),
      scroll:d.scrollTop, overflow:header.scrollWidth>header.clientWidth+1 || list.scrollWidth>list.clientWidth+1,
      usableList:cards.height>200 && cards.bottom<=panel.bottom+1,
    }
  })
}

test('tablet corner wardrobe controls stay in reach when filtering, scrolling and rotating',async({page})=>{
  const landscape={width:1024,height:630}
  await page.setViewportSize(landscape)
  await page.goto('./')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Alaprajz').tap()
  await button('Sarokszekrény').tap()
  const dialog=page.getByRole('dialog')
  const grid=dialog.locator('.products')
  const close=button('Bezárás')
  const check=()=>expect.poll(()=>exposedControls(dialog)).toEqual({hidden:[],scroll:0,overflow:false,usableList:true})
  await check()
  const top=(await close.boundingBox())!.y
  await grid.evaluate(el=>{el.scrollTop=el.scrollHeight})
  await expect.poll(()=>grid.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await check()
  await button('Sarokelemek').tap()
  await check()
  await dialog.getByRole('searchbox').fill('zzzz')
  await expect(dialog.getByText(/^Nincs találat/)).toBeVisible()
  expect((await close.boundingBox())!.y).toBeCloseTo(top,0)
  await check()
  await dialog.getByRole('searchbox').clear()
  await dialog.getByLabel('Kivitel').selectOption('frame')
  await page.setViewportSize({width:768,height:900})
  await check()
  await page.setViewportSize(landscape)
  await check()
  await button('L alakú szekrénysor').tap()
  await check()
  await close.tap()
  await expect(dialog).toHaveCount(0)
})
