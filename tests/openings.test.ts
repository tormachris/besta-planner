import { describe, expect, it } from 'vitest'
import { bill } from '../src/bom'
import { catalog } from '../src/catalog'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { defaultRoom, makeOpening, makePanel, makeUnit, newProject, openingPlacement, sampleProject } from '../src/model'
import { openingLayout, resizeRoom, snapOpening } from '../src/openings'
import type { Door, Item, Opening, RoomWindow } from '../src/types'

const walls = solveRoom(defaultRoom)!
const empty = () => newProject(defaultRoom, walls)
const door = (x: number) => makeOpening('single-door', 'A', x) as Door
const windowAt = (x: number) => makeOpening('single-window', 'A', x) as RoomWindow
const frame = catalog.frames.find(f => f.w === 600 && f.h === 640 && f.d === 400)!
function hits(openings: Opening[], objects: Item[] = []) {
  const room = { ...defaultRoom, openings }
  return collisions({ ...empty(), room, objects }, walls)
}

describe('room openings', () => {
  it('keeps old projects intact and round-trips the demo without changing its shopping list', () => {
    const old = empty()
    expect(parseProject(JSON.stringify(old))).toEqual(old)
    const p = sampleProject()
    p.display.showDoorSwings = true
    expect(p.room.openings).toHaveLength(4)
    const restored = parseProject(JSON.stringify(p))
    expect(restored).toEqual(p)
    expect(collisions(p, solveRoom(p.room)!)).toEqual(new Set())
    const withoutOpenings = parseProject(JSON.stringify({ ...p, room: defaultRoom }))!
    expect(bill(restored!.objects)).toEqual(bill(withoutOpenings.objects))
  })

  it('validates every opening and shared ID before importing while allowing collisions', () => {
    const p = empty()
    const cabinet = makeUnit(frame, 'A', 0)
    p.objects = [cabinet]
    const read = (openings: unknown) => parseProject(JSON.stringify({ ...p, room: { ...p.room, openings } }))
    const d = door(-200)
    const w = windowAt(0)
    expect(read([d,w])).not.toBeNull()
    for (const bad of [null, {}, [d,d], [{ ...w, id: cabinet.id }], [{ ...d, wallId:'Z' }],
      [{ ...d, bottomMm:1 }], [{ ...d, leaves:3 }], [{ ...d, glass:1 }], [{ ...d, swing:'up' }],
      [{ ...w, panes:[] }], [{ ...w, panes:['wrong'] }], [{ ...w, bottomMm:-1 }], [{ ...w, heightMm:0 }],
      [{ ...w, finish:'toString' }], [{ ...w, widthMm:1.5 }]]) expect(read(bad)).toBeNull()
  })

  it('keeps small custom panes drawable and double doors hinged at the outer edges', () => {
    const tiny: RoomWindow = { ...windowAt(0), widthMm:120, heightMm:190, panes:['left','fixed','right'] }
    const { scale, w, h, ph, pw } = openingLayout(tiny)
    expect(w * scale).toBeCloseTo(120)
    expect(h * scale).toBeCloseTo(190)
    expect(Math.min(ph,pw)).toBeGreaterThan(116)
    expect(openingLayout(makeOpening('double-door','A',0)).panes).toEqual(['left','right'])
  })
})

describe('placing and snapping openings', () => {
  it('looks for a free span at the opening height and still places it on a crowded wall', () => {
    const wall = walls[0]
    const cabinet = makeUnit(frame,'A',0)
    expect(openingPlacement(door(0),wall,[],[cabinet])).toBe(600)
    expect(openingPlacement(windowAt(0),wall,[door(1200)],[cabinet])).toBe(0)
    expect(openingPlacement(door(0),wall,[{ ...windowAt(0),widthMm:4800 }],[])).toBe(1950)
  })

  it('snaps in either direction and aligns heads or sills only when close', () => {
    const d = door(100)
    const w = { ...windowAt(1008), bottomMm:908 }
    expect(snapOpening(w,[d],8)).toMatchObject({ offsetMm:1000, bottomMm:900 })
    expect(snapOpening(d,[w],8)).toMatchObject({ offsetMm:108, bottomMm:0 })
    expect(snapOpening(w,[windowAt(100)],8)).toMatchObject({ offsetMm:1000, bottomMm:900 })
    expect(snapOpening({ ...w, bottomMm:810 },[d],8)).toMatchObject({ offsetMm:1000, bottomMm:810 })
    expect(snapOpening(door(1008),[d],8).offsetMm).toBe(1000)
    expect(snapOpening(windowAt(1007),[{ ...windowAt(100), heightMm:800, bottomMm:898 }],8).bottomMm).toBe(898)
  })

  it('supports transoms without moving the door off the floor', () => {
    const d = door(300)
    const transom = { ...windowAt(308), bottomMm:2097, heightMm:550 }
    expect(snapOpening(transom,[d],10)).toMatchObject({ offsetMm:300, bottomMm:2100 })
    expect(snapOpening(d,[transom],10)).toMatchObject({ offsetMm:308, bottomMm:0 })
  })

  it('respects disabled switches, other walls and the snap threshold', () => {
    const w = windowAt(1010), d = door(100)
    expect(snapOpening(w,[d],9)).toEqual(w)
    expect(snapOpening(w,[{ ...d, snap:false }],10)).toEqual(w)
    expect(snapOpening(w,[{ ...d, wallId:'D' }],10)).toEqual(w)
    expect(snapOpening({ ...w, snap:false },[d],10).offsetMm).toBe(1010)
  })
})

