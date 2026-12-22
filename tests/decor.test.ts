import { describe, expect, it } from 'vitest'
import { bill, colorOf, csv, groups, storeOf, total } from '../src/bom'
import { catalog } from '../src/catalog'
import {
  changeDecor, copyItem, decorSize, deleteItem, dragDecor, fourChairs, newDecor, onSurface, placedDecor,
  remount, removeDecor, supportFits, supports, touchSize, tvSize,
} from '../src/decor'
import { parseProject } from '../src/files'
import { usableFloorArea } from '../src/floorGeometry'
import { collisions, solveRoom } from '../src/geometry'
import { defaultRoom, makeOpening, makePanel, makeUnit, newProject, sampleProject } from '../src/model'
import { productFor, products, sku, stores } from '../src/products'
import { readSharedProject, shareLink } from '../src/sharedProject'
import type { Decor, Item, Product, Project } from '../src/types'
import { makeWalkSpace, radius, relocateWalk } from '../src/walkGeometry'

const room = {
  ...defaultRoom,
  walls: [8000, 6000, 8000, 6000].map((lengthMm, i) => ({ id: 'ABCD'[i], lengthMm })),
  cornerAnglesDeg: { ...defaultRoom.cornerAnglesDeg, 'D/A': 90 },
}
const walls = solveRoom(room)!
const centre = { x: 4000, y: 3000 }
const frame = (width = 600) => catalog.frames.find(f =>
  f.w === width && f.d === 400 && f.h === 640 && !f.tvBench)!
const top = catalog.topPanels.find(p => p.w === 1200)!
const stocked = products.filter(p => !p.plant && p.available)
const rug = stocked.find(p => !p.model && p.shape === 'rect' && p.w < 3000 && p.d < 4000)!
const bag = stocked.find(p => p.model === 'xl' && p.shape === 'round')!
const textile = (p: Product) => newDecor(p.model ? 'beanbag' : 'rug', walls, p)
const tv = newDecor('tv', walls)
const table = { ...newDecor('table', walls), linked: true }

function project(decor: Decor[] = [], objects: Item[] = []): Project {
  const p = newProject(room, walls)
  return { ...p, couch: { ...p.couch, removed: true }, objects, decor }
}
const hits = (p: Project) => collisions(p, walls)
const first = (p: Project) => placedDecor(p, walls)[0]
const roundTrip = (p: unknown) => parseProject(JSON.stringify(p))

