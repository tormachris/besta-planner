import type { Wall } from './types'

// Leave space for the front corners at acute wall junctions. Keep an
// oversized item centred and let the usual collision flag show the issue.
export function centreOnWall(x:number, length:number, depth:number, wall:Wall, walls:Wall[]) {
  const previous = walls[(walls.findIndex(w=>w.id===wall.id)+walls.length-1)%walls.length]
  const inset = (angle:number) => angle>=90 ? 0 : Math.ceil(depth/Math.tan(angle*Math.PI/180)-1e-6)
  const min = length/2+inset(previous.angleDeg)
  const max = wall.lengthMm-length/2-inset(wall.angleDeg)
  return max<min ? wall.lengthMm/2 : Math.max(min,Math.min(max,x))
}
