import * as THREE from 'three'
import { expect, it } from 'vitest'
import { decorSize, type PlacedDecor } from '../src/decor'
import { decorKey, makeDecor } from '../src/decor3d'
import { Materials } from '../src/materials3d'

const item = { id: 'indoor', kind: 'ac' as const, wallId: 'A', x: 1500, y: 2100, rotationDeg: 0 }
const size = decorSize(item)
const placed: PlacedDecor = { item, ...size, x: item.x, y: size.d / 2, rotationDeg: 0, bottom: item.y }
const palette = new Materials()
const unit = makeDecor(placed, palette, false)

it('fits the MSZ-AY35VGKP casing flush against the wall at its mounting height', () => {
  const box = new THREE.Box3().setFromObject(unit, true)
  expect(box.min.toArray()).toEqual([-399, 0, -122.5])
  expect(box.max.toArray()).toEqual([399, 299, 122.5])
})

it('models the bowed front, closed vane gaps and recessed upper intake', () => {
  const front = (x: number, y: number) => new THREE.Raycaster(
    new THREE.Vector3(x, y, 200), new THREE.Vector3(0, 0, -1)).intersectObject(unit)[0].distance
  const top = (x: number) => new THREE.Raycaster(
    new THREE.Vector3(x, 400, 40), new THREE.Vector3(0, -1, 0)).intersectObject(unit)[0].distance
  expect(front(0, 180)).toBeLessThan(front(0, 70))
  for (const gap of [49, 678]) {
    expect(front(gap - 399, 30)).toBeGreaterThan(front(gap - 405, 30) + 4)
    expect(front(gap - 399, 30)).toBeGreaterThan(front(gap - 393, 30) + 4)
  }
  const intake = Array.from({length: 25}, (_, x) => top(x))
  expect(Math.max(...intake) - Math.min(...intake)).toBeGreaterThan(5)
})

it('batches the shell and vents and only rebuilds for collision highlighting', () => {
  const meshes = unit.children as THREE.Mesh[]
  expect(meshes.length).toBeLessThanOrEqual(3)
  expect(meshes.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0)).toBeLessThan(1200)
  expect(decorKey({...placed, bottom: 2200}, false)).toEqual(decorKey(placed, false))
  expect(decorKey(placed, true)).not.toEqual(decorKey(placed, false))
  const red = makeDecor(placed, palette, true).children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
  expect(red.every(mesh => mesh.material.color.r > 2 * mesh.material.color.g)).toBe(true)
})
