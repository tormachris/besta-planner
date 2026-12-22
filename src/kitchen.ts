import type { FloorArea, Point, Room, Wall } from './types'

export const kitchenDepth = 600
export const counterHeight = 900
export const upperDepth = 350
export const kitchenLightHeight = 1450

type Appliance = 'sink' | 'hob' | 'fridge' | 'dishwasher'
export type KitchenModule = {
  offset: number
  width: number
  kind: Appliance | 'pantry' | 'doors' | 'drawers' | 'filler'
  upper?: 'doors' | 'open' | 'glass' | 'hood'
}
type Pose = { origin: Point; axis: Point }
export type KitchenRun = Pose & {
  width: number
  wallId?: string
  modules: KitchenModule[]
  startCorner: number
  endCorner: number
}
export type Kitchen = {
  layout: 'straight' | 'L' | 'U'
  runs: KitchenRun[]
  corners: { base: Point[]; upper?: Point[] }[]
  solids: { base: Point[]; bottom: number; top: number }[]
  walk: Point[][]
  lights: (Point & { normal: Point })[]
  height: number
}

const eps = 1e-5
const dot = (a: Point, b: Point) => a.x*b.x+a.y*b.y
const cross = (a: Point, b: Point) => a.x*b.y-a.y*b.x
const diff = (a: Point, b: Point) => ({x:a.x-b.x, y:a.y-b.y})
const normal = (u: Point) => ({ x:-u.y, y:u.x })
const length = (p: Point) => Math.hypot(p.x,p.y)

function at({ origin,axis }: Pose, x: number, y = 0): Point {
  return { x:origin.x+x*axis.x-y*axis.y, y:origin.y+x*axis.y+y*axis.x }
}
function rect(run: Pose, from: number, to: number, d = kitchenDepth) {
  return [at(run,from),at(run,to),at(run,to,d),at(run,from,d)]
}

function ring(points: Point[]) {
  // A point inserted on a straight segment must not split a cabinet run.
  const path = points.filter((p,i) => {
    const a = diff(p,points[(i+points.length-1)%points.length])
    const b = diff(points[(i+1)%points.length],p)
    return Math.abs(cross(a,b)) > 1e-8*length(a)*length(b)
  })
  const winding = path.reduce((s,p,i) => s+cross(p,path[(i+1)%path.length]),0)
  return winding < 0 ? path.reverse() : path
}

type Span = Pose & { start: number; end: number; length: number; wallId?: string }

// Drop the projection of anything entering a strip 60 cm deep. The remaining
// intervals fit even when a contour doubles back between two cabinet corners.
function spans(points: Point[], i: number, walls: Wall[], exclusions: Point[][]): Span[] {
  const origin = points[i], end = points[(i+1)%points.length]
  const edge = diff(end,origin), size = length(edge)
  if (size < 200-eps) return []
  const axis = { x:edge.x/size, y:edge.y/size }
  const wallId = walls.find(w =>
    Math.abs(cross(axis,diff(w.start,origin))) < 1 &&
    Math.abs(cross(axis,diff(w.end,origin))) < 1 &&
    dot(axis,diff(w.end,w.start)) > 0
  )?.id
  const local = (p: Point) => {
    const v = diff(p,origin)
    return { x:dot(axis,v), y:cross(axis,v) }
  }
  const blocked: [number,number][] = []
  function clip(a: Point, b: Point) {
    if (Math.max(a.y,b.y) <= eps || Math.min(a.y,b.y) >= kitchenDepth-eps) return
    const cut = (p: Point) => p.y < 0 ? a.x-a.y*(b.x-a.x)/(b.y-a.y)
      : p.y > kitchenDepth ? a.x+(kitchenDepth-a.y)*(b.x-a.x)/(b.y-a.y) : p.x
    const x = cut(a), y = cut(b)
    return [Math.min(x,y),Math.max(x,y)] as const
  }
  const contour = points.map(local)
  contour.forEach((p,j) => {
    const interval = clip(p,contour[(j+1)%points.length])
    if (interval && interval[1]-interval[0] > eps) blocked.push([...interval])
  })
  for (const box of exclusions) {
    const corners = box.map(local)
    let low = Infinity, high = -Infinity
    corners.forEach((p,j) => {
      const interval = clip(p,corners[(j+1)%corners.length])
      if (interval) {
        low = Math.min(low,interval[0])
        high = Math.max(high,interval[1])
      }
    })
    if (high > low+eps) blocked.push([low,high])
  }
  const result: Span[] = []
  let start = 0
  for (const [a,b] of [...blocked.sort((a,b) => a[0]-b[0]),[size,size]]) {
    const end = Math.min(a,size)
    if (end-start >= 200-eps) result.push({ origin,axis,length:size,start,end,wallId })
    start = Math.max(start,b)
  }
  return result
}

