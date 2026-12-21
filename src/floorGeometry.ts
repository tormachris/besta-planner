import { footprint, solveRoom } from './geometry'
import { resizeRoom } from './openings'
import type { Point, Protrusion, Room, Wall } from './types'

const eps = 1e-6
const next = (ring: Point[], i: number) => ring[(i+1) % ring.length]
const cross = (a: Point, b: Point) => a.x*b.y - b.x*a.y
const side = (a: Point, b: Point, p: Point) =>
  ((b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x)) / Math.hypot(b.x-a.x, b.y-a.y)

export function protrusionPoints(p: Protrusion, walls: Wall[]) {
  const wall = walls.find(w => w.id === p.wallId)!
  return footprint(wall,p.offsetMm,p.widthMm,p.depthMm)
}

export function areaM2(points: Point[]) {
  return Math.abs(points.reduce((sum,p,i) => sum + cross(p,next(points,i)),0)) / 2e6
}

// Split a convex floor piece along each side of the footprint. Set aside the
// outside strips as we go. Only the part inside all four sides is removed.
function subtract(piece: Point[], box: Point[]) {
  if (box.some((a,i) => piece.every(p => side(a,next(box,i),p) <= eps))) return [piece]
  const result: Point[][] = []
  for (const [i,a] of box.entries()) {
    const b = next(box,i)
    const distances = piece.map(p => side(a,b,p))
    if (distances.every(d => d >= -eps)) continue
    if (distances.every(d => d <= eps)) return [...result,piece]
    const outside: Point[] = [], remaining: Point[] = []
    for (const [j,p] of piece.entries()) {
      const q = next(piece,j), d = distances[j], e = distances[(j+1)%piece.length]
      if (d <= 0) outside.push(p)
      if (d >= 0) remaining.push(p)
      if (d*e < 0) {
        const k = d/(d-e)
        const intersection = { x: p.x+k*(q.x-p.x), y: p.y+k*(q.y-p.y) }
        outside.push(intersection)
        remaining.push(intersection)
      }
    }
    result.push(outside)
    piece = remaining
  }
  return result
}

export function usableFloorArea(walls: Wall[], protrusions: Protrusion[]) {
  let pieces = [walls.map(w => w.start)]
  for (const p of protrusions) {
    const box = protrusionPoints(p,walls)
    pieces = pieces.flatMap(piece => subtract(piece,box))
  }
  return pieces.reduce((sum,piece) => sum + areaM2(piece),0)
}

function inside(points: Point[], p: Point) {
  let odd = false
  for (const [i,a] of points.entries()) {
    const b = next(points,i)
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x-a.x)*(p.y-a.y)/(b.y-a.y)) odd = !odd
  }
  return odd
}

