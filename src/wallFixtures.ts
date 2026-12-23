import { radiatorSize } from './radiators'
import { centreOnWall } from './wallBounds'
import type { Decor, DecorKind, Room, Wall } from './types'

export const airConditionerSize = {w:798,h:299,d:245} as const
export const isWallFixture = (kind:DecorKind) => kind==='radiator' || kind==='ac'

export function airConditionerBottom(ceiling:number, gap=150) {
  return Math.max(0,ceiling-airConditionerSize.h-Math.max(0,gap))
}

export function resizeWallFixtures(decor:Decor[]|undefined, previous:Room, next:Room, walls:Wall[]) {
  if (!decor?.some(o=>isWallFixture(o.kind))) return decor
  return decor.map(o=>{
    if (!isWallFixture(o.kind)) return o
    const before = previous.walls.find(w=>w.id===o.wallId)!
    const after = walls.find(w=>w.id===o.wallId)!
    const {w,h,d} = o.kind==='ac' ? airConditionerSize : radiatorSize(o)
    const offset = Math.round((o.x-w/2)*after.lengthMm/before.lengthMm)
    // Keep a radiator centred under the same window and an AC at its ceiling offset.
    const aligned = o.kind==='radiator' && previous.openings?.find(v=>v.wallId===o.wallId && v.kind==='window' &&
      v.bottomMm>=o.y+h && v.offsetMm+v.widthMm/2===o.x)
    const frame = aligned && next.openings?.find(v=>v.id===aligned.id)
    const x = frame ? frame.offsetMm+frame.widthMm/2 : offset+w/2
    const y = o.kind==='ac' ? airConditionerBottom(next.ceilingHeightMm,previous.ceilingHeightMm-o.y-h) : o.y
    return {...o,x:centreOnWall(x,w,d,after,walls),y}
  })
}
