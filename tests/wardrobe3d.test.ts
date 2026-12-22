import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { collisionRed, Materials } from '../src/materials3d'
import { makeWardrobe } from '../src/wardrobe3d'
import { wardrobes } from '../src/wardrobes'

class Palette extends Materials {
  override solid(rgb: string, texture = '') {
    return super.solid(rgb, texture === 'wood' ? '' : texture)
  }
  override screen() { return super.solid('#000000') }
}

const palette = new Palette()

describe.each(wardrobes)('$nameHu in 3D', model => {
  const group = makeWardrobe(model, palette, false)
  const { h, leftMm, rightMm, leftDepth, rightDepth, backGapMm } = model

  it('stands on the floor with both runs against their respective walls', () => {
    const box = new THREE.Box3().setFromObject(group, true)
    expect(box.min.toArray()).toEqual([0, 0, 0])
    expect(box.max.toArray()).toEqual([rightMm, h, leftMm])
    function hit(x: number, z: number) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, h + 100, z), new THREE.Vector3(0, -1, 0))
      return ray.intersectObject(group).length > 0
    }
    expect(hit(leftDepth / 2, leftMm - 50)).toBe(true)
    expect(hit(rightMm - 50, rightDepth / 2)).toBe(true)
    expect(hit(leftDepth + 50, rightDepth + 50)).toBe(false)
    expect(hit(50, 50)).toBe(!backGapMm)
  })

  it('faces both doors towards the room and recesses the plinth', () => {
    for (const left of [true, false]) {
      const depth = left ? leftDepth : rightDepth
      const u = (left ? leftMm : rightMm) - 200
      function reach(y: number) {
        const ray = new THREE.Raycaster(
          left ? new THREE.Vector3(2000, y, u) : new THREE.Vector3(u, y, 2000),
          left ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1),
        )
        return 2000 - ray.intersectObject(group)[0].distance
      }
      expect(reach(h / 2)).toBeCloseTo(depth)
      expect(reach(25)).toBeLessThan(depth - 20)
    }
  })

  it('batches opaque finishes and highlights the whole cabinet on collision', () => {
    expect(group.children.length).toBeLessThanOrEqual(4)
    let triangles = 0
    for (const mesh of group.children as THREE.Mesh[]) {
      expect(mesh.geometry.index).not.toBeNull()
      triangles += mesh.geometry.index!.count / 3
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true)
    }
    expect(triangles).toBeLessThan(2000)
    const warning = makeWardrobe(model, palette, true)
    const surfaces = warning.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
    expect(surfaces.some(s => s.material.color.equals(new THREE.Color(collisionRed)))).toBe(true)
    expect(surfaces.every(s => s.material.color.r > s.material.color.g * 2)).toBe(true)
  })
})
