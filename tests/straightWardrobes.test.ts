import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { bill, csv, groups, total } from '../src/bom'
import { copyItem, deleteItem, newDecor, onSurface, placedDecor } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { Materials } from '../src/materials3d'
import { dimensions, makeOpening, newProject } from '../src/model'
import { movableItem, slideAssembly } from '../src/planGeometry'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { straightPlacement } from '../src/storagePlacement'
import { makeStraightWardrobe } from '../src/straightWardrobe3d'
import { StraightWardrobeFace } from '../src/StraightWardrobeFace'
import { straightFor, straightWardrobes } from '../src/straightWardrobes'
import { cabinets, standFor, tvStands } from '../src/tvStands'
import { makeWalkSpace } from '../src/walkGeometry'

class Palette extends Materials {
  override solid(rgb:string) { return super.solid(rgb) }
  override glass() { return new THREE.MeshPhysicalMaterial() }
  override screen() { return new THREE.MeshStandardMaterial() }
}
const palette = new Palette()
const room = {
  ceilingHeightMm:2600,
  walls:[6500,4200,6500,4200].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
  cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
}
const walls=solveRoom(room)!
const p=newProject(room,walls)
p.couch.removed=true

describe.each(straightWardrobes)('$nameHu ($articleNumber)',model=>{
  const item=straightPlacement(p,walls,walls[0],'single')(model)
  const {w,h,d}=model
  const project={...p,objects:[item]}

  it('uses the same width, height and depth for the wall drawing, solid and walk space',()=>{
    expect(dimensions(item,[item])).toEqual({w,h,d,bottom:0,legs:0})
    const svg=renderToStaticMarkup(createElement(StraightWardrobeFace,{model}))
    expect(svg).toContain('<rect')
    expect(svg).not.toMatch(/NaN|undefined|Infinity/)
    for (const red of [false,true]) {
      const mesh=makeStraightWardrobe(model,palette,red)
      const bounds=new THREE.Box3().setFromObject(mesh,true)
      expect(bounds.min.length()).toBeCloseTo(0)
      expect(bounds.max.distanceTo(new THREE.Vector3(w,h,d))).toBeCloseTo(0)
      expect(mesh.children.length).toBeLessThan(12)
    }
    const walk=makeWalkSpace(project,walls,1700)
    expect(walk.canStand({x:3250,y:300})).toBe(false)
    expect(walk.canStand({x:3250,y:1600})).toBe(true)
  })

  it('moves and duplicates as a single item, with any accessories',()=>{
    const speaker=onSurface({...newDecor('s81',walls),x:0,y:0},item,[item])
    const furnished={...project,decor:[speaker]}
    expect(placedDecor(furnished,walls)[0].bottom).toBe(h)
    const moved=slideAssembly(movableItem(item,[item])!,[item],230,2)
    expect(placedDecor({...furnished,objects:moved},walls)[0].x).toBe(3480)
    const copied=copyItem(furnished,item)
    expect(copied.objects[1].offsetMm).toBe(item.offsetMm+w)
    expect(copied.decor![1].supportId).toBe(copied.id)
    expect(deleteItem(furnished,item.id).decor).toEqual([])
    const lines=bill(copied.objects)
    expect(lines).toHaveLength(1)
    expect(lines[0].part).toBe(model)
    expect(groups(lines)[0].store).toBe(model.store)
    expect(total(lines)).toBe(2*model.priceHuf)
    expect(csv(lines)).toContain(model.source)
  })

  it('keeps straight cabinets separate from corner runs and TV stands on save and share', async()=>{
    expect(parseProject(JSON.stringify(project))).toEqual(project)
    const link=await shareLink(project,'https://example.org/')
    expect(await readSharedProject(new URL(link).hash)).toEqual(project)
    for (const invalid of [{model:'missing'},{kind:'stand'},{model:tvStands[0].articleNumber}])
      expect(parseProject(JSON.stringify({...p,objects:[{...item,...invalid}]}))).toBeNull()
  })
})

