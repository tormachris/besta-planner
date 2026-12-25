import { Piece } from './furniture3d'
import { openCorner } from './openCorner'
import { collisionRed, type Materials } from './materials3d'
import { wardrobeDoors, type Wardrobe } from './wardrobes'

type XYZ = [number, number, number]

// Share the screen's studio highlight map. The room environment provides
// view-dependent reflections without rendering the scene a second time.
function mirror(palette: Materials) {
  const surface = palette.screen(false).clone()
  surface.color.set('#c9d8de')
  surface.metalness = .7
  surface.emissiveIntensity = .13
  surface.envMapIntensity = 1.5
  return surface
}

// The origin is the wall junction. Build each run from the corner towards
// the exposed end, with the fronts looking into the open side of the L.
export function makeWardrobe(model: Wardrobe, palette: Materials, red: boolean) {
  const { leftMm, rightMm, leftDepth, rightDepth, h, style } = model
  const piece = new Piece()
  const grain = style === 'panel' || (style==='open'&&!model.colorName.startsWith('Fehérre pácolt')) ? '' : 'wood'
  const frame = palette.solid(red ? collisionRed : model.rgb, grain)
  const front = palette.solid(red ? collisionRed : model.frontColor, grain)
  let glass: ReturnType<typeof mirror> | undefined
  const shadow = palette.solid(red ? '#84121b' : '#655e55')
  const pullColor = style === 'plain' ? '#78472c' : style === 'panel' ? '#353431' : '#a9acaf'
  const fittings = palette.solid(red ? '#84121b' : pullColor, style === 'plain' ? '' : 'metal')
  const plinth = 64, height = h - plinth - 2
  const drawerHeight = 188
  const door = style === 'panel' || style === 'oakPanel' ? 19 : 18

  if(style==='open') {
    const oak=palette.solid(red?collisionRed:'#c69b66','wood')
    if(!model.framePair) piece.box(frame,[0,0,0],[leftDepth,h,rightDepth])
    for(const left of [false,true]) {
      const xyz=(u:number,y:number,z:number):XYZ=>left?[z,y,u]:[u,y,z]
      for(const {x,y,z,w,h,d,finish} of openCorner(model,left)){
        if(finish==='rod') piece.rod(fittings,xyz(x,y+12,z+12),xyz(x+w,y+12,z+12),12,12,12)
        else piece.box(finish==='oak'?oak:frame,xyz(x,y,z),xyz(w,h,d))
      }
    }
    return piece.assemble()
  }

  function run(left: boolean, start: number, end: number, depth: number) {
    const xyz = (u: number, y: number, d: number): XYZ => left ? [d, y, u] : [u, y, d]
    const body = depth - door
    const width = end - start - 18
    piece.box(frame, xyz(start, plinth, 0), xyz(width, h - plinth, body))
    piece.box(frame, xyz(start, 0, 0), xyz(width, plinth, body - 27))
    piece.box(frame, xyz(end - 18, 0, 0), xyz(18, h, body), 1)

    const doors = wardrobeDoors(model, left)
    const first = doors[0], last = doors[doors.length - 1]
    piece.box(shadow, xyz(first.x - 2, plinth, body), xyz(last.x + last.w - first.x + 4, height, 2))
    const y = plinth + height / 2
    for (const [i, leaf] of doors.entries()) {
      const { x, w, style, pull, drawers = 0, doubleDrawers } = leaf
      const paneled = style === 'panel' || style === 'oakPanel'
      const bottom = plinth + drawers * drawerHeight
      const leafHeight = height - drawers * drawerHeight
      if (drawers && !(doubleDrawers && doors[i - 1]?.doubleDrawers)) {
        // The middle pair of mirrors shares a single full-width stack.
        const next = doors[i + 1]
        const span = doubleDrawers ? next.x + next.w - x : w
        for (let j = 0; j < drawers; j++) {
          const base = plinth + j * drawerHeight
          piece.box(front, xyz(x, base, body + 2), xyz(span, drawerHeight - 3, door - 2), 1)
          piece.box(fittings, xyz(x + span / 2 - 80, base + drawerHeight - 24, depth), xyz(160, 12, 21))
        }
      }

      if (paneled) {
        // Keep the bevel on the slab and use square rails for the recessed panels.
        piece.box(front, xyz(x, bottom, body + 2), xyz(w, leafHeight, door - 10), 1)
        const stile = style === 'panel' ? 80 : 64
        for (const edge of [x, x + w - stile]) {
          piece.box(front, xyz(edge, bottom, depth - 8), xyz(stile, leafHeight, 8))
        }
        const panels = style === 'panel' ? 2 : 5
        for (let j = 0; j <= panels; j++) {
          const rail = style === 'oakPanel' ? stile : j === 0 || j === panels ? 92 : 190
          const base = bottom + (leafHeight - rail) * j / panels
          piece.box(front, xyz(x + stile, base, depth - 8), xyz(w - stile * 2, rail, 8))
        }
      } else if (style === 'mirror') {
        piece.box(frame, xyz(x, bottom, body + 2), xyz(w, leafHeight, door - 5), 1)
        const surface = red ? frame : (glass ??= mirror(palette))
        piece.box(surface, xyz(x + 5, bottom + 5, depth - 3), xyz(w - 10, leafHeight - 10, 3), 1)
      } else {
        piece.box(front, xyz(x, bottom, body + 2), xyz(w, leafHeight, door - 2), 2)
      }

      if (pull === 'none') continue
      const at = (inset: number, width = 0) => pull === 'start' ? x + inset : x + w - inset - width
      if (paneled) {
        piece.rod(fittings, xyz(at(40), y, depth), xyz(at(40), y, depth + 15), 8, 8, 12)
        piece.rod(fittings, xyz(at(40), y, depth + 15), xyz(at(40), y, depth + 23), 15, 14, 16)
      } else if (style === 'plain') {
        for (const offset of [-23, 23]) {
          piece.box(fittings, xyz(at(39, 14), y + offset - 4, depth), xyz(14, 8, 17))
        }
        piece.box(fittings, xyz(at(39, 14), y - 27, depth + 17), xyz(14, 54, 6), 2)
      } else {
        piece.box(fittings, xyz(at(18, 5), bottom, depth), xyz(5, y - bottom, 17))
        piece.box(fittings, xyz(at(18, 16), bottom, depth + 17), xyz(16, y - bottom, 4))
      }
    }
  }

  run(false, model.backGapMm ?? 0, rightMm, rightDepth)
  run(true, rightDepth - door, leftMm, leftDepth)
  return piece.assemble()
}