// Clip a segment to the open interior of a convex, clockwise polygon.
function crosses(poly: Point[], a: Point, b: Point) {
  let lo = 0, hi = 1
  for (const [i,p] of poly.entries()) {
    const u = diff(poly[(i+1)%poly.length],p)
    const start = cross(u,diff(a,p))-eps
    const end = cross(u,diff(b,p))-eps
    if (start <= 0 && end <= 0) return false
    if (start <= 0) lo = Math.max(lo,start/(start-end))
    if (end <= 0) hi = Math.min(hi,start/(start-end))
  }
  return lo < hi
}

function join(a: Span, b: Span, points: Point[], exclusions: Point[][]) {
  // The wall offset lines meet at the front of a mitred corner. Trim the
  // rectangular modules equally on both sides, filling only the wedge.
  const turn = cross(a.axis,b.axis)
  if (turn < .15) return
  const cut = kitchenDepth*turn/(1+dot(a.axis,b.axis))
  if (a.length-cut > a.end+eps || cut < b.start-eps ||
      a.length-cut-a.start < 400-eps || b.end-cut < 400-eps) return
  const base = [at(a,a.length-cut),b.origin,at(b,cut),at(b,cut,kitchenDepth)]
  const cutsCorner = (ring: Point[]) => ring.some((p,i) => crosses(base,p,ring[(i+1)%ring.length]))
  if (cutsCorner(points) || exclusions.some(box => cutsCorner(box) || crosses(box,base[0],base[2]))) return
  return { cut,base }
}

function layout(points: Point[], walls: Wall[], exclusions: Point[][]) {
  const choices = points.map((_,i) => spans(points,i,walls,exclusions))
  let best: { runs: KitchenRun[]; corners: Kitchen['corners']; walk: Point[][] } | undefined
  let score = -Infinity
  function consider(spans: Span[], joins: NonNullable<ReturnType<typeof join>>[]) {
    const backed = spans.filter(s => s.wallId).length
    const widths = spans.map((s,i) =>
      (joins[i] ? s.length-joins[i].cut : s.end) - (joins[i-1]?.cut ?? s.start))
    if (spans.length === 3) {
      // Keep a usable aisle. A deep rectangular zone on two walls is an L,
      // whereas a true alcove or a drawn U can use all three sides.
      if ((backed !== 3 && points.length < 8) || widths[1] < 700 || Math.min(...widths) < 400) return
      const first = rect(spans[0],spans[0].start,spans[0].length)
      const last = rect(spans[2],0,spans[2].end)
      if (last.some((p,i) => crosses(first,p,last[(i+1)%4])) ||
          first.some((p,i) => crosses(last,p,first[(i+1)%4]))) return
    }
    const value = widths.reduce((sum,w) => sum+w,0)+backed*1200+joins.length*850
    if (value <= score+eps) return
    score = value
    const runs = spans.map((s,i) => ({
      axis:s.axis, origin:at(s,joins[i-1]?.cut ?? s.start), wallId:s.wallId, width:widths[i],
      startCorner:joins[i-1]?.cut ?? 0, endCorner:joins[i]?.cut ?? 0, modules:[],
    }))
    const corners = joins.map(({base},i) => {
      const pivot = base[1]
      const upper = runs[i].wallId && runs[i+1].wallId ? base.map(p => ({
        x:pivot.x+(p.x-pivot.x)*upperDepth/kitchenDepth,
        y:pivot.y+(p.y-pivot.y)*upperDepth/kitchenDepth,
      })) : undefined
      return {base,upper}
    })
    // At a corner these rectangles may overlap, but their union still covers
    // the worktop. Using runs instead of each module keeps pathfinding cheap.
    best = { runs,corners,walk:spans.map(s => rect(s,s.start,s.end)) }
  }
  for (const [i,list] of choices.entries()) for (const a of list) {
    consider([a],[])
    for (const b of choices[(i+1)%points.length]) {
      const first = join(a,b,points,exclusions)
      if (!first) continue
      consider([a,b],[first])
      if (a.wallId && b.wallId || points.length >= 8) for (const c of choices[(i+2)%points.length]) {
        const second = join(b,c,points,exclusions)
        if (second) consider([a,b,c],[first,second])
      }
    }
  }
  return best
}