describe('TV and loudspeaker positioning', () => {
  it('uses the screen diagonal in inches, including custom sizes, and removes only the stand on the wall', () => {
    expect(tv).toMatchObject({ ...centre, inches: 55 })
    expect(tvSize(55, false)).toMatchObject({ w: 1222, h: 757, d: 230, standH: 54 })
    expect(tvSize(55, true)).toMatchObject({ w: 1222, h: 703, d: 45.1, standH: 0 })
    expect(tvSize(77, false)).toMatchObject({ w: 1711, h: 1035, d: 267 })
    expect(tvSize(27.5, true)).toMatchObject({ w: 611, h: 352 })
  })

  it('mounts on a perpendicular wall and projects a plan drag along the wall without changing height', () => {
    const mounted = remount(first(project([tv])), walls[1])
    expect(mounted).toMatchObject({ wallId: 'B', x: 3000, rotationDeg: 0 })
    const p = project([mounted])
    const panel = first(p)
    expect(panel.x).toBeCloseTo(8000 - panel.d / 2)
    expect(panel.y).toBeCloseTo(3000)
    expect(panel.rotationDeg).toBeCloseTo(90)
    expect(panel.bottom).toBe(mounted.y)
    expect(dragDecor(mounted, p, walls, 100, -125, 10)).toMatchObject({ x: 2875, y: mounted.y })
    expect(hits(p)).toEqual(new Set())
    expect(roundTrip(p)).toEqual(p)
    const floor = remount(panel)
    expect(floor.wallId).toBeUndefined()
    expect(floor.x).toBeCloseTo(8000 - tvSize(55, false).standD / 2)
    expect(hits(project([floor]))).toEqual(new Set())
  })

  it('keeps placement relative to a moving support and releases into world coordinates', () => {
    const unit = makeUnit(frame(), 'B', 1000)
    const speaker = { ...newDecor('s801', walls), supportId: unit.id, x: 50, y: 20, rotationDeg: 15 }
    const p = project([speaker], [unit])
    const placed = first(p)
    expect(placed.x).toBeCloseTo(7780)
    expect(placed.y).toBeCloseTo(1350)
    expect(placed.rotationDeg).toBeCloseTo(105)
    expect(placed.bottom).toBe(640)
    expect(dragDecor(speaker, p, walls, 17, -45, 10)).toMatchObject({ x: 0, y: 0 })
    expect(dragDecor({ ...speaker, snap: false }, p, walls, 17, -45, 10)).toMatchObject({ x: 5, y: 3 })
    const moved = { ...unit, offsetMm: 1800, mount: 'wall' as const, bottomMm: 800 }
    const view = first(project([{ ...tv, supportId: unit.id, x: 0, y: 0 }], [moved]))
    expect(view.bottom).toBe(1440)
    const floor = remount(view)
    expect(floor.supportId).toBeUndefined()
    expect(floor).toMatchObject({ x: 7800, y: 2100 })
    expect(floor.rotationDeg).toBeCloseTo(90)
    expect(first(project([floor])).bottom).toBe(0)
  })

  it('checks the rotated TV foot for overhang and the wider glass for collisions', () => {
    const unit = makeUnit(frame(), 'A', 1800)
    const supported = { ...tv, supportId: unit.id, x: 65, y: 85 }
    expect(touchSize(supported)).toEqual({ w: 470, d: 230 })
    expect(hits(project([supported], [unit]))).toEqual(new Set())
    for (const patch of [{ x: 66 }, { y: -86 }, { x: 0, y: 0, rotationDeg: 90 }]) {
      const bad = { ...supported, ...patch }
      expect(supportFits(bad, [unit])).toBe(false)
      expect(hits(project([bad], [unit]))).toEqual(new Set([tv.id]))
    }
    const next = { ...makeUnit(frame(), 'A', 2400), mount: 'wall' as const, bottomMm: 900 }
    expect(hits(project([supported], [unit, next]))).toEqual(new Set([tv.id, next.id]))
  })

  it('mounts on a covering panel regardless of the order of addition', () => {
    const base=makeUnit(frame(1200),'A',1000)
    const panel=makePanel(top,'A',1000)
    const objects=[base,panel]
    const mounted=onSurface({...tv,x:0,y:0},base,objects)
    expect(mounted.supportId).toBe(panel.id)
    expect(hits(project([mounted],objects)).size).toBe(0)
    expect(remount(first(project([tv])),walls[0],base,objects).supportId).toBe(panel.id)
  })

  it('keeps half-millimetre speaker edges inside the support on either side', () => {
    const unit = makeUnit(frame(), 'A', 1000)
    const centreSpeaker = { ...newDecor('s81', walls), supportId: unit.id, x: 0, y: 0 }
    const p = project([centreSpeaker], [unit])
    for (const sign of [1, -1]) {
      const snapped = dragDecor(centreSpeaker, p, walls, sign * 79, 0, 10)
      expect(snapped.x).toBeCloseTo(sign * 82.5)
      expect(supportFits(snapped, [unit])).toBe(true)
    }
    const mounted = remount(first(project([newDecor('s81', walls)])), walls[0], unit, [unit])
    expect(supportFits(mounted, [unit])).toBe(true)
  })

  it('snaps a rotated bookshelf speaker to the corner by its projected width and depth', () => {
    const unit = makeUnit(frame(), 'A', 1000)
    const speaker = { ...newDecor('s801', walls), supportId: unit.id, x: 0, y: 0, rotationDeg: 45 }
    const atCorner = dragDecor(speaker, project([speaker], [unit]), walls, 190, 90, 8)
    const half = (156 + 163) / (2 * Math.SQRT2)
    expect(atCorner.x).toBeCloseTo(300 - half)
    expect(atCorner.y).toBeCloseTo(200 - half)
    expect(hits(project([atCorner], [unit]))).toEqual(new Set())
    expect(supportFits({ ...atCorner, y: atCorner.y + 1 }, [unit])).toBe(false)
  })
})

