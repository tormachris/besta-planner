import { describe, expect, it } from 'vitest'
import { catalog } from '../src/catalog'
import { parseProject } from '../src/files'
import { collisions, couchFootprints, solveRoom } from '../src/geometry'
import { defaultRoom, makeOpening, makePanel, makeUnit, newProject, sampleProject } from '../src/model'
import { alignWall, movableItem, planItems, resolveOrientation, rotatedBounds, slideAssembly, slideOpening } from '../src/planGeometry'
import type { Project } from '../src/types'

const walls = solveRoom(defaultRoom)!
const floor = (w: number, x: number) => makeUnit(catalog.frames.find(f => f.w === w && f.h === 640)!,'A',x)
const panel = () => makePanel(catalog.topPanels.find(p => p.w === 1200)!,'A',300)

describe('floor plan orientation', () => {
  it('levels any wall at the bottom, or at the top after flipping', () => {
    for (const w of walls) {
      for (const flipped of [false,true]) {
        const { rotationDeg } = alignWall(w,flipped)
        const box = rotatedBounds(walls.map(p => p.start),rotationDeg)
        const line = rotatedBounds([w.start,w.end],rotationDeg)
        expect(line.height).toBeCloseTo(0)
        expect(line.width).toBeCloseTo(w.lengthMm)
        expect(line.top).toBeCloseTo(box.top+(flipped ? 0 : box.height))
      }
    }
  })
  it('follows changes to a wall and detaches if the wall goes away', () => {
    const saved = alignWall(walls[3],true)
    const edited = solveRoom({ ...defaultRoom, cornerAnglesDeg:{ ...defaultRoom.cornerAnglesDeg,'D/A':90 } })!
    expect(resolveOrientation(saved,edited)).toEqual(alignWall(edited[3],true))
    expect(resolveOrientation(saved,edited.slice(0,3))).toEqual({ rotationDeg:saved.rotationDeg })
    expect(resolveOrientation({rotationDeg:19.1},edited)).toEqual({rotationDeg:19.1})
  })
})

describe('plan dragging', () => {
  it('slides and snaps a matching top with its single support from either surface', () => {
    const unit = floor(1200,300), top = panel(), neighbour = floor(600,2800)
    const items = [unit,top,neighbour]
    for (const item of [unit,top]) {
      const group = movableItem(item,items)!
      expect(group).toEqual({unit,panel:top})
      const moved = slideAssembly(group,items,1290,15)
      expect(moved.map(o => o.offsetMm)).toEqual([1600,1600,2800])
      expect(moved[2]).toBe(neighbour)
      expect(slideAssembly(group,moved,400,15)[0].offsetMm).toBe(700)
    }
  })
  it('keeps a spanning top and suspended units stationary, sorted above the supports', () => {
    const a = floor(600,300), b = floor(600,900), top = panel()
    const high = { ...floor(600,300), mount:'wall' as const, bottomMm:1200 }
    const items = [high,top,a,b]
    expect(planItems(items,walls).map(p => p.item)).toEqual([a,b,top,high])
    expect(movableItem(top,items)).toBeUndefined()
    expect(movableItem(high,items)).toBeUndefined()
    expect(slideAssembly(movableItem(a,items)!,items,-400,15)).toEqual([high,top,{ ...a,offsetMm:-100 },b])
  })
  it('only snaps horizontally and permits a transom over a door', () => {
    const p = newProject(defaultRoom,walls)
    const door = makeOpening('single-door','A',300)
    const win = makeOpening('single-window','A',500)
    if (win.kind !== 'window') throw new Error()
    const transom = { ...win, heightMm:400, bottomMm:2110 }
    const moved = slideOpening(transom,[door,transom],-188,20)
    expect(moved).toEqual({ ...transom, offsetMm:300 })
    p.room = { ...p.room, openings:[door,moved] }
    expect(collisions(p,walls)).toEqual(new Set())
    expect(slideOpening({ ...transom,snap:false },[door],-188,20).offsetMm).toBe(312)
  })
  it('excludes the removed sofa from the footprint and collision system', () => {
    const project = sampleProject()
    project.couch.yMm = 0
    expect(collisions(project,walls).has('couch')).toBe(true)
    project.couch.removed = true
    expect(couchFootprints(project.couch)).toEqual([])
    expect(collisions(project,walls).has('couch')).toBe(false)
  })
})

it('round trips both existing plans and the new state and rejects malformed fields', () => {
  const p = sampleProject()
  const read = (p:Project) => parseProject(JSON.stringify(p))
  expect(read(p)).toEqual(p)
  p.plan = alignWall(walls[2])
  p.walk = {x:700,y:1200,eyeMm:1850,yawDeg:270,pitchDeg:-60,fovDeg:65}
  p.couch.removed = true
  const area = p.room.areas![0]
  Object.assign(area,{ mode:'lengths', reference:2, fixedAngles:area.points.map((_,i) => i === 1) })
  expect(read(p)).toEqual(p)
  expect(read({ ...p, plan:{rotationDeg:0,wallId:'Z'} })).toBeNull()
  expect(read({ ...p, walk:{ ...p.walk, pitchDeg:90 } })).toBeNull()
  expect(read({ ...p, walk:{ ...p.walk, eyeMm:-1 } })).toBeNull()
  expect(read({ ...p, walk:{ ...p.walk, fovDeg:0 } })).toBeNull()
  area.fixedLengths = [true]
  expect(read(p)).toBeNull()
})
