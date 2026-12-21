import { dimensions } from './model'
import type { Couch, Item, Point, Project, Room, Wall } from './types'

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
  const { widthMm, depthMm, chaiseWidthMm, chaiseDepthMm } = couch.shape
  return [
    couchRect(couch, 0, 0, widthMm, depthMm),
    couchRect(couch, 0, depthMm, chaiseWidthMm, chaiseDepthMm - depthMm),
  ]
}

export function snapItem(item: Item, objects: Item[], thresholdMm: number): Item {
  if (!item.snap) return item
  const { w } = dimensions(item, objects)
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
      best = align ? { ...item, offsetMm, bottomMm: other.bottomMm } : { ...item, offsetMm }
      distance = dx
      vertical = dy
    }
  }
  return best
}

type Box = { id: string; base: Point[]; bottom: number; top: number }

function couchBoxes(couch: Couch): Box[] {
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
  for (const i of [1, 3]) {
    const v = delta(a[0], a[i])
    const length = Math.hypot(v.x, v.y)
    const axis = { x: v.x / length, y: v.y / length }
    const start = dot(a[0], axis)
    const projection = b.map(p => dot(p, axis))
    if (Math.max(...projection) <= start + EPS_MM ||
        Math.min(...projection) >= start + length - EPS_MM) return true
  }
  return false
}

export function collisions(project: Project, walls: Wall[]): Set<string> {
  const hits = new Set<string>()
  const byId = new Map(walls.map(w => [w.id, w]))
  const boxes = couchBoxes(project.couch)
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

  const boundaries = walls.map(w => ({ start: w.start, inward: normal(along(w)) }))
  for (const [i, a] of boxes.entries()) {
    if (a.top > project.room.ceilingHeightMm ||
        boundaries.some(({ start, inward }) => a.base.some(p => dot(delta(start, p), inward) < -EPS_MM))) {
      hits.add(a.id)
    }
    for (let j = 0; j < i; j++) {
      const b = boxes[j]
      if (a.id === b.id || a.bottom >= b.top || b.bottom >= a.top) continue
      if (separated(a.base, b.base) || separated(b.base, a.base)) continue
      hits.add(a.id)
      hits.add(b.id)
    }
  }
  return hits
}
