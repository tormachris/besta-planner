import { placedWardrobes } from './wardrobes'
import { couchFootprints, footprint } from './geometry'
import { outline, placedDecor } from './decor'
import { dimensions } from './model'
import { kitchensFor } from './kitchenLayouts'
import type { Point, Project, WalkPose, Wall } from './types'

export const radius = 200
export const headroom = 100
const clearance = radius - 1e-6
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.y-b.y)
const advance = (p: Point, d: Point, k: number): Point => ({ x: p.x+d.x*k, y: p.y+d.y*k })
const perpendicular = (d: Point): Point => ({ x: -d.y, y: d.x })
const unit = (a: Point, b: Point) => {
  const length = distance(a,b)
  return { x: (b.x-a.x)/length, y: (b.y-a.y)/length }
}
const projection = (p: Point, origin: Point, axis: Point) => (p.x-origin.x)*axis.x + (p.y-origin.y)*axis.y

type Line = { p: Point; d: Point; length: number }
const along = (line: Line, p: Point) => advance(line.p,line.d,Math.min(line.length,Math.max(0,projection(p,line.p,line.d))))

function obstacle(corners: Point[]) {
  const [a,b,c,d] = corners
  const u = unit(a,b), v = perpendicular(u)
  return {
    corners, u, v, centre: { x: (a.x+c.x)/2, y: (a.y+c.y)/2 },
    w: distance(a,b)/2, h: distance(a,d)/2,
    left: Math.min(a.x,b.x,c.x,d.x)-radius, right: Math.max(a.x,b.x,c.x,d.x)+radius,
    top: Math.min(a.y,b.y,c.y,d.y)-radius, bottom: Math.max(a.y,b.y,c.y,d.y)+radius,
  }
}
type Obstacle = ReturnType<typeof obstacle>

// The nearest free point is either a normal projection onto one offset
// boundary, or the intersection of two such boundaries. A final clearance
// check discards the portions of corner circles hidden by other obstacles.
function nearestBoundary(target: Point, walls: Line[], boxes: Obstacle[], valid: (p: Point) => boolean) {
  let nearest: Point | undefined
  let best = Infinity
  function consider(p: Point) {
    const gap = distance(p,target)
    if (gap < best && valid(p)) {
      best = gap
      nearest = p
    }
  }

  const circles = boxes.flatMap(box => box.corners)
  const lines = [...walls]
  for (const { corners } of boxes) {
    corners.forEach((a,i) => {
      const b = corners[(i+1)%4], d = unit(a,b)
      lines.push({ p: advance(a,perpendicular(d),-radius), d, length: distance(a,b) })
    })
  }
  for (const line of lines) consider(along(line,target))
  for (const c of circles) if (distance(c,target)) consider(advance(c,unit(c,target),radius))

  for (const [i,a] of lines.entries()) {
    if (distance(along(a,target),target) > best) continue
    const n = perpendicular(a.d)
    for (let j=i+1; j<lines.length; j++) {
      const b = lines[j], slope = b.d.x*n.x + b.d.y*n.y
      if (Math.abs(slope) < 1e-12) continue
      const t = projection(a.p,b.p,n)/slope
      if (t >= 0 && t <= b.length) consider(advance(b.p,b.d,t))
    }
    for (const c of circles) {
      const offset = projection(c,a.p,n)
      if (Math.abs(offset) > radius) continue
      const k = Math.sqrt(radius*radius-offset*offset)
      const foot = advance(c,n,-offset)
      consider(advance(foot,a.d,k))
      consider(advance(foot,a.d,-k))
    }
  }
  for (const [i,a] of circles.entries()) {
    if (distance(a,target) > best+radius) continue
    for (let j=i+1; j<circles.length; j++) {
      const b = circles[j], r = distance(a,b)/2
      if (!r || r > radius) continue
      const d = unit(a,b), mid = advance(a,d,r), k = Math.sqrt(radius*radius-r*r)
      consider(advance(mid,perpendicular(d),k))
      consider(advance(mid,perpendicular(d),-k))
    }
  }
  return nearest
}