describe('assembly lifecycle', () => {
  it('copies a cabinet with its own panel and equipment, then removes only that assembly', () => {
    const unit = makeUnit(frame(1200), 'A', 800)
    const panel = makePanel(top, 'A', 800)
    const speaker = { ...newDecor('s81', walls), supportId: panel.id, x: 10, y: 0 }
    const p = project([speaker, tv], [unit, panel])
    expect(first(p).bottom).toBe(640 + top.h)
    const copied = copyItem(p, unit)
    const [,, next, surface] = copied.objects
    expect(next.id).toBe(copied.id)
    expect(next.offsetMm).toBe(2000)
    expect(surface.offsetMm).toBe(2000)
    expect(supports(surface, copied.objects)).toEqual([next])
    expect(copied.decor).toHaveLength(3)
    const duplicate = copied.decor![2]
    expect(duplicate).toEqual({ ...speaker, supportId: surface.id, id: duplicate.id })
    expect(duplicate.id).not.toBe(speaker.id)
    const both = project(copied.decor, copied.objects)
    expect(roundTrip(both)).toEqual(both)
    expect(hits(both)).toEqual(new Set())
    expect(deleteItem(both, copied.id)).toEqual({ objects: p.objects, decor: p.decor })
    expect(deleteItem(p, panel.id)).toEqual({ objects: [unit], decor: [tv] })
  })

  it('retains a shared panel and its equipment until the last supporting unit is removed', () => {
    const left = makeUnit(frame(), 'A', 0), right = makeUnit(frame(), 'A', 600)
    const panel = makePanel(top, 'A', 0)
    const onPanel = { ...tv, x: 0, y: 0, supportId: panel.id }
    const onLeft = { ...newDecor('s801', walls), x: 0, y: 0, supportId: left.id }
    const p = project([onPanel, onLeft], [left, right, panel])
    expect(copyItem(p, left).objects).toHaveLength(4)
    const partial = deleteItem(p, left.id)
    expect(partial).toEqual({ objects: [right, panel], decor: [onPanel] })
    expect(deleteItem({ ...p, ...partial }, right.id)).toEqual({ objects: [], decor: [] })
  })

  it('keeps tucked chairs clear through translation, rotation, extension and collapse', () => {
    const original = [table, ...fourChairs(table)]
    expect(decorSize(table)).toEqual({ w: 900, d: 900, h: 760 })
    expect(hits(project(original))).toEqual(new Set())
    const moved = { ...table, extended: true, x: 3850, y: 2700, rotationDeg: 127 }
    const changed = changeDecor(original, moved)
    expect(decorSize(moved).w).toBe(1300)
    const expected = fourChairs(moved)
    for (const [i, chair] of changed.slice(1).entries()) {
      expect(chair.id).toBe(original[i + 1].id)
      expect(chair.x).toBeCloseTo(expected[i].x)
      expect(chair.y).toBeCloseTo(expected[i].y)
      expect(chair.rotationDeg).toBe(expected[i].rotationDeg)
    }
    expect(hits(project(changed))).toEqual(new Set())
    const reset = changeDecor(changed, table)
    expect(reset[2].x).toBeCloseTo(table.x + 630)
    expect(hits(project(reset))).toEqual(new Set())
    const jammed = changeDecor(reset.slice(0, 2), { ...reset[1], x: table.x, y: table.y })
    expect(hits(project(jammed))).toEqual(new Set([table.id, reset[1].id]))
  })

  it('leaves independent seats in place and clears references after removing a table', () => {
    const standalone = newDecor('chair', walls)
    const all = [table, ...fourChairs(table), standalone]
    const unlinked = changeDecor(all, { ...table, linked: false })
    const shifted = changeDecor(unlinked, { ...unlinked[0], y: 1500 })
    expect(shifted.slice(1)).toEqual(all.slice(1))
    const detached = changeDecor(all, { ...all[1], tableId: undefined })
    expect(changeDecor(detached, { ...table, y: 1500 })[1]).toEqual(detached[1])
    const remaining = removeDecor(all, table.id)
    expect(remaining).toHaveLength(5)
    expect(remaining.every(o => o.kind === 'chair' && !o.tableId)).toBe(true)
    expect(roundTrip(project(remaining))).toEqual(project(remaining))
  })
})

