import { delta, distance } from './areaTransforms'
import { usablePolygon } from './floorGeometry'
import type { FloorArea, Point } from './types'

export type Measurement = {
  length: number
  angle: number
  fixedLength: boolean
  fixedAngle: boolean
}

const rad = Math.PI / 180
const dot = (a: Point, b: Point) => a.x*b.x + a.y*b.y
const cross = (a: Point, b: Point) => a.x*b.y - a.y*b.x
const winding = (points: Point[]) => Math.sign(points.reduce((sum,p,i) => sum + cross(p,points[(i+1)%points.length]),0))

export function measurements(area: Pick<FloorArea,'points'|'mode'|'fixedLengths'|'fixedAngles'>): Measurement[] {
  const { points } = area, sign = winding(points)
  const directions = points.map((p,i) => delta(p,points[(i+1)%points.length]))
  return directions.map((u,i) => {
    const v = directions[(i+1)%points.length]
    return {
      length: Math.hypot(u.x,u.y),
      angle: 180 - sign*Math.atan2(cross(u,v),dot(u,v))/rad,
      fixedLength: area.fixedLengths?.[i] ?? (area.mode !== 'free' && area.mode !== undefined),
      fixedAngle: area.fixedAngles?.[i] ?? area.mode === 'locked',
    }
  })
}

type Vector = [number,number,number]

// Minimum change in the free measurements that cancels the three closure
// errors (x, y and total turn). The system stays 3 × 3 for any edge count.
function correction(jacobian: Vector[], residual: Vector): Vector {
  const rows = residual.map((error,i) => [0,1,2].map(j =>
    jacobian.reduce((sum,column) => sum + column[i]*column[j],i===j ? 1e-9 : 0)).concat(-error))
  for (let i=0; i<3; i++) {
    for (let k=3; k>=i; k--) rows[i][k] /= rows[i][i]
    for (let j=0; j<3; j++) if (i !== j) {
      for (let k=3; k>=i; k--) rows[j][k] -= rows[j][i]*rows[i][k]
    }
  }
  return [rows[0][3],rows[1][3],rows[2][3]]
}

function trace(lengths: number[], turns: number[]) {
  let x = 0, y = 0, heading = 0
  const points: Point[] = [], jacobian: Vector[] = []
  for (let i=0; i<lengths.length; i++) {
    points.push({x,y})
    const dx = Math.cos(heading), dy = Math.sin(heading)
    x += lengths[i]*dx
    y += lengths[i]*dy
    heading += turns[i]
    jacobian.push([dx,dy,0])
  }
  // An angle change rotates the suffix after the joint.
  for (let i=0; i<points.length; i++) {
    const p = points[i+1]
    jacobian.push(p ? [p.y-y,x-p.x,1] : [0,0,1])
  }
  const residual: Vector = [x,y,heading-2*Math.PI]
  return { points, jacobian, residual, error: Math.hypot(...residual) }
}

// Two or three free corners split a measured outline into rigid chains.
// The chain chords must close back to back or form a triangle. In a concave
// polygon either triangle orientation can be correct.
function closeChains(lengths: number[], turns: number[], joints: number[]) {
  const n = lengths.length
  const headings: number[] = []
  const chains = joints.map((start,k) => {
    let x = 0, y = 0, heading = 0, i = start
    do {
      i = (i+1)%n
      headings[i] = heading
      x += lengths[i]*Math.cos(heading)
      y += lengths[i]*Math.sin(heading)
      heading += turns[i]
    } while (i !== joints[(k+1)%joints.length])
    return { length:Math.hypot(x,y), angle:Math.atan2(y,x) }
  })
  const [a,b,c=0] = chains.map(chain => chain.length)
  if (!a || !b || a+b+1e-10<c || Math.abs(a-b)>c+1e-10) return null
  const angle = Math.acos(Math.max(-1,Math.min(1,(c*c-a*a-b*b)/(2*a*b))))
  let best = null, cost = Infinity
  for (const turn of c ? [angle,-angle] : [Math.PI]) {
    const directions = [0,turn,Math.atan2(-b*Math.sin(turn),-a-b*Math.cos(turn))]
    const candidate = turns.slice()
    for (const [k,i] of joints.entries()) {
      const prev = (k+chains.length-1)%chains.length
      const next = directions[k] - chains[k].angle
      const last = directions[prev] - chains[prev].angle + headings[i]
      candidate[i] = Math.atan2(Math.sin(next-last),Math.cos(next-last))
    }
    const diff = joints.reduce((sum,i) => sum+(candidate[i]-turns[i])**2,0)
    if (diff >= cost) continue
    const outline = trace(lengths,candidate)
    if (outline.error <= 1e-10 && usablePolygon(outline.points,[],[])) {
      cost = diff
      best = outline
    }
  }
  return best
}