describe('proportional resizing and wall collisions', () => {
  it('moves each connected set as one from its left edge, independent of order', () => {
    const d = door(960), w = windowAt(1860)
    const transom = { ...windowAt(960), bottomMm:2100, heightMm:400 }
    const separate = windowAt(3360)
    const before = { ...defaultRoom, openings: [w,transom,separate,d] }
    const after = { ...defaultRoom, walls: defaultRoom.walls.map(wall =>
      wall.id === 'A' ? { ...wall, lengthMm:6000 } : wall) }
    const result = resizeRoom(before,after)
    expect(result.openings?.map(o => o.offsetMm)).toEqual([2100,1200,4200,1200])
    expect(result.openings?.[1]).toMatchObject({ bottomMm:2100, heightMm:400 })
    expect(before.openings.map(o => o.offsetMm)).toEqual([1860,960,3360,960])
    const shorter = resizeRoom(before, { ...after, walls: [{ id:'A', lengthMm:2000 },...after.walls.slice(1)] })
    expect(shorter.openings?.[0]).toMatchObject({ offsetMm:1300, widthMm:900 })
    expect(collisions({ ...empty(), room: shorter },solveRoom(shorter)!)).toContain(w.id)
  })

  it('marks positive overlaps and out-of-bounds frames, allowing exact contact', () => {
    const d = door(0), w = windowAt(900)
    expect(hits([d,w])).toEqual(new Set())
    expect(hits([d,{ ...w, offsetMm:899 }])).toEqual(new Set([d.id,w.id]))
    expect(hits([d,{ ...w, offsetMm:0, bottomMm:2100, heightMm:600 }])).toEqual(new Set())
    for (const bad of [{ ...w, offsetMm:-1 },{ ...w, offsetMm:3901 },{ ...w, bottomMm:1501 }])
      expect(hits([bad])).toEqual(new Set([w.id]))
  })

  it.each(walls)('detects a millimetre of overlap at either door jamb on wall $id', ({id}) => {
    const opening = makeOpening('single-door',id,1500)
    const left = makeUnit(frame,id,opening.offsetMm - frame.w)
    const right = makeUnit(frame,id,opening.offsetMm + opening.widthMm)
    expect(hits([opening],[right,left])).toEqual(new Set())
    left.offsetMm++
    right.offsetMm--
    expect(hits([opening],[right,left])).toEqual(new Set([opening.id,left.id,right.id]))
  })

  it('accounts for top panels, flush edges, and elevated cabinets on an angled wall', () => {
    const w = { ...windowAt(500), wallId:'D', bottomMm:640 }
    const cabinet = makeUnit(frame,'D',500)
    expect(hits([w],[cabinet])).toEqual(new Set())
    const panel = makePanel(catalog.topPanels[0],'D',500)
    expect(hits([w],[cabinet,panel])).toEqual(new Set([w.id,panel.id]))
    cabinet.mount = 'wall'
    cabinet.bottomMm = 1840
    expect(hits([w],[cabinet])).toEqual(new Set())
    cabinet.bottomMm--
    expect(hits([w],[cabinet])).toEqual(new Set([w.id,cabinet.id]))
    cabinet.offsetMm = 1400
    expect(hits([w],[cabinet])).toEqual(new Set())
  })

  it('does not reserve floor space for door swings but detects a sofa across the doorway', () => {
    const p = empty()
    const d = door(2000)
    p.room = { ...p.room, openings:[d] }
    p.couch.rotationDeg = 0
    p.couch.xMm = 2400
    p.couch.yMm = p.couch.shape.chaiseDepthMm / 2 + 1
    expect(collisions(p,walls)).toEqual(new Set())
    p.couch.yMm--
    expect(collisions(p,walls)).toEqual(new Set([d.id,'couch']))
  })
})
