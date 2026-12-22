import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Materials } from '../src/materials3d'
import { TvStandFace } from '../src/TvStandFace'
import { makeTvStand } from '../src/tvStand3d'
import { tvStandLayout } from '../src/tvStandLayout'
import { tvStands } from '../src/tvStands'

class Palette extends Materials {
  override solid(rgb:string, texture = '', gloss = .1) {
    return super.solid(rgb, (texture === 'wood' || texture === 'stone') ? '' : texture, gloss)
  }
}
const palette = new Palette()

describe.each(tvStands)('$nameHu TV stand', model => {
  const group = makeTvStand(model, palette, false)
  const { w, h, d } = model
  const parts = tvStandLayout(model)

  it('rests on the floor and supports a TV at the catalogue height', () => {
    const box = new THREE.Box3().setFromObject(group, true)
    expect(box.min.length()).toBeCloseTo(0)
    expect(box.max.distanceTo(new THREE.Vector3(w, h, d))).toBeCloseTo(0)
    const ray = new THREE.Raycaster(new THREE.Vector3(w / 2, h + 100, d / 2), new THREE.Vector3(0, -1, 0))
    expect(ray.intersectObject(group)[0].distance).toBeCloseTo(100)
  })

  it('builds a self-contained elevation with positive dimensions inside the footprint', () => {
    for (const p of parts) {
      expect(Math.min(p.w, p.h, p.d)).toBeGreaterThan(0)
      expect(Math.min(p.x, p.y, p.z, w - p.w - p.x, h - p.h - p.y, d - p.d - p.z)).toBeGreaterThan(-.001)
    }
    const svg = renderToStaticMarkup(createElement(TvStandFace, {model}))
    expect(svg).toContain('<rect')
    expect(svg).not.toMatch(/NaN|Infinity|undefined/)
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg).toContain(`id="${id}"`)
  })

  it('batches the materials and highlights all finishes on collision', () => {
    const meshes = group.children as THREE.Mesh[]
    expect(meshes.length).toBeLessThanOrEqual(7)
    expect(meshes.every(m => m.geometry.index && m.receiveShadow)).toBe(true)
    const triangles = meshes.reduce((sum, m) => sum + m.geometry.index!.count / 3, 0)
    expect(triangles).toBeLessThan(3500)
    const warning = makeTvStand(model, palette, true)
    const surfaces = warning.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]
    expect(surfaces.every(s => s.material.color.r > s.material.color.g * 2)).toBe(true)
  })
})

it.each(tvStands.filter(m => m.bays.some(b => b.type === 'open')))('keeps $nameHu open to the wall', model => {
  const group = makeTvStand(model, palette, false)
  const ray = new THREE.Raycaster(new THREE.Vector3(model.w / 2, model.h - 100, model.d + 20), new THREE.Vector3(0, 0, -1))
  expect(ray.intersectObject(group)).toHaveLength(0)
})

it.each(tvStands.filter(m => m.bays.some(b => b.type === 'media')))('$nameHu has a real recess above its drawer', model => {
  const { w, h, d, legsMm } = model
  const group = makeTvStand(model, palette, false)
  const x = w * .4
  function depthAt(y:number) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, d + 20), new THREE.Vector3(0, 0, -1))
    return ray.intersectObject(group)[0].point.z
  }
  expect(depthAt(h - 95)).toBeLessThan(10)
  expect(depthAt(legsMm + 90)).toBeGreaterThan(d - 55)
})
