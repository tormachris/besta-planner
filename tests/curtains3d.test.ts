import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { CurtainLayout } from '../src/curtains'
import { makeCurtains } from '../src/curtains3d'
import { Materials } from '../src/materials3d'

const palette = new Materials()
const rail: CurtainLayout = { x: 300, w: 2000, gap: 150, ceiling: 2600, panels: [] }
type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>

function curtains(w = rail.w, red = false) {
  const sheer = { x: rail.x, w: w/2, z: 169, top: 2570, bottom: 910, rgb: '#fffaf1', sheer: true, open: false }
  const shade = { ...sheer, w: w*.15, z: 209, bottom: 20, rgb: '#284168', sheer: false, open: true }
  const panels = [sheer, shade].flatMap(p => [p, {...p, x: rail.x + w - p.w}])
  return makeCurtains({...rail, w, panels}, palette, red).children as Surface[]
}

describe('double curtain track', () => {
  it('sits against the ceiling with two recessed channels between its lips', () => {
    const group = makeCurtains(rail, palette, false)
    const box = new THREE.Box3().setFromObject(group, true)
    expect(box.min.toArray()).toEqual([300, 2583, 150])
    expect(box.max.toArray()).toEqual([2300, 2600, 228])
    const underside = [5, 19, 39, 59, 72].map(z => {
      const ray = new THREE.Raycaster(new THREE.Vector3(1000, 2500, rail.gap + z), new THREE.Vector3(0, 1, 0))
      return ray.intersectObject(group)[0].point.y
    })
    expect(underside).toEqual([2583, 2593, 2583, 2593, 2583])
  })

  it('hangs translucent and opaque folds on separate tracks with independent hems and openings', () => {
    const cloth = curtains().filter(m => m.material.vertexColors)
    const sheer = cloth.find(m => m.material.transparent)!
    const shade = cloth.find(m => !m.material.transparent)!
    expect(sheer.material).toMatchObject({depthWrite: false, forceSinglePass: true})
    expect(sheer.material.opacity).toBeLessThan(1)
    expect(shade.material).toMatchObject({depthWrite: true, opacity: 1})
    for (const [mesh, z, bottom] of [[sheer, 169, 910], [shade, 209, 20]] as const) {
      const box = new THREE.Box3().setFromObject(mesh, true)
      expect(box.min.toArray()).toEqual([300, bottom, z - 15])
      expect(box.max.toArray()).toEqual([2300, 2570, z + 15])
    }
    const ray = new THREE.Raycaster(new THREE.Vector3(1100, 1300, 500), new THREE.Vector3(0, 0, -1))
    expect(ray.intersectObject(sheer)).toHaveLength(1)
    expect(ray.intersectObject(shade)).toHaveLength(0)
    ray.ray.origin.x = 480
    expect(ray.intersectObject(shade)).toHaveLength(1)
  })

  it('batches sliders and panels, caps very wide layouts and leaves no cutaway shadows', () => {
    for (const surfaces of [curtains(), curtains(100000, true)]) {
      expect(surfaces.length).toBeLessThanOrEqual(4)
      expect(surfaces.every(m => !m.castShadow)).toBe(true)
      const triangles = surfaces.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0)
      expect(triangles).toBeLessThan(19000)
    }
    expect(curtains(2000, true).every(m => m.material.color.r > 2 * m.material.color.g)).toBe(true)
  })
})
