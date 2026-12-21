import { describe, expect, it } from 'vitest'
import { bill } from '../src/bom'
import { catalog, ft, stacks } from '../src/catalog'
import { parseProject } from '../src/files'
import { collisions, couchFootprints, solveRoom } from '../src/geometry'
import { changeFrame, defaultRoom, dimensions, makePanel, makeUnit, newProject, open, sampleProject, shelfHeights } from '../src/model'
import type { Project } from '../src/types'

const walls = solveRoom(defaultRoom)!
const empty = () => newProject(defaultRoom, walls)
const roundTrip = (p: Project) => parseProject(JSON.stringify(p))
const frame = (id: string) => catalog.frames.find(f => f.articleNumber === id)!

describe('Apollo L', () => {
  it('mirrors the return before applying the rotation and translation', () => {
    const { couch } = empty()
    couch.rotationDeg = 90
    const { xMm, yMm, shape } = couch
    expect(shape.widthMm).toBe(2960)
    expect(shape.chaiseDepthMm).toBe(2010)
    expect(shape.seatHeightMm).toBe(460)
    expect(shape.legHeightMm).toBe(125)
    for (const side of ['left', 'right'] as const) {
      shape.side = side
      const [, chaise] = couchFootprints(couch)
      expect(Math.min(...chaise.map(p => p.x))).toBeCloseTo(xMm - 1005)
      const minY = Math.min(...chaise.map(p => p.y))
      expect(minY).toBeCloseTo(side === 'left' ? yMm - 1480 : yMm + 1480 - shape.chaiseWidthMm)
    }
  })

  it('checks both the chaise footprint and the raised return on the selected side', () => {
    const p = empty()
    p.couch.xMm = 2400
    p.couch.yMm = 1005
    p.couch.rotationDeg = 180
    const unit = makeUnit(frame('302.458.50'), 'A', 940)
    p.objects = [unit]
    expect(collisions(p, walls)).toEqual(new Set(['couch', unit.id]))
    p.couch.shape.side = 'left'
    expect(collisions(p, walls).size).toBe(0)
    p.couch.shape.side = 'right'
    unit.mount = 'wall'
    unit.bottomMm = 460
    expect(collisions(p, walls).size).toBe(0)
    p.couch.shape.sideBackLengthMm = 1620
    expect(collisions(p, walls).has('couch')).toBe(true)
    unit.bottomMm = p.couch.shape.backHeightMm
    expect(collisions(p, walls).size).toBe(0)
    expect(roundTrip(p)).toEqual(p)
  })

  it('preserves handedness without changing the order', () => {
    const sample = sampleProject()
    const rows = bill(sample.objects)
    for (const side of ['left','right'] as const) {
      sample.couch.shape.side = side
      expect(collisions(sample,solveRoom(sample.room)!).size).toBe(0)
      expect(roundTrip(sample)).toEqual(sample)
      expect(bill(sample.objects)).toEqual(rows)
    }
    expect(bill(empty().objects)).toEqual([])
    expect(ft(1234)).toBe('1\u00a0234\u00a0Ft')
  })
})

describe('project and catalogue constraints', () => {
  it('allows every default frame and every offered stack to reopen', () => {
    for (const f of catalog.frames) {
      const p = empty()
      const unit = makeUnit(f,'A',100)
      p.objects = [unit]
      for (const stack of stacks(f)) {
        unit.columns[0].fronts = stack.map(open)
        expect(roundTrip(p), f.articleNumber).toEqual(p)
      }
    }
  })

  it('drops invalid splits at a depth change and resets forbidden mounting on tall frames', () => {
    const unit = makeUnit(frame('302.458.50'),'B',750)
    unit.mount = 'wall'
    unit.bottomMm = 1450
    unit.columns[0].fronts = [open(380),open(260)]
    const shallow = changeFrame(unit, frame('602.459.19'))
    expect(shallow.columns[0].fronts).toEqual([open(640)])
    expect(shallow.bottomMm).toBe(1450)
    const tall = changeFrame(shallow, frame('002.458.42'))
    expect(tall).toMatchObject({ mount: 'floor', bottomMm: 0, wallId: 'B', offsetMm: 750 })
    expect(shelfHeights(tall,tall.columns[0])).toEqual([640,1280])
    expect(roundTrip({ ...empty(), objects: [tall] })).not.toBeNull()
  })

  it('keeps shelf gaps within the catalogue limit and leaves drawer sections clear', () => {
    const unit = makeUnit(frame('302.458.50'),'B',750)
    const col = unit.columns[0]
    col.extraShelves = 5
    const levels = [0, ...shelfHeights(unit, col), 640]
    expect(levels).toHaveLength(7)
    for (let i=1; i<levels.length; i++) expect(levels[i]-levels[i-1]).toBeGreaterThanOrEqual(catalog.rules.minShelfSpacing)
    col.extraShelves = 2
    col.fronts = [{ type:'drawer', article:'102.916.78', heightMm:260 }, open(380)]
    expect(shelfHeights(unit,col).every(h => h > 260)).toBe(true)
  })

  it('recomputes the panel height using only positive overlaps on the same wall', () => {
    const a = makeUnit(frame('302.458.50'),'A',100)
    a.legs = '102.935.64'
    const b = makeUnit(frame('002.458.42'),'A',700)
    const panel = makePanel(catalog.topPanels[0],'A',100)
    const objects = [panel,a,b]
    expect(dimensions(panel,objects).bottom).toBe(1920)
    b.wallId = 'C'
    expect(dimensions(panel,objects).bottom).toBe(740)
    panel.offsetMm = 700
    expect(dimensions(panel,objects).bottom).toBe(0)
  })

  it('rejects invalid imports without partial application', () => {
    expect(parseProject('')).toBeNull()
    const p = sampleProject()
    for (const change of [
      { schemaVersion: 2 },
      { objects: [p.objects[0],p.objects[0]] },
      { objects: [{ ...p.objects[0], wallId: 'Z' }] },
      { objects: [{ ...p.objects[0], frame: '000.000.00' }] },
      { objects: [{ ...p.objects[0], mount: 'wall' }] },
      { objects: [{ ...p.objects[0], columns: [] }] },
      { couch: { ...p.couch, shape: { ...p.couch.shape, side: 'bad' } } },
      { room: { ...p.room, ceilingHeightMm: 0 } },
    ]) expect(parseProject(JSON.stringify({ ...p, ...change }))).toBeNull()
  })
})
