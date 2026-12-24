import { describe, expect, it } from 'vitest'
import { catalog } from '../src/catalog'
import {
  collisions, cornerKey, couchFootprints, dragItem, footprint, snapItem, solveRoom, wallId,
} from '../src/geometry'
import { makeUnit } from '../src/model'
import type { Couch, Item, Panel, Project, Room, Unit } from '../src/types'

function room(lengths: number[], angles: (number | null)[]): Room {
  const r: Room = {
    ceilingHeightMm: 2700,
    walls: lengths.map((lengthMm, i) => ({ id: wallId(i), lengthMm })),
    cornerAnglesDeg: {},
  }
  r.walls.forEach((_, i) => { r.cornerAnglesDeg[cornerKey(r, i)] = angles[i] ?? null })
  return r
}

const rectangle = room([6000, 5000, 6000, 5000], [90])
const skew = room([6000, 5000, 6000, 5000], [120])

describe('room reconstruction', () => {
  it('labels the closing corner and extends the alphabet', () => {
    expect(cornerKey(rectangle, 3)).toBe('D/A')
    expect([0, 25, 26, 51, 52].map(wallId)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA'])
  })

  it('solves a triangle without any input angles', () => {
    const walls = solveRoom(room([3000, 4000, 5000], []))!
    expect(walls[0].angleDeg).toBeCloseTo(90)
    expect(walls[1].end.x).toBeCloseTo(3000)
    expect(walls[1].end.y).toBeCloseTo(4000)
  })

  it('uses the clockwise interior, starting wall A on the x axis', () => {
    const walls = solveRoom(skew)!
    expect(walls[0].start).toEqual({ x: 0, y: 0 })
    expect(walls[0].end).toEqual({ x: 6000, y: 0 })
    expect(walls[1].end.x).toBeCloseTo(8500)
    expect(walls[1].end.y).toBeCloseTo(2500 * Math.sqrt(3))
    expect(walls[3].angleDeg).toBeCloseTo(60)
    const points = footprint(walls[1], 100, 600, 400)
    expect(points[0].x).toBeCloseTo(6050)
    expect(points[3].x).toBeCloseTo(6050 - 200 * Math.sqrt(3))
  })

  it('recovers all three angles for every choice of unknowns on an irregular hexagon', () => {
    const lengths = [2000, 2300, 1600, 2000, 2300, 1600]
    for (let i = 0; i < 6; i++) {
      for (let j = i + 1; j < 6; j++) {
        for (let k = j + 1; k < 6; k++) {
          const angles = lengths.map((_, n) => [i, j, k].includes(n) ? null : 120)
          const walls = solveRoom(room(lengths, angles))!
          for (const { start, end, angleDeg, lengthMm } of walls) {
            expect(angleDeg).toBeCloseTo(120)
            expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeCloseTo(lengthMm)
          }
        }
      }
    }
  })

  it('rejects degenerate, incomplete, overdetermined and concave rooms', () => {
    for (const r of [
      room([3000, 3000], []),
      room([1000, 2000, 3000], []),
      room([1000, 2000, 4000], []),
      room([0, 2000, 2000], []),
      room([1000.5, 2000, 2000], []),
      room([3000, 4000, 3000, 4000], []),
      room([3000, 4000, 3000, 4000], [90, 90]),
      room([3000, 4000, 3000, 4000], [180]),
      room([4000, 3000, 7800, 3000], [90]),
      { ...rectangle, ceilingHeightMm: 0 },
    ]) expect(solveRoom(r)).toBeNull()
  })
})

const couch: Couch = {
  xMm: 3000, yMm: 2500, rotationDeg: 0,
  shape: {
    type: 'L', widthMm: 2000, depthMm: 800, chaiseWidthMm: 800, chaiseDepthMm: 1600,
    seatHeightMm: 420, armHeightMm: 600, armWidthMm: 150, backHeightMm: 900,
  },
}

const frame = catalog.frames.find(f => f.w === 600 && f.d === 400 && f.h === 640)!

function unit(id: string, offsetMm: number, patch: Partial<Unit> = {}): Unit {
  return { ...makeUnit(frame, 'A', offsetMm), id, ...patch }
}

function panel(offsetMm: number): Panel {
  return {
    id: 'panel', kind: 'topPanel', wallId: 'A', offsetMm,
    article: catalog.topPanels[0].articleNumber, snap: true,
  }
}

function hits(objects: Item[], shape = rectangle, sofa = couch) {
  const p: Project = {
    schemaVersion: 1, catalogVersion: catalog.catalogVersion, room: shape,
    display: { wallColor: '#ffffff', floorColor: '#cccccc' }, couch: sofa, objects,
  }
  return [...collisions(p, solveRoom(shape)!)].sort()
}

describe('3D collision in plan coordinates', () => {
  it('allows exact edge contact across two walls and counts the extra depth of a door', () => {
    const a = unit('a', 5400)
    const b = unit('b', 400, { wallId: 'B' })
    expect(hits([a, b])).toEqual([])
    expect(hits([a, { ...b, offsetMm: 399 }])).toEqual(['a', 'b'])
    const door = catalog.fronts.find(f => f.h === 640 && f.types.includes('door'))!
    a.columns[0].fronts = [{ type: 'door', article: door.articleNumber, heightMm: 640 }]
    expect(hits([a, b])).toEqual(['a', 'b'])
  })

  it('distinguishes the acute and obtuse ends and catches a 1 mm overhang', () => {
    expect(hits([unit('a', 230)], skew)).toEqual(['a'])
    expect(hits([unit('a', 231)], skew)).toEqual([])
    expect(hits([unit('a', 5400)], skew)).toEqual([])
    expect(hits([unit('a', 5401)], skew)).toEqual(['a'])
  })

  it('tests the ceiling, legs, panels and frame heights independently', () => {
    const a = unit('a', 1200)
    const b = unit('b', 1200, { mount: 'wall', bottomMm: 640 })
    expect(hits([a, b])).toEqual([])
    expect(hits([a, { ...b, bottomMm: 639 }])).toEqual(['a', 'b'])
    expect(hits([a, b, panel(1200)])).toEqual(['b', 'panel'])
    expect(hits([a, panel(1200)])).toEqual([])
    const legs = catalog.legs.find(leg => leg.shape !== 'support')!.articleNumber
    expect(hits([{ ...a, legs }, b])).toEqual(['a', 'b'])
    expect(hits([{ ...b, bottomMm: 2060 }])).toEqual([])
    expect(hits([{ ...b, bottomMm: 2061 }])).toEqual(['b'])
  })

  it('rotates about the overall centre and keeps the L notch and space above the seat clear', () => {
    const [main] = couchFootprints({ ...couch, rotationDeg: 90 })
    expect(main[0].x).toBeCloseTo(3800)
    expect(main[0].y).toBeCloseTo(1500)
    const sofa = { ...couch, rotationDeg: 180, yMm: 800 }
    expect(hits([unit('a', 2400)], rectangle, sofa)).toEqual([])
    expect(hits([unit('a', 3100)], rectangle, sofa)).toEqual(['a', 'couch'])
    const b = unit('b', 3100, { mount: 'wall', bottomMm: 420 })
    expect(hits([b], rectangle, sofa)).toEqual([])
    expect(hits([], rectangle, { ...sofa, yMm: 799 })).toEqual(['couch'])
  })

  it('distinguishes a rotated arm from the higher backrest, even at a glancing overlap', () => {
    const sofa = { ...couch, rotationDeg: 37, yMm: 1640 }
    const a = unit('a', 2500, { mount: 'wall', bottomMm: sofa.shape.armHeightMm - 1 })
    expect(hits([a], rectangle, sofa)).toEqual(['a', 'couch'])
    expect(hits([a], rectangle, { ...sofa, yMm: 1641 })).toEqual([])
    expect(hits([{ ...a, bottomMm: sofa.shape.armHeightMm }], rectangle, sofa)).toEqual([])
    expect(hits([{ ...a, bottomMm: sofa.shape.armHeightMm }], rectangle, { ...sofa, yMm: 1500 }))
      .toEqual(['a', 'couch'])
  })
})

describe('edge snapping', () => {
  it('eases a dragged cabinet into a joint independently on each axis at different zoom levels', () => {
    const neighbour = unit('fixed', 1200, { mount:'wall', bottomMm:1200 })
    for (const mm of [2,8,16]) {
      const start = unit('moving', 1800, { mount:'wall', bottomMm:600 })
      const move = (gap:number) => dragItem(start,[neighbour],0, -600 + gap*mm,mm,[])
      expect(move(13)).toMatchObject({offsetMm:1800,bottomMm:1200-13*mm})
      const entering = move(11) as Unit
      expect(entering.bottomMm).toBeGreaterThan(1200-11*mm)
      expect(entering.bottomMm).toBeLessThan(1200-9*mm)
      expect(move(2)).toMatchObject({offsetMm:1800,bottomMm:1200})
      expect(dragItem({...start,snap:false},[neighbour],0,-600+2*mm,mm,[]))
        .toMatchObject({offsetMm:1800,bottomMm:1200-2*mm})
      const near = {...start,offsetMm:1800+mm}
      expect(dragItem(near,[neighbour],0,-150,mm,[]).offsetMm).toBe(near.offsetMm)
    }
  })

  it('aligns either side with a neighbour and only snaps nearby suspended bottoms', () => {
    const wall = unit('w', 1200, { mount: 'wall', bottomMm: 1520 })
    const moving = unit('m', 1810, { mount: 'wall', bottomMm: 780 })
    expect(snapItem(moving, [wall], 10)).toMatchObject({ offsetMm: 1800, bottomMm: 780 })
    expect(snapItem({ ...moving, bottomMm:1510 }, [wall], 10)).toMatchObject({ offsetMm:1800, bottomMm:1520 })
    expect(snapItem({ ...moving, offsetMm: 596 }, [wall], 10)).toMatchObject({ offsetMm: 600 })
    expect(snapItem(moving, [unit('f', 1200)], 10)).toMatchObject({ offsetMm: 1800, bottomMm: 780 })
    expect(snapItem(panel(1804), [wall], 10)).toEqual(panel(1800))
  })

  it('lets a cabinet move between rows without jumping to the next height', () => {
    const lower = unit('lower', 0, { mount:'wall', bottomMm:250 })
    const upper = unit('upper', 0, { mount:'wall', bottomMm:1050 })
    const moving = unit('moving', 600, { mount:'wall', bottomMm:685 })
    for (const neighbours of [[lower, upper], [upper, lower]]) {
      expect(snapItem(moving, neighbours, 50)).toEqual(moving)
      expect(snapItem({ ...moving, bottomMm:1020 }, neighbours, 50)).toMatchObject({ bottomMm:1050 })
    }
  })

  it('respects the threshold, both toggles, wall identity and free movement near a wall end', () => {
    const a = unit('a', 1000)
    const b = unit('b', 1610)
    expect(snapItem(b, [a], 9)).toEqual(b)
    expect(snapItem(b, [{ ...a, snap: false }], 20)).toEqual(b)
    expect(snapItem({ ...b, snap: false }, [a], 20).offsetMm).toBe(1610)
    expect(snapItem(b, [{ ...a, wallId: 'B' }], 20)).toEqual(b)
    expect(snapItem(unit('c', 1), [a], 20).offsetMm).toBe(1)
  })
})
