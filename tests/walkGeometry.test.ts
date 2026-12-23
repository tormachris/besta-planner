import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../src/catalog'
import { solveRoom } from '../src/geometry'
import { makeOpening, makeUnit, newProject } from '../src/model'
import { makeWalkSpace, relocateWalk } from '../src/walkGeometry'
import { facing, startPose, walkMotion, type WalkSpace } from '../src/walkMotion'
import type { Point, Project, Room } from '../src/types'

const centre = { x:3000, y:2250 }
const left = { x:500, y:2100 }
const right = { x:5200, y:2100 }

function fixture() {
  const room: Room = {
    ceilingHeightMm:2700,
    walls:[6000,4500,6000,4500].map((lengthMm,i) => ({ id:'ABCD'[i], lengthMm })),
    cornerAnglesDeg:{ 'A/B':90, 'B/C':null, 'C/D':null, 'D/A':null },
  }
  const walls = solveRoom(room)!
  const project = newProject(room,walls)
  project.couch.removed = true
  return { room, walls, project }
}

function partition(project: Project, gap: number) {
  project.room.protrusions = [{ id:'wall', wallId:'A', offsetMm:2800, widthMm:400, depthMm:4500-gap }]
}

function checkPath(space: WalkSpace, route: Point[]) {
  expect(route.length).toBeGreaterThan(2)
  expect(route[0]).toBe(left)
  expect(route.at(-1)).toBe(right)
  route.slice(1).forEach((b,i) => {
    const a = route[i]
    for (let k=0; k<=80; k++) {
      expect(space.canStand({ x:a.x+(b.x-a.x)*k/80, y:a.y+(b.y-a.y)*k/80 })).toBe(true)
    }
  })
}

describe('walking clearance and relocation', () => {
  it('respects the room perimeter, accepts contact and ignores door swings and floor annotations', () => {
    const { project, room, walls } = fixture()
    room.openings = [makeOpening('single-door','A',300)]
    room.areas = [{ id:'k', name:'Konyha', shape:'rectangle', points:walls.map(w => w.start), snap:true, color:'#225599' }]
    const space = makeWalkSpace(project,walls,1850)
    expect(space.canStand({ x:500, y:199 })).toBe(false)
    expect(space.canStand({ x:500, y:200 })).toBe(true)
    expect(space.canStand({ x:NaN, y:200 })).toBe(false)
    expect(space.canStand({ x:5800, y:4300 })).toBe(true)
    expect(space.canStand({ x:5801, y:4300 })).toBe(false)
    expect(space.route(left,right)).toEqual([left,right])
    const p = space.nearest({ x:-100, y:-40 })!
    expect(p.x).toBeCloseTo(200)
    expect(p.y).toBeCloseTo(200)
  })

  it('checks headroom below shelving and below the ceiling', () => {
    const { project, walls } = fixture()
    const frame = catalog.frames.find(f => f.d === 400 && f.h === 380)!
    const unit = makeUnit(frame,'A',1500)
    unit.mount = 'wall'
    unit.bottomMm = 1950
    project.objects.push(unit)
    const under = { x:1800, y:300 }
    expect(makeWalkSpace(project,walls,1850).canStand(under)).toBe(true)
    expect(makeWalkSpace(project,walls,1851).canStand(under)).toBe(false)
    expect(makeWalkSpace(project,walls,2600).canStand(centre)).toBe(true)
    expect(makeWalkSpace(project,walls,2601).nearest(centre)).toBeUndefined()
    unit.mount = 'floor'
    unit.bottomMm = 0
    expect(makeWalkSpace(project,walls,1100).canStand(under)).toBe(false)
  })

  it('takes the nearest free position after a change, preserving heading and zoom', () => {
    const { project, walls } = fixture()
    project.walk = { ...startPose(centre,1850,right), yawDeg:32, pitchDeg:-7, fovDeg:50 }
    expect(relocateWalk(project,walls)).toBe(project.walk)
    partition(project,1000)
    project.room.ceilingHeightMm = 1920
    const shifted = relocateWalk(project,walls)!
    expect(shifted).toMatchObject({ eyeMm:1820, yawDeg:32, pitchDeg:-7, fovDeg:50 })
    expect(shifted.y).toBeCloseTo(centre.y)
    expect(Math.abs(shifted.x-centre.x)).toBeCloseTo(400)
    project.room.protrusions = [{ id:'full',wallId:'A',offsetMm:0,widthMm:6000,depthMm:4200 }]
    expect(relocateWalk(project,walls)).toBeUndefined()
  })

  it('uses the rounded corners of the clearance disk instead of larger square corners', () => {
    const { project, walls } = fixture()
    partition(project,1500)
    const space = makeWalkSpace(project,walls,1850)
    const start = { x:3300, y:3100 }
    expect(space.canStand(start)).toBe(false)
    expect(space.canStand({ x:3350, y:3150 })).toBe(true)
    const nearest = space.nearest(start)!
    expect(nearest.x).toBeCloseTo(3200+Math.sqrt(2)*100)
    expect(nearest.y).toBeCloseTo(3000+Math.sqrt(2)*100)
  })
})

