import { describe, expect, it } from 'vitest'
import { catalog } from '../src/catalog'
import { copyItem, deleteItem, newDecor, onSurface, placedDecor, supportFits } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { lampFor } from '../src/lamps'
import { LightField, lightSources } from '../src/lightField3d'
import { lampGroup, lightHeight, resizeCeiling, setPower } from '../src/lighting'
import { defaultRoom, makeOpening, makeUnit, newProject } from '../src/model'
import { readSharedProject, shareLink } from '../src/sharedProject'
import type { Decor, FloorArea, Item, Project } from '../src/types'
import { makeWalkSpace } from '../src/walkGeometry'

function rectangle(w: number, d: number) {
  return {
    ...defaultRoom,
    walls: [w, d, w, d].map((lengthMm, i) => ({ id: 'ABCD'[i], lengthMm })),
    cornerAnglesDeg: { ...defaultRoom.cornerAnglesDeg, 'D/A': 90 },
  }
}
const room = rectangle(6000, 4000)
const walls = solveRoom(room)!
const light = (lampId: string): Decor => ({ ...newDecor('lamp', walls), lampId })
const ceiling = light('centris')
const floor = light('003.091.98')
const unit = makeUnit(catalog.frames.find(f => f.w === 600 && f.d === 400 && f.h === 640 && !f.tvBench)!, 'A', 600)
const supported = onSurface({ ...light('800.963.72'), x: 40, y: 0, on: false }, unit, [unit])
const kitchen: FloorArea = {
  id: 'kitchen', name: 'Konyha', color: '#078b82', shape: 'rectangle', snap: true, kitchen: true,
  points: [{ x: 3000, y: 0 }, { x: 5500, y: 0 }, { x: 5500, y: 800 }, { x: 3000, y: 800 }],
}
function project(decor: Decor[], objects: Item[] = []): Project {
  const p = newProject(room, walls)
  return { ...p, couch: { ...p.couch, removed: true }, objects, decor }
}
const read = (p: unknown) => parseProject(JSON.stringify(p))

describe('lighting placement', () => {
  it('scales only the ceiling anchors with the room and keeps off-centre offsets proportional', () => {
    const plan = [{ ...ceiling, x: 1500, y: 3000, rotationDeg: 35, on: false }, floor, supported]
    const resized = resizeCeiling(plan, walls, solveRoom(rectangle(8000, 2000))!)!
    expect(resized[0].x).toBeCloseTo(2000)
    expect(resized[0].y).toBeCloseTo(1500)
    expect(resized[0]).toMatchObject({ rotationDeg: 35, on: false })
    expect(resized[1]).toBe(floor)
    expect(resized[2]).toBe(supported)
    expect(plan[0].x).toBe(1500)
    expect(resizeCeiling(undefined, walls, [])).toBeUndefined()
  })

  it('anchors a fixture to the ceiling and checks actual vertical overlap against a standing lamp', () => {
    const p = project([ceiling, floor])
    const [a, b] = placedDecor(p, walls)
    expect(a.bottom + a.h).toBe(room.ceilingHeightMm)
    expect(b.bottom).toBe(0)
    expect(collisions(p, walls)).toEqual(new Set())
    const atHeight = (ceilingHeightMm: number) => collisions({ ...p, room: { ...room, ceilingHeightMm } }, walls)
    expect(atHeight(b.h + a.h)).toEqual(new Set())
    expect(atHeight(b.h + a.h - 1)).toEqual(new Set([ceiling.id, floor.id]))
    expect(makeWalkSpace(project([ceiling]), walls, 1850).canStand(ceiling)).toBe(true)
    expect(makeWalkSpace(p, walls, 1850).canStand(ceiling)).toBe(false)
  })

  it('warns for intersecting fixtures, furniture and walls even when a light is off', () => {
    const second = { ...light('paranday'), on: false }
    expect(collisions(project([ceiling, second]), walls)).toEqual(new Set([ceiling.id, second.id]))
    expect(collisions(project([{ ...floor, x: 900, y: 200, on: false }], [unit]), walls))
      .toEqual(new Set([floor.id, unit.id]))
    expect(collisions(project([{ ...ceiling, rotationDeg: 90, y: 390 }]), walls)).toEqual(new Set([ceiling.id]))
    expect(collisions(project([{ ...ceiling, rotationDeg: 90, y: 391 }]), walls)).toEqual(new Set())
  })

  it('checks the offset base of a desk lamp while allowing the shade to overhang', () => {
    const desk={...light('302.313.15'),x:0,y:122,supportId:unit.id}
    expect(supportFits(desk,[unit])).toBe(true)
    expect(supportFits({...desk,y:0},[unit])).toBe(false)
    expect(supportFits({...desk,rotationDeg:90,x:-122,y:0},[unit])).toBe(true)
  })

  it('copies and deletes only the table lamp attached to each cabinet', () => {
    const p = project([ceiling, floor, supported], [unit])
    const copies = copyItem(p, unit)
    const both = project(copies.decor!, copies.objects)
    const duplicate = both.decor![3]
    expect(duplicate.id).not.toBe(supported.id)
    expect(duplicate).toEqual({ ...supported, supportId: copies.id, id: duplicate.id })
    const [, , a, b] = placedDecor(both, walls)
    expect(b.bottom).toBe(640)
    expect(b.x - a.x).toBeCloseTo(600)
    expect(lightHeight(b.item, b.bottom)).toBe(640 + lampFor(duplicate.lampId)!.emitterY)
    expect(collisions(both, walls)).toEqual(new Set())
    expect(deleteItem(both, copies.id)).toEqual({ objects: [unit], decor: p.decor })
  })
})

