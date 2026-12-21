import { article, catalog, defaultShelf, frameOf, frontOf, frontsFor, legs, shelfRange, shelfSpaces, shelvesFor, stacks } from './catalog'
import { openingPresets, type OpeningPreset } from './openings'
import type { Article, Column, Frame, FrontType, Item, Opening, Panel, Pane, Project, Room, Section, Unit, Wall } from './types'

export const newId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
export const open = (heightMm: number): Section => ({ type: 'open', article: null, heightMm })

export function fitColumn(frame: Frame, column: Column): Column {
  const { min, max } = shelfRange(frame, column)
  const shelf = shelvesFor(frame).some(s => s.articleNumber === column.shelf) ? column.shelf : defaultShelf(frame)
  return { ...column, shelf, extraShelves: Math.min(max, Math.max(min, column.extraShelves)) }
}

function blankColumn(frame: Frame): Column {
  const heights = stacks(frame).find(s => s.every(h => h <= 640)) ?? stacks(frame)[0]
  return fitColumn(frame, { shelf: defaultShelf(frame), fronts: heights.map(open), extraShelves: 0 })
}

export function makeUnit(frame: Frame, wallId: string, offsetMm: number): Unit {
  return {
    id: newId(), kind: 'unit', wallId, offsetMm, mount: 'floor', bottomMm: 0, snap: true,
    frame: frame.articleNumber, legs: null, handle: null, hinge: 'soft', runner: 'soft',
    columns: Array.from({ length: frame.w / 600 }, () => blankColumn(frame)),
  }
}

export function makePanel(panel: Article, wallId: string, offsetMm: number): Panel {
  return { kind: 'topPanel', id: newId(), article: panel.articleNumber, wallId, offsetMm, snap: true }
}

export function makeOpening(preset: OpeningPreset, wallId: string, offsetMm: number, id: string = newId()): Opening {
  const { widthMm, heightMm, bottomMm } = openingPresets[preset]
  const frame = { id, wallId, offsetMm, widthMm, heightMm, finish: 'white', snap: true } as const
  if (preset === 'single-door' || preset === 'double-door') {
    return { ...frame, kind: 'door', bottomMm: 0, leaves: preset === 'single-door' ? 1 : 2,
      glass: false, hinge: 'left', swing: 'in' }
  }
  const panes: Pane[] = preset === 'single-window' ? ['left'] : preset === 'double-window'
    ? ['left','right'] : preset === 'triple-window' ? ['left','fixed','right'] : ['fixed']
  return { ...frame, kind: 'window', bottomMm, panes }
}

export function openingPlacement(opening: Opening, wall: Wall, openings: Opening[], objects: Item[]) {
  const { bottomMm, heightMm, widthMm } = opening
  const occupied = [
    ...openings.map(o => ({ x: o.offsetMm, w: o.widthMm, bottom: o.bottomMm, top: o.bottomMm + o.heightMm })),
    ...objects.map(o => {
      const { w, h, bottom, legs } = dimensions(o, objects)
      return { x: o.offsetMm, w, bottom: bottom - legs, top: bottom + h }
    }),
  ].filter(rect => rect.bottom < bottomMm + heightMm && rect.top > bottomMm).sort((a,b) => a.x - b.x)
  let x = 0
  for (const rect of occupied) {
    if (rect.x - x >= widthMm && x + widthMm <= wall.lengthMm) return x
    x = Math.max(x, rect.x + rect.w)
  }
  return occupied.length && x + widthMm <= wall.lengthMm ? x : Math.round((wall.lengthMm - widthMm) / 2)
}

export function changeFrame(unit: Unit, frame: Frame): Unit {
  const mount = frame.wallMountable ? unit.mount : 'floor'
  const columns = Array.from({ length: frame.w / 600 }, (_, i) => {
    const col = unit.columns[i]
    if (!col || !stacks(frame).some(stack => stack.length === col.fronts.length &&
      stack.every((h,i) => h === col.fronts[i].heightMm)) || col.fronts.some(s =>
      s.type !== 'open' && !frontsFor(frame, s.heightMm, s.type).some(f => f.articleNumber === s.article)
    )) return blankColumn(frame)
    const shelf = col.shelf === defaultShelf(frameOf(unit)) ? defaultShelf(frame) : col.shelf
    return fitColumn(frame, { ...col, shelf })
  })
  return { ...unit, frame: frame.articleNumber, columns, mount, bottomMm: mount === 'floor' ? 0 : unit.bottomMm,
    legs: frame.legCompatible && mount === 'floor' ? unit.legs : null }
}

