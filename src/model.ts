import { straightFor } from './straightWardrobes'
import { cabinetFor } from './tvStands'
import type { WallSpan } from './wardrobes'
import { article, catalog, defaultHardware, defaultShelf, frameOf, frontOf, frontsFor, legs, runnersFor, shelfRange, shelfSpaces, shelvesFor, stacks } from './catalog'
import { openingPresets, type OpeningPreset } from './openings'
import { fourChairs } from './decor'
import { products, sku } from './products'
import { lampFor } from './lamps'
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
    frame: frame.articleNumber, legs: null, handle: null,
    hinge: defaultHardware(catalog.hinges), runner: defaultHardware(runnersFor(frame)),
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

export function openingPlacement(opening: Opening, wall: Wall, openings: Opening[], objects: Item[], fixed: WallSpan[] = []) {
  const { bottomMm, heightMm, widthMm } = opening
  const occupied = [
    ...fixed.map(span => ({...span,bottom:0})),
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

const legHeight = (unit: Unit) => unit.legs ? article(unit.legs).h : 0

function frameDimensions(unit: Unit) {
  const frame = frameOf(unit)
  const legs = legHeight(unit)
  let thickness = 0
  for (const column of unit.columns) {
    for (const section of column.fronts) thickness = Math.max(thickness,frontOf(section)?.d ?? 0)
  }
  return { w: frame.w, h: frame.h, d: frame.d + thickness, bottom: unit.mount === 'wall' ? unit.bottomMm : legs, legs }
}

export const itemArticle = (item:Item) => item.kind==='stand' || item.kind==='cabinet' ? cabinetFor(item)! :
  item.kind==='straight' ? straightFor(item.model)! :
  item.kind==='unit' ? frameOf(item) : article(item.article)

export function dimensions(item: Item, objects: Item[]) {
  if (item.kind === 'unit') return frameDimensions(item)
  if ('model' in item) {
    const {w,h,d} = itemArticle(item)
    return {w,h,d,bottom:0,legs:0}
  }
  const { w, h, d } = article(item.article)
  let bottom = 0
  for (const u of objects) {
    if (u.wallId !== item.wallId || u.kind !== 'unit' || u.mount !== 'floor') continue
    if (u.offsetMm >= item.offsetMm + w) continue
    const frame = frameOf(u)
    if (u.offsetMm + frame.w > item.offsetMm) bottom = Math.max(bottom, frame.h + legHeight(u))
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

export function placement(objects: Item[], wall: Wall, part: Article, panel: boolean, fixed: WallSpan[] = []) {
  const onWall = objects.filter(o => o.wallId === wall.id).sort((a,b) => a.offsetMm - b.offsetMm)
  const floor = onWall.filter(o => (!panel && 'model' in o) || (o.kind === 'unit' && o.mount === 'floor'))
  const candidates = panel ? onWall.filter(o => o.kind === 'topPanel') : floor
  const low = Math.max(0,...fixed.filter(s => s.atStart).map(s => s.x+s.w))
  const high = Math.min(wall.lengthMm,...fixed.filter(s => !s.atStart).map(s => s.x))
  if (!floor.length && !panel) return Math.round((low+high-part.w)/2)
  let start = panel ? floor[0]?.offsetMm ?? low : low
  const right = floor.at(-1)
  if (right && !panel) {
    const after = right.offsetMm + dimensions(right, objects).w
    if (after >= low && after + part.w <= high) return after
  }
  for (const o of candidates) {
    const before = Math.min(high,o.offsetMm)
    if (before - start >= part.w) return before - part.w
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
    walls:[9680,7250,9680,7250].map((lengthMm,i)=>({id:'ABCD'[i],lengthMm})),
    cornerAnglesDeg:{...defaultRoom.cornerAnglesDeg,'D/A':90},
    openings: [balcony, fixed, makeOpening('double-window', 'C', 3470), entrance],
    protrusions: [{ id: newId(), wallId: 'A', offsetMm: 0, widthMm: 600, depthMm: 300 }],
    areas: [{
      id: newId(), name: 'Konyha', color: '#078b82', shape: 'polygon', snap: true, kitchen: true,
      points: [{ x: 7680, y: 4750 }, { x: 9680, y: 4750 }, { x: 9680, y: 7250 },
        { x: 6500, y: 7250 }, { x: 6500, y: 6400 }, { x: 7680, y: 6400 }],
    }],
  })
  project.couch.xMm = 2700
  project.couch.yMm = 3150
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
  const surround=add('C',5320,600,640,'white')
  const tabletop=project.objects.find(p=>p.kind==='topPanel')??bench
  const table={id:newId(),kind:'table' as const,x:6900,y:2830,rotationDeg:0,extended:true,linked:true}
  project.decor=[
    {id:newId(),kind:'tv',wallId:'A',inches:55,x:2700,y:650,rotationDeg:0},
    {id:newId(),kind:'s81',supportId:tabletop.id,x:0,y:45,rotationDeg:0},
    {id:newId(),kind:'s801',supportId:side.id,x:100,y:0,rotationDeg:-18},
    {id:newId(),kind:'s801',supportId:surround.id,x:0,y:0,rotationDeg:-18},
    {id:newId(),kind:'s809',x:1200,y:710,rotationDeg:-13},
    {id:newId(),kind:'s809',x:4200,y:710,rotationDeg:13},
    {id:newId(),kind:'s810',x:4740,y:270,rotationDeg:0},
    table,...fourChairs(table),
  ]
  const rug=products.find(p=>p.store==='IKEA'&&p.available&&p.articleNumber==='906.193.99')??
    products.find(p=>!p.plant&&!p.model&&p.available&&p.w>=1600&&p.w<=2300&&p.d>=2300&&p.d<=3200)
  const bag=products.find(p=>p.model==='xl'&&p.available&&p.color==='Narancs')??products.find(p=>p.model&&p.available)
  if (rug) project.decor.push({id:newId(),kind:'rug',sku:sku(rug),x:2780,y:1680,rotationDeg:90})
  if (bag) project.decor.push({id:newId(),kind:'beanbag',sku:sku(bag),x:4920,y:5360,rotationDeg:120})
  function light(lampId:string, x:number, y:number, supportId?:string) {
    if (lampFor(lampId)?.available) project.decor!.push({
      id:newId(), kind:'lamp', lampId, x, y, rotationDeg:0, on:true, ...(supportId && {supportId}),
    })
  }
  light('centris', 2700, 2690)
  light('paranday', table.x, table.y)
  light('304.050.42', 770, 3400)
  light('003.091.98', 8810, 630)
  light('800.963.72', -310, 0, side.id)
  light('904.049.83', 0, 0, end.id)
  return project
}