describe('decor collisions', () => {
  it('distinguishes a thin TV panel from its wider pedestal on the floor', () => {
    const tower = { ...newDecor('s809', walls), x: tv.x + 450 }
    expect(hits(project([tv, tower]))).toEqual(new Set([tv.id, tower.id]))
    const offset = { ...tower, y: tv.y + 160 }
    expect(hits(project([tv, offset]))).toEqual(new Set())
    const onStand = { ...offset, x: tv.x }
    expect(hits(project([tv, onStand]))).toEqual(new Set([tv.id, tower.id]))
  })

  it('flags both a wall screen and an opening on overlap but allows flush edges', () => {
    const window = makeOpening('single-window', 'A', 2400)
    const p = project()
    p.room = { ...room, openings: [window] }
    const mounted = { ...tv, wallId: 'A', x: 2600, y: window.bottomMm - tvSize(55, true).h }
    const check = (d: Decor) => hits({ ...p, decor: [d] })
    expect(check(mounted)).toEqual(new Set())
    expect(check({ ...mounted, y: mounted.y + 1 })).toEqual(new Set([tv.id, window.id]))
    expect(check({ ...mounted, y: window.bottomMm, x: 2400 - 611 })).toEqual(new Set())
    expect(check({ ...mounted, x: 610 })).toEqual(new Set([tv.id]))
    expect(check({ ...mounted, x: 1200, y: 2000 })).toEqual(new Set([tv.id]))
  })

  it('keeps the edges of a rounded beanbag clear where a rectangular footprint would overlap', () => {
    const seat = textile(bag)
    const other = { ...textile(bag), x: seat.x + .8 * bag.w, y: seat.y + .8 * bag.d }
    expect(hits(project([seat, other]))).toEqual(new Set())
    const tower = { ...newDecor('s809', walls), x: seat.x + bag.w / 2 + 95.5 }
    expect(hits(project([seat, tower]))).toEqual(new Set())
    expect(hits(project([seat, { ...tower, x: tower.x - 1 }]))).toEqual(new Set([seat.id, tower.id]))
    expect(hits(project([{ ...seat, x: bag.w / 2 - 1 }]))).toEqual(new Set([seat.id]))
  })

  it('allows rugs underneath one another, furniture and door swings, while checking walls and protrusions', () => {
    const carpet = { ...textile(rug), y: rug.d / 2 }
    const tower = { ...newDecor('s809', walls), y: 600 }
    const p = project([carpet, { ...carpet, id: 'other' }, tower])
    const door = makeOpening('single-door', 'A', 3600)
    p.room = { ...room, openings: [door] }
    expect(hits(p)).toEqual(new Set())
    const bump = { wallId: 'A', id: 'post', widthMm: 200, depthMm: 100, offsetMm: 3900 }
    expect(hits({ ...p, room: { ...room, protrusions: [bump] } })).toEqual(new Set([carpet.id, 'other', bump.id]))
    expect(hits(project([{ ...carpet, rotationDeg: 90, y: rug.w / 2 - 1 }]))).toEqual(new Set([carpet.id]))
  })
})

