import { describe, expect, it } from 'vitest'
import { bill } from '../src/bom'
import { catalog } from '../src/catalog'
import { parseProject } from '../src/files'
import {
  areaM2, labelPoint, placeRectangle, protrusionPoints, resizeFeatures, usableFloorArea, usablePath, usablePolygon,
} from '../src/floorGeometry'
import { collisions, solveRoom } from '../src/geometry'
import { defaultRoom, makeOpening, makeUnit, newProject } from '../src/model'
import type { FloorArea, Protrusion, Room } from '../src/types'

function rectangle(width: number, depth: number): Room {
  return {
    ceilingHeightMm: 2700,
    walls: [width,depth,width,depth].map((lengthMm,i) => ({ id:'ABCD'[i], lengthMm })),
    cornerAnglesDeg: { 'A/B':90, 'B/C':null, 'C/D':null, 'D/A':null },
  }
}

const room = rectangle(6000,4500)
const walls = solveRoom(room)!
const bump: Protrusion = { id:'bump', wallId:'A', offsetMm:1200, widthMm:800, depthMm:500 }
const points = (...pairs: [number,number][]) => pairs.map(([x,y]) => ({ x, y }))
const area: FloorArea = {
  id:'kitchen', name:'Főzőfülke', color:'#156d88', snap:true, shape:'rectangle',
  points:points([1000,1000],[2000,1000],[2000,2000],[1000,2000]),
}
const corner: FloorArea = {
  ...area, id:'corner', shape:'polygon', snap:false,
  points:points([0,0],[3000,0],[3000,500],[500,500],[500,3000],[0,3000]),
}
const frame = catalog.frames.find(f => f.w === 600 && f.h === 640 && f.d === 400 && f.wallMountable)!

describe('wall protrusions', () => {
  it('projects at right angles to a sloping wall and subtracts the footprint in square metres', () => {
    const angled = solveRoom(defaultRoom)!
    const p = { ...bump, wallId:'D' }
    const [a,b,,d] = protrusionPoints(p,angled)
    expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeCloseTo(p.widthMm)
    expect(Math.hypot(a.x-d.x,a.y-d.y)).toBeCloseTo(p.depthMm)
    expect((b.x-a.x)*(d.x-a.x)+(b.y-a.y)*(d.y-a.y)).toBeCloseTo(0)
    expect(usableFloorArea(angled,[]) - usableFloorArea(angled,[p])).toBeCloseTo(.4)
  })

  it('subtracts overlapping footprints only once and clips excess to the room perimeter', () => {
    const overlap = { ...bump, id:'overlap', offsetMm:1800, depthMm:300 }
    const outside = { ...bump, id:'outside', offsetMm:-200 }
    expect(usableFloorArea(walls,[bump,overlap,outside])).toBeCloseTo(27 - .4 - .18 - .3)
    const p = newProject({ ...room, protrusions:[bump,overlap,outside] },walls)
    expect(collisions(p,walls)).toEqual(new Set(['bump','overlap','outside']))
  })

  it('handles coincident edges on nearly vertical walls in the default room', () => {
    const angled = solveRoom(defaultRoom)!
    const p = { ...bump, wallId:'B', offsetMm:100, depthMm:350 }
    const q = { ...p, id:'other', offsetMm:200 }
    expect(usableFloorArea(angled,[]) - usableFloorArea(angled,[p,q])).toBeCloseTo(.9 * .35,6)
  })

  it('detects an overlap around a corner while allowing a flush joint', () => {
    const other = { ...bump, id:'other', wallId:'D', offsetMm:4000, widthMm:500, depthMm:1200 }
    const p = newProject({ ...room, protrusions:[bump,other] },walls)
    expect(collisions(p,walls)).toEqual(new Set())
    other.depthMm++
    expect(collisions(p,walls)).toEqual(new Set(['bump','other']))
  })

  it('collides up to the ceiling with cabinets, doors and windows while ignoring area annotations', () => {
    const p = newProject({ ...room, protrusions:[bump], areas:[corner] },walls)
    const unit = makeUnit(frame,'A',2000)
    unit.mount = 'wall'
    unit.bottomMm = 2060
    p.objects = [unit]
    expect(collisions(p,walls)).toEqual(new Set())
    unit.offsetMm--
    expect(collisions(p,walls)).toEqual(new Set([unit.id,bump.id]))
    p.objects = []
    for (const kind of ['single-door','single-window'] as const) {
      const opening = makeOpening(kind,'A',2000)
      p.room.openings = [opening]
      expect(collisions(p,walls)).toEqual(new Set())
      opening.offsetMm--
      expect(collisions(p,walls)).toEqual(new Set([opening.id,bump.id]))
    }
  })

  it('checks sofa contact at the front of a protrusion', () => {
    const p = newProject({ ...room },walls)
    p.couch.rotationDeg = 0
    const projection = { ...bump, offsetMm:2400, depthMm:p.couch.yMm-p.couch.shape.chaiseDepthMm/2 }
    p.room.protrusions = [projection]
    expect(collisions(p,walls)).toEqual(new Set())
    projection.depthMm++
    expect(collisions(p,walls)).toEqual(new Set([bump.id,'couch']))
  })
})

