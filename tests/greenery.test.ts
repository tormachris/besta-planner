import { expect, it } from 'vitest'
import { bill, csv, groups, totals } from '../src/bom'
import { catalog } from '../src/catalog'
import { copyItem, deleteItem, isAvailable, newDecor, onSurface, placedDecor, supportFits, touchSize } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { defaultRoom, makeUnit, newProject } from '../src/model'
import { collection, productFor, products, selectable, sku, stockLabel } from '../src/products'
import { readSharedProject, shareLink } from '../src/sharedProject'
import type { Plant } from '../src/types'

const plants = products.filter((p):p is Plant => !!p.plant && selectable(p))
const rugs = products.filter(p => collection(p)==='rug' && p.store!=='IKEA' && selectable(p))
const walls = solveRoom(defaultRoom)!
const empty = newProject(defaultRoom, walls)
const cabinet = makeUnit(catalog.frames.find(f => f.w===600 && f.d===400 && f.h===640 && !f.tvBench)!, 'A', 500)
const pot = plants.find(p => p.store==='Mömax' && p.w<300)!
const floor = newDecor('plant',walls,pot)
const mounted = onSurface({...floor,x:0,y:0,rotationDeg:40},cabinet,[cabinet])
const project = {...empty,couch:{...empty.couch,removed:true},objects:[cabinet],decor:[mounted]}

it('keeps unique article references and a range of plant sizes in each Hungarian store',()=>{
  expect(new Set(products.map(sku)).size).toBe(products.length)
  for(const store of ['IKEA','Mömax','XXXLutz']){
    const selection = plants.filter(p=>p.store===store)
    expect(selection.some(p=>p.h<=400)).toBe(true)
    expect(selection.some(p=>p.h>=1000)).toBe(true)
  }
  for(const p of plants){
    const base = {IKEA:'https://www.ikea.com/hu/hu/p/',Mömax:'https://www.moemax.hu/p/',XXXLutz:'https://www.xxxlutz.hu/p/',HuppanjBele:'',Butor1:''}[p.store]
    expect(base && p.source.startsWith(base)).toBe(true)
    expect(p.source.endsWith(p.store==='IKEA'?'-'+p.articleNumber.replaceAll('.','')+'/':'-00'+p.articleNumber)).toBe(true)
    expect(p.potMm).toBeGreaterThan(0)
    expect(p.potMm).toBeLessThanOrEqual(Math.min(p.w,p.d))
    expect(p.potH).toBeGreaterThan(0)
    expect(p.potH).toBeLessThan(p.h)
    expect(p.priceHuf).toBeGreaterThan(0)
    expect(p.stockUnknown && p.available).toBeFalsy()
    expect(productFor(sku(p))).toBe(p)
  }
})

it('allows listed plants and curated rugs without stock, and keeps stock rules for other textiles',()=>{
  for(const p of [...plants,...rugs]){
    expect(selectable({...p,available:false})).toBe(true)
    expect(selectable({...p,listed:false,available:false})).toBe(false)
  }
  for(const p of products.filter(p=>!p.plant && (p.store==='IKEA'||p.model))){
    expect(selectable({...p,available:false})).toBe(false)
  }
  expect(stockLabel({available:false})).toBe('Nincs készleten')
  expect(stockLabel({available:false,stockUnknown:true})).toBe('Készlet nem ismert')
})

it('uses the round pot for support and the foliage for collisions, and follows a copied or deleted cabinet',()=>{
  expect(touchSize(mounted)).toEqual({w:pot.potMm,d:pot.potMm})
  expect(placedDecor(project,walls)[0]).toMatchObject({bottom:640,h:pot.h})
  const edge = {...mounted,x:(600-pot.potMm)/2}
  expect(supportFits(edge,[cabinet])).toBe(true)
  expect(supportFits({...edge,x:edge.x+1},[cabinet])).toBe(false)
  const copy = copyItem(project,cabinet)
  expect(copy.decor![1]).toMatchObject({sku:floor.sku,supportId:copy.id})
  expect(deleteItem(project,cabinet.id).decor).toEqual([])
  const other = {...newDecor('plant',walls,pot),x:floor.x+(pot.w+pot.potMm)/2}
  const pair = {...project,decor:[floor,other]}
  expect(placedDecor(pair,walls)[0].bottom).toBe(0)
  expect(collisions(pair,walls)).toEqual(new Set([floor.id,other.id]))
})

it('round trips plant and rug references through files and sharing and rejects mismatched products',async()=>{
  const plan = {...project,decor:[mounted,newDecor('rug',walls,rugs[0])]}
  expect(parseProject(JSON.stringify(plan))).toEqual(plan)
  const link = new URL(await shareLink(plan,'https://example.org/'))
  expect(await readSharedProject(link.hash)).toEqual(plan)
  for (const patch of [{kind:'rug'},{sku:sku(rugs[0])},{sku:undefined},{wallId:'A'},{supportId:'missing'}]){
    expect(parseProject(JSON.stringify({...plan,decor:[{...floor,...patch}]}))).toBeNull()
  }
})

it('includes listed prices in estimates and separates unknown stock, sold out and retired items in CSV',()=>{
  const rug = rugs.find(p=>p.store==='XXXLutz')!
  const oldRug = {...rug}, oldPot = {...pot}
  try {
    Object.assign(rug,{available:false,stockUnknown:true})
    Object.assign(pot,{available:false,stockUnknown:false})
    const carpet = newDecor('rug',walls,rug)
    const rows = bill([], [carpet,floor,mounted])
    expect(groups(rows).map(g=>g.store)).toEqual(['XXXLutz','Mömax'])
    expect(rows[1]).toMatchObject({part:{category:'plants'},count:2})
    expect(totals(rows,true)).toEqual([['Készleten lévő tételek',0],['Becsült végösszeg',rug.priceHuf+2*pot.priceHuf]])
    expect(csv(rows)).toContain('"készlet nem ismert"')
    expect(csv(rows)).toContain('"nincs készleten"')
    expect(isAvailable(mounted)).toBe(true)
    pot.listed=false
    expect(isAvailable(mounted)).toBe(false)
    expect(copyItem(project,cabinet).decor).toEqual([mounted])
    expect(parseProject(JSON.stringify(project))).toEqual(project)
    expect(bill([], [mounted])[0].total).toBe(0)
    expect(csv(bill([], [mounted]))).toContain('"kikerült a kínálatból"')
  } finally {
    Object.assign(rug,oldRug)
    Object.assign(pot,oldPot)
  }
})