describe('walk space', () => {
  const walk = (decor: Decor[], eye = 1850) => makeWalkSpace(project(decor), walls, eye)
  const start = { x: 1800, y: centre.y }, end = { x: 6200, y: centre.y }
  it('keeps rugs walkable and routes around rotated dining furniture', () => {
    const carpet = textile(rug)
    const clear = walk([carpet])
    expect(clear.rugs[0].item).toBe(carpet)
    expect(clear.route(start, end)).toEqual([start, end])
    const angled = { ...table, extended: true, rotationDeg: 42 }
    const space = walk([carpet, angled, ...fourChairs(angled)])
    expect(space.canStand(centre)).toBe(false)
    expect(space.route(start, centre)).toBeNull()
    const path = space.route(start, end)!
    expect(path.length).toBeGreaterThan(2)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      for (let k = 0; k <= 16; k++) {
        expect(space.canStand({ x: a.x + (b.x - a.x) * k / 16, y: a.y + (b.y - a.y) * k / 16 })).toBe(true)
      }
    }
  })

  it('respects headroom under a wall screen and the radius around a speaker', () => {
    const mounted = { ...tv, wallId: 'A', y: 1950 }
    const foot = { x: tv.x, y: radius }
    expect(walk([mounted]).canStand(foot)).toBe(true)
    expect(walk([mounted], 1851).canStand(foot)).toBe(false)
    const sub = newDecor('s810', walls)
    const edge = { x: sub.x + 202 + radius, y: sub.y }
    expect(walk([sub]).canStand(edge)).toBe(true)
    expect(walk([sub]).canStand({ ...edge, x: edge.x - 1 })).toBe(false)
  })

  it('moves a saved visitor onto clear floor when a beanbag covers the old position', () => {
    const p = project([textile(bag)])
    p.walk = { ...centre, eyeMm: 1850, yawDeg: 33, pitchDeg: -21, fovDeg: 65 }
    const pose = relocateWalk(p, walls)!
    expect(pose).toMatchObject({ eyeMm: 1850, yawDeg: 33, pitchDeg: -21, fovDeg: 65 })
    expect(Math.hypot(pose.x - centre.x, pose.y - centre.y)).toBeGreaterThanOrEqual(bag.w / 2 + radius - .001)
    expect(makeWalkSpace(p, walls, pose.eyeMm).canStand(pose)).toBe(true)
  })
})

describe('design files', () => {
  it('reopens older projects and preserves the global label setting through sharing', async () => {
    const original = newProject(room, walls)
    expect(roundTrip(original)).toEqual(original)
    const p = project([tv, table, ...fourChairs(table), textile(rug), textile(bag)])
    p.display.showAreaLabels = false
    const url = new URL(await shareLink(p, 'https://example.org/'))
    expect(await readSharedProject(url.hash)).toEqual(p)
    expect(roundTrip({ ...p, display: { ...p.display, showAreaLabels: 0 } })).toBeNull()
  })

  it('rejects invalid equipment dimensions, product references and mounting combinations', () => {
    const unit = makeUnit(frame(), 'A', 100)
    const p = project([], [unit])
    const invalid = [
      { kind: 'unknown' }, { kind: 'toString' }, { id: 'couch' }, { id: unit.id },
      { inches: 0 }, { inches: 1001 }, { inches: '55' }, { x: null }, { rotationDeg: Infinity },
      { wallId: 'Z' }, { wallId: 'A', supportId: unit.id }, { wallId: 'A', rotationDeg: 10 },
      { wallId: 'A', y: -1 }, { supportId: 'missing' }, { snap: 1 }, { sku: sku(rug) },
      { kind: 's801' }, { kind: 's81', wallId: 'A' }, { kind: 's810', supportId: unit.id },
      { kind: 's809', supportId: unit.id }, { kind: 'chair', tableId: unit.id },
      { kind: 'table', linked: 'yes' }, { kind: 'table', extended: 1 },
      { kind: 'rug', sku: 'missing' }, { kind: 'rug', sku: sku(bag) }, { kind: 'beanbag', sku: sku(rug) },
    ]
    for (const patch of invalid) {
      expect(roundTrip({ ...p, decor: [{ ...tv, ...patch }] }), JSON.stringify(patch)).toBeNull()
    }
    for (const decor of [null, {}, [tv, tv], [table, { ...tv, tableId: table.id }]]) {
      expect(roundTrip({ ...p, decor })).toBeNull()
    }
  })

  it('keeps valid but colliding designs editable', () => {
    const p = project([tv, { ...tv, id: 'second' }])
    expect(hits(p)).toEqual(new Set([tv.id, 'second']))
    expect(roundTrip(p)).toEqual(p)
  })
})