describe('floor annotations', () => {
  it('measures a concave outline in both directions and keeps its label inside the L', () => {
    for (const outline of [corner.points,[...corner.points].reverse()]) {
      expect(usablePolygon(outline,walls,[])).toBe(true)
      expect(areaM2(outline)).toBeCloseTo(2.75)
      const { x, y } = labelPoint(outline)
      expect(Math.min(x,y)).toBeGreaterThan(0)
      expect(Math.min(x,y)).toBeLessThan(500)
      expect(Math.max(x,y)).toBeLessThan(3000)
    }
  })

  it('permits flush edges and rejects cuts through a protrusion, including the closing edge', () => {
    const outline = points([900,200],[900,500],[2300,500],[2300,200])
    expect(usablePath(outline,walls,[bump])).toBe(true)
    expect(usablePolygon(outline,walls,[bump])).toBe(false)
    expect(usablePath([outline[0],outline[3]],walls,[bump])).toBe(false)
    expect(usablePolygon(outline.slice(0,2).concat(points([1200,500],[1200,200])),walls,[bump])).toBe(true)
    expect(usablePolygon(corner.points,walls,[bump])).toBe(false)
    expect(usablePolygon(points([0,0],[-1,500],[500,500]),walls,[])).toBe(false)
  })

  it('rejects repeated corners, backtracking and crossings even with positive signed area', () => {
    for (const invalid of [
      points([0,0],[500,0],[500,0],[500,500]),
      points([0,0],[800,0],[500,0],[500,500]),
      points([0,0],[800,500],[0,500],[300,0]),
    ]) {
      expect(usablePath(invalid,walls,[])).toBe(false)
      expect(usablePolygon(invalid,walls,[])).toBe(false)
    }
  })

  it('places a rectangle away from a blocked centre and reports when it cannot fit', () => {
    const block = { ...bump, offsetMm:2500, depthMm:3000 }
    const placed = placeRectangle(walls,[block],2000,1000)!
    expect(usablePolygon(placed,walls,[block])).toBe(true)
    expect(areaM2(placed)).toBeCloseTo(2)
    expect(placeRectangle(walls,[block],6000,4500)).toBeNull()
  })

  it('scales floor areas uniformly and preserves openings and flush ends when enlarging the room', () => {
    const right = { ...bump, id:'right', offsetMm:5200 }
    const before = { ...room, protrusions:[bump,right], areas:[area], openings:[makeOpening('single-door','B',900)] }
    const after = rectangle(9000,9000)
    const result = resizeFeatures(before,after,solveRoom(after)!)
    expect(result.protrusions).toEqual([{ ...bump, offsetMm:1800 },{ ...right, offsetMm:8200 }])
    expect(result.openings?.[0].offsetMm).toBe(1800)
    const placed = result.areas![0].points
    expect(labelPoint(placed).x).toBeCloseTo(2250)
    expect(labelPoint(placed).y).toBeCloseTo(3000)
    expect(areaM2(placed)).toBeCloseTo(2.25)
  })

  it('shrinks all editing modes with the narrower room even when the previous size would fit', () => {
    const modes = ['free','lengths','locked'] as const
    const before = { ...room, areas:modes.map(mode => ({ ...area,id:mode,mode })) }
    const after = rectangle(4800,4500)
    const result = resizeFeatures(before,after,solveRoom(after)!)
    expect(result.areas?.map(a => a.mode)).toEqual(modes)
    for (const a of result.areas!) {
      expect(areaM2(a.points)).toBeCloseTo(.64)
      expect(labelPoint(a.points).x).toBeCloseTo(1200)
      expect(labelPoint(a.points).y).toBeCloseTo(1500)
    }
  })

  it('keeps the saved plan usable when a room shrinks behind a full-width obstruction', () => {
    const before = { ...room, protrusions:[{ ...bump, offsetMm:0, widthMm:2000, depthMm:600 }], areas:[area] }
    const after = rectangle(1250,500)
    const shape = solveRoom(after)!
    const resized = resizeFeatures(before,after,shape)
    expect(usableFloorArea(shape,resized.protrusions!)).toBeCloseTo(0)
    expect(usablePolygon(resized.areas![0].points,shape,[])).toBe(true)
    const project = newProject(resized,shape)
    expect(parseProject(JSON.stringify(project))).toEqual(project)
  })
})

describe('room feature files', () => {
  it('loads earlier designs and round-trips rotated rectangles, polygons and colliding protrusions', () => {
    const p = newProject({ ...room },walls)
    p.objects = [makeUnit(frame,'A',1200)]
    expect(parseProject(JSON.stringify(p))).toEqual(p)
    const shopping = bill(p.objects)
    p.room.protrusions = [bump]
    p.room.areas = [corner,{ ...area, points:points([3000,500],[3800,1100],[3500,1500],[2700,900]) }]
    p.display.showAreas = false
    const restored = parseProject(JSON.stringify(p))!
    expect(restored).toEqual(p)
    expect(bill(restored.objects)).toEqual(shopping)
  })

  it('rejects malformed or duplicate features and impossible area geometry', () => {
    const p = newProject({ ...room, protrusions:[bump], areas:[area] },walls)
    const read = (changes: object) => parseProject(JSON.stringify({ ...p, room:{ ...p.room,...changes } }))
    for (const change of [{ wallId:'Z' },{ widthMm:0 },{ depthMm:-1 },{ offsetMm:.5 },{ id:area.id }])
      expect(read({ protrusions:[{ ...bump,...change }] })).toBeNull()
    for (const change of [
      { color:'blue' },{ snap:1 },{ name:42 },{ shape:'oval' },{ id:'couch' },
      { points:points([0,0],[200,0],[300,200],[0,200]) },
      { shape:'polygon', points:points([0,0],[6001,0],[0,500]) },
    ]) expect(read({ areas:[{ ...area,...change }] })).toBeNull()
    expect(read({ areas:[area,area] })).toBeNull()
    expect(parseProject(JSON.stringify({ ...p, display:{ ...p.display,showAreas:0 } }))).toBeNull()
  })
})