type Device = { kind: Appliance; width: number }

// At most four appliances and three runs. Try every feasible assignment before
// dropping a lower priority item, so greedy packing cannot displace the hob.
function appliances(runs: KitchenRun[], ceiling: number) {
  let devices: Device[] = []
  let positions: number[] = []
  function trySize(kind: Appliance, width: number) {
    const items = [...devices.filter(d => d.kind !== kind),{kind,width}]
    const space = runs.map(r => r.width)
    const placement: number[] = []
    let best = -Infinity
    function fit(i: number) {
      if (i === items.length) {
        const at = (k: Appliance) => placement[items.findIndex(d => d.kind === k)]
        const sink = at('sink'), hob = at('hob')
        let score = Math.max(...space)/10000
        if (sink !== hob) score += 1
        if (at('dishwasher') === sink) score += 3
        if (runs[hob]?.wallId) score += 2
        if (runs[sink]?.wallId) score += 1
        if (score > best) {
          positions = placement.slice()
          best = score
        }
        return
      }
      const d = items[i]
      for (const [j,run] of runs.entries()) {
        if (space[j] < d.width-eps || (d.kind === 'fridge' && run.startCorner && run.endCorner)) continue
        placement[i] = j
        space[j] -= d.width
        fit(i+1)
        space[j] += d.width
      }
    }
    fit(0)
    if (best > -Infinity) devices = items
  }
  if (ceiling >= 1200) trySize('sink',450)
  if (ceiling >= 908) trySize('hob',300)
  if (ceiling >= 2000) trySize('fridge',600)
  if (ceiling >= 908) trySize('hob',600)
  trySize('dishwasher',450)
  trySize('sink',800)
  if (!devices.some(d => d.kind === 'sink' && d.width === 800)) trySize('sink',600)
  trySize('dishwasher',600)
  return runs.map((_,i) => devices.filter((_,j) => positions[j] === i))
}

export const tall = (m: KitchenModule) => m.kind === 'fridge' || m.kind === 'pantry'
export function overhead(run: KitchenRun) {
  const first = run.modules.find(m => m.upper)
  const last = run.modules.findLast(m => m.upper)
  if (!first || !last) return
  const start = first.offset, end = last.offset+last.width
  const left = first === run.modules[0] ? run.startCorner : 0
  const right = last === run.modules.at(-1) ? run.endCorner : 0
  const factor = 1-upperDepth/kitchenDepth
  return {
    start,end, from:start-left*factor, to:end+right*factor,
    tileFrom:start-left*(1-12/kitchenDepth), tileTo:end+right*(1-12/kitchenDepth),
  }
}

function furnish(runs: KitchenRun[], height: number) {
  const groups = appliances(runs,height)
  let pantry = false
  let upperIndex = 0
  for (const [i,run] of runs.entries()) {
    const devices = groups[i]
    const remaining = run.width-devices.reduce((sum,d) => sum+d.width,0)
    const reverse = !!run.startCorner && !run.endCorner
    let x = 0
    function add(kind: KitchenModule['kind'], width: number) {
      const m: KitchenModule = { offset:reverse ? run.width-x-width : x, width,kind }
      if (!tall(m) && run.wallId && height >= 1800) {
        if (kind === 'hob') m.upper = 'hood'
        else if (width < 400) m.upper = 'doors'
        else m.upper = (['doors','glass','doors','open'] as const)[upperIndex++%4]
      }
      run.modules.push(m)
      x += width
    }
    function place(kind: Appliance) {
      const item = devices.find(d => d.kind === kind)
      if (item) add(kind,item.width)
    }
    place('fridge')
    let space = remaining
    if (!pantry && height >= 2000 && run.wallId && space >= 1500 && !(run.startCorner && run.endCorner)) {
      add('pantry',600)
      space -= 600
      pantry = true
    }
    place('sink')
    place('dishwasher')
    let drawers = true
    // Bound the module count even for imported plans at architectural scales.
    while (space >= 200-eps && run.modules.length < 48) {
      const w = [800,600,500,450,400,300,200].find(w => w <= space+eps)!
      add(drawers && w >= 400 ? 'drawers' : 'doors',w)
      drawers = !drawers
      space -= w
    }
    place('hob')
    if (space > eps) add('filler',space)
    if (reverse) run.modules.reverse()
  }
}

