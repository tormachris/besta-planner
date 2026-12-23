import { centreOnWall } from './wallBounds'
import type { Decor, Wall } from './types'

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
