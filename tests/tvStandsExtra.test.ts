import * as THREE from 'three'
import { expect, it } from 'vitest'
import { Materials } from '../src/materials3d'
import { makeTvStand } from '../src/tvStand3d'
import { tvStandLayout } from '../src/tvStandLayout'
import { standFor, type TvStand } from '../src/tvStands'

class Untextured extends Materials {
  override solid(rgb:string) { return super.solid(rgb) }
}
const palette = new Untextured()

it('leaves a rear cable path through the RÅDMANSÖ but keeps the Belviro top solid', () => {
  function fromAbove(sku:string, z:number) {
    const model = standFor(sku)!
    const group = makeTvStand(model, palette, false)
    const ray = new THREE.Raycaster(new THREE.Vector3(model.w/2, model.h+100, z), new THREE.Vector3(0,-1,0))
    return ray.intersectObject(group)[0]?.distance
  }
  expect(fromAbove('405.978.18', 12)).toBeUndefined()
  expect(fromAbove('405.978.18', 26)).toBeCloseTo(100)
  expect(fromAbove('585379', 12)).toBeCloseTo(100)
})

function frontDepth(model:TvStand) {
  const group = makeTvStand(model, palette, false)
  return (x:number, y:number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, model.h-y, model.d+100), new THREE.Vector3(0,0,-1))
    return ray.intersectObject(group)[0].distance - 100
  }
}

it('recesses both lines of the Cross grid', () => {
  const depth = frontDepth(standFor('0127001003')!)
  expect(depth(300,100)).toBeCloseTo(0)
  expect(depth(600,100)).toBeGreaterThan(10)
  expect(depth(300,237)).toBeGreaterThan(10)
})

it('mills only below the zigzag, alternating direction at every Livetastic door', () => {
  const model = standFor('1849026103')!
  const depth = frontDepth(model)
  const doors = tvStandLayout(model).filter(p => p.detail.startsWith('zigzag'))
  expect(doors).toHaveLength(4)
  for (const [i,p] of doors.entries()) {
    const left = depth(p.x+p.w/4,p.y+p.h/2)
    const right = depth(p.x+p.w*3/4,p.y+p.h/2)
    expect(i%2 ? right : left).toBeCloseTo(5)
    expect(i%2 ? left : right).toBeCloseTo(0)
  }
})
