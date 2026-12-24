import { curtainLayout, RAIL_DEPTH, RAIL_HEIGHT } from './curtains'
import { placedWardrobes, type WallSpan } from './wardrobes'
import { dimensions } from './model'
import { kitchensFor } from './kitchenLayouts'
import { decorSize, outline, placedDecor, solids, supportFits } from './decor'
import { centreOnWall } from './wallBounds'
import type { Couch, Decor, Item, Opening, Point, Project, Room, Wall } from './types'

const DEG = Math.PI / 180
const EPS_MM = 1e-6

export function wallId(index: number): string {
  let id = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    id = String.fromCharCode(65 + (n - 1) % 26) + id
  }
  return id
}

export function cornerKey(room: Room, index: number): string {
  const { walls } = room
  return walls[index].id + '/' + walls[(index + 1) % walls.length].id
}

const positiveMm = (n: number) => Number.isSafeInteger(n) && n > 0
const delta = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y })
const normal = (u: Point): Point => ({ x: -u.y, y: u.x })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const direction = (angle: number): Point => ({ x: Math.cos(angle), y: Math.sin(angle) })
const advance = (p: Point, u: Point, distance: number): Point => ({
  x: p.x + u.x * distance, y: p.y + u.y * distance,
})

function along(wall: Wall): Point {
  const v = delta(wall.start, wall.end)
  return { x: v.x / wall.lengthMm, y: v.y / wall.lengthMm }
}

/**
 * The three unknown corners split the perimeter into three rigid chains.
 * Their chords must form a clockwise triangle. Solve it, rotate each chain
 * onto its chord, then orient the whole room with wall A along positive x.
 */
export function solveRoom(room: Room): Wall[] | null {
  const { walls, ceilingHeightMm, cornerAnglesDeg } = room
  const n = walls.length
  if (n < 3 || !positiveMm(ceilingHeightMm) ||
      walls.some(({ id, lengthMm }, i) => id !== wallId(i) || !positiveMm(lengthMm))) return null

  const angles = walls.map((_, i) => cornerAnglesDeg[cornerKey(room, i)])
  if (angles.filter(angle => angle === null).length !== 3 ||
      angles.some(angle => angle !== null && !(Number.isFinite(angle) && angle > 0 && angle < 180))) return null

  const chains: { indices: number[]; length: number; angle: number }[] = []
  const headings: number[] = []
  const first = angles.indexOf(null) + 1
  let indices: number[] = []
  let end = { x: 0, y: 0 }
  let heading = 0
  for (let k = 0; k < n; k++) {
    const i = (first + k) % n
    headings[i] = heading
    indices.push(i)
    end = advance(end, direction(heading), walls[i].lengthMm)
    const angle = angles[i]
    if (angle === null) {
      chains.push({ indices, length: Math.hypot(end.x, end.y), angle: Math.atan2(end.y, end.x) })
      indices = []
      end = { x: 0, y: 0 }
      heading = 0
    } else {
      heading += (180 - angle) * DEG
    }
  }

  const [a, b, c] = chains.map(chain => chain.length)
  if (a + b <= c || b + c <= a || c + a <= b) return null
  const turn = Math.acos((c * c - a * a - b * b) / (2 * a * b))
  const chordAngles = [0, turn, Math.atan2(-b * Math.sin(turn), -a - b * Math.cos(turn))]
  chains.forEach((chain, k) => {
    for (const i of chain.indices) headings[i] += chordAngles[k] - chain.angle
  })

  // Strictly positive turns exclude reflex corners. Requiring one complete
  // turn also rejects self-intersecting polygons such as a pentagram.
  const turns = headings.map((angle, i) => {
    const change = headings[(i + 1) % n] - angle
    return Math.atan2(Math.sin(change), Math.cos(change))
  })
  if (turns.some(t => !(t > 1e-10 && t < Math.PI - 1e-10)) ||
      Math.abs(turns.reduce((sum, t) => sum + t, 0) - 2 * Math.PI) > 1e-8) return null

  let position = { x: 0, y: 0 }
  const vertices = walls.map(({ lengthMm }, i) => {
    const start = position
    position = advance(start, direction(headings[i] - headings[0]), lengthMm)
    return start
  })
  if (Math.hypot(position.x, position.y) > EPS_MM) return null
  return walls.map((wall, i) => ({
    ...wall,
    start: vertices[i],
    end: vertices[(i + 1) % n],
    angleDeg: angles[i] ?? (180 - turns[i] / DEG),
  }))
}

