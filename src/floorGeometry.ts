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

export function bounds(points: Point[]) {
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
      if (Math.max(a.x,b.x)+eps < Math.min(c.x,d.x) || Math.max(c.x,d.x)+eps < Math.min(a.x,b.x) ||
          Math.max(a.y,b.y)+eps < Math.min(c.y,d.y) || Math.max(c.y,d.y)+eps < Math.min(a.y,b.y)) continue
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
  return points.length >= 3 && areaM2(points) > 1e-12 && simple(points,true) && fitsFloor(points,walls,protrusions)
}

export function fitsFloor(points: Point[], walls: Wall[], protrusions: Protrusion[]) {
  return fits(points,walls,protrusions.map(p => protrusionPoints(p,walls)))
}

// A common translation for all vertices must lie in one half-plane per wall.
// Clipping this region first also gives exact fits against slanted room edges.
function translations(points: Point[], walls: Wall[], min: Point, max: Point) {
  let region = [min,{x:max.x,y:min.y},max,{x:min.x,y:max.y}]
  for (const {start,end,lengthMm} of walls) {
    const gap = Math.min(...points.map(p => side(start,end,p)))
    const distances = region.map(p => gap+cross({x:end.x-start.x,y:end.y-start.y},p)/lengthMm)
    const result: Point[] = []
    for (const [i,p] of region.entries()) {
      const q = next(region,i), a = distances[i], b = distances[(i+1)%region.length]
      if (a >= -eps) result.push(p)
      if (a*b < 0) result.push({ x:p.x+(q.x-p.x)*a/(a-b), y:p.y+(q.y-p.y)*a/(a-b) })
    }
    region = result
    if (!region.length) break
  }
  return region
}

function position(points: Point[], target: Point, walls: Wall[], boxes: Point[][]): Point[] | null {
  const floor = bounds(walls.map(w => w.start)), box = bounds(points)
  const dx = floor.width-box.width, dy = floor.height-box.height
  if (dx < -eps || dy < -eps) return null
  const tx = target.x-box.left, ty = target.y-box.top
  const min = {x:floor.left-box.left,y:floor.top-box.top}
  const max = {x:min.x+dx,y:min.y+dy}
  let best: Point[] | null = null, distance = Infinity
  function consider(x: number,y: number) {
    const gap = Math.hypot(tx-x,ty-y)
    if (gap >= distance) return
    const candidate = points.map(p => ({ x:p.x+x, y:p.y+y }))
    if (fits(candidate,walls,boxes)) {
      best = candidate
      distance = gap
    }
  }
  consider(tx,ty)
  if (best) return best
  const region = translations(points,walls,min,max)
  if (!region.length) return null
  for (const [i,a] of region.entries()) {
    const b = next(region,i)
    const x = b.x-a.x, y = b.y-a.y
    const t = Math.max(0,Math.min(1,((tx-a.x)*x+(ty-a.y)*y)/(x*x+y*y || 1)))
    consider(a.x+t*x,a.y+t*y)
    consider(a.x,a.y)
  }
  if (!boxes.length) return best
  for (const obstacle of boxes) {
    const block = bounds(obstacle)
    for (const x of [block.left-box.left-box.width,block.left+block.width-box.left]) consider(x,ty)
    for (const y of [block.top-box.top-box.height,block.top+block.height-box.top]) consider(tx,y)
  }
  // A protrusion can split the remaining floor into disconnected regions.
  for (let i=0; i<=20; i++) for (let j=0; j<=20; j++) consider(min.x+dx*i/20,min.y+dy*j/20)
  return best
}

export function fitArea(points: Point[], walls: Wall[], protrusions: Protrusion[], centre?: Point, scale = 1) {
  const boxes = protrusions.map(p => protrusionPoints(p,walls))
  if (!centre && scale === 1 && fits(points,walls,boxes)) return points
  const floor = bounds(walls.map(w => w.start)), box = bounds(points)
  const cx = centre?.x ?? box.left+box.width/2
  const cy = centre?.y ?? box.top+box.height/2
  const limit = Math.min(scale,floor.width/box.width,floor.height/box.height)
  function attempt(k: number) {
    const scaled = k===1 ? points : points.map(p => ({x:p.x*k,y:p.y*k}))
    const target = { x:cx-box.width*k/2, y:cy-box.height*k/2 }
    return position(scaled,target,walls,boxes)
  }
  let result = attempt(limit)
  if (result) return result
  let lo = 0, hi = limit
  for (let k=0; k<18; k++) {
    const mid = (lo+hi)/2
    const candidate = attempt(mid)
    if (candidate) {
      lo = mid
      result = candidate
    } else hi = mid
  }
  return result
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
  const factor = Math.min(floor.width/old.width,floor.height/old.height)
  const areas = before.areas.map(area => {
    const box = bounds(area.points)
    const x = floor.left+(box.left-old.left+box.width/2)*floor.width/old.width
    const y = floor.top+(box.top-old.top+box.height/2)*floor.height/old.height
    const fit = fitArea(area.points,walls,protrusions,{x,y},factor)
    if (fit) return { ...area, points: fit }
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