function build(area: FloorArea, room: Room, walls: Wall[]): Kitchen | undefined {
  if (room.ceilingHeightMm < counterHeight) return
  const exclusions = [...room.openings ?? [], ...room.protrusions ?? []].flatMap(o => {
    const wall = walls.find(w => w.id === o.wallId)
    if (!wall) return []
    const axis = diff(wall.end,wall.start)
    return [rect({origin:wall.start, axis:{x:axis.x/wall.lengthMm,y:axis.y/wall.lengthMm}},
      o.offsetMm,o.offsetMm+o.widthMm,'depthMm' in o ? o.depthMm : kitchenDepth)]
  })
  const fit = layout(ring(area.points),walls,exclusions)
  if (!fit) return
  const { runs,corners } = fit
  const height = Math.min(room.ceilingHeightMm,2250)
  furnish(runs,height)
  const solids: Kitchen['solids'] = []
  const lights: Kitchen['lights'] = []
  for (const run of runs) {
    solids.push({ base:rect(run,0,run.width),bottom:0,top:counterHeight })
    for (const m of run.modules) {
      const a = m.offset, b = a+m.width
      if (tall(m)) solids.push({ base:rect(run,a,b), bottom:counterHeight, top:height })
      if (m.kind === 'sink') solids.push({ base:rect(run,a+m.width/2-24,a+m.width/2+53,269), bottom:counterHeight, top:1200 })
      if (m.kind === 'hob') solids.push({ base:rect(run,a+12,b-12,558), bottom:counterHeight, top:908 })
    }
    const bank = overhead(run)
    if (bank) {
      solids.push({base:rect(run,bank.from,bank.to,upperDepth),bottom:kitchenLightHeight,top:height})
      solids.push({base:rect(run,bank.tileFrom,bank.tileTo,12),bottom:counterHeight,top:kitchenLightHeight})
      const width = bank.end-bank.start
      const count = Math.min(16,Math.max(1,Math.round(width/850)))
      for (let j=0; j<count; j++) lights.push({ ...at(run,bank.start+width*(j+.5)/count,260),normal:normal(run.axis) })
    }
  }
  for (const {base,upper} of corners) {
    // Collision rectangles have orthogonal axes. Split an angled filler into
    // two convex triangles for accurate collision tests at any wall angle.
    function wedge(p: Point[], bottom: number, top: number) {
      solids.push({base:[p[0],p[1],p[2]],bottom,top},{base:[p[2],p[3],p[0]],bottom,top})
    }
    wedge(base,0,counterHeight)
    if (upper && height >= 1800) wedge(upper,kitchenLightHeight,height)
  }
  return { ...fit, layout:runs.length === 3 ? 'U' : runs.length === 2 ? 'L' : 'straight', height,solids,lights }
}

type Cached = Pick<Room,'walls'|'cornerAnglesDeg'|'openings'|'protrusions'|'ceilingHeightMm'> & { kitchen?: Kitchen }
const cache = new WeakMap<Point[],Cached>()

export function kitchenFor(area: FloorArea, room: Room, walls: Wall[]): Kitchen | undefined {
  if (!area.kitchen) return
  const { walls:edges,cornerAnglesDeg,openings,protrusions,ceilingHeightMm } = room
  const last = cache.get(area.points)
  if (last && last.walls === edges && last.cornerAnglesDeg === cornerAnglesDeg && last.openings === openings &&
      last.protrusions === protrusions && last.ceilingHeightMm === ceilingHeightMm) return last.kitchen
  const kitchen = build(area,room,walls)
  cache.set(area.points,{walls:edges,cornerAnglesDeg,openings,protrusions,ceilingHeightMm,kitchen})
  return kitchen
}