describe('room illumination', () => {
  it('rotates all three Centris spots with the fixture and switches them with the diffuser', () => {
    const p = project([{ ...ceiling, rotationDeg: 90 }])
    const sources = lightSources(p, walls)
    const spots = sources.filter(s => s.cone && s.cone > .9)
    expect(sources).toHaveLength(4)
    expect(spots).toHaveLength(3)
    expect(spots.every(s => s.z > ceiling.y && s.axis![1] < 0)).toBe(true)
    expect(spots[0].axis![2]).toBeLessThan(0)
    expect(spots[2].axis![2]).toBeGreaterThan(0)
    expect(sources.reduce((sum, s) => sum + s.power, 0)).toBeCloseTo(lampFor('centris')!.lumens)
    expect(lightSources(setPower(p, [ceiling.id], false), walls)).toHaveLength(0)
  })

  it('dims glazing at night, leaves lamps unchanged and excludes opaque doors', () => {
    const p = project([floor])
    const door = makeOpening('single-door', 'A', 500)
    const window = makeOpening('single-window', 'A', 2200)
    p.room = { ...room, openings: [door, window] }
    const day = lightSources(p, walls)
    p.display.night = true
    const night = lightSources(p, walls)
    expect(night[0]).toEqual(day[0])
    expect(night.length).toBeGreaterThan(1)
    for (const [i, source] of night.entries()) {
      if (i === 0) continue
      expect(source.power).toBeLessThan(day[i].power)
      expect(source.x).toBeGreaterThan(window.offsetMm)
    }
    if (door.kind === 'door') door.glass = true
    expect(lightSources(p, walls).length).toBeGreaterThan(day.length)
  })

  it('reuses unchanged light volumes and clears all emitted energy when switched off', () => {
    const p = project([floor])
    p.room = { ...room, areas: [kitchen] }
    expect(lightSources(p, walls).length).toBeGreaterThan(1)
    const field = new LightField()
    field.update(p, walls)
    const version = field.energy.version
    expect(field.energy.image.data!.some(value => value > 0)).toBe(true)
    field.update({ ...p, decor: [{ ...floor }] }, walls)
    expect(field.energy.version).toBe(version)
    field.update(setPower(p, [floor.id, kitchen.id], false), walls)
    expect(field.energy.version).toBeGreaterThan(version)
    expect(field.energy.image.data!.every(value => value === 0)).toBe(true)
    field.dispose()
  })
})

describe('light controls and design files', () => {
  it('switches selected lights and kitchen strips without modifying other groups or the original design', () => {
    const chair = newDecor('chair', walls)
    const p = project([ceiling, floor, supported, chair], [unit])
    const plain = { ...kitchen, id: 'plain', kitchen: false }
    p.room = { ...room, areas: [kitchen, plain] }
    expect([ceiling, floor, supported].map(lampGroup)).toEqual(['ceiling', 'floor', 'surface'])
    const off = setPower(p, [ceiling.id, kitchen.id, plain.id, chair.id], false)
    expect(off.decor).toEqual([{ ...ceiling, on: false }, floor, supported, chair])
    expect(off.room.areas).toEqual([{ ...kitchen, kitchenLight: false }, plain])
    expect(p.decor![0].on).toBeUndefined()
    expect(p.room.areas![0].kitchenLight).toBeUndefined()
    const on = setPower(off, [supported.id, kitchen.id], true)
    expect(on.decor).toEqual([{ ...ceiling, on: false }, floor, { ...supported, on: true }, chair])
    expect(on.room.areas![0].kitchenLight).toBe(true)
    expect(setPower(on, [floor.id], true).decor).toBe(on.decor)
  })

  it('restores night mode, switches and placement from both a project and a shared link', async () => {
    const p = project([ceiling, floor, supported], [unit])
    p.display = { ...p.display, night: true, showCeilingLights: false }
    p.room = { ...room, areas: [{ ...kitchen, kitchenLight: false }] }
    expect(read(p)).toEqual(p)
    const url = new URL(await shareLink(p, 'https://example.org/'))
    expect(await readSharedProject(url.hash)).toEqual(p)
    expect(read(newProject(room, walls))!.display.night).toBeUndefined()
  })

  it('rejects unknown fixtures, incompatible supports and malformed switches', () => {
    const p = project([], [unit])
    const bad = [
      { ...ceiling, lampId: 'missing' }, { ...floor, lampId: undefined }, { ...ceiling, on: 1 },
      { ...floor, supportId: unit.id }, { ...ceiling, supportId: unit.id }, { ...floor, wallId: 'A' },
      { ...supported, supportId: 'missing' }, { ...newDecor('table', walls), on: true },
      { ...newDecor('chair', walls), lampId: ceiling.lampId },
    ]
    for (const item of bad) expect(read({ ...p, decor: [item] })).toBeNull()
    for (const key of ['night', 'showCeilingLights']) {
      expect(read({ ...p, display: { ...p.display, [key]: 'no' } })).toBeNull()
    }
    expect(read({ ...p, room: { ...room, areas: [{ ...kitchen, kitchenLight: 0 }] } })).toBeNull()
  })
})