function rectangle(start: Point, axis: Point, width: number, depth: number): Point[] {
  const end = advance(start, axis, width)
  return [start, end, advance(end, normal(axis), depth), advance(start, normal(axis), depth)]
}

export function footprint(wall: Wall, offsetMm: number, widthMm: number, depthMm: number): Point[] {
  const u = along(wall)
  return rectangle(advance(wall.start, u, offsetMm), u, widthMm, depthMm)
}

function couchRect(couch: Couch, x: number, y: number, w: number, d: number): Point[] {
  const { xMm, yMm, rotationDeg, shape } = couch
  const u = direction(rotationDeg * DEG)
  const left = shape.side === 'right' ? shape.widthMm - x - w : x
  const back = advance({ x: xMm, y: yMm }, u, left - shape.widthMm / 2)
  const origin = advance(back, normal(u), y - shape.chaiseDepthMm / 2)
  return rectangle(origin, u, w, d)
}

export function couchFootprints(couch: Couch): Point[][] {
  if (couch.removed) return []
  const { widthMm, depthMm, chaiseWidthMm, chaiseDepthMm } = couch.shape
  return [
    couchRect(couch, 0, 0, widthMm, depthMm),
    couchRect(couch, 0, depthMm, chaiseWidthMm, chaiseDepthMm - depthMm),
  ]
}

export function snapItem(item: Item, objects: Item[], thresholdMm: number, heightThresholdMm = thresholdMm,
  fixed: WallSpan[] = []): Item {
  if (!item.snap) return item
  const { w, bottom } = dimensions(item, objects)
  let best = item
  let distance = thresholdMm
  let vertical = Infinity
  for (const other of objects) {
    if (!other.snap || other.id === item.id || other.wallId !== item.wallId) continue
    const right = other.offsetMm + dimensions(other, objects).w
    for (const offsetMm of [right, other.offsetMm - w]) {
      const dx = Math.abs(offsetMm - item.offsetMm)
      if (dx > distance) continue
      const align = item.kind === 'unit' && item.mount === 'wall' &&
        other.kind === 'unit' && other.mount === 'wall'
      const dy = align ? Math.abs(item.bottomMm - other.bottomMm) : Infinity
      if (best !== item && dx === distance && dy >= vertical) continue
      best = align && dy <= heightThresholdMm
        ? { ...item, offsetMm, bottomMm: other.bottomMm }
        : { ...item, offsetMm }
      distance = dx
      vertical = dy
    }
  }
  for (const span of fixed) {
    if (bottom >= span.top) continue
    for (const offsetMm of [span.x-w,span.x+span.w]) {
      const dx = Math.abs(offsetMm-item.offsetMm)
      if (dx < distance || (dx === distance && best === item)) {
        best = {...item,offsetMm}
        distance = dx
      }
    }
  }
  return best
}

// Ease into an aligned joint instead of jumping by up to 12 screen pixels
// at its boundary. Short drags can still leave the original joint.
export function dragItem(original: Item, objects: Item[], dx: number, dy: number, mmPerPixel: number, fixed: WallSpan[]) {
  const moving = { ...original, offsetMm: Math.round(original.offsetMm + dx) }
  if (moving.kind === 'unit' && moving.mount === 'wall') moving.bottomMm = Math.max(0, Math.round(moving.bottomMm - dy))
  if (!moving.snap) return moving
  const range = (delta: number) => Math.min(12 * mmPerPixel, Math.max(3 * mmPerPixel, Math.abs(delta) / 2))
  const horizontal = range(dx), vertical = range(dy)
  const joint = snapItem(moving, objects, horizontal, vertical, fixed)
  if (joint === moving) return moving
  function attract(raw: number, target: number, reach: number) {
    const distance = Math.abs(raw-target)
    const lock = Math.min(3 * mmPerPixel, reach/2)
    if (distance <= lock) return target
    return Math.round(target + Math.sign(raw-target) * (distance-lock) * reach / (reach-lock))
  }
  if (moving.offsetMm !== original.offsetMm) moving.offsetMm = attract(moving.offsetMm, joint.offsetMm, horizontal)
  if (moving.kind === 'unit' && joint.kind === 'unit' && original.kind === 'unit' && moving.bottomMm !== original.bottomMm) {
    moving.bottomMm = attract(moving.bottomMm, joint.bottomMm, vertical)
  }
  return moving
}