function frameDimensions(unit: Unit) {
  const frame = frameOf(unit)
  const legs = unit.legs ? article(unit.legs).h : 0
  const thickness = Math.max(...unit.columns.flatMap(c => c.fronts.map(s => frontOf(s)?.d ?? 0)))
  return { w: frame.w, h: frame.h, d: frame.d + thickness, bottom: unit.mount === 'wall' ? unit.bottomMm : legs, legs }
}

export function dimensions(item: Item, objects: Item[]) {
  if (item.kind === 'unit') return frameDimensions(item)
  const { w, h, d } = article(item.article)
  let bottom = 0
  for (const u of objects) {
    if (u.wallId !== item.wallId || u.kind !== 'unit' || u.mount !== 'floor') continue
    const box = frameDimensions(u)
    if (u.offsetMm < item.offsetMm + w && u.offsetMm + box.w > item.offsetMm) {
      bottom = Math.max(bottom, box.bottom + box.h)
    }
  }
  return { w, h, d, bottom, legs: 0 }
}

// Divide the free space, leaving drawer boxes clear. Fixed structural shelves
// of tall frames sit at the 64 cm boundaries.
export function shelfHeights(unit: Unit, column: Column): number[] {
  const frame = frameOf(unit)
  const { fixed, spaces } = shelfSpaces(frame, column)
  const result = [...fixed]
  const bays = spaces.map(space => ({ ...space, count: 0 }))
  const count = column.extraShelves + frame.includedShelves - fixed.length
  for (let i = 0; i < count; i++) {
    const gap = (s: typeof bays[number]) => s.height / (s.count + 1)
    const next = bays.filter(s => s.count < s.capacity).sort((a,b) => gap(b) - gap(a))[0]
    if (next) next.count++
  }
  for (const bay of bays) {
    for (let i = 1; i <= bay.count; i++) {
      result.push(bay.low + Math.round(bay.height * i / (bay.count + 1)))
    }
  }
  return result.sort((a,b) => a-b)
}

export function placement(objects: Item[], wall: Wall, part: Article, panel: boolean) {
  const onWall = objects.filter(o => o.wallId === wall.id).sort((a,b) => a.offsetMm - b.offsetMm)
  const floor = onWall.filter(o => o.kind === 'unit' && o.mount === 'floor')
  const candidates = panel ? onWall.filter(o => o.kind === 'topPanel') : floor
  if (!floor.length && !panel) return Math.round((wall.lengthMm - part.w) / 2)
  let start = panel ? floor[0]?.offsetMm ?? 0 : 0
  const right = floor.at(-1)
  if (right && !panel) {
    const after = right.offsetMm + dimensions(right, objects).w
    if (after + part.w <= wall.lengthMm) return after
  }
  for (const o of candidates) {
    if (o.offsetMm - start >= part.w) return o.offsetMm - part.w
    start = Math.max(start, o.offsetMm + dimensions(o, objects).w)
  }
  return start
}

export const defaultRoom: Room = {
  ceilingHeightMm: 2700,
  walls: [4800, 4000, 5400, 4045].map((lengthMm, i) => ({ id: 'ABCD'[i], lengthMm })),
  cornerAnglesDeg: { 'A/B': null, 'B/C': null, 'C/D': null, 'D/A': 98.53 },
}

export function newProject(room: Room, walls: Wall[] = []): Project {
  const mid = (axis: 'x' | 'y') => walls.length ? Math.round(walls.reduce((s,w) => s + w.start[axis], 0) / walls.length) : 0
  return {
    schemaVersion: 1, catalogVersion: catalog.catalogVersion, room,
    display: { wallColor: '#f3efe6', floorColor: '#e2c6a2' },
    couch: {
      xMm: mid('x'), yMm: mid('y'), rotationDeg: 180,
      shape: {
        type: 'L', side: 'right', widthMm: 2960, depthMm: 1020,
        chaiseWidthMm: 1230, chaiseDepthMm: 2010, seatDepthMm: 600, seatHeightMm: 460,
        backHeightMm: 900, armHeightMm: 575, armWidthMm: 270, legHeightMm: 125, sideBackLengthMm: 1560,
      },
    },
    objects: [],
  }
}

