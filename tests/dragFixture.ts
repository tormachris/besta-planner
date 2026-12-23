import { expect, type Locator, type Page } from '@playwright/test'

export async function dragFixture(page:Page, body:Locator, dx:number, dy:number) {
  // The plan fits itself to the viewport after switching views. Hover waits
  // for a stable, reachable hit target before we start measuring the drag.
  await body.hover()
  const box=(await body.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x+box.width/2+dx,box.y+box.height/2+dy,{steps:5})
  await expect.poll(async()=>Math.abs((await body.boundingBox())!.x-box.x-dx)).toBeLessThan(2)
  await page.mouse.up()
}
