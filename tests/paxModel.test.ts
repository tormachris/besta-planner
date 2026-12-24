import { expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as THREE from 'three'
import { Materials } from '../src/materials3d'
import { makeStraightWardrobe } from '../src/straightWardrobe3d'
import { StraightWardrobeFace } from '../src/StraightWardrobeFace'
import { paxModel, paxWithExtras, type PaxListing } from '../src/paxModel'
import type { PaxExtra } from '../src/paxExtra'
import { straightWardrobeParts } from '../src/straightWardrobes'
import rows from '../src/stock/pax.json'
import { WardrobeFace } from '../src/WardrobeDrawing'
import { makeWardrobe } from '../src/wardrobe3d'
import type { Wardrobe } from '../src/wardrobes'

it('keeps every PAX part finite and inside the published case dimensions',()=>{
  const invalid:string[]=[]
  for(const row of rows) {
    if(row.kind==='corner') continue
    const model=paxModel(row)
    const parts=straightWardrobeParts(model)
    const bad=parts.some(p=>!(p.x>=0&&p.y>=0&&p.z>=0&&p.w>0&&p.h>0&&p.d>0&&
      p.x+p.w<=model.w+.001&&p.y+p.h<=model.h+.001&&p.z+p.d<=model.d+.001))
    if(!parts.length||bad||Math.abs(model.d-Math.max(...parts.map(p=>p.z+p.d)))>.001) invalid.push(row.articleNumber)
  }
  expect(invalid).toEqual([])
})

const base:PaxListing={
  kind:'frame',nameHu:'PAX',description:'4 gardrób váz',colorName:'Fehér',
  articleNumber:'298.954.28',w:2500,h:2364,d:580,source:'',priceDate:'',priceHuf:0,
}

it('preserves both open arms and the recessed shelves of the corner PAX range',()=>{
  class Palette extends Materials {
    override solid(rgb:string) { return super.solid(rgb) }
  }
  const palette=new Palette()
  for(const row of rows.filter(p=>p.kind==='corner'&&p.nameHu==='PAX')){
    const model:Wardrobe={
      id:row.articleNumber,nameHu:row.nameHu,colorName:row.colorName,priceHuf:row.priceHuf,parts:[],style:'open',
      rgb:'#f6f5f0',frontColor:'#f6f5f0',h:row.h,minCeilingMm:row.h,
      leftMm:row.w,rightMm:row.d,leftDepth:row.leftDepth!,rightDepth:row.rightDepth!,
    }
    const mesh=makeWardrobe(model,palette,false)
    mesh.updateMatrixWorld()
    const bounds=new THREE.Box3().setFromObject(mesh,true)
    expect(bounds.max.distanceTo(new THREE.Vector3(model.rightMm,model.h,model.leftMm))).toBeCloseTo(0)
    expect(mesh.children.length).toBeLessThan(8)
    for(const left of [true,false]){
      const svg=renderToStaticMarkup(createElement(WardrobeFace,{model,left,red:false,selected:false}))
      expect(svg).not.toMatch(/NaN|undefined|Infinity/)
      expect(svg.match(/<rect/g)!.length).toBeGreaterThan(10)
      const position=left?new THREE.Vector3(3000,1510,model.leftMm-319):new THREE.Vector3(model.rightMm-317,1510,3000)
      const axis=left?new THREE.Vector3(-1,0,0):new THREE.Vector3(0,0,-1)
      const hit=new THREE.Raycaster(position,axis).intersectObject(mesh)[0]
      expect(hit.distance,row.articleNumber).toBeGreaterThan(2900)
    }
  }
})

it('keeps the individual empty cases of a PAX frame pack hollow in both drawings',()=>{
  const widths=[500,750,500,750]
  const model=paxModel({...base,frameWidths:widths})
  expect(model.bays.map(b=>b.width)).toEqual(widths)
  const parts=straightWardrobeParts(model)
  expect(parts.filter(p=>p.detail==='back')).toHaveLength(4)
  expect(parts.some(p=>p.y<1300 && p.y+p.h>1300 && p.x<260 && p.x+p.w>260 && p.z+p.d>15)).toBe(false)
})

it('omits unused wood, mirror and shadow definitions from plain wardrobe cards',()=>{
  const model=paxModel({...base,kind:'hinged',w:1500,d:600,nameHu:'PAX / BERGSBO'})
  const svg=renderToStaticMarkup(createElement('svg',{},createElement(StraightWardrobeFace,{model})))
  expect(svg).not.toMatch(/<pattern|<linearGradient/)
})

it('keeps the oak insert and its glass shelves between the hinged doors',()=>{
  const model=paxModel({...base,kind:'hinged',w:1850,d:600,nameHu:'PAX / FORSAND',colorName:'Szürke-bézs szürke-bézs/tölgyfa hatású'})
  expect(model.bays.map(b=>b.width)).toEqual([500,350,500,500])
  const parts=straightWardrobeParts(model)
  expect(parts.filter(p=>p.surface==='shelf')).toHaveLength(3)
  expect(parts.filter(p=>p.detail==='front')).toHaveLength(3)
  expect(parts.find(p=>p.detail==='back')?.color).not.toBe(model.rgb)
})

it('shows the narrow mirror on the side of a 75 cm FORSAND/ÅHEIM',()=>{
  const model=paxModel({...base,kind:'hinged',w:750,d:600,nameHu:'PAX / FORSAND/ÅHEIM',colorName:'fehér/tükörüveg'})
  expect(model.bays.map(b=>[b.type,b.width])).toEqual([['door',500],['mirror',250]])
  expect(straightWardrobeParts(model).some(p=>p.surface==='mirror'&&p.x>=500)).toBe(true)
})

it('keeps a single mirror on wider mixed ÅHEIM combinations',()=>{
  for(const w of [1250,1500,2000]){
    const model=paxModel({...base,kind:'hinged',w,d:600,nameHu:'PAX / FORSAND/ÅHEIM',colorName:'Fehér/tükörüveg'})
    const mirrors=model.bays.filter(b=>b.type==='mirror')
    expect(mirrors.map(b=>b.width)).toEqual([w===1250?250:500])
  }
})

it('sets the 250 cm sliding combination between two shallower open drawer towers',()=>{
  const model=paxModel({...base,kind:'sliding',d:660,nameHu:'PAX / MEHAMN/AULI',colorName:'Fehér kétoldalas/fehérre pácolt tölgy hatás tükörüveg'})
  expect(model.bays.map(b=>b.width)).toEqual([500,750,750,500])
  const parts=straightWardrobeParts(model)
  expect(parts.filter(p=>p.detail==='front'&&p.z+p.d<=350)).toHaveLength(10)
  expect(parts.filter(p=>p.surface==='mirror')).toHaveLength(4)
  for(const p of parts.filter(p=>p.x<500||p.x+p.w>2000)) expect(p.z+p.d).toBeLessThanOrEqual(350)
})

it('lays out open frame packs in product order when the component list groups equal articles',()=>{
  const model=paxModel({...base,kind:'open',frameWidths:[1000,1000,500]})
  expect(model.bays.map(b=>b.width)).toEqual([1000,500,1000])
})

it('models contrasting sliding doors with two tracks and four panels per leaf',()=>{
  const model=paxModel({...base,kind:'sliding',w:2000,d:660,nameHu:'PAX / MEHAMN/AULI',colorName:'fehér/kétoldalas dió tükörüveg'})
  const fronts=straightWardrobeParts(model).filter(p=>p.detail==='front')
  expect(fronts).toHaveLength(8)
  expect(new Set(fronts.map(p=>p.z)).size).toBe(2)
  expect(new Set(fronts.map(p=>p.surface))).toEqual(new Set(['walnut','mirror']))
})

function fitting(kind:PaxExtra['kind'],description:string,w:number,nameHu='KOMPLEMENT',colorName='fehér'):PaxExtra{
  return {...base,category:'pax',description,kind,nameHu,w,colorName,finish:'',verified:true,size:''}
}

it('reveals only the fitted bay in an open frame without moving the attached doors or changing depth',()=>{
  const model=paxModel({...base,w:1500,frameWidths:[750,750]})
  const extras=[
    {part:fitting('interior','Ruhatartó sín',750),bay:1,count:1},
    {part:fitting('interior','Fiók',750),bay:1,count:3},
    {part:fitting('interior','Üvegpolc',750),bay:1,count:2},
    {part:fitting('door','Ajtó+sarokpánt',500,'FORSAND'),bay:1,count:1},
    {part:fitting('door','Ajtó+sarokpánt',250,'ÅHEIM','tükörüveg'),bay:1,count:1},
  ]
  const closed=paxWithExtras(model,extras,false)
  const open=paxWithExtras(model,extras,true)
  expect(closed.d).toBe(600)
  expect(open.d).toBe(closed.d)
  const fitted=straightWardrobeParts(open)
  expect(fitted.filter(p=>p.surface==='shelf')).toHaveLength(2)
  expect(fitted.filter(p=>p.detail==='rod')).toHaveLength(1)
  expect(fitted.filter(p=>p.detail==='front'&&p.x>750)).toHaveLength(3)
  expect(fitted.some(p=>p.surface==='mirror')).toBe(false)
  expect(straightWardrobeParts(closed).some(p=>p.surface==='mirror'&&p.x>=1250)).toBe(true)
})

it('mounts a full-width sliding rail and mixed panel sets across two cabinets',()=>{
  const model=paxModel({...base,w:2000,frameWidths:[1000,1000]})
  const extras=[
    {part:fitting('rail','Tolóajtóváz-pár, sínnel',2000,'PAX','fekete'),bay:0,count:1},
    {part:fitting('panel','4 panel',1000,'AULI','tükörüveg'),bay:0,count:1},
    {part:fitting('panel','4 panel',1000,'MEHAMN','kétoldalas dió'),bay:0,count:1},
  ]
  const rail=paxWithExtras(model,extras.slice(0,1),false)
  expect(rail.d).toBe(660)
  expect(straightWardrobeParts(rail).filter(p=>p.detail==='front')).toHaveLength(0)
  const parts=straightWardrobeParts(paxWithExtras(model,extras,false))
  const fronts=parts.filter(p=>p.detail==='front')
  expect(fronts.filter(p=>p.surface==='mirror'&&p.x<1000)).toHaveLength(4)
  expect(fronts.filter(p=>p.surface==='walnut'&&p.x>=1000)).toHaveLength(4)
})

it('keeps sideways end shelves in their 20 cm footprint with the clear opening on the exposed side',()=>{
  const end=paxModel({...base,kind:'open',description:'Extra sorvégi elem',w:200})
  const parts=straightWardrobeParts(end)
  expect(parts.filter(p=>p.d>500&&p.w>=180&&p.h<=18)).toHaveLength(6)
  expect(parts.find(p=>p.detail==='back')?.w).toBeLessThan(12)
})

it('projects recessed frames and drawer finishes into the cabinet without hiding a pull behind a door',()=>{
  const frame=paxModel({...base,w:498,description:'Gardróbváz'})
  const extras=[
    {part:fitting('door','Ajtó+sarokpánt',500,'BERGSBO'),bay:0,count:1},
    {part:fitting('handle','Fogantyú',130,'KALLRÖR'),bay:0,count:1},
    {part:fitting('interior','Hálós kosár',500),bay:0,count:4},
  ]
  const parts=straightWardrobeParts(paxWithExtras(frame,extras))
  const pull=parts.find(p=>p.detail==='pull')!
  expect(pull.h).toBe(130)
  expect(parts.some(p=>p.detail==='basket')).toBe(false)
  expect(pull.z).toBeGreaterThanOrEqual(Math.max(...parts.filter(p=>p!==pull).map(p=>p.z+p.d)))
  expect(straightWardrobeParts(paxWithExtras(frame,extras,true)).filter(p=>p.detail==='basket')).toHaveLength(4)
})

it('retains the case colour separately from the sliding frame and recessed panel finish',()=>{
  const model=paxModel({...base,kind:'sliding',w:2000,d:660,nameHu:'PAX / MEHAMN',colorName:'Fehér fehér/kétoldalas tölgyfa hatású'})
  const first=straightWardrobeParts(model).find(p=>p.detail==='front')
  expect(first?.surface).toBe('wood')
  expect(first?.color).not.toBe(model.rgb)
})

it('keeps trays, boxes and loose accessories within their assigned bay',()=>{
  const frame=paxModel({...base,w:498,description:'Gardróbváz'})
  const model=paxWithExtras(frame,[
    {part:fitting('interior','Doboz',250),bay:0,count:20},
    {part:fitting('interior','Lyuktakaró',0),bay:0,count:1},
    {part:fitting('interior','Kihúzható tálca',500),bay:0,count:1},
  ])
  expect(straightWardrobeParts(model).every(p=>p.y>=0&&p.x>=0&&p.x+p.w<=model.w)).toBe(true)
})

it('retains the correct envelope and a small material count for mixed sliding fronts in 3D',()=>{
  class Palette extends Materials {
    override solid(rgb:string) { return super.solid(rgb) }
    override screen() { return new THREE.MeshStandardMaterial() }
  }
  const model=paxModel({...base,kind:'sliding',w:2000,d:660,nameHu:'PAX / AULI/FÄRVIK',colorName:'fehér/tükörüveg fehér üveg'})
  const mesh=makeStraightWardrobe(model,new Palette(),false)
  const size=new THREE.Box3().setFromObject(mesh,true).getSize(new THREE.Vector3())
  expect(size.distanceTo(new THREE.Vector3(model.w,model.h,model.d))).toBeCloseTo(0)
  expect(mesh.children.length).toBeLessThan(8)
  const shiny=mesh.children.filter(p=>p instanceof THREE.Mesh&&p.material.envMapIntensity>0&&p.material.metalness>0)
  expect(shiny.length).toBeGreaterThanOrEqual(2)
})