type Box = { id: string; base: Point[]; bottom: number; top: number }

function couchBoxes(couch: Couch): Box[] {
  if (couch.removed) return []
  const s = couch.shape
  const arm = s.armWidthMm
  const box = (base: Point[], top: number): Box => ({ id: 'couch', base, bottom: 0, top })
  const seat = couchFootprints(couch).map(base => box(base, s.seatHeightMm))
  if (s.sideBackLengthMm && s.seatDepthMm) {
    const back = s.depthMm - s.seatDepthMm
    return [
      ...seat,
      box(couchRect(couch, 0, 0, s.widthMm - arm, back), s.backHeightMm),
      box(couchRect(couch, 0, 0, back, s.sideBackLengthMm), s.backHeightMm),
      box(couchRect(couch, s.widthMm - arm, 0, arm, s.depthMm), s.armHeightMm),
    ]
  }
  return [
    ...seat,
    box(couchRect(couch, arm, 0, s.widthMm - 2 * arm, arm), s.backHeightMm),
    box(couchRect(couch, 0, 0, arm, s.depthMm), s.armHeightMm),
    box(couchRect(couch, s.widthMm - arm, 0, arm, s.depthMm), s.armHeightMm),
  ]
}

// A separating axis can be perpendicular to any of the four distinct edges.
// Project in mm so that flush joints and panels resting on frames stay clear.
function separated(a: Point[], b: Point[]): boolean {
  if (a.length !== 4) {
    // The points of each rounded footprint form a convex, clockwise outline.
    return a.some((p,i)=>{
      const axis=normal(delta(p,a[(i+1)%a.length]))
      return b.every(q=>dot(delta(p,q),axis)<=EPS_MM)
    })
  }
  for (const i of [1, 3]) {
    const v = delta(a[0], a[i])
    const length = Math.hypot(v.x, v.y)
    const axis = { x: v.x / length, y: v.y / length }
    const start = dot(a[0], axis)
    let low = Infinity, high = -Infinity
    for (const p of b) {
      const projection = dot(p,axis)
      low = Math.min(low,projection)
      high = Math.max(high,projection)
    }
    if (high <= start + EPS_MM || low >= start + length - EPS_MM) return true
  }
  return false
}

// Clip the opening's wall segment to the furniture footprint. A flush back
// covers the opening, whereas a single corner touching its edge is clear.
function coversOpening(base: Point[], wall: Wall, opening: Opening): boolean {
  if (base.length!==4) {
    const openingBase=footprint(wall,opening.offsetMm,opening.widthMm,EPS_MM*2)
    return !separated(base,openingBase)&&!separated(openingBase,base)
  }
  const u = along(wall)
  let low = opening.offsetMm
  let high = low + opening.widthMm
  for (const i of [1, 3]) {
    const edge = delta(base[0], base[i])
    const length = Math.hypot(edge.x,edge.y)
    const axis = { x: edge.x / length, y: edge.y / length }
    const origin = dot(delta(base[0],wall.start), axis)
    const slope = dot(u,axis)
    if (Math.abs(slope) < 1e-10) {
      if (origin < -EPS_MM || origin > length + EPS_MM) return false
    } else {
      const a = -origin / slope
      const b = (length - origin) / slope
      low = Math.max(low, Math.min(a,b))
      high = Math.min(high, Math.max(a,b))
    }
  }
  return high - low > EPS_MM
}

