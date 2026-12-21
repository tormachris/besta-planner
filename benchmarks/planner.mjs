import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

// Use the very same workload on two different production builds.
const server = await preview({
  build: { outDir: resolve(process.argv[2] ?? 'dist') },
  preview: { host: '127.0.0.1', port: 0 },
})
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const key = 'besta-planner:project'
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)),key)
  await page.addInitScript(key => {
    window.stats = { saves: 0, contexts: 0 }
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function(k,v) {
      if (k === key) window.stats.saves++
      return write.call(this,k,v)
    }
    const get = HTMLCanvasElement.prototype.getContext
    const seen = new WeakSet()
    HTMLCanvasElement.prototype.getContext = function(type,...options) {
      const context = get.call(this,type,...options)
      if (type === 'webgl2' && context && !seen.has(context)) {
        seen.add(context)
        window.stats.contexts++
      }
      return context
    }
  },key)
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const time = async run => {
    const start = performance.now()
    await run()
    await settle()
    return Math.round(performance.now()-start)
  }
  const scene = async () => {
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.scene-host canvas')
      return canvas?.clientWidth > 0 && canvas.width > 300
    })
  }
  await page.goto(url)
  await page.waitForFunction(key => localStorage.getItem(key),key)
  const layout = await read()
  const furnished=process.argv.includes('--furnished')
  const sample=layout.decor??[]
  layout.decor = []
  const unit = layout.objects[0]
  layout.room.walls = [8000,6000,8000,6000].map((lengthMm,i) => ({ id:'ABCD'[i],lengthMm }))
  layout.room.cornerAnglesDeg['D/A'] = 90
  layout.couch.xMm = 4000
  layout.couch.yMm = 3000
  layout.objects = Array.from({length: 36},(_,i) => ({
    ...unit, id: 'cabinet-'+i, wallId:'ABCD'[Math.floor(i/9)], offsetMm: 300+i%9*600,
  }))
  if(furnished) {
    // Reuse the demo models and their article numbers from this build.
    const add=(kind,x,y,extra={})=>{
      const template=sample.find(o=>o.kind===kind)
      assert.ok(template,kind)
      layout.decor.push({...template,id:'extra-'+layout.decor.length,x,y,...extra})
    }
    for (let i=0;i<8;i++) {
      add('s801',0,0,{supportId:layout.objects[i].id})
      add('s809',900+680*i,700)
    }
    for(let i=0;i<3;i++){
      add('beanbag',1250+2000*i,4950)
      add('rug',1750+2300*i,3250)
    }
    add('tv',7000,770)
    add('table',6660,1900)
    for (const chair of sample.filter(o=>o.kind==='chair')) {
      const table=sample.find(o=>o.id===chair.tableId)
      add('chair',6660+chair.x-table.x,1900+chair.y-table.y,{rotationDeg:chair.rotationDeg,tableId:undefined})
    }
  }
  layout.room.areas = Array.from({length: 20},(_,i) => {
    const x = 800+i%5*1200, y = 800+Math.floor(i/5)*1000
    return { id:'area-'+i, name:'Zóna '+(i+1), snap:true, shape:'rectangle', color:'#297b69',
      points:[{x,y},{x:x+800,y},{x:x+800,y:y+500},{x,y:y+500}] }
  })
  await page.evaluate(([key,layout]) => localStorage.setItem(key,JSON.stringify(layout)),[key,layout])
  const coldMs = await time(async () => { await page.reload(); await scene() })
  const returnMs = []
  for (let i=0; i<3; i++) {
    await button('Alaprajz').click()
    await page.locator('.plan').waitFor()
    assert.equal(await page.locator('[data-object]').count(),36)
    if (furnished) assert.equal(await page.locator('[data-decor]').count(),28)
    returnMs.push(await time(async () => { await button('3D').click(); await scene() }))
  }
  await button('Alaprajz').click()
  const sofa = await page.locator('.sofa').boundingBox()
  const x = sofa.x+sofa.width*.25, y = sofa.y+sofa.height*.8
  await page.mouse.move(x,y)
  const start = await page.evaluate(() => window.stats.saves)
  const dragMs = await time(async () => {
    await page.mouse.down()
    await page.mouse.move(x+55,y-20,{steps:32})
    await page.mouse.up()
  })
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).couch.xMm !== 4000,key)
  const dragSaves = await page.evaluate(() => window.stats.saves) - start
  const stats = { decorations:layout.decor.length, coldMs, returnMs, dragMs, dragSaves }
  if (await button('Bejárás').count()) {
    await button('Bejárás').click()
    const world = page.locator('[data-walk-world]').first()
    await world.waitFor({state:'attached'})
    const p = await world.evaluate(g => {
      const {x,y} = new DOMPoint(2100,1400).matrixTransform(g.getScreenCTM())
      return {x,y}
    })
    stats.enterMs = await time(async () => { await page.mouse.click(p.x,p.y); await scene() })
    const canvas = await page.locator('.scene-host canvas').boundingBox()
    await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.52)
    stats.lookMs = await time(async () => {
      await page.mouse.down()
      await page.mouse.move(canvas.x+canvas.width*.7,canvas.y+canvas.height*.43,{steps:12})
      await page.mouse.up()
    })
    assert.ok((await read()).walk)
  }
  stats.contexts = await page.evaluate(() => window.stats.contexts)
  console.log(JSON.stringify(stats))
} finally {
  await browser.close()
  await server.close()
}
