import { describe, expect, it } from 'vitest'
import { flexVertex, measurements, solveOutline, type Measurement } from '../src/areaMeasurements'
import { distance } from '../src/areaTransforms'
import { areaM2, fitArea, usablePolygon } from '../src/floorGeometry'
import { solveRoom } from '../src/geometry'
import type { FloorArea, Point } from '../src/types'

const edges = (lengths: number[], angles: number[] = []): Measurement[] => lengths.map((length,i) => ({
  length, angle: angles[i] ?? 180-360/lengths.length, fixedLength: true, fixedAngle: angles[i] !== undefined,
}))
const lengths = (points: Point[]) => points.map((p,i) => distance(p,points[(i+1)%points.length]))
const shape = (points: Point[]): FloorArea => ({
  id:'k', name:'Konyha', color:'#4080d0', snap:false, shape:'polygon', points,
})
const walls = solveRoom({
  ceilingHeightMm:2500, walls:[5000,3500,5000,3500].map((lengthMm,i) => ({id:'ABCD'[i],lengthMm})),
  cornerAnglesDeg:{'A/B':90,'B/C':null,'C/D':null,'D/A':null},
})!

describe('area dimensions', () => {
  it('closes a scalene triangle without entering angles and rejects an impossible one', () => {
    const triangle = solveOutline(edges([300,400,500]))!
    expect(areaM2(triangle)).toBeCloseTo(.06,8)
    expect(solveOutline(edges([1000,1000,3000]))).toBeNull()
    expect(solveOutline(edges([1000,1000,2000]))).toBeNull()
    expect(solveOutline(edges([300,400,500],[60]))).toBeNull()
  })

  it('finds a valid outline from side lengths alone, including narrow floor strips', () => {
    for (const sides of [[4000,45,4000,45],[1000,1000,1000,2900],[1000,10,10,10,980]]) {
      const points = solveOutline(edges(sides))
      expect(points, String(sides)).not.toBeNull()
      lengths(points!).forEach((value,i) => expect(value).toBeCloseTo(sides[i],5))
    }
  })

  it('closes an L with three free angles, or with all six sizes and angles entered', () => {
    const sides = [3000,600,2000,1400,1000,2000]
    for (const angles of [[90,90,270],[90,90,270,90,90,90]]) {
      const area = solveOutline(edges(sides,angles))!
      expect(areaM2(area)).toBeCloseTo(3.2,8)
      for (const [i,e] of measurements(shape(area)).entries()) {
        expect(e.length).toBeCloseTo(sides[i],5)
        expect(e.angle).toBeCloseTo(i === 2 ? 270 : 90,5)
      }
    }
  })

  it('can derive any three unknown corners of a concave outline', () => {
    for (let a=0; a<4; a++) for (let b=a+1; b<5; b++) for (let c=b+1; c<6; c++) {
      const input = edges([3000,600,2000,1400,1000,2000],[90,90,270,90,90,90])
      for (const i of [a,b,c]) Object.assign(input[i],{ fixedAngle:false, angle:120 })
      const result = solveOutline(input)
      expect(result, `missing corners ${a}, ${b}, ${c}`).not.toBeNull()
      measurements(shape(result!)).forEach((row,i) => {
        expect(row.length).toBeCloseTo(input[i].length,5)
        if (input[i].fixedAngle) expect(row.angle).toBeCloseTo(input[i].angle,5)
      })
    }
  })

  it('respects fixed quantities in both windings, preserving the reference and edge A orientation', () => {
    const outline = [{x:300,y:700},{x:900,y:1500},{x:500,y:1800},{x:-100,y:1000}]
    for (const points of [outline,outline.toReversed()]) {
      const rows = measurements({ ...shape(points), mode:'locked' })
      rows[0].length = 1520
      expect(solveOutline(rows,points)).toBeNull()
      rows[2].fixedLength = false
      const result = solveOutline(rows,points,3)!
      expect(result[3]).toEqual(points[3])
      expect(lengths(result)[0]).toBeCloseTo(1520,5)
      expect(lengths(result)[2]).toBeCloseTo(1520,5)
      expect((result[1].y-result[0].y)/(result[1].x-result[0].x)).toBeCloseTo(4/3)
    }
  })

  it('fits a large outline by reducing its scale uniformly, taking protrusions into account', () => {
    const large = solveOutline(edges([6000,3000,6000,3000],[90]))!
    const fit = fitArea(large,walls,[])!
    expect(lengths(fit)[0]).toBeCloseTo(5000,4)
    expect(lengths(fit)[1]).toBeCloseTo(2500,4)
    const obstacles = [{id:'p',wallId:'A',widthMm:5000,offsetMm:0,depthMm:1500}]
    const fitted = fitArea(large,walls,obstacles)!
    expect(usablePolygon(fitted,walls,obstacles)).toBe(true)
    expect(lengths(fitted)[0]).toBeCloseTo(4000,1)
  })

  it('moves a joint without changing any side length, including the closing edge', () => {
    const points = solveOutline(edges([2000,1400,2000,1400],[90]))!
    for (const index of [0,1,2,3]) {
      const pt = {x:points[index].x+146,y:points[index].y+110}
      const edited = flexVertex(points,index,pt)!
      expect(edited[index]).toEqual(pt)
      for (const [i,l] of lengths(edited).entries()) expect(l).toBeCloseTo(lengths(points)[i],5)
      expect(measurements(shape(edited))[0].angle).not.toBeCloseTo(90)
    }
    expect(flexVertex(points.slice(0,3),0,points[0])).toBeNull()
  })
})