function sceneBoxes(project: Project, walls: Wall[], placed = placedDecor(project,walls),
  kitchens = kitchensFor(project.room,walls)) {
  const hits = new Set<string>()
  const byId = new Map(walls.map(w => [w.id, w]))
  const boxes = couchBoxes(project.couch)
  for (const {item,model,bases,left,right,inset,fits} of placedWardrobes(project,walls)) {
    if (!fits || project.room.ceilingHeightMm < model.minCeilingMm) hits.add(item.id)
    for (const base of bases) boxes.push({id:item.id,base,bottom:0,top:model.h})
    // A sub-millimetre gap behind one arm must not hide a blocked opening.
    for (const o of project.room.openings ?? []) {
      if (o.bottomMm >= model.h) continue
      if ((o.wallId === left.id && o.offsetMm + o.widthMm > left.lengthMm - model.leftMm) ||
          (o.wallId === right.id && o.offsetMm < inset + model.rightMm && o.offsetMm + o.widthMm > inset)) {
        hits.add(o.id)
        hits.add(item.id)
      }
    }
  }
  for (const [id,kitchen] of kitchens) {
    for (const solid of kitchen.solids) boxes.push({id,...solid})
  }
  for (const item of project.objects) {
    const wall = byId.get(item.wallId)
    if (!wall) {
      hits.add(item.id)
      continue
    }
    const { w, h, d, bottom, legs } = dimensions(item, project.objects)
    const base = footprint(wall, item.offsetMm, w, d)
    boxes.push({ id: item.id, base, bottom: bottom - legs, top: bottom + h })
  }

  for (const p of project.room.protrusions ?? []) {
    const wall = byId.get(p.wallId)
    if (!wall || p.offsetMm < 0 || p.offsetMm + p.widthMm > wall.lengthMm) hits.add(p.id)
    if (wall) boxes.push({ id: p.id, base: footprint(wall,p.offsetMm,p.widthMm,p.depthMm),
      bottom: 0, top: project.room.ceilingHeightMm })
  }
  const rugs=new Set<string>()
  for(const p of placed) {
    if (p.item.kind==='rug') {
      rugs.add(p.item.id)
      boxes.push({id:p.item.id,base:outline(p),bottom:0,top:p.h})
    } else {
      boxes.push(...solids(p))
      if (!supportFits(p.item,project.objects)) hits.add(p.item.id)
    }
  }
  for (const o of project.room.openings??[]) {
    if (o.kind!=='window' || !o.curtains) continue
    const wall=byId.get(o.wallId)
    if (!wall) continue
    const {x,w,ceiling,gap,panels}=curtainLayout(o,project.room)!
    const inward=normal(along(wall))
    const base=(start:number,width:number,depth:number,z:number)=>
      footprint(wall,start,width,depth).map(p=>advance(p,inward,z))
    boxes.push({id:o.id,base:base(x,w,RAIL_DEPTH,gap),bottom:ceiling-RAIL_HEIGHT,top:ceiling})
    for (const p of panels) {
      boxes.push({id:o.id,base:base(p.x,p.w,30,p.z-15),bottom:p.bottom,top:p.top})
    }
  }
  return {boxes,hits,byId,rugs}
}

// Build the obstacle list once for all the models in a wall picker.
// The search only runs on insertion or switching walls, never during a drag.
export function wallPlacement(project:Project, wall:Wall, walls:Wall[]) {
  const {boxes,rugs}=sceneBoxes(project,walls)
  const u=along(wall), inward=normal(u)
  return ({w,h,d}:{w:number;h:number;d:number},bottom=0,ignoreId?:string,preferWindow=false)=>{
    const blocked:{left:number;right:number}[]=[]
    const windows:number[]=[]
    for (const o of project.room.openings??[]) {
      if (o.wallId!==wall.id) continue
      if (preferWindow && o.kind==='window' && o.bottomMm>=bottom+h) windows.push(o.offsetMm+o.widthMm/2)
      if (o.bottomMm<bottom+h && o.bottomMm+o.heightMm>bottom)
        blocked.push({left:o.offsetMm,right:o.offsetMm+o.widthMm})
    }
    for (const box of boxes) {
      if (box.id===ignoreId || rugs.has(box.id) || box.bottom>=bottom+h || box.top<=bottom) continue
      // Clip angled furniture to the strip occupied by the object before
      // projecting it, so a single nearby corner doesn't block its full width.
      const points=box.base.map(p=>delta(wall.start,p))
      const x:number[]=[]
      for (const [i,a] of points.entries()) {
        const b=points[(i+1)%points.length]
        const from=dot(a,inward), to=dot(b,inward)
        if (Math.min(from,to)>=d-EPS_MM || Math.max(from,to)<=EPS_MM) continue
        if (from>=0 && from<=d) x.push(dot(a,u))
        for (const depth of [0,d]) {
          if ((from<depth)!==(to<depth)) x.push(dot(a,u)+dot(delta(a,b),u)*(depth-from)/(to-from))
        }
      }
      if (!x.length) continue
      blocked.push({left:Math.floor(Math.min(...x)+EPS_MM),right:Math.ceil(Math.max(...x)-EPS_MM)})
    }
    const centre = (x:number) => centreOnWall(x,w,d,wall,walls)
    const free = (x:number) => blocked.every(b=>x+w/2<=b.left || x-w/2>=b.right)
    let x=preferWindow ? windows.map(centre).find(free) : undefined
    if (x===undefined) {
      let start=centre(0), widest=-1
      const end=centre(wall.lengthMm)
      blocked.sort((a,b)=>a.left-b.left)
      for (const span of [...blocked,{left:end+w/2,right:end+w/2}]) {
        const gap=Math.min(end,span.left-w/2)-start
        if (gap>widest && gap>=0) {
          x=start+Math.floor(gap/2)
          widest=gap
        }
        start=Math.max(start,span.right+w/2)
      }
    }
    return x ?? centre(wall.lengthMm/2)
  }
}