// Without any given angles, inscribe the new shape in a circle. The longest
// edge can span the major arc if all other edges lie on one side of the centre.
function cyclicTurns(lengths: number[]) {
  const longest = Math.max(...lengths), index = lengths.indexOf(longest)
  function arcs(angle: number) {
    const ratio = Math.sin(angle/2)
    return lengths.map(length => length === longest ? angle : 2*Math.asin(length/longest*ratio))
  }
  const sum = (values: number[]) => values.reduce((a,b) => a+b,0)
  const major = sum(arcs(Math.PI)) < 2*Math.PI
  let lo = 0, hi = Math.PI
  for (let i=0; i<48; i++) {
    const angle = (lo+hi)/2
    const total = sum(arcs(angle))
    if (major ? total > 2*angle : total < 2*Math.PI) lo = angle
    else hi = angle
  }
  const spans = arcs(hi)
  if (major) spans[index] = 2*Math.PI-hi
  return spans.map((span,i) => (span+spans[(i+1)%spans.length])/2)
}

export function solveOutline(edges: Measurement[], original?: Point[], reference = 0): Point[] | null {
  const n = edges.length
  if (n < 3 || n > 256 || edges.some(e => !Number.isFinite(e.length) || e.length <= 0 ||
    !(e.angle > 0 && e.angle < 360))) return null
  const total = edges.reduce((sum,e) => sum+e.length,0)
  const fixedLengths = edges.every(e => e.fixedLength)
  if (fixedLengths && edges.some(e => 2*e.length >= total)) return null
  const scale = total/n
  const free = edges.map(e => !e.fixedLength).concat(edges.map(e => !e.fixedAngle))
  const lengths = edges.map(e => e.length/scale), turns = edges.map(e => (180-e.angle)*rad)
  const values = lengths.concat(turns)
  let outline = trace(lengths,turns)
  if (fixedLengths && outline.error > 1e-10) {
    const joints = edges.flatMap((e,i) => e.fixedAngle ? [] : [i])
    if (!joints.length) return null
    if (!original && joints.length === n && n>3) outline = trace(lengths,cyclicTurns(lengths))
    if (joints.length === 2 || joints.length === 3) {
      const closed = closeChains(lengths,turns,joints)
      if (!closed) return null
      outline = closed
    }
  }

  for (let iteration=0; iteration<48 && outline.error > 1e-10; iteration++) {
    const { jacobian, residual, error } = outline
    const [u,v,w] = correction(jacobian.filter((_,i) => free[i]),residual)
    const changes = jacobian.map(([a,b,c],i) => free[i] ? a*u+b*v+c*w : 0)
    for (let step=1; step>1e-5; step/=2) {
      const trial = values.map((value,i) => value + step*changes[i])
      if (trial.some((value,i) => i<n ? value <= 0 : Math.abs(value) >= Math.PI)) continue
      const next = trace(trial.slice(0,n),trial.slice(n))
      if (next.error < error) {
        values.splice(0,values.length,...trial)
        outline = next
        break
      }
    }
    if (outline.error >= error) return null
  }
  if (outline.error > 1e-10) return null

  // Keep the original direction of edge A, winding and chosen reference vertex.
  const axis = original ? delta(original[0],original[1]) : {x:1,y:0}
  const angle = Math.atan2(axis.y,axis.x), sign = original ? winding(original) : 1
  const cos = scale*Math.cos(angle), sin = scale*Math.sin(angle)
  const pin = original?.[reference] ?? {x:0,y:0}
  const points = outline.points.map(p => {
    const {x,y} = delta(outline.points[reference],p)
    return { x: pin.x+x*cos-sign*y*sin, y: pin.y+x*sin+sign*y*cos }
  })
  return winding(points) === sign && usablePolygon(points,[],[]) ? points : null
}

// Order the chain from the dragged point back to itself. For each free joint
// only its two incident edges matter, so a tridiagonal solve gives the smallest
// correction to the other vertices in linear time per iteration.
export function flexVertex(points: Point[], index: number, target: Point): Point[] | null {
  const n = points.length
  if (n <= 3) return null
  const chain = Array.from({length:n+1},(_,i) => points[(index+i)%n])
  const lengths = chain.slice(1).map((p,i) => distance(p,chain[i]))
  chain[0] = chain[n] = target

  for (let iteration=0; iteration<12; iteration++) {
    const axis: Point[] = [], rhs: number[] = [], diagonal: number[] = [], off: number[] = []
    let error = 0
    for (let i=0; i<n; i++) {
      const {x,y} = delta(chain[i],chain[i+1])
      const length = Math.hypot(x,y)
      if (length < 1e-8) return null
      axis[i] = { x: x/length, y: y/length }
      rhs[i] = lengths[i]-length
      error = Math.max(error,Math.abs(rhs[i]))
      diagonal[i] = i === 0 || i === n-1 ? 1 : 2
      if (i) {
        off[i] = -dot(axis[i],axis[i-1])
        const k = off[i]/diagonal[i-1]
        diagonal[i] -= k*off[i]
        rhs[i] -= k*rhs[i-1]
        if (diagonal[i] < 1e-10) return null
      }
    }
    if (error <= 1e-7) return points.map((_,i) => chain[(n+i-index)%n])
    for (let i=n-1; i>=0; i--) {
      if (i<n-1) rhs[i] -= off[i+1]*rhs[i+1]
      rhs[i] /= diagonal[i]
    }
    for (let i=1; i<n; i++) {
      const a = axis[i-1], b = axis[i]
      chain[i] = {
        x: chain[i].x + rhs[i-1]*a.x - rhs[i]*b.x,
        y: chain[i].y + rhs[i-1]*a.y - rhs[i]*b.y,
      }
    }
  }
  return null
}
