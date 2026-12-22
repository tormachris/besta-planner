import type { WallSpan } from './wardrobes'
import { article } from './catalog'
import { footprint, snapItem } from './geometry'
import { dimensions } from './model'
import { snapOpening } from './openings'
import type { Item, Opening, Panel, PlanOrientation, Point, Project, StorageItem, Unit, Wall } from './types'

export const degrees = (rad: number) => rad*180/Math.PI
export const heading = (w: Wall) => Math.atan2(w.end.y-w.start.y,w.end.x-w.start.x)
export const normalise = (angle: number) => angle >= 0 && angle < 360 ? angle : (angle%360+360)%360

// The clockwise perimeter runs right to left along the bottom of the screen.
export function alignWall(wall: Wall, flipped = false): PlanOrientation {
  return { wallId: wall.id, flipped, rotationDeg: normalise((flipped ? 0 : 180)-degrees(heading(wall))) }
}

export function resolveOrientation(plan: PlanOrientation | undefined, walls: Wall[]) {
  if (!plan?.wallId) return plan
  const wall = walls.find(w => w.id === plan.wallId)
  return wall ? alignWall(wall,plan.flipped) : { rotationDeg: plan.rotationDeg }
}

export function rotatedBounds(points: Point[], degrees: number) {
  const radians = degrees*Math.PI/180
  const cos = Math.cos(radians), sin = Math.sin(radians)
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const p of points) {
    const x = p.x*cos-p.y*sin, y = p.x*sin+p.y*cos
    left = Math.min(left,x)
    top = Math.min(top,y)
    right = Math.max(right,x)
    bottom = Math.max(bottom,y)
  }
  return { left, top, width: right-left, height: bottom-top }
}

export function planItems(objects: Item[], walls: Wall[]) {
  const byId = new Map(walls.map(w => [w.id,w]))
  return objects.map(item => {
    const wall = byId.get(item.wallId)!
    const box = dimensions(item,objects)
    return { item, box, points: footprint(wall,item.offsetMm,box.w,box.d) }
  }).sort((a,b) => (a.box.bottom+a.box.h)-(b.box.bottom+b.box.h))
}

type Assembly = { unit: Unit | StorageItem; panel?: Panel }

function support(panel: Panel, objects: Item[]) {
  const w = article(panel.article).w
  const units = objects.filter((u): u is Unit => u.kind === 'unit' && u.mount === 'floor' &&
    u.wallId === panel.wallId && u.offsetMm < panel.offsetMm+w &&
    u.offsetMm+article(u.frame).w > panel.offsetMm)
  if (units.length === 1 && units[0].offsetMm === panel.offsetMm && article(units[0].frame).w === w)
    return units[0]
}

export function movableItem(item: Item, objects: Item[]): Assembly | undefined {
  if (item.kind === 'topPanel') {
    const unit = support(item,objects)
    return unit && { unit, panel:item }
  }
  if (item.kind === 'stand' || item.kind === 'straight') return {unit:item}
  if (item.mount !== 'floor') return
  const panel = objects.find((p): p is Panel => p.kind === 'topPanel' &&
    p.wallId === item.wallId && p.offsetMm === item.offsetMm && support(p,objects) === item)
  return { unit:item, panel }
}

export function slideAssembly({unit,panel}: Assembly, objects: Item[], distance: number, threshold: number, fixed:WallSpan[] = []) {
  const moving = { ...unit, offsetMm:Math.round(unit.offsetMm+distance) }
  const others = panel ? objects.filter(o => o.id !== panel.id) : objects
  const { offsetMm } = snapItem(moving,others,threshold,threshold,fixed)
  return objects.map(o => o.id === unit.id || o.id === panel?.id ? { ...o, offsetMm } : o)
}

export function slideOpening(original: Opening, openings: Opening[], distance: number, threshold: number) {
  const moving = { ...original, offsetMm:Math.round(original.offsetMm+distance) }
  const { offsetMm } = snapOpening(moving,openings,threshold)
  return { ...original, offsetMm }
}

export function planObstacles(room: Project['room'], walls: Wall[]) {
  const points = walls.map(w => w.start)
  const outward = new Map<string,number>()
  for (const p of room.protrusions ?? [])
    points.push(...footprint(walls.find(w => w.id === p.wallId)!,p.offsetMm,p.widthMm,p.depthMm))
  for (const o of room.openings ?? []) {
    const wall = walls.find(w => w.id === o.wallId)!
    const depth = o.kind === 'door' ? o.widthMm / o.leaves * (o.swing === 'in' ? 1 : -1) : 0
    points.push(...footprint(wall,o.offsetMm,o.widthMm,depth))
    if (depth < 0) outward.set(wall.id, Math.max(-depth,outward.get(wall.id) ?? 0))
  }
  return { points, outward }
}