export function placeWallFixture(item:Decor, project:Project, wall:Wall, walls:Wall[]):Decor {
  const x=wallPlacement(project,wall,walls)(decorSize(item),item.y,item.id,item.kind==='radiator')
  return {...item,wallId:wall.id,x}
}

export function collisions(project: Project, walls: Wall[], placed = placedDecor(project,walls),
  kitchens = kitchensFor(project.room,walls)): Set<string> {
  const {boxes,hits,byId,rugs}=sceneBoxes(project,walls,placed,kitchens)
  const boundaries = walls.map(w => ({ start: w.start, inward: normal(along(w)) }))
  const bumps=new Set(project.room.protrusions?.map(p=>p.id))
  const bounds = boxes.map(box => {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    for (const p of box.base) {
      left = Math.min(left,p.x)
      right = Math.max(right,p.x)
      top = Math.min(top,p.y)
      bottom = Math.max(bottom,p.y)
    }
    return { box, left, right, top, bottom }
  }).sort((a,b)=>a.left-b.left)
  // Stop as soon as the remaining parts are to the right, especially for groups of chairs.
  for (const [i,u] of bounds.entries()) {
    const a=u.box
    if (a.bottom < -EPS_MM || a.top > project.room.ceilingHeightMm ||
        boundaries.some(({ start, inward }) => a.base.some(p => dot(delta(start, p), inward) < -EPS_MM))) {
      hits.add(a.id)
    }
    for (let j = i+1; j < bounds.length && bounds[j].left < u.right; j++) {
      const v=bounds[j], b=v.box
      if (a.id === b.id || a.bottom >= b.top || b.bottom >= a.top) continue
      if (u.bottom <= v.top || u.top >= v.bottom || (hits.has(a.id)&&hits.has(b.id))) continue
      if ((rugs.has(a.id) && !bumps.has(b.id)) || (rugs.has(b.id) && !bumps.has(a.id))) continue
      if (separated(a.base, b.base) || separated(b.base, a.base)) continue
      hits.add(a.id)
      hits.add(b.id)
    }
  }
  const openings = project.room.openings ?? []
  for (const [i, a] of openings.entries()) {
    const wall = byId.get(a.wallId)
    const right = a.offsetMm + a.widthMm
    const top = a.bottomMm + a.heightMm
    if (!wall || a.offsetMm < 0 || right > wall.lengthMm || a.bottomMm < 0 || top > project.room.ceilingHeightMm)
      hits.add(a.id)
    if (!wall) continue
    for (let j = 0; j < i; j++) {
      const b = openings[j]
      if (b.wallId !== a.wallId || b.offsetMm >= right || b.offsetMm + b.widthMm <= a.offsetMm ||
          b.bottomMm >= top || b.bottomMm + b.heightMm <= a.bottomMm) continue
      hits.add(a.id)
      hits.add(b.id)
    }
    // Reuse the sorted bounds before clipping. Leave clearance for the thin
    // strip used by rounded footprints and for flush edges on sloping walls.
    const axis = along(wall)
    const start = advance(wall.start,axis,a.offsetMm), end = advance(wall.start,axis,right)
    const padding = 4 * EPS_MM
    const xMin = Math.min(start.x,end.x) - padding, xMax = Math.max(start.x,end.x) + padding
    const yMin = Math.min(start.y,end.y) - padding, yMax = Math.max(start.y,end.y) + padding
    for (const bound of bounds) {
      if (bound.left > xMax) break
      if (bound.right < xMin || bound.bottom < yMin || bound.top > yMax) continue
      const {box} = bound
      if (box.id===a.id || rugs.has(box.id)) continue
      if (box.bottom >= top || box.top <= a.bottomMm || !coversOpening(box.base, wall, a)) continue
      hits.add(a.id)
      hits.add(box.id)
    }
  }
  return hits
}