describe('shopping list and sample room', () => {
  it('omits decorative equipment and dining furniture from purchases', () => {
    const p = sampleProject()
    const extras = p.decor!.filter(d => !d.sku && d.kind !== 'lamp')
    expect(bill(p.objects, extras)).toEqual(bill(p.objects))
    expect(bill([], extras)).toEqual([])
  })

  it('keeps a discontinued rug in an existing design but omits its price from totals', () => {
    const saved = JSON.stringify(project([textile(rug), textile(bag)]))
    const original = rug.available
    try {
      rug.available = false
      const restored = parseProject(saved)!
      const lines = bill(restored.objects, restored.decor)
      expect(lines.find(line => line.part.category === 'rugs')).toMatchObject({ count: 1, total: 0 })
      expect(total(lines)).toBe(bag.priceHuf)
      expect(csv(lines)).toContain('"nincs készleten"')
    } finally {
      rug.available = original
    }
  })

  it('combines products by store and article, keeping subtotals and CSV data in sync', () => {
    const selection = stores.flatMap(store => stocked.filter(p => p.store === store).slice(0, 1))
    const decor = selection.flatMap(p => [textile(p), textile(p)]).reverse()
    const lines = bill([], decor)
    expect(lines).toHaveLength(selection.length)
    expect(groups(lines).map(g => g.store)).toEqual(selection.map(p => p.store))
    const rows = csv(lines).split('\r\n')
    for (const [i, p] of selection.entries()) {
      const line = lines[i]
      expect(productFor(sku(p))).toBe(p)
      expect(storeOf(line.part)).toBe(p.store)
      expect(colorOf(line.part)).toBe(p.color)
      expect(line.part.category).toBe(p.model ? 'beanbags' : 'rugs')
      expect(line.count).toBe(2)
      expect(line.total).toBe(2 * p.priceHuf)
      const row = rows.find(r => r.includes('"' + p.articleNumber + '"') && r.includes('"' + p.store + '"'))!
      expect(row).toContain('"' + p.store + '"')
      expect(row).toContain(p.source)
      expect(row).toContain(p.priceDate)
      expect(rows.some(r => r.includes('"Részösszeg"') && r.includes('"' + p.store + '"') &&
        r.includes('"' + line.total + '"'))).toBe(true)
    }
    expect(total(lines)).toBe(selection.reduce((sum, p) => sum + 2 * p.priceHuf, 0))
    expect(rows.at(-1)).toContain('"' + total(lines) + '"')
  })

  it('opens the 70 m² design collision-free with a complete 5.1 set and a clear walking route', () => {
    const p = sampleProject()
    const walls = solveRoom(p.room)!
    expect(usableFloorArea(walls, p.room.protrusions!)).toBeCloseTo(70)
    expect(collisions(p, walls)).toEqual(new Set())
    expect(roundTrip(p)).toEqual(p)
    const kinds = p.decor!.map(o => o.kind).sort()
    expect(kinds).toEqual(['tv', 's809', 's809', 's801', 's801', 's810', 's81', 'table',
      'chair', 'chair', 'chair', 'chair', 'rug', 'beanbag', ...Array(6).fill('lamp')].sort())
    const extras = bill([], p.decor)
    expect(extras.filter(row => row.part.category === 'lamps')
      .reduce((count, row) => count + row.count, 0)).toBe(4)
    expect(extras.every(row => row.part.available)).toBe(true)
    const walk = makeWalkSpace(p, walls, 1850)
    expect(walk.route({ x: 2400, y: 5500 }, { x: 8200, y: 1200 })).not.toBeNull()
  })
})
