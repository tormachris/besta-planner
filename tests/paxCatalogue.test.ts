import { expect, it } from 'vitest'
import { bill, csv, total } from '../src/bom'
import { parseProject, readProject } from '../src/files'
import { dimensions, newProject, defaultRoom } from '../src/model'
import { loadPax } from '../src/pax'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { straightFor } from '../src/straightWardrobes'
import { wardrobeFor } from '../src/wardrobes'
import type { StraightWardrobe } from '../src/types'
import rows from '../src/stock/pax.json'
import extraRows from '../src/stock/paxExtras.json'

it('hydrates a saved IKEA frame before validating its fittings, sharing and pricing it',async()=>{
  const plan=newProject(defaultRoom)
  const frame=rows.find(p=>p.kind==='frame' && Math.abs(p.w-500)<10 && p.d===580 && p.h>2200)!
  const door=extraRows.find(p=>p.kind==='door' && p.nameHu==='FORSAND' && p.size==='50x229 cm')!
  const shelf=extraRows.find(p=>p.description==='Polc' && p.size==='50x58 cm')!
  const item:StraightWardrobe={id:'frame',wallId:'A',offsetMm:100,snap:true,model:frame.articleNumber,kind:'straight',
    fittings:[{sku:shelf.articleNumber,count:3,bay:0},{sku:door.articleNumber,count:1,bay:0}]}
  plan.objects=[item]
  expect(await readProject(JSON.stringify(plan))).toEqual(plan)
  expect(dimensions(item,[item]).d).toBeGreaterThan(frame.d)
  expect(dimensions({...item,showInterior:true},[item])).toEqual(dimensions(item,[item]))
  const lines=bill(plan.objects)
  expect(total(lines)).toBe(frame.priceHuf+door.priceHuf+3*shelf.priceHuf)
  expect(lines.find(l=>l.part.articleNumber===shelf.articleNumber)?.count).toBe(3)
  expect(csv(lines)).toContain(shelf.source)
  const repeated=bill([item,{...item,id:'second',fittings:[{sku:shelf.articleNumber,bay:0,count:2}]}])
  expect(repeated).toHaveLength(3)
  expect(repeated.find(l=>l.part.articleNumber===frame.articleNumber)?.count).toBe(2)
  expect(repeated.find(l=>l.part.articleNumber===shelf.articleNumber)?.count).toBe(5)
  const link=await shareLink(plan,'https://example.org')
  expect(await readSharedProject(new URL(link).hash)).toEqual(plan)
  for(const bad of [{sku:'missing'},{count:0},{count:1.5},{count:2},{bay:1}]) {
    const fittings=[{...item.fittings![1],...bad}]
    expect(parseProject(JSON.stringify({...plan,objects:[{...item,fittings}]}))).toBeNull()
  }
})

it('resolves every listed product exactly once and preserves the original product links',async()=>{
  const catalog=await loadPax()
  expect(new Set([...rows,...extraRows].map(row=>row.articleNumber)).size).toBe(rows.length+extraRows.length)
  expect(rows.length).toBeGreaterThan(500)
  expect(extraRows.length).toBeGreaterThan(300)
  for(const row of rows) {
    const {articleNumber:id}=row
    const model=row.kind==='corner' ? wardrobeFor(id)?.parts[0] : straightFor(id)
    expect(model?.articleNumber,id).toBe(id)
    expect(model?.priceHuf,id).toBe(row.priceHuf)
    expect(model?.source,id).toBe(row.source)
  }
  for(const row of extraRows) {
    const extra=catalog.extras.get(row.articleNumber)!
    expect(extra.source).toBe(row.source)
    expect(extra.priceHuf).toBeGreaterThan(0)
  }
})

it('offers every fitting on at least one frame or compatible sliding rail',async()=>{
  const {allStraight,extras,accepts}=await loadPax()
  const frames=allStraight.filter(m=>m.pax?.kind==='frame')
  const rails=[...extras.values()].filter(p=>p.kind==='rail')
  const unavailable=[...extras.values()].filter(p=>!frames.some(m=>m.bays.some((_,bay)=>{
    if (p.kind!=='panel') return accepts(m,[],p,bay)
    return rails.some(rail=>accepts(m,[],rail,bay) && accepts(m,[{bay,part:rail,count:1}],p,bay))
  })))
  expect([...new Set(unavailable.map(p=>[p.nameHu,p.description,p.size].join(' ')))]).toEqual([])
})
