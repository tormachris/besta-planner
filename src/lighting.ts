import { isCeiling } from './decor'
import { bounds } from './floorGeometry'
import { lampFor } from './lamps'
import type { Decor, Project, Wall } from './types'

export function resizeCeiling(decor: Decor[] | undefined, previous: Wall[], next: Wall[]) {
  if (!decor?.some(isCeiling)) return decor
  const a = bounds(previous.map(w=>w.start)), b = bounds(next.map(w=>w.start))
  return decor.map(o=>isCeiling(o) ? { ...o,
    x:b.left+(o.x-a.left)*b.width/a.width, y:b.top+(o.y-a.top)*b.height/a.height,
  } : o)
}

export function setPower(project:Project, ids:string[], on:boolean):Project {
  const members = new Set(ids)
  const { decor, room } = project
  const toggle = (o:Decor) => o.kind === 'lamp' && members.has(o.id) && (o.on !== false) !== on
  const kitchen = room.areas?.some(a => a.kitchen && members.has(a.id) && (a.kitchenLight !== false) !== on)
  return { ...project,
    decor:decor?.some(toggle) ? decor.map(o=>toggle(o) ? {...o,on} : o) : decor,
    room:kitchen ? {...room, areas:room.areas?.map(a => a.kitchen && members.has(a.id) ? {...a,kitchenLight:on} : a)} : room,
  }
}

export function lampGroup(o:Decor) {
  return isCeiling(o) ? 'ceiling' : o.supportId ? 'surface' : 'floor'
}

// Spot vectors are in the fixture's local coordinates. The floor plan uses
// the same projection as the lighting pass.
export const spotReach = (height:number) => Math.max(0,height) * Math.tan(Math.PI/9)
export const lightHeight = (o:Decor, bottom:number) => bottom+(lampFor(o.lampId)?.emitterY ?? 0)
