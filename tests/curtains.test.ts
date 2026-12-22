import { describe, expect, it } from 'vitest'
import { bill, categories, csv, groups, total } from '../src/bom'
import { curtainFor, fabrics, tracks } from '../src/curtainCatalog'
import {
  curtainDrop, curtainLayout, fabricPacks, newCurtains, railLengths, railSpan, validCurtains,
} from '../src/curtains'
import { newDecor } from '../src/decor'
import { collisions, solveRoom } from '../src/geometry'
import { lightSources } from '../src/lightField3d'
import { parseProject } from '../src/files'
import { defaultRoom, makeOpening, newProject } from '../src/model'
import { resizeRoom } from '../src/openings'
import { readSharedProject, shareLink } from '../src/sharedProject'
import type { Curtains, Opening, Room, RoomWindow } from '../src/types'

const sheer = { sku: '303.865.38', open: false }
const dark = { sku: '6435001002', open: true }
function windowAt(offsetMm: number, bottomMm: number) {
  const frame: RoomWindow = {
    ...makeOpening('double-window', 'A', offsetMm) as RoomWindow,
    widthMm: 1850, bottomMm, heightMm: 2500 - bottomMm,
  }
  return { ...frame, curtains: { ...newCurtains(frame), overhangMm: 150, sheer, dark } }
}
const short = windowAt(480, 700)
const tall = windowAt(2330, 0)
const room: Room = { ...defaultRoom, ceilingHeightMm: 2600, openings: [short, tall] }
const project = (...openings: Opening[]) => newProject({ ...room, openings })

describe('window curtains', () => {
  it('starts with an empty rail and chooses the hem from the sill height', () => {
    const rail = newCurtains(short)
    expect(rail).toEqual({ gapMm: 150, overhangMm: 100, drop: 'sill' })
    expect(newCurtains(tall).drop).toBe('floor')
    expect(curtainLayout({ ...short, curtains: rail }, room)?.panels).toEqual([])
    expect(curtainDrop(short, room)).toBe(1860)
    expect(curtainDrop(tall, room)).toBe(2550)
    expect(curtainDrop({ ...short, curtains: { ...rail, drop: 'floor' } }, room)).toBe(2550)
    expect(curtainLayout({ ...short, curtains: undefined }, room)).toBeUndefined()
    expect(curtainLayout(makeOpening('single-door', 'A', 0), room)).toBeUndefined()
  })

  it('meets exactly at touching frames and draws the two layers independently', () => {
    const left = curtainLayout(short, room)!
    const right = curtainLayout(tall, room)!
    expect(left).toMatchObject({ x: 330, w: 2000, ceiling: 2600 })
    expect(left.x + left.w).toBe(right.x)
    expect(right.w).toBe(2000)
    expect(left.panels).toMatchObject([
      { x: 330, w: 1000, z: 169, sheer: true, open: false },
      { x: 1330, w: 1000, z: 169, sheer: true, open: false },
      { x: 330, w: 300, z: 209, sheer: false, open: true },
      { x: 2030, w: 300, z: 209, sheer: false, open: true },
    ])
    for (const p of left.panels) expect(p).toMatchObject({ top: 2570, bottom: 710 })
    for (const p of right.panels) expect(p).toMatchObject({ top: 2570, bottom: 20 })
  })

  it('clears a radiator by default and flags only an actual overlap with a hanging panel',()=>{
    const p=project(short,tall)
    const walls=solveRoom(p.room)!
    p.couch.removed=true
    const radiator={...newDecor('radiator',walls),x:1400}
    p.decor=[radiator]
    const fit=()=>collisions(p,walls)
    expect(fit().size).toBe(0)
    const close={...short,curtains:{...short.curtains,gapMm:50}}
    p.room.openings=[close,tall]
    expect(fit().size).toBe(0)
    const down={...close,curtains:{...close.curtains,drop:'floor' as const}}
    p.room.openings=[down,tall]
    expect(fit()).toEqual(new Set([radiator.id,short.id]))
    p.room.openings=[{...down,curtains:{...down.curtains,sheer:{...sheer,open:true}}},tall]
    expect(fit().size).toBe(0)
  })

  it('dims the window light as each layer closes',()=>{
    const p=project(short)
    const walls=solveRoom(p.room)!
    const power=(curtains?:Curtains)=>{
      p.room.openings=[{...short,curtains}]
      return lightSources(p,walls).reduce((sum,s)=>sum+s.power,0)
    }
    const open=power(short.curtains)
    const closed=power({...short.curtains,dark:{...dark,open:false}})
    expect(open).toBeLessThan(power())
    expect(closed).toBeLessThan(open)
    p.display.night=true
    expect(power(short.curtains)).toBeLessThan(closed)
  })

  it('shares an odd gap without overlapping and clamps overhang to the wall', () => {
    const a = { ...short, offsetMm: 20 }
    const b = { ...tall, offsetMm: 1971 }
    const spaced = { ...room, openings: [b, a, makeOpening('single-door', 'B', 1870)] }
    expect(railSpan(a, spaced)).toEqual({ x: 0, w: 1920 })
    expect(railSpan(b, spaced)).toEqual({ x: 1921, w: 2050 })
  })

  it('moves rails with a connected pair and recalculates hems and overhang on resize', () => {
    const resized = resizeRoom(room, { ...room, ceilingHeightMm: 2650,
      walls: room.walls.map(w => w.id === 'A' ? { ...w, lengthMm: 4200 } : w) })
    const [a, b] = resized.openings!.map(o => curtainLayout(o, resized)!)
    expect(a).toMatchObject({ x: 270, w: 2000 })
    expect(b).toMatchObject({ x: 2270, w: 1930 })
    expect(a.panels[0]).toMatchObject({ top: 2620, bottom: 710 })
    expect(b.panels[0]).toMatchObject({ top: 2620, bottom: 20 })
    expect(short.offsetMm).toBe(480)
  })
})