// Endpoints have already been checked. The shortest separation from a
// rectangle must then occur at a corner or the segment crosses the box.
function clearSegment(a: Point, b: Point, boxes: Obstacle[]) {
  const dx = b.x-a.x, dy = b.y-a.y, lenSq = dx*dx+dy*dy
  if (!lenSq) return true
  const left = Math.min(a.x,b.x), right = Math.max(a.x,b.x)
  const top = Math.min(a.y,b.y), bottom = Math.max(a.y,b.y)
  for (const box of boxes) {
    if (right < box.left || left > box.right || bottom < box.top || top > box.bottom) continue
    const { centre, u, v, w, h } = box
    const cross = (centre.x-a.x)*dy - (centre.y-a.y)*dx
    if (Math.abs(cross) <= w*Math.abs(u.x*dy-u.y*dx)+h*Math.abs(v.x*dy-v.y*dx) &&
        Math.abs(projection(a,centre,u)+projection(b,centre,u)) <= 2*w+Math.abs(dx*u.x+dy*u.y) &&
        Math.abs(projection(a,centre,v)+projection(b,centre,v)) <= 2*h+Math.abs(dx*v.x+dy*v.y)) return false
    for (const p of box.corners) {
      const x = p.x-a.x, y = p.y-a.y, t = dx*x+dy*y
      if (t > 0 && t < lenSq && (x*dy-y*dx)**2 < clearance**2*lenSq) return false
    }
  }
  return true
}

// A polygon of short tangents keeps the entire segment clear of a rounded
// corner. Include the exact tangent facing any narrow passage so the polygon
// never closes a gap that is just wide enough to walk through.
function detours(boxes: Obstacle[], sides: { p: Point; n: Point }[], valid: (p: Point) => boolean) {
  const candidates: Point[] = []
  const step = Math.PI/8, outer = radius/Math.cos(step/2)
  for (const box of boxes) {
    const start = Math.atan2(box.u.y,box.u.x) - Math.PI
    box.corners.forEach((corner,i) => {
      const base = start+i*Math.PI/2
      const angles = [0,step,2*step,3*step,4*step]
      function tangent(x: number, y: number) {
        const a = (Math.atan2(y,x)-base+2*Math.PI)%(2*Math.PI)
        if (a < Math.PI/2 && angles.every(b => Math.abs(b-a) > 1e-8)) angles.push(a)
      }
      for (const side of sides) {
        const gap = projection(corner,side.p,side.n)
        if (gap >= clearance && gap < outer) tangent(-side.n.x,-side.n.y)
      }
      for (const other of boxes) {
        if (other === box || corner.x < other.left-2*outer || corner.x > other.right+2*outer ||
            corner.y < other.top-2*outer || corner.y > other.bottom+2*outer) continue
        const { centre, u, v, w, h } = other
        const x = projection(centre,corner,u), y = projection(centre,corner,v)
        const dx = x-Math.min(w,Math.max(-w,x)), dy = y-Math.min(h,Math.max(-h,y))
        const gap = Math.hypot(dx,dy)
        if (gap >= 2*clearance && gap < 2*outer) tangent(dx*u.x+dy*v.x,dx*u.y+dy*v.y)
      }
      if (angles.length > 5) angles.sort((a,b) => a-b)
      for (let k=1; k<angles.length; k++) {
        const angle = base+(angles[k-1]+angles[k])/2
        const r = radius/Math.cos((angles[k]-angles[k-1])/2)
        const p = { x: corner.x+r*Math.cos(angle), y: corner.y+r*Math.sin(angle) }
        if (valid(p)) candidates.push(p)
      }
    })
  }
  return candidates
}

function routeAround(start: Point, end: Point, turns: Point[], boxes: Obstacle[]) {
  const nodes = [start,end,...turns]
  const cost = nodes.map(() => Infinity), estimate = cost.slice()
  const previous = new Int32Array(nodes.length), done = new Uint8Array(nodes.length)
  cost[0] = estimate[0] = 0
  for (;;) {
    let i = -1
    for (let k=0; k<nodes.length; k++) {
      if (!done[k] && estimate[k] < (i < 0 ? Infinity : estimate[i])) i = k
    }
    if (i < 0) return null
    if (i === 1) {
      const path: Point[] = []
      for (let k=1; k; k=previous[k]) path.push(nodes[k])
      return [...path,start].reverse()
    }
    done[i] = 1
    for (let j=1; j<nodes.length; j++) {
      if (done[j]) continue
      const g = cost[i]+distance(nodes[i],nodes[j])
      if (g >= cost[j] || !clearSegment(nodes[i],nodes[j],boxes)) continue
      previous[j] = i
      cost[j] = g
      estimate[j] = g+distance(nodes[j],end)
    }
  }
}

