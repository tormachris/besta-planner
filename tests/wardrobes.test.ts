import { describe, expect, it } from 'vitest'
import { bill, csv, groups, total } from '../src/bom'
import { catalog } from '../src/catalog'
import { parseProject } from '../src/files'
import { collisions, snapItem, solveRoom } from '../src/geometry'
import { makeOpening, makeUnit, newProject, openingPlacement, placement } from '../src/model'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { makeWalkSpace } from '../src/walkGeometry'
import { cornerUnits, corners, placedWardrobes, preferredCorner, wardrobeSpans, wardrobes } from '../src/wardrobes'

const item = {id:'wardrobe',wallId:'A',model:'396.027.74'}
function room(angle=90) {
  const p = newProject({
    ceilingHeightMm:2600,
    walls:[5000,4200,5000,4200].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':null,'B/C':null,'C/D':null,'D/A':angle},
  })
  p.couch.removed=true
  p.wardrobes=[item]
  return p
}

describe('corner wardrobes',()=>{
  it('prefers the near rectangular corner at the door, accounting for rounding and door clearance',()=>{
    const p = room(89.98)
    p.room.walls[0].lengthMm=p.room.walls[2].lengthMm=6500
    const walls = solveRoom(p.room)!
    const door = makeOpening('single-door','A',2200)
    const options = corners(walls,[door])
    expect(preferredCorner(options).right.id).toBe('A')
    expect(preferredCorner(options,'C').right.id).toMatch(/^[CD]$/)
    expect(preferredCorner(corners(walls,[{...door,offsetMm:1400}])).right.id).toBe('B')
    expect(placedWardrobes(p,walls)[0].inset).toBe(1)
    expect(collisions(p,walls).size).toBe(0)
    p.room.openings=[makeOpening('single-window','D',3000)]
    expect(collisions(p,walls)).toEqual(new Set([item.id,p.room.openings[0].id]))
  })

  it('finds a square corner elsewhere if neither end of the active wall can take a run',()=>{
    const options=corners(solveRoom(room().room)!).map(c=>c.right.id==='C'?c:{...c,skew:0.1})
    expect(preferredCorner(options,'A').right.id).toBe('C')
  })

  it('preserves both arms in every orientation and moves the anchor on resizing',()=>{
    const p = room()
    for (const width of [5000,6100]) {
      p.room.walls[0].lengthMm=p.room.walls[2].lengthMm=width
      const walls=solveRoom(p.room)!
      for (const wall of walls) for (const m of wardrobes) {
        p.wardrobes=[{...item,model:m.id,wallId:wall.id}]
        const [{outline,origin}] = placedWardrobes(p,walls)
        expect(origin).toEqual(wall.start)
        const length = (i:number)=>Math.hypot(outline[i].x-origin.x,outline[i].y-origin.y)
        expect(length(1)).toBeCloseTo(m.rightMm)
        expect(length(5)).toBeCloseTo(m.leftMm)
        expect(collisions(p,walls).size).toBe(0)
      }
    }
  })

  it('leaves the inside of the L free for people and floor objects',()=>{
    const p=room(), walls=solveRoom(p.room)!
    const space=makeWalkSpace(p,walls,1700)
    expect(space.canStand({x:260,y:820})).toBe(false)
    expect(space.canStand({x:705,y:300})).toBe(false)
    expect(space.canStand({x:640,y:850})).toBe(true)
    p.decor=[{kind:'s809',id:'speaker',rotationDeg:0,x:640,y:850}]
    expect(collisions(p,walls).size).toBe(0)
    p.decor[0].x=440
    expect(collisions(p,walls)).toEqual(new Set(['speaker',item.id]))
    p.decor[0].x=620
    p.decor[0].y=650
    expect(collisions(p,walls)).toEqual(new Set(['speaker',item.id]))
  })

  it('allows flush neighbours on either wall and flags intersections with windows and doors',()=>{
    const p=room(), walls=solveRoom(p.room)!
    const left=makeOpening('single-door','D',4200-1105-900)
    const right=makeOpening('single-window','A',880)
    p.room.openings=[left,right]
    expect(collisions(p,walls).size).toBe(0)
    left.offsetMm++
    right.offsetMm--
    expect(collisions(p,walls)).toEqual(new Set([left.id,right.id,item.id]))
    p.room.openings=[]
    const frame=catalog.frames.find(f=>f.w===600 && f.h===640)!
    const spans=wardrobeSpans(placedWardrobes(p,walls),'A')
    expect(openingPlacement(right,walls[0],[],[],spans)).toBe(880)
    expect(placement([],walls[0],frame,false,spans)).toBe(2640)
    const cabinet=makeUnit(frame,'A',875)
    p.objects=[cabinet]
    expect(collisions(p,walls)).toEqual(new Set([item.id,cabinet.id]))
    p.objects=[snapItem(cabinet,p.objects,10,10,spans)]
    expect(p.objects[0].offsetMm).toBe(880)
    expect(collisions(p,walls).size).toBe(0)
    const end=wardrobeSpans(placedWardrobes(p,walls),'D')
    expect(snapItem({...cabinet,wallId:'D',offsetMm:2500},[],10,10,end).offsetMm).toBe(2495)
  })

  it('reports an unsuitable angle, assembly height, short walls or two wardrobes in the same corner',()=>{
    for (const angle of [88,92]) {
      const p=room(angle)
      expect(collisions(p,solveRoom(p.room)!)).toContain(item.id)
    }
    const p=room()
    p.room.ceilingHeightMm=2019
    expect(collisions(p,solveRoom(p.room)!)).toContain(item.id)
    p.room.ceilingHeightMm=2020
    expect(collisions(p,solveRoom(p.room)!).size).toBe(0)
    p.wardrobes!.push({...item,id:'another'})
    expect(collisions(p,solveRoom(p.room)!)).toEqual(new Set(['another',item.id]))
    p.wardrobes=[item]
    p.room.walls[1].lengthMm=p.room.walls[3].lengthMm=1050
    expect(collisions(p,solveRoom(p.room)!)).toContain(item.id)
  })

  it('shares and validates the whole wardrobe and counts each set only once',async()=>{
    const p=room()
    const [first,,other]=cornerUnits
    p.wardrobes!.push({...item,id:'second',wallId:'B'},{...item,id:'third',wallId:'C',model:other.id})
    const link=await shareLink(p,'https://example.org/')
    expect(await readSharedProject(new URL(link).hash)).toEqual(p)
    const rows=bill([],[],p.wardrobes)
    expect(groups(rows).map(group=>group.store)).toEqual(['IKEA','XXXLutz'])
    expect(total(rows)).toBe(first.priceHuf*2+other.priceHuf)
    expect(csv(rows)).toContain('Sarokszekrények')
    expect(csv(rows)).toContain(other.parts[0].source)
    for (const bad of [null,{},[item,item],[{...item,model:'other'}],[{...item,wallId:'Z'}]]) {
      expect(parseProject(JSON.stringify({...p,wardrobes:bad}))).toBeNull()
    }
  })
})
