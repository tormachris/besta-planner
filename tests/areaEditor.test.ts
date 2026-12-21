import { describe, expect, it } from 'vitest'
import {
  centre, constrainDrag, distance, dragCorner, projectToEdge, rotateArea, sizeRectangle, snapPoint, translateArea,
} from '../src/areaTransforms'
import { areaM2, usablePolygon } from '../src/floorGeometry'
import { solveRoom } from '../src/geometry'

const room = solveRoom({
  ceilingHeightMm: 2500,
  walls: [5000,3500,5000,3500].map((lengthMm,i) => ({ id: 'ABCD'[i], lengthMm })),
  cornerAnglesDeg: { 'A/B': 90, 'B/C': null, 'C/D': null, 'D/A': null },
})!
const rect = [{x:1000,y:500},{x:2800,y:500},{x:2800,y:1700},{x:1000,y:1700}]

describe('annotation alignment', () => {
  it('favours a corner over either adjacent edge', () => {
    expect(snapPoint({ x: 1006, y: 501 },[rect],10)).toEqual(rect[0])
    expect(snapPoint({ x: 1100, y: 504 },[rect],10)).toEqual({ x: 1100, y: 500 })
  })

  it('projects onto a sloping edge and clamps to its endpoints', () => {
    const a = { x: 0, y: 100 }, b = { x: 100, y: 0 }
    expect(distance(projectToEdge({ x: 60, y: 50 },a,b),{ x: 55, y: 45 })).toBeCloseTo(0)
    expect(projectToEdge({ x: 120, y: 0 },a,b)).toEqual(b)
  })

  it('aligns with both neighbours and leaves freehand input alone when snapping is off', () => {
    const p = { x: 1005, y: 1697 }
    expect(snapPoint(p,[],8,[rect[0],rect[2]])).toEqual(rect[3])
    expect(snapPoint(p,[rect],0,[rect[0],rect[2]])).toEqual(p)
  })

  it('moves every point by the same correction', () => {
    const moved = translateArea(rect,{ x: -993, y: -493 },[room.map(w => w.start)],12)
    expect(moved[0]).toEqual({ x: 0, y: 0 })
    expect(moved[2]).toEqual({ x: 1800, y: 1200 })
  })
})

describe('annotation edits', () => {
  it('resizes a rotated rectangle in its local axes and fixes the opposite corner', () => {
    const rotated = rotateArea(rect,Math.PI/6)
    const resized = sizeRectangle(rotated,1225,830)
    expect(distance(resized[0],resized[1])).toBeCloseTo(1225)
    expect(distance(resized[0],resized[3])).toBeCloseTo(830)
    expect(areaM2(resized)).toBeCloseTo(1.225*.83)
    for (const [i,p] of resized.entries()) {
      const q = { x: p.x+40, y: p.y-20 }
      const edited = dragCorner(resized,i,q)
      const opposite = (i+2)%4
      expect(edited[opposite]).toEqual(resized[opposite])
      expect(distance(edited[i],q)).toBeCloseTo(0)
      expect(areaM2(edited)).toBeCloseTo(distance(edited[0],edited[1])*distance(edited[0],edited[3])/1e6)
    }
  })

  it('rotates a polygon about its centre and optionally aligns its first edge to a right angle', () => {
    const points = [...rect.slice(0,3),{ x: 1700, y: 1100 },rect[3]]
    const turned = rotateArea(points,87*Math.PI/180,true)
    expect(turned[0].x).toBeCloseTo(turned[1].x)
    expect(areaM2(turned)).toBeCloseTo(areaM2(points))
    expect(distance(centre(turned),centre(points))).toBeCloseTo(0)
    const free = rotateArea(points,87*Math.PI/180)
    expect(free[0].x).not.toBeCloseTo(free[1].x)
  })

  it('keeps dragged areas inside the walls and outside protrusions', () => {
    const bump = { id: 'p', wallId: 'A', offsetMm: 900, widthMm: 900, depthMm: 300 }
    const valid = (points: typeof rect) => usablePolygon(points,room,[bump])
    const up = constrainDrag(rect,translateArea(rect,{ x: 0, y: -700 },[],0),valid)
    const left = constrainDrag(rect,translateArea(rect,{ x: -3000, y: 0 },[],0),valid)
    expect(valid(up)).toBe(true)
    expect(valid(left)).toBe(true)
    expect(Math.abs(up[0].y-300)).toBeLessThan(1)
    expect(Math.abs(left[0].x)).toBeLessThan(1)
    expect(areaM2(up)).toBeCloseTo(areaM2(rect))
    expect(areaM2(left)).toBeCloseTo(areaM2(rect))
  })
})