function bounds(points: Point[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const left = Math.min(...xs), top = Math.min(...ys)
  return { left, top, width: Math.max(...xs)-left, height: Math.max(...ys)-top }
}

export function labelPoint(points: Point[]): Point {
  let x = 0, y = 0, weight = 0
  for (const [i,a] of points.entries()) {
    const b = next(points,i), w = cross(a,b)
    x += (a.x+b.x)*w
    y += (a.y+b.y)*w
    weight += w
  }
  const centroid = { x: x/(3*weight), y: y/(3*weight) }
  if (inside(points,centroid)) return centroid
  // A concave outline can leave its centroid outside. Find a wide interior span.
  const { top, height } = bounds(points)
  let best = points[0], score = 0
  for (let j = 1; j < 20; j++) {
    const y = top + height*j/20
    const xs = points.flatMap((a,i) => {
      const b = next(points,i)
      return (a.y > y) !== (b.y > y) ? [a.x + (b.x-a.x)*(y-a.y)/(b.y-a.y)] : []
    }).sort((a,b) => a-b)
    for (let i=0; i<xs.length; i+=2) {
      const value = (xs[i+1]-xs[i]) * (1-Math.abs(j-10)/20)
      if (value > score) {
        score = value
        best = { x: (xs[i]+xs[i+1])/2, y }
      }
    }
  }
  return best
}

function simple(points: Point[], closed: boolean) {
  const count = closed ? points.length : points.length-1
  for (let i = 0; i < count; i++) {
    const a = points[i], b = next(points,i)
    if (Math.hypot(a.x-b.x,a.y-b.y) < eps) return false
    if (closed || i+1 < count) {
      const c = next(points,i+1)
      if (Math.abs(side(a,b,c)) < eps && (a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y) > 0) return false
    }
    for (let j = i+2; j < count; j++) {
      if (closed && !i && j === count-1) continue
      const c = points[j], d = next(points,j)
      if ((['x','y'] as const).some(k => Math.max(a[k],b[k])+eps < Math.min(c[k],d[k]) ||
        Math.max(c[k],d[k])+eps < Math.min(a[k],b[k]))) continue
      if (side(a,b,c)*side(a,b,d) <= 0 && side(c,d,a)*side(c,d,b) <= 0) return false
    }
  }
  return true
}

// Clip each segment against the open interior so flush edges remain valid.
function crosses(a: Point, b: Point, box: Point[]) {
  let low = 0, high = 1
  for (const [i,p] of box.entries()) {
    const q = next(box,i)
    const start = side(p,q,a)-eps, end = side(p,q,b)-eps
    if (start <= 0 && end <= 0) return false
    if (start <= 0) low = Math.max(low,start/(start-end))
    if (end <= 0) high = Math.min(high,start/(start-end))
  }
  return low < high
}

function fits(points: Point[], walls: Wall[], boxes: Point[][], closed = true) {
  if (walls.some(w => points.some(p => side(w.start,w.end,p) < -eps))) return false
  return boxes.every(box => {
    if (closed && inside(points,{ x: (box[0].x+box[2].x)/2, y: (box[0].y+box[2].y)/2 })) return false
    return !points.some((a,i) => crosses(a, !closed && i === points.length-1 ? a : next(points,i), box))
  })
}

export function usablePath(points: Point[], walls: Wall[], protrusions: Protrusion[]) {
  return simple(points,false) && fits(points,walls,protrusions.map(p => protrusionPoints(p,walls)),false)
}

export function usablePolygon(points: Point[], walls: Wall[], protrusions: Protrusion[]) {
  return points.length >= 3 && areaM2(points) > 1e-12 && simple(points,true) &&
    fits(points,walls,protrusions.map(p => protrusionPoints(p,walls)))
}

function position(points: Point[], target: Point, walls: Wall[], boxes: Point[][]) {
  const floor = bounds(walls.map(w => w.start)), box = bounds(points)
  const dx = floor.width-box.width, dy = floor.height-box.height
  if (dx < -eps || dy < -eps) return null
  const move = (x: number, y: number) => points.map(p => ({ x: p.x+(x-box.left), y: p.y+(y-box.top) }))
  const first = move(floor.left + Math.max(0,Math.min(dx,target.x-floor.left)),
    floor.top + Math.max(0,Math.min(dy,target.y-floor.top)))
  if (fits(first,walls,boxes)) return first
  let best = null, distance = Infinity
  for (let i=0; i<=20; i++) for (let j=0; j<=20; j++) {
    const x = floor.left+dx*i/20, y = floor.top+dy*j/20
    const gap = Math.hypot(target.x-x,target.y-y)
    if (gap >= distance) continue
    const candidate = move(x,y)
    if (fits(candidate,walls,boxes)) {
      best = candidate
      distance = gap
    }
  }
  return best
}

export function placeRectangle(walls: Wall[], protrusions: Protrusion[], widthMm: number, depthMm: number) {
  const floor = bounds(walls.map(w => w.start))
  const points = [{x:0,y:0},{x:widthMm,y:0},{x:widthMm,y:depthMm},{x:0,y:depthMm}]
  return position(points,{ x: floor.left+(floor.width-widthMm)/2, y: floor.top+(floor.height-depthMm)/2 },
    walls,protrusions.map(p => protrusionPoints(p,walls)))
}

export function resizeProtrusions(before: Room, walls: Wall[]) {
  return (before.protrusions ?? []).map(p => {
    const old = before.walls.find(w => w.id === p.wallId)!.lengthMm
    const length = walls.find(w => w.id === p.wallId)!.lengthMm
    const offsetMm = p.offsetMm !== 0 && p.offsetMm + p.widthMm === old ? length - p.widthMm : Math.round(p.offsetMm*length/old)
    return { ...p, offsetMm }
  })
}

export function resizeFeatures(before: Room, after: Room, walls: Wall[]) {
  const room = { ...resizeRoom(before,after) }
  const protrusions = resizeProtrusions(before,walls)
  if (protrusions.length) room.protrusions = protrusions
  if (!before.areas?.length) return room
  const old = bounds(solveRoom(before)!.map(w => w.start)), floor = bounds(walls.map(w => w.start))
  const boxes = protrusions.map(p => protrusionPoints(p,walls))
  const areas = before.areas.map(area => {
    const box = bounds(area.points)
    const x = floor.left+(box.left-old.left+box.width/2)*floor.width/old.width
    const y = floor.top+(box.top-old.top+box.height/2)*floor.height/old.height
    const initialScale = Math.min(1,floor.width/box.width,floor.height/box.height)
    for (let scale=initialScale; scale>initialScale*.001; scale*=.85) {
      const points = area.points.map(p => ({ x: p.x*scale, y: p.y*scale }))
      const fit = position(points,{ x: x-box.width*scale/2, y: y-box.height*scale/2 },walls,boxes)
      if (fit) return { ...area, points: fit }
    }
    // Keep an annotation recoverable even if a protrusion covers the entire room.
    const centre = walls.reduce((c,w) => ({ x: c.x+w.start.x/walls.length, y: c.y+w.start.y/walls.length }),{x:0,y:0})
    const radius = Math.min(...walls.map(w => side(w.start,w.end,centre)))
    const scale = Math.min(1,radius/Math.hypot(box.width,box.height))
    return { ...area, points: area.points.map(p => ({
      x: centre.x+(p.x-box.left-box.width/2)*scale, y: centre.y+(p.y-box.top-box.height/2)*scale,
    })) }
  })
  return { ...room, areas }
}
