import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { collisionRed, Materials } from '../src/materials3d'
import { makeWardrobe } from '../src/wardrobe3d'
import { wardrobeDoors, wardrobes } from '../src/wardrobes'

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

  function face(left: boolean, u: number, y: number) {
    const distance = Math.max(leftMm, rightMm) + 100
    const ray = new THREE.Raycaster(
      left ? new THREE.Vector3(distance, y, u) : new THREE.Vector3(u, y, distance),
      left ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1),
    )
    const hit = ray.intersectObject(group)[0]
    const mesh = hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    return { depth: distance - hit.distance, material: mesh.material }
  }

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

  it('shows each leaf and its recessed panels or mirror above the set-back plinth', () => {
    for (const left of [true, false]) {
      const depth = left ? leftDepth : rightDepth
      const doors = wardrobeDoors(model, left)
      for (const [i, { x, w, style }] of doors.entries()) {
        const centre = x + w / 2
        expect(face(left, centre, 25).depth).toBeLessThan(depth - 20)
        const surface = face(left, centre, h - 200)
        expect(surface.material.metalness > .65).toBe(style === 'mirror')
        const panels = style === 'panel' ? 2 : style === 'oakPanel' ? 5 : 0
        expect(surface.depth).toBeCloseTo(panels ? depth - 8 : depth)
        for (let j = 0; j < panels; j++) {
          expect(face(left, centre, 64 + (h - 66) * (j + .5) / panels).depth).toBeCloseTo(depth - 8)
          if (j) expect(face(left, centre, 64 + (h - 66) * j / panels).depth).toBeCloseTo(depth)
        }
        const next = doors[i + 1]
        if (next) expect(face(left, (x + w + next.x) / 2, h - 200).depth).toBeLessThan(depth - 10)
      }
    }
  })

  it('puts pulls on the opening edges and centres each drawer handle across its full width', () => {
    for (const left of [true, false]) {
      const depth = left ? leftDepth : rightDepth
      const doors = wardrobeDoors(model, left)
      for (const [i, { x, w, style, pull, drawers = 0, doubleDrawers }] of doors.entries()) {
        const rail = style === 'oak' || style === 'mirror'
        const edge = rail ? 26 : style === 'plain' ? 46 : 40
        const y = rail ? h / 2 - 50 : h / 2 + 31
        expect(face(left, x + edge, y).depth > depth).toBe(pull === 'start')
        expect(face(left, x + w - edge, y).depth > depth).toBe(pull === 'end')
        if (!drawers || (doubleDrawers && doors[i - 1]?.doubleDrawers)) continue
        const next = doors[i + 1]
        const centre = (x + (doubleDrawers ? next.x + next.w : x + w)) / 2
        for (let j = 0; j < drawers; j++) {
          const base = 64 + 188 * j
          expect(face(left, centre, base + 90).depth).toBeCloseTo(depth)
          expect(face(left, centre, base + 170).depth).toBeGreaterThan(depth)
        }
      }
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
