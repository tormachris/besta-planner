import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

// Wall-clock input-to-draw timings include Playwright and two animation frames.
// The renderer is reported because SwiftShader is not representative of a tablet GPU.
const server = await preview({
  build: { outDir: resolve(process.argv[2] ?? 'dist') },
  preview: { host: '127.0.0.1', port: 0 },
})
const key = 'besta-planner:project'
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true })
  const button = name => page.getByRole('button', { name, exact:true })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)),key)
  const counters = () => page.evaluate(() => window.counters)
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await page.addInitScript(key => {
    const stats = window.counters = { draws:0, saves:0, contexts:0, renderer:'unknown' }
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function(k,v) {
      if (k === key) stats.saves++
      return save.call(this,k,v)
    }
    const contexts = new WeakSet()
    const proto = WebGL2RenderingContext.prototype
    for (const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) {
      const draw = proto[method]
      proto[method] = function(...args) {
        if (!contexts.has(this) && this.canvas.closest?.('.scene-host')) {
          contexts.add(this)
          stats.contexts++
          const ext = this.getExtension('WEBGL_debug_renderer_info')
          if (ext) {
            const renderer = this.getParameter(ext.UNMASKED_RENDERER_WEBGL)
            stats.renderer = /swiftshader|llvmpipe|software/i.test(renderer) ? 'software' : 'hardware'
          }
        }
        if (contexts.has(this)) stats.draws++
        return draw.apply(this,args)
      }
    }
  },key)
  const measure = async (action,expectDraw = true) => {
    const before = await counters()
    const start = performance.now()
    await action()
    if (expectDraw) await page.waitForFunction(draws => window.counters.draws > draws,before.draws)
    await settle()
    const elapsedMs = Math.round(performance.now()-start)
    const after = await counters()
    return {elapsedMs, drawCalls:after.draws-before.draws, saves:after.saves-before.saves}
  }
  const idle = async () => {
    await settle()
    const before = await counters()
    await page.waitForTimeout(1000)
    return (await counters()).draws - before.draws
  }
  const point = (element,x,y) => element.evaluate((g,[x,y]) => {
    const screen = new DOMPoint(x,y).matrixTransform(g.getScreenCTM())
    return {x:screen.x,y:screen.y}
  },[x,y])

  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(key => localStorage.getItem(key) && window.counters.draws,key)
  await settle()
  const plan = await read()
  const lamps = plan.decor.filter(o => o.kind==='lamp')
  const kitchen = plan.room.areas.find(a => a.kitchen)
  assert.ok(lamps.length && kitchen)
  const results = {lamps:lamps.length,renderer:(await counters()).renderer}
  const night = button('Éjszakai mód')
  async function toggleNight(on) {
    const measured = await measure(() => night.click())
    assert.equal(await night.getAttribute('aria-pressed'),String(on))
    return measured
  }
  results.night3d = await toggleNight(true)
  await button('Világítás').click()
  const strip = page.getByRole('switch',{name:kitchen.name+' · LED',exact:true})
  await strip.waitFor()
  results.stripOff = await measure(() => strip.click())
  assert.equal(await strip.getAttribute('aria-checked'),'false')
  results.lightsOff = await measure(() => button('Összes kikapcsolása').click())
  results.lightsOn = await measure(() => button('Összes bekapcsolása').click())
  assert.equal(await strip.getAttribute('aria-checked'),'true')
  await button('Világítás').click()
  results.day3d = await toggleNight(false)
  results.idle3dDrawCalls1s = await idle()

  await button('Bejárás').click()
  const world = page.locator('[data-walk-world]').first()
  await world.waitFor({state:'attached'})
  const start = await point(world,6000,4700)
  const target = await point(world,9200,6700)
  await page.mouse.move(start.x,start.y)
  results.enterWalk = await measure(async () => {
    await page.mouse.down()
    await page.mouse.move(target.x,target.y)
    await page.mouse.up()
  })
  results.nightWalk = await toggleNight(true)
  const canvas = await page.locator('.scene-host canvas').boundingBox()
  await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.52)
  results.lookAround = await measure(async () => {
    await page.mouse.down()
    await page.mouse.move(canvas.x+canvas.width*.7,canvas.y+canvas.height*.43,{steps:12})
    await page.mouse.up()
  })
  // Let the renderer restore full resolution after the gesture.
  await page.waitForTimeout(250)
  results.dayWalk = await toggleNight(false)
  results.idleWalkDrawCalls1s = await idle()
  assert.ok((await read()).walk)

  await button('Alaprajz').click()
  await page.locator('[data-kitchen="L"]').waitFor()
  const area = page.locator('[data-area="'+kitchen.id+'"]')
  const from = await point(area,9320,5810)
  const to = await point(area,8840,5360)
  await page.mouse.move(from.x,from.y)
  await settle()
  results.dragKitchen = await measure(async () => {
    await page.mouse.down()
    await page.mouse.move(to.x,to.y,{steps:32})
    await page.mouse.up()
  },false)
  const moved = (await read()).room.areas.find(a => a.id === kitchen.id)
  assert.notDeepEqual(moved.points,kitchen.points)
  assert.ok(moved.kitchen)
  await page.locator('[data-kitchen]').waitFor()
  results.contexts = (await counters()).contexts
  console.log(JSON.stringify(results))
} finally {
  await browser?.close()
  await server.close()
}