describe('curtain selection and purchases', () => {
  it.each(['IKEA', 'XXXLutz', 'Mömax'])('offers both layers for each drop at %s', store => {
    for (const layer of ['sheer', 'dark']) {
      const options = fabrics.filter(f => f.store === store && f.layer === layer)
      expect(new Set(options.map(f => f.rgb)).size).toBeGreaterThan(1)
      for (const frame of [short, tall]) {
        expect(options.some(f => f.h >= curtainDrop(frame, room))).toBe(true)
      }
      for (const option of options) {
        expect(curtainFor(option.articleNumber)).toBe(option)
        expect([1, 2]).toContain(option.panelsPerPack)
        expect(option.priceHuf).toBeGreaterThan(0)
        expect(option.source).toMatch(/^https:\/\//)
      }
    }
  })

  it('hems long fabric but never stretches a shorter panel to reach the floor', () => {
    const curtain = { ...tall.curtains, sheer: { sku: '7696037301', open: false } }
    const { panels } = curtainLayout({ ...tall, curtains: curtain }, room)!
    expect(panels.map(p => p.bottom)).toEqual([120, 120, 20, 20])
  })

  it('buys whole tracks, combining repeated lengths and trimming the final section', () => {
    expect(tracks.map(t => [t.w, t.h, t.d])).toEqual([[1200, 17, 78], [1800, 17, 78], [2500, 17, 78]])
    expect(railLengths(1800)).toEqual([{ part: tracks[1], count: 1 }])
    expect(railLengths(3500)).toEqual([{ part: tracks[1], count: 2 }])
    expect(railLengths(5000)).toEqual([{ part: tracks[2], count: 2 }])
    expect(railLengths(5001)).toEqual([{ part: tracks[1], count: 3 }])
    expect(railLengths(6150)).toEqual([{ part: tracks[2], count: 2 }, { part: tracks[0], count: 1 }])
  })

  it('prices pairs and singles per window, then groups identical purchases in the CSV', () => {
    const pair = curtainFor(sheer.sku)!, single = curtainFor(dark.sku)!
    expect(fabricPacks(1900, pair)).toBe(1)
    expect(fabricPacks(1900, single)).toBe(4)
    const lines = bill([], [], [], room)
    expect(groups(lines).map(g => g.store)).toEqual(['IKEA', 'XXXLutz', 'Mömax'])
    const expected = [[pair, 4], [single, 8], [tracks[2], 2]] as const
    const output = csv(lines)
    expect(lines).toHaveLength(expected.length)
    for (const [part, count] of expected) {
      expect(lines).toContainEqual({ part, count, total: count * part.priceHuf })
      expect(categories[part.category]).toBeTruthy()
      expect(output).toContain(`"${categories[part.category]}";"${part.articleNumber}"`)
      expect(output).toContain(`"${count}";"${part.priceHuf}";"${count * part.priceHuf}"`)
      expect(output).toContain(`"${part.store}";"${part.source}"`)
    }
    expect(total(lines)).toBe(4 * pair.priceHuf + 8 * single.priceHuf + 2 * tracks[2].priceHuf)
  })
})

describe('curtain project files and share links', () => {
  it('preserves independent layers, bare tracks and older windows without tracks', async () => {
    const bare = { ...tall, curtains: undefined }
    const rail = { ...tall, curtains: newCurtains(tall) }
    const singleLayer = { ...short, curtains: { ...newCurtains(short), dark } }
    for (const p of [project(bare), project(singleLayer, rail), project(short, tall)]) {
      expect(parseProject(JSON.stringify(p))).toEqual(p)
      const url = new URL(await shareLink(p, 'https://example.org/'))
      expect(await readSharedProject(url.hash)).toEqual(p)
    }
    expect(bill([], [], [], project(bare).room)).toEqual([])
    expect(bill([], [], [], project(rail).room)).toMatchObject([{ part: tracks[2], count: 1 }])
  })

  it('rejects curtains on doors in project files and shared links', async () => {
    const door = { ...makeOpening('single-door', 'A', 0), curtains: short.curtains }
    const p = project(door)
    expect(parseProject(JSON.stringify(p))).toBeNull()
    const url = new URL(await shareLink(p, 'https://example.org/'))
    expect(await readSharedProject(url.hash)).toBeNull()
  })

  it('rejects invalid measurements, layer states and unknown or swapped products', () => {
    expect(validCurtains({ ...short.curtains, gapMm: 0, overhangMm: 2000 })).toBe(true)
    expect(validCurtains({ ...short.curtains, gapMm: 1000, overhangMm: 0 })).toBe(true)
    for (const patch of [
      { gapMm: -1 }, { gapMm: 1001 }, { gapMm: 0.1 }, { overhangMm: -1 }, { overhangMm: 2001 },
      { overhangMm: '10' }, { drop: 'wall' }, { sheer: dark }, { dark: sheer }, { dark: null },
      { sheer: { ...sheer, sku: 'unknown' } }, { dark: { ...dark, open: 1 } }, { dark: { sku: dark.sku } },
    ]) {
      const curtains = { ...short.curtains, ...patch } as Curtains
      expect(validCurtains(curtains)).toBeFalsy()
      expect(parseProject(JSON.stringify(project({ ...short, curtains })))).toBeNull()
    }
  })
})