export function makeWalkSpace(project: Project, walls: Wall[], eyeMm: number) {
  const byId = new Map(walls.map(w => [w.id,w]))
  const sides = walls.map(w => {
    const d = unit(w.start,w.end), n = perpendicular(d)
    return { p: advance(w.start,n,radius), d, n, length: w.lengthMm }
  })
  const head = eyeMm+headroom
  const furniture = project.objects.map(o => {
    const { w, d, bottom, legs } = dimensions(o,project.objects)
    return { corners: footprint(byId.get(o.wallId)!,o.offsetMm,w,d), overhead: bottom-legs >= head }
  })
  for (const kitchen of kitchensFor(project.room,walls).values()) {
    for (const corners of kitchen.walk) furniture.push({corners,overhead:false})
  }
  for (const {bases} of placedWardrobes(project,walls)) {
    for (const corners of bases) furniture.push({corners,overhead:false})
  }
  const decor=placedDecor(project,walls)
  const rugs=decor.filter(p=>p.item.kind==='rug')
  const rounded:Point[][]=[]
  for (const p of decor) {
    if (p.item.kind==='rug') continue
    const corners=outline(p)
    furniture.push({corners,overhead:p.bottom>=head})
    if (corners.length>4 && p.bottom<head) {
      // Narrow strips keep the walkable corners around a rounded beanbag.
      for (let i=0;i<8;i++){
        const depth=p.d/8
        const k=Math.max(0,Math.abs(i-3.5)-.5)/4
        rounded.push(outline(p,p.w*Math.sqrt(1-k*k),depth,0,(i-3.5)*depth,false))
      }
    }
  }
  const couch = project.couch.removed ? [] : couchFootprints(project.couch)
  const bumps = (project.room.protrusions ?? []).map(p => footprint(byId.get(p.wallId)!,p.offsetMm,p.widthMm,p.depthMm))
  const boxes = [...couch,...bumps,...rounded,...furniture.filter(f => !f.overhead&&f.corners.length===4).map(f => f.corners)].map(obstacle)
  const enoughHeight = eyeMm >= 100 && head <= project.room.ceilingHeightMm
  function canStand(p: Point) {
    if (!enoughHeight || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false
    for (const s of sides) if (projection(p,s.p,s.n) < -1e-6) return false
    for (const b of boxes) {
      if (p.x < b.left || p.x > b.right || p.y < b.top || p.y > b.bottom) continue
      const x = Math.max(0,Math.abs(projection(p,b.centre,b.u))-b.w)
      const y = Math.max(0,Math.abs(projection(p,b.centre,b.v))-b.h)
      if (x*x+y*y < clearance*clearance) return false
    }
    return true
  }

  let turns: Point[] | undefined
  function route(a: Point, b: Point) {
    if (!canStand(a) || !canStand(b)) return null
    if (clearSegment(a,b,boxes)) return [a,b]
    turns ??= detours(boxes,sides,canStand)
    return routeAround(a,b,turns,boxes)
  }
  function nearest(p: Point) {
    if (!enoughHeight) return undefined
    return canStand(p) ? p : nearestBoundary(p,sides,boxes,canStand)
  }
  return { canStand, nearest, route, couch, bumps, furniture, rugs }
}

export function relocateWalk(project: Project, walls: Wall[]): WalkPose | undefined {
  const pose = project.walk
  if (!pose) return
  const eyeMm = Math.min(pose.eyeMm,project.room.ceilingHeightMm-headroom)
  const point = makeWalkSpace(project,walls,eyeMm).nearest(pose)
  if (!point) return
  return point === pose && eyeMm === pose.eyeMm ? pose : { ...pose, ...point, eyeMm }
}