it('keeps Maravio storage separate from TV stands through moving, saving, sharing and shopping',async()=>{
  const objects=cabinets.map((m,i)=>straightPlacement(p,walls,walls[i],m.articleNumber)(m))
  const [sideboard,bookcase]=objects
  expect(objects.map(o=>o.kind)).toEqual(['cabinet','cabinet'])
  expect(dimensions(sideboard,objects)).toMatchObject({w:1568,h:834,d:365,bottom:0})
  expect(dimensions(bookcase,objects)).toMatchObject({w:534,h:1800,d:365,bottom:0})
  const speaker=onSurface({...newDecor('s81',walls),x:0,y:0},sideboard,objects)
  const project={...p,objects,decor:[speaker]}
  expect(collisions(project,walls).size).toBe(0)
  expect(placedDecor(project,walls)[0].bottom).toBe(834)
  const moved=slideAssembly(movableItem(sideboard,objects)!,objects,230,2)
  expect(placedDecor({...project,objects:moved},walls)[0].x).toBe(3480)
  const copy=copyItem(project,sideboard)
  expect(copy.decor![1].supportId).toBe(copy.id)
  expect(deleteItem(project,sideboard.id).decor).toEqual([])
  expect(parseProject(JSON.stringify(project))).toEqual(project)
  const link=await shareLink(project,'https://example.org/')
  expect(await readSharedProject(new URL(link).hash)).toEqual(project)
  for (const invalid of [{kind:'stand'},{kind:'straight'},{model:'672897'}])
    expect(parseProject(JSON.stringify({...p,objects:[{...sideboard,...invalid}]}))).toBeNull()
  const lines=bill(copy.objects)
  expect(groups(lines)).toMatchObject([{store:'Butor1',rows:[
    {part:{category:'cabinets',articleNumber:'672959'},count:2},
    {part:{category:'cabinets',articleNumber:'673071'},count:1},
  ]}])
  expect(total(lines)).toBe(2*109400+68200)
  for (const m of cabinets) expect(csv(lines)).toContain(m.source)
})

it('finds a clear wall section, but still highlights manual conflicts and an insufficient ceiling',()=>{
  const window=makeOpening('double-window','A',3000)
  const project={...p,room:{...room,openings:[window]}}
  const model=straightFor('396.073.33')!
  const item=straightPlacement(project,walls,walls[0],'cabinet')(model)
  expect(item.offsetMm+model.w).toBeLessThanOrEqual(window.offsetMm)
  expect(collisions({...project,objects:[item]},walls).size).toBe(0)
  const covered={...item,offsetMm:1300}
  expect(collisions({...project,objects:[covered]},walls)).toEqual(new Set([item.id,window.id]))
  const low={...project.room,ceilingHeightMm:2360}
  expect(collisions({...project,room:low,objects:[item]},walls)).toContain(item.id)
  const swap=straightPlacement(project,walls,walls[0],item.id,item)(straightFor('1787067201')!)
  expect(swap.id).toBe(item.id)
  expect(swap.offsetMm+900).toBe(item.offsetMm+model.w/2)
})

it('preserves the distinct variants, cable notes, and retailer identities',()=>{
  expect(new Set(straightWardrobes.map(m=>m.articleNumber)).size).toBe(straightWardrobes.length)
  expect(new Set(tvStands.map(m=>m.articleNumber)).size).toBe(tvStands.length)
  const greige=straightFor('396.073.33')!,dark=straightFor('896.234.82')!
  expect(greige.rgb).not.toBe(dark.rgb)
  expect(greige.bays.map(b=>b.type)).toEqual(['door','door','open','door','door'])
  expect(greige.note).toMatch(/fogantyú/)
  expect(straightFor('996.303.78')).toMatchObject({w:2000,h:2364,d:660,sliding:true,priceHuf:271000})
  expect(straightFor('1787067201')).toMatchObject({w:1800,h:1980,d:650,priceHuf:199900})
  expect(standFor('405.978.18')!.note).toMatch(/kábel/)
  expect(standFor('585379')).toMatchObject({w:2000,h:500,d:370,store:'Butor1',priceHuf:65600})
  expect(standFor('585379')!.note).toMatch(/fúr/)
  expect(standFor('0127001003')).toMatchObject({w:1800,h:480,d:400,priceHuf:74990})
  expect(standFor('1849026103')).toMatchObject({w:1550,h:620,d:400,priceHuf:99990})
})
