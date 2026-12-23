import { normalise } from './planGeometry'
import type { Point, WalkPose } from './types'
import type { makeWalkSpace } from './walkGeometry'

export type WalkSpace = ReturnType<typeof makeWalkSpace>

export function facing(origin: Point, target: Point) {
  const x = target.x-origin.x, y = target.y-origin.y
  return Math.hypot(x,y) < 1 ? 0 : normalise(Math.atan2(y,x)*180/Math.PI)
}

export function startPose(p: Point, eyeMm: number, centre: Point): WalkPose {
  return { x: p.x, y: p.y, eyeMm, yawDeg: facing(p,centre), pitchDeg: 0, fovDeg: 68 }
}

export const invalidPosition = 'Itt nincs elég hely. Válassz egy szabad pontot a padlón.'

// Only the camera and the map marker subscribe during a gesture. A completed
// gesture or interrupted walk writes a single snapshot to the project.
export function walkMotion(initial: WalkPose, space: WalkSpace, save: (p: WalkPose) => void, notice: (message: string) => void) {
  let pose = initial
  let dirty = false
  let frame = 0
  const listeners = new Set<() => void>()

  function flush() {
    if (!dirty) return
    dirty = false
    save(pose)
  }

  function cancel() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  function stop() {
    cancel()
    flush()
  }

  function change(patch: Partial<WalkPose>, final: boolean) {
    if (Object.keys(patch).length) {
      const next = { ...pose, ...patch }
      if ((patch.x !== undefined || patch.y !== undefined) && !space.canStand(next)) return
      next.yawDeg = normalise(next.yawDeg)
      next.pitchDeg = Math.min(89,Math.max(-89,next.pitchDeg))
      next.fovDeg = Math.min(100,Math.max(30,next.fovDeg))
      if (next.x !== pose.x || next.y !== pose.y || next.eyeMm !== pose.eyeMm ||
          next.yawDeg !== pose.yawDeg || next.pitchDeg !== pose.pitchDeg || next.fovDeg !== pose.fovDeg) {
        pose = next
        dirty = true
        for (const fn of listeners) fn()
      }
    }
    if (final) flush()
  }

  function destination(point: Point) {
    stop()
    if (!space.canStand(point)) return notice(invalidPosition)
    const path = space.route(pose,point)
    if (!path) return notice('Innen nincs szabad út. A térképen áthelyezheted a nézőpontot.')
    notice('')
    const lengths = path.slice(1).map((b,i) => Math.hypot(b.x-path[i].x,b.y-path[i].y))
    const distance = lengths.reduce((sum,d) => sum+d,0)
    if (distance < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      change(point,true)
      return
    }
    const start = performance.now()
    const duration = Math.max(220,Math.min(distance/2.5,2400))
    let i = 0, travelled = 0
    function step(time: number) {
      const t = Math.max(0,(time-start)/duration)
      if (t >= 1) {
        frame = 0
        change(point,true)
        return
      }
      const d = distance*t*t*(3-2*t)
      while (i < lengths.length-1 && travelled+lengths[i] <= d) travelled += lengths[i++]
      const a = path![i], b = path![i+1], r = (d-travelled)/lengths[i]
      change({ x:a.x+(b.x-a.x)*r, y:a.y+(b.y-a.y)*r },false)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  return {
    getPose: () => pose, canStand: space.canStand,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    change, destination, stop, cancel,
    restore(saved: WalkPose) {
      if (saved === pose) return
      cancel()
      pose = saved
      dirty = false
      for (const fn of listeners) fn()
    },
  }
}