describe('collision-free routes', () => {
  it('passes diagonally between two corners just over 40 cm apart', () => {
    const { project, walls } = fixture()
    project.room.protrusions = [
      { id:'north', wallId:'A', offsetMm:1100, widthMm:1500, depthMm:2050 },
      { id:'south', wallId:'C', offsetMm:1700, widthMm:1354, depthMm:2249 },
    ]
    const space = makeWalkSpace(project,walls,1850)
    checkPath(space,space.route(left,right)!)
    project.room.protrusions[1].depthMm++
    expect(makeWalkSpace(project,walls,1850).route(left,right)).toBeNull()
  })

  it('finds a 40 cm corridor and refuses a narrower route between valid endpoints', () => {
    const { project, walls } = fixture()
    partition(project,400)
    const space = makeWalkSpace(project,walls,1850)
    checkPath(space,space.route(left,right)!)
    expect(space.route(left,centre)).toBeNull()
    partition(project,399)
    const divided = makeWalkSpace(project,walls,1850)
    expect(divided.canStand(right)).toBe(true)
    expect(divided.route(left,right)).toBeNull()
  })

  it('walks around each side of a rotated L-shaped sofa and uses a direct path when removed', () => {
    const { project, walls } = fixture()
    project.couch.removed = false
    for (const side of ['left','right'] as const) {
      project.couch.shape.side = side
      project.couch.rotationDeg = 31
      const space = makeWalkSpace(project,walls,1850)
      expect(space.canStand(centre)).toBe(false)
      checkPath(space,space.route(left,right)!)
    }
    project.couch.removed = true
    expect(makeWalkSpace(project,walls,1850).route(left,right)).toEqual([left,right])
  })
})

describe('walking session', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('only reports changed viewpoints and still commits a final repeated position', () => {
    const { project,walls } = fixture()
    const initial = startPose(left,1850,{ x:centre.x,y:left.y })
    const save = vi.fn(), notify = vi.fn()
    const motion = walkMotion(initial,makeWalkSpace(project,walls,1850),save,vi.fn())
    motion.subscribe(notify)
    motion.change({x:left.x,y:left.y},true)
    motion.change({yawDeg:initial.yawDeg+360},false)
    expect(notify).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    motion.change({pitchDeg:-90},false)
    motion.change({pitchDeg:-100},true)
    expect(notify).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledExactlyOnceWith({...initial,pitchDeg:-89})
  })

  it('measures clockwise headings in floor coordinates, independently of screen rotation', () => {
    expect(facing(centre,centre)).toBe(0)
    expect(facing(centre,{ x:3000, y:4250 })).toBe(90)
    expect(facing(centre,{ x:3000, y:500 })).toBe(270)
  })

  it('respects reduced motion without bypassing walls or unreachable destinations', () => {
    vi.stubGlobal('window',{ matchMedia:() => ({ matches:true }) })
    const { project, walls } = fixture()
    partition(project,100)
    const save = vi.fn(), notice = vi.fn()
    const initial = startPose(left,1850,centre)
    const motion = walkMotion(initial,makeWalkSpace(project,walls,1850),save,notice)
    motion.destination(centre)
    motion.destination(right)
    expect(notice).toHaveBeenCalledTimes(2)
    expect(save).not.toHaveBeenCalled()
    motion.destination({ x:1700,y:1550 })
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...initial, x:1700,y:1550 })
  })

  it('updates subscribers during motion but only saves the completed pose, retaining the view direction', () => {
    const { project, walls } = fixture()
    partition(project,800)
    const space = makeWalkSpace(project,walls,1850)
    const initial = startPose(left,1850,centre)
    const save = vi.fn(), notice = vi.fn()
    const motion = walkMotion(initial,space,save,notice)
    const poses: Point[] = []
    const unsubscribe = motion.subscribe(() => poses.push(motion.getPose()))
    let step: FrameRequestCallback | undefined
    vi.stubGlobal('window',{ matchMedia:() => ({ matches:false }) })
    vi.stubGlobal('requestAnimationFrame',(fn: FrameRequestCallback) => { step = fn; return 1 })
    vi.stubGlobal('cancelAnimationFrame',() => { step = undefined })
    motion.destination(right)
    const start = performance.now()
    for (let i=1; i<=20; i++) step!(start+i*60)
    expect(poses.length).toBe(20)
    expect(poses.every(space.canStand)).toBe(true)
    expect(save).not.toHaveBeenCalled()
    step!(start+3000)
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...initial,...right })
    unsubscribe()
    motion.destination(left)
    step!(performance.now()+150)
    motion.stop()
    expect(step).toBeUndefined()
    expect(save).toHaveBeenCalledTimes(2)
    expect(poses.length).toBe(21)
    expect(motion.getPose().x).toBeLessThan(right.x)
    motion.change(centre,true)
    expect(save).toHaveBeenCalledTimes(2)
  })
})
