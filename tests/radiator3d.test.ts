import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { decorSize, type PlacedDecor } from '../src/decor'
import { decorKey, makeDecor } from '../src/decor3d'
import { Materials } from '../src/materials3d'

const palette = new Materials()

function placed(w: number, h: number): PlacedDecor {
  const item = { id: 'heat', kind: 'radiator' as const, lengthMm: w, heightMm: h,
    wallId: 'A', x: w / 2, y: 120, rotationDeg: 0 }
  return { item, ...decorSize(item), x: item.x, y: 66.5, rotationDeg: 0, bottom: item.y }
}

describe.each([[400, 300], [1200, 600], [3000, 900]])('C22 radiator %i × %i mm', (w, h) => {
  const p = placed(w, h)
  const group = makeDecor(p, palette, false)
  function fromWall(x: number) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, h / 2, -p.d / 2 - 100), new THREE.Vector3(0, 0, 1))
    return ray.intersectObject(group)[0].distance - 100
  }

  it('projects 133 mm from the wall including the bracket gap', () => {
    const box = new THREE.Box3().setFromObject(group, true)
    expect(box.min.toArray()).toEqual([-w / 2, 0, -66.5])
    expect(box.max.toArray()).toEqual([w / 2, h, 66.5])
    expect(fromWall(w / 2 - 133)).toBeCloseTo(0)
    expect(fromWall(30)).toBeCloseTo(31)
    expect(fromWall(0)).toBeCloseTo(w < 1800 ? 31 : 0)
  })

  it('keeps the stamped front, open grille and brackets in three batches', () => {
    const meshes = group.children as THREE.Mesh[]
    expect(meshes.length).toBeLessThanOrEqual(3)
    const triangles = meshes.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0)
    expect(triangles).toBeLessThan(3500)
    function relief(y: number, z: number, direction: THREE.Vector3) {
      const profile = Array.from({length: 35}, (_, x) =>
        new THREE.Raycaster(new THREE.Vector3(x, y, z), direction).intersectObject(group)[0].distance)
      return Math.max(...profile) - Math.min(...profile)
    }
    expect(relief(h / 2, p.d / 2 + 100, new THREE.Vector3(0, 0, -1))).toBeCloseTo(6)
    expect(relief(h + 100, 0, new THREE.Vector3(0, -1, 0))).toBeCloseTo(8)
    const warning = makeDecor(p, palette, true)
    const surfaces = warning.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
    expect(surfaces.every(m => m.material.color.r > 2 * m.material.color.g)).toBe(true)
  })
})

it('reuses radiator geometry across placements and rebuilds on size or collision changes', () => {
  const p = placed(1200, 600)
  const key = decorKey(p, false)
  expect(decorKey({...p, x: 1900, bottom: 150}, false)).toBe(key)
  expect(decorKey(placed(1600, 600), false)).not.toBe(key)
  expect(decorKey(placed(1200, 450), false)).not.toBe(key)
  expect(decorKey(p, true)).not.toBe(key)
})
