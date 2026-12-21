import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { decorSize, type PlacedDecor } from '../src/decor'
import { decorKey, makeDecor } from '../src/decor3d'
import { Materials } from '../src/materials3d'
import { makeRug, pileAt } from '../src/rug3d'
import type { Decor, Product } from '../src/types'

// Exercise the actual mesh generation without needing a canvas in Node.
class Palette extends Materials {
  override solid(rgb: string) { return super.solid(rgb) }
  override screen(red: boolean) { return super.solid(red ? '#ff0000' : '#000000') }
}
const palette = new Palette()
const origin = { id: 'item', x: 0, y: 0, rotationDeg: 0 }
const cloth: Product = {
  store: 'IKEA', articleNumber: 'test', nameHu: '', w: 1000, d: 1800, h: 12, shape: 'oval',
  color: '', rgb: '#828282', accent: '#aabbcc', pattern: 'woven', material: '',
  priceHuf: 0, priceDate: '', source: '', available: true,
}
function placed(item: Decor, product?: Product): PlacedDecor {
  const { w, h, d } = product ?? decorSize(item)
  return { item, product, w, h, d, x: item.x, y: item.y, rotationDeg: item.rotationDeg, bottom: 0 }
}

describe('3D accessories', () => {
  const variants: Decor[] = [
    { ...origin, kind: 'tv', inches: 55 },
    { ...origin, kind: 'tv', inches: 77, wallId: 'A' },
    { ...origin, kind: 's809' }, { ...origin, kind: 's801' },
    { ...origin, kind: 's81' }, { ...origin, kind: 's810' },
    { ...origin, kind: 'table' }, { ...origin, kind: 'table', extended: true },
    { ...origin, kind: 'chair' },
  ]
  it.each(variants)('sizes $kind in millimetres and batches its opaque surfaces', item => {
    const p = placed(item)
    const group = makeDecor(p, palette, false)
    const box = new THREE.Box3().setFromObject(group, true)
    const { x, y, z } = box.getSize(new THREE.Vector3())
    expect(box.min.y).toBeCloseTo(0)
    expect(Math.abs(x - p.w)).toBeLessThan(12)
    expect(Math.abs(y - p.h)).toBeLessThan(2)
    expect(Math.abs(z - p.d)).toBeLessThan(6)
    expect(group.children.length).toBeLessThanOrEqual(4)
    for (const mesh of group.children as THREE.Mesh[]) {
      expect(mesh.geometry.index).not.toBeNull()
      expect(mesh.castShadow && mesh.receiveShadow).toBe(true)
    }
  })

  it('only adds the central TV pedestal when free standing', () => {
    const ray = new THREE.Raycaster(new THREE.Vector3(110, 7, 1000), new THREE.Vector3(0, 0, -1))
    const depth = (i: number) => 1000 - ray.intersectObject(makeDecor(placed(variants[i]), palette, false))[0].distance
    expect(depth(0)).toBeCloseTo(115)
    expect(depth(1)).toBeLessThan(25)
  })

  it.each(['xl', 'medium', 'neo', 'hb', 'pillow'] as const)('fits the %s beanbag cover within its envelope', model => {
    const p = placed({ ...origin, kind: 'beanbag' }, { ...cloth, model, h: 850 })
    const box = new THREE.Box3().setFromObject(makeDecor(p, palette, false), true)
    const size = box.getSize(new THREE.Vector3())
    expect(Math.abs(size.x - p.w)).toBeLessThan(6)
    expect(Math.abs(size.y - p.h)).toBeLessThan(6)
    expect(Math.abs(size.z - p.d)).toBeLessThan(6)
  })

  it('shares meshes across movements and rotations but distinguishes warnings and extensions', () => {
    const p = placed({ ...origin, kind: 'table' })
    const key = decorKey(p, false)
    expect(decorKey({ ...p, x: 1500, rotationDeg: 90 }, false)).toBe(key)
    expect(decorKey(p, true)).not.toBe(key)
    expect(decorKey(placed({ ...p.item, extended: true }), false)).not.toBe(key)
  })

  it('uses the second fabric around the outside of a two-tone Neo', () => {
    const p = placed({ ...origin, kind: 'beanbag' }, { ...cloth, model: 'neo', color: 'Narancs / Sötétszürke', h: 1200 })
    const group = makeDecor(p, palette, false)
    const shell = group.children.find(mesh => (mesh as THREE.Mesh).material === palette.solid(cloth.accent))
    expect(shell).toBeDefined()
    expect(new THREE.Box3().setFromObject(shell!, true).min.y).toBeLessThan(5)
  })
})

describe('3D floor coverings', () => {
  const pose = { ...origin, x: 2000, y: 1600, rotationDeg: 90 }
  const rug = placed({ ...pose, kind: 'rug', sku: 'test' }, cloth)
  it('uses the rotated outline for pile depth and label occlusion', () => {
    expect(pileAt([rug], 2800, 1600)).toBe(cloth.h)
    expect(pileAt([rug], 2000, 2400)).toBe(0)
    expect(pileAt([rug], 2800, 2000)).toBe(0)
    const rect = placed(rug.item, { ...cloth, shape: 'rect', h: 16 })
    expect(pileAt([rug, rect], 2800, 2000)).toBe(16)
  })

  it('keeps shadows and area tints aligned in room coordinates while rotating the patterned surface', () => {
    const bounds = new THREE.Box2(new THREE.Vector2(-100, 0), new THREE.Vector2(4900, 4000))
    const map = new THREE.Texture()
    map.channel = 1
    palette.rug('test', () => map)
    const ao = new THREE.Texture()
    const { mesh, tint } = makeRug(rug, 0, palette, false, bounds, ao, new THREE.MeshBasicMaterial())
    expect(mesh.material.map).toBe(map)
    expect(mesh.material.aoMap).toBe(ao)
    expect(mesh.geometry.attributes.uv1).toBeDefined()
    expect(tint!.geometry).toBe(mesh.geometry)
    expect(tint!.material.polygonOffsetUnits).toBe(mesh.material.polygonOffsetUnits)
    const { uv, position } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      expect(uv.getX(i)).toBeCloseTo((position.getX(i) + 100) / 5000)
      expect(uv.getY(i)).toBeCloseTo(1 - position.getZ(i) / 4000)
    }
    palette.keepRugs(new Set())
    expect([...palette.resources().textures]).not.toContain(map)
  })
})