export function sampleProject(): Project {
  const balcony = makeOpening('double-door', 'B', 800)
  const fixed = makeOpening('single-window', 'B', 2300)
  const entrance = makeOpening('single-door', 'D', 420)
  if (balcony.kind === 'door') balcony.glass = true
  if (fixed.kind === 'window') fixed.panes = ['fixed']
  entrance.finish = 'oak'
  const project = newProject({
    ...defaultRoom,
    openings: [balcony, fixed, makeOpening('double-window', 'C', 1950), entrance],
    protrusions: [{ id: newId(), wallId: 'A', offsetMm: 0, widthMm: 600, depthMm: 300 }],
    areas: [{
      id: newId(), name: 'Konyha', color: '#078b82', shape: 'polygon', snap: true,
      points: [{ x: 3800, y: 2370 }, { x: 4730, y: 2370 }, { x: 4730, y: 3940 },
        { x: 3200, y: 3940 }, { x: 3200, y: 3700 }, { x: 3800, y: 3700 }],
    }],
  })
  project.couch.xMm = 2250
  project.couch.yMm = 2670
  const add = (wall: string, x: number, w: number, h: number, colour: string, tv = false) => {
    const frames = catalog.frames.filter(f => f.w === w && f.h === h && f.d === 400 && f.tvBench === tv)
    const unit = makeUnit(frames.find(f => f.finish === colour) ?? frames[0], wall, x)
    project.objects.push(unit)
    return unit
  }
  const front = (heightMm: number, line: string, colour: string, type: FrontType = 'door'): Section => {
    const part = catalog.fronts.find(f => f.h === heightMm && f.line === line &&
      f.finish === colour && f.types.some(t => t === type))
    return part ? { article: part.articleNumber, heightMm, type } : open(heightMm)
  }
  const oak = (h: number) => front(h, 'HEDEVIKEN', 'oak-veneer')
  const white = (h: number) => front(h, 'LAPPVIKEN', 'white')
  const glass = () => front(640, 'SINDVIK', 'white', 'glass')
  const set = (u: Unit, col: number, fronts: Section[], count = 0) => {
    u.columns[col] = fitColumn(frameOf(u), { ...u.columns[col], fronts, extraShelves: count })
  }
  const tall = add('A', 600, 600, 1920, 'white')
  set(tall, 0, [oak(640), glass(), glass()], 4)
  const tower = add('A', 1200, 600, 1920, 'white')
  set(tower, 0, [oak(640), open(640), white(640)], 3)
  const bench = add('A', 1800, 1800, 380, 'white', true)
  set(bench, 0, [white(380)])
  set(bench, 1, [open(380)], 1)
  set(bench, 2, [white(380)])
  const top = catalog.topPanels.find(p => p.w === 1800 && p.nameHu.includes('TV-hez'))
  if (top) project.objects.push(makePanel(top, 'A', 1800))
  const end = add('A', 3600, 600, 1280, 'white')
  set(end, 0, [white(640), oak(640)], 1)
  const upper = add('A', 1800, 1200, 380, 'white')
  upper.mount = 'wall'
  upper.bottomMm = 1540
  set(upper, 0, [white(380)])
  set(upper, 1, [white(380)])
  const box = add('A', 3000, 600, 380, 'oak')
  box.mount = 'wall'
  box.bottomMm = 1540
  const side = add('D', 1390, 1200, 640, 'white')
  side.legs = legs.find(l => l.nameHu.includes('STUBBARP') && l.finish === 'white')?.articleNumber ?? null
  set(side, 0, [oak(640)])
  set(side, 1, [oak(640)])
  const knob = catalog.handles.find(a => a.finish === 'black' && a.shape === 'knob')
  if (knob) side.handle = tall.handle = knob.articleNumber
  return project
}
