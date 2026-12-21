import { areaM2 } from './floorGeometry'
import type { FloorArea, Point } from './types'

const format = new Intl.NumberFormat('hu-HU',{ minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function areaLabelText(area: FloorArea) {
  const chars = Array.from(area.name)
  const title = chars.length > 21 ? chars.slice(0,20).join('')+'…' : area.name
  return { title, size: format.format(areaM2(area.points))+' m²' }
}

export const delta = (a: Point, b: Point) => ({ x: b.x-a.x, y: b.y-a.y })
export const distance = (a: Point, b: Point) => Math.hypot(b.x-a.x, b.y-a.y)
const advance = (p: Point, v: Point, k = 1) => ({ x: p.x+v.x*k, y: p.y+v.y*k })
const dot = (a: Point, b: Point) => a.x*b.x + a.y*b.y
const unit = (a: Point, b: Point) => advance({ x: 0, y: 0 },delta(a,b),1/distance(a,b))

export function centre(points: Point[]) {
  return points.reduce((c,p) => advance(c,p,1/points.length), { x: 0, y: 0 })
}

export function projectToEdge(p: Point, a: Point, b: Point) {
  const edge = delta(a,b)
  const t = dot(delta(a,p),edge) / dot(edge,edge)
  return advance(a,edge,Math.min(1,Math.max(0,t)))
}

// Corners win over nearby edges so a diagonal approach can still meet both walls.
function snapShift(points: Point[], targets: Point[][], radius: number) {
  let nearest = radius, corner = false, shift = { x: 0, y: 0 }
  for (const p of points) {
    for (const ring of targets) {
      for (let i=0; i<ring.length; i++) {
        const a = ring[i], d = distance(p,a)
        if (d < (corner ? nearest : radius)) {
          nearest = d
          shift = delta(p,a)
          corner = true
        } else if (!corner) {
          const foot = projectToEdge(p,a,ring[(i+1)%ring.length])
          const gap = distance(p,foot)
          if (gap < nearest) {
            nearest = gap
            shift = delta(p,foot)
          }
        }
      }
    }
  }
  return shift
}

export function snapPoint(p: Point, targets: Point[][], radius: number, neighbours: Point[] = []) {
  if (!radius) return p
  const aligned = { ...p }
  for (const axis of ['x','y'] as const) {
    let best = radius
    for (const q of neighbours) {
      const gap = Math.abs(q[axis]-p[axis])
      if (gap < best) {
        aligned[axis] = q[axis]
        best = gap
      }
    }
  }
  return advance(aligned,snapShift([aligned],targets,radius))
}

export function translateArea(points: Point[], move: Point, targets: Point[][], radius: number) {
  const moved = points.map(p => advance(p,move))
  if (!radius) return moved
  const shift = snapShift(moved,targets,radius)
  return moved.map(p => advance(p,shift))
}

export function rotateArea(points: Point[], radians: number, snap = false) {
  if (snap) {
    const edge = delta(points[0],points[1])
    const heading = Math.atan2(edge.y,edge.x) + radians
    const correction = Math.round(heading/(Math.PI/2))*Math.PI/2 - heading
    if (Math.abs(correction) < Math.PI/36) radians += correction
  }
  const c = centre(points), cos = Math.cos(radians), sin = Math.sin(radians)
  return points.map(p => {
    const { x, y } = delta(c,p)
    return { x: c.x+x*cos-y*sin, y: c.y+x*sin+y*cos }
  })
}

export function sizeRectangle(points: Point[], width: number, depth: number, fixed = 0) {
  const [a,b,,d] = points, x = unit(a,b), y = unit(a,d)
  const pin = points[fixed]
  return points.map((_,i) => {
    const dx = Number(i === 1 || i === 2) - Number(fixed === 1 || fixed === 2)
    const dy = Number(i >= 2) - Number(fixed >= 2)
    return advance(advance(pin,x,width*dx),y,depth*dy)
  })
}

export function dragCorner(points: Point[], index: number, p: Point) {
  const [a,b,,d] = points, fixed = (index+2)%4
  const v = delta(points[fixed],p)
  const width = dot(v,unit(a,b)) * (index === 1 || index === 2 ? 1 : -1)
  const depth = dot(v,unit(a,d)) * (index >= 2 ? 1 : -1)
  return sizeRectangle(points,Math.max(1,width),Math.max(1,depth),fixed)
}

// Follow the pointer all the way to a wall even when the last pointer event landed outside.
export function constrainDrag(previous: Point[], next: Point[], valid: (points: Point[]) => boolean) {
  if (valid(next)) return next
  let inside = previous, outside = next
  for (let i=0; i<12; i++) {
    const mid = inside.map((p,j) => advance(p,delta(p,outside[j]),.5))
    if (valid(mid)) inside = mid
    else outside = mid
  }
  return inside
}
