import { centreOnWall } from './wallBounds'
import type { Decor, Room, Wall } from './types'

// Purmo Compact C22, Hungarian catalogue pp. 8–9, 12. Dimensions in millimetres.
export const radiatorLengths = [400,500,600,700,800,900,1000,1100,1200,1400,1600,1800,2000,2300,2600,3000]
export const radiatorHeights = [300,450,500,550,600,900]
export const RADIATOR_DEPTH = 102
export const RADIATOR_GAP = 31
export const RADIATOR_FLOOR = 100
const projection = RADIATOR_GAP + RADIATOR_DEPTH

export function radiatorSize(o:Decor) {
  return {w:o.lengthMm!,h:o.heightMm!,d:projection}
}

export function radiatorBottom(y:number, height:number, ceiling:number) {
  return Math.max(RADIATOR_FLOOR,Math.min(Math.round(y),ceiling-height))
}

export function radiatorCentre(x:number, length:number, wall:Wall, walls:Wall[]) {
  return centreOnWall(x,length,projection,wall,walls)
}

export function resizeRadiators(decor:Decor[]|undefined, previous:Room, next:Room, walls:Wall[]) {
  if (!decor?.some(o=>o.kind==='radiator')) return decor
  return decor.map(o=>{
    if (o.kind!=='radiator') return o
    const before = previous.walls.find(w=>w.id===o.wallId)!
    const after = walls.find(w=>w.id===o.wallId)!
    const half = o.lengthMm!/2
    // Keep a centred panel aligned even when the window is part of a group.
    const aligned = previous.openings?.find(v=>v.wallId===o.wallId && v.kind==='window' &&
      v.bottomMm>=o.y+o.heightMm! && v.offsetMm+v.widthMm/2===o.x)
    const frame = aligned && next.openings?.find(v=>v.id===aligned.id)
    const x = frame ? frame.offsetMm+frame.widthMm/2 : Math.round((o.x-half)*after.lengthMm/before.lengthMm)+half
    return {...o,x:radiatorCentre(x,o.lengthMm!,after,walls)}
  })
}
