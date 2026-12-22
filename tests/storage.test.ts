import { describe, expect, it } from 'vitest'
import { bill, csv, groups, total } from '../src/bom'
import { catalog } from '../src/catalog'
import { copyItem, deleteItem, newDecor, onSurface, placedDecor } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { makeOpening, makeUnit, newProject } from '../src/model'
import { movableItem, slideAssembly } from '../src/planGeometry'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { standPlacement, wardrobeRow } from '../src/storagePlacement'
import { tvStands } from '../src/tvStands'
import { corners, longWardrobes, preferredCorner } from '../src/wardrobes'
import { makeWalkSpace } from '../src/walkGeometry'

function room(){
  const p=newProject({
    ceilingHeightMm:2700,
    walls:[6400,5100,6400,5100].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
    openings:[makeOpening('single-door','D',2400)],
  })
  p.couch.removed=true
  const walls=solveRoom(p.room)!
  const corner=preferredCorner(corners(walls,p.room.openings))
  return {p,walls,corner}
}

describe('connected wardrobe runs',()=>{
  it('replaces only the aligned floor and upper units at the corner',()=>{
    const {p,walls,corner}=room()
    expect(corner.right.id).toBe('A')
    const frame=catalog.frames.find(f=>f.w===600 && f.h===1920)!
    const upper=catalog.frames.find(f=>f.w===600 && f.h===640)!
    for(const x of [1,601,1201]){
      p.objects.push(makeUnit(frame,'A',x),{...makeUnit(upper,'A',x),mount:'wall',bottomMm:1920})
    }
    const bench=makeUnit(catalog.frames.find(f=>f.tvBench)!,'A',3800)
    const separate=makeUnit(frame,'B',100)
    p.objects.push(bench,separate)
    const row=wardrobeRow(p,corner)!
    expect(row.count).toBe(6)
    expect(row.objects).toEqual([bench,separate])
    expect(p.objects).toHaveLength(8)
    for (const m of longWardrobes){
      const wardrobes=[{id:'one',wallId:corner.right.id,model:m.id}]
      expect(collisions({...p,wardrobes},walls)).toContain('one')
      expect(collisions({...p,objects:row.objects,wardrobes},walls).size).toBe(0)
    }
    p.decor=[onSurface(newDecor('tv',walls),p.objects[0],p.objects)]
    expect(wardrobeRow(p,corner)).toBeUndefined()
  })

  it('bills the actual articles and quantities for one selectable object',async()=>{
    const {p}=room()
    for (const m of longWardrobes){
      p.wardrobes=[{id:'run',wallId:'A',model:m.id}]
      const rows=bill([],[],p.wardrobes)
      expect(total(rows)).toBe(m.priceHuf)
      expect(rows.reduce((n,r)=>n+r.count,0)).toEqual(m.parts.length)
      for (const part of m.parts) {
        expect(csv(rows)).toContain(part.source)
        expect(csv(rows)).toContain(part.articleNumber)
      }
      const link=await shareLink(p,'https://example.org/')
      expect(await readSharedProject(new URL(link).hash)).toEqual(p)
    }
    expect(bill([],[],[{id:'run',wallId:'A',model:'grimo-3105'}]).find(r=>r.part.articleNumber==='894.968.51')?.count).toBe(2)
    expect(groups(bill([],[],[{id:'run',wallId:'A',model:'alabama-2832-drawers'}])).map(g=>g.store)).toEqual(['XXXLutz','Mömax'])
  })
})

describe('ready-made TV stands',()=>{
  it('keeps the TV centred while changing width and raises supported objects to the new top',()=>{
    const {p,walls}=room()
    const tv={...newDecor('tv',walls),wallId:'A',x:2650,y:730}
    p.decor=[tv]
    for(const model of tvStands){
      const stand=standPlacement(p,walls,walls[0],model,'base')
      expect(Math.abs(stand.offsetMm+model.w/2-tv.x)).toBeLessThanOrEqual(.5)
      p.objects=[stand]
      expect(collisions(p,walls).size).toBe(0)
      expect(makeWalkSpace(p,walls,1600).canStand({x:2650,y:250})).toBe(false)
      const supported=onSurface({...newDecor('tv',walls),x:0,y:0},stand,p.objects)
      const project={...p,decor:[supported]}
      const [screen]=placedDecor(project,walls)
      expect(screen.bottom).toBe(model.h)
      expect(collisions(project,walls).size).toBe(0)
      expect(parseProject(JSON.stringify(project))).toEqual(project)
      const moved=slideAssembly(movableItem(stand,p.objects)!,p.objects,200,2)
      expect(placedDecor({...project,objects:moved},walls)[0].x).toBeCloseTo(screen.x+200)
      const copy=copyItem(project,stand)
      expect(copy.decor![1].supportId).toBe(copy.id)
      expect(deleteItem(project,stand.id).decor).toEqual([])
      const rows=bill([stand])
      expect(rows).toHaveLength(1)
      expect(rows[0].part).toBe(model)
      expect(total(rows)).toBe(model.priceHuf)
      expect(csv(rows)).toContain(model.source)
    }
  })

  it('preserves the original offset after swapping between even and odd widths',()=>{
    const {p,walls}=room()
    const first=tvStands.find(m=>m.w%2===0)!
    const other=tvStands.find(m=>m.w%2===1)!
    const original=standPlacement(p,walls,walls[0],first,'base')
    const swapped=standPlacement(p,walls,walls[0],other,'base',original)
    expect(standPlacement(p,walls,walls[0],first,'base',swapped)).toEqual(original)
  })

  it('shows a clash with an opening, rejects unknown articles and checks the replacement support',()=>{
    const {p,walls}=room()
    const stand=standPlacement(p,walls,walls[0],tvStands[0],'base')
    p.objects=[stand]
    const opening=makeOpening('single-door','A',stand.offsetMm)
    p.room.openings!.push(opening)
    expect(collisions(p,walls)).toEqual(new Set([opening.id,stand.id]))
    expect(parseProject(JSON.stringify({...p,objects:[{...stand,model:'other'}]}))).toBeNull()
    p.room.openings=[]
    p.decor=[onSurface({...newDecor('tv',walls),x:490,y:0},stand,p.objects)]
    expect(collisions(p,walls)).toContain(p.decor[0].id)
    const next=standPlacement(p,walls,walls[0],tvStands.find(m=>m.w>1900)!,stand.id,stand)
    expect(collisions({...p,objects:[next]},walls).size).toBe(0)
  })
})
