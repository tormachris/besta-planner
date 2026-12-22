import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { lampFor, lamps } from '../src/lamps'
import { makeLamp } from '../src/lamps3d'
import { Materials } from '../src/materials3d'

class Palette extends Materials {
  override solid(rgb: string) { return super.solid(rgb) }
}
const palette = new Palette()
const emits = (group: THREE.Group) => group.children.some(child => {
  const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial
  return mat.emissiveIntensity > 0 && mat.emissive.getHex() !== 0
})

describe('lamp catalogue', () => {
  it('links every priced lamp to its Hungarian article and identifies each ceiling fixture', () => {
    expect(lampFor('unknown')).toBeUndefined()
    expect(lampFor('centris')).toMatchObject({ mount: 'ceiling', w: 782, d: 85, h: 128, priceHuf: 0 })
    expect(lampFor('paranday')).toMatchObject({ mount: 'ceiling', w: 525, d: 310, h: 60, priceHuf: 0 })
    for (const lamp of lamps) {
      expect(lampFor(lamp.articleNumber)).toBe(lamp)
      expect(lamp.emitterY).toBeGreaterThan(0)
      expect(lamp.emitterY).toBeLessThan(lamp.h)
      if (lamp.mount === 'ceiling') continue
      expect(lamp.store).toBe('IKEA')
      expect(lamp.source).toMatch(/^https:\/\/www\.ikea\.com\/hu\/hu\/p\//)
      expect(lamp.source.endsWith('-' + lamp.articleNumber.replaceAll('.', '') + '/')).toBe(true)
      expect(lamp.priceHuf).toBeGreaterThan(0)
      expect(Math.abs(lamp.baseZ) + lamp.baseMm / 2).toBeLessThanOrEqual(lamp.d / 2)
    }
  })

  it.each(lamps)('fits $nameHu into its placement bounds and switches independently', lamp => {
    const on = makeLamp(lamp, palette, false, true)
    const off = makeLamp(lamp, palette, false, false)
    for (const group of [on,off]) {
      expect(group.children.some(mesh=>mesh.castShadow)).toBe(lamp.mount!=='ceiling')
    }
    const box = new THREE.Box3().setFromObject(on, true)
    const size = box.getSize(new THREE.Vector3())
    expect(box.min.y).toBeCloseTo(0, 0)
    expect(box.max.y).toBeCloseTo(lamp.h, 0)
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(lamp.w / 2 + 1)
    expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(lamp.d / 2 + 1)
    expect(size.x).toBeGreaterThan(lamp.w * .75)
    expect(size.z).toBeGreaterThan(lamp.d * .75)
    expect(on.children.length).toBeLessThanOrEqual(4)
    for (const mesh of on.children as THREE.Mesh[]) expect(mesh.geometry.index).not.toBeNull()
    expect(emits(on)).toBe(true)
    expect(emits(off)).toBe(false)
  })
})
