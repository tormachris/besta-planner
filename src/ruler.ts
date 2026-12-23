import { direction, isCeiling, outline, rotatePoint, type PlacedDecor } from './decor'
import { protrusionPoints } from './floorGeometry'
import { couchFootprints, footprint } from './geometry'
import { dimensions } from './model'
import { placedWardrobes, wardrobeSpans } from './wardrobes'
import type { Point, Project, Wall } from './types'

export type RulerPoint = Point & {z:number}
export const measureDistance = (a:RulerPoint,b:RulerPoint) => Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)

// Prefer a corner within reach over a slightly closer point on either edge.
export function snapToEdges(point:Point, paths:Point[][], radius:number):Point {
  let nearest:Point|undefined
  let best=radius*radius
  function consider(x:number,y:number) {
    const d=(point.x-x)**2+(point.y-y)**2
    if(d<=best) {
      nearest={x,y}
      best=d
    }
  }
  for(const path of paths) for(const p of path) consider(p.x,p.y)
  if(nearest) return nearest
  for(const path of paths) {
    let a=path[path.length-1]
    for(const b of path) {
      const dx=b.x-a.x,dy=b.y-a.y
      const t=((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy)
      if(t>0 && t<1) consider(a.x+t*dx,a.y+t*dy)
      a=b
    }
  }
  return nearest??point
}

export function planEdges(project:Project,walls:Wall[],placed:PlacedDecor[],lighting:boolean) {
  const paths=[walls.map(w=>w.start), ...couchFootprints(project.couch)]
  for(const p of project.room.protrusions??[]) paths.push(protrusionPoints(p,walls))
  for(const a of project.room.areas??[]) paths.push(a.points)
  for(const o of project.room.openings??[]) {
    const wall=walls.find(w=>w.id===o.wallId)!
    paths.push(footprint(wall,o.offsetMm,o.widthMm,0).slice(0,2))
  }
  for(const o of project.objects) {
    const {w,d}=dimensions(o,project.objects)
    paths.push(footprint(walls.find(w=>w.id===o.wallId)!,o.offsetMm,w,d))
  }
  for(const p of placedWardrobes(project,walls)) paths.push(p.outline)
  for(const p of placed) if(lighting || !isCeiling(p.item)) paths.push(outline(p))
  return paths
}

export function wallEdges(project:Project,walls:Wall[],wall:Wall,placed:PlacedDecor[]) {
  const paths:Point[][]=[]
  const height=project.room.ceilingHeightMm
  function box(x:number,bottom:number,w:number,h:number) {
    const y=height-bottom-h
    paths.push([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}])
  }
  box(0,0,wall.lengthMm,height)
  for(const o of project.room.protrusions??[]) if(o.wallId===wall.id) box(o.offsetMm,0,o.widthMm,height)
  for(const o of project.room.openings??[]) if(o.wallId===wall.id) box(o.offsetMm,o.bottomMm,o.widthMm,o.heightMm)
  const supports=new Set<string>()
  for(const o of project.objects) if(o.wallId===wall.id) {
    const {w,h,bottom,legs}=dimensions(o,project.objects)
    box(o.offsetMm,bottom-legs,w,h+legs)
    supports.add(o.id)
  }
  for(const span of wardrobeSpans(placedWardrobes(project,walls),wall.id)) box(span.x,0,span.w,span.top)
  for(const p of placed) if(p.item.wallId===wall.id || (p.item.supportId && supports.has(p.item.supportId))) {
    const x=rotatePoint(p.x-wall.start.x,p.y-wall.start.y,-direction(wall)).x
    const a=p.item.rotationDeg*Math.PI/180
    const w=p.product?.plant ? Math.hypot(Math.cos(a)*p.w,Math.sin(a)*p.d) : Math.abs(Math.cos(a)*p.w)+Math.abs(Math.sin(a)*p.d)
    box(x-w/2,p.bottom,w,p.h)
  }
  return paths
}
