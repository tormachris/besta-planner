import { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'
import type { Wardrobe } from './wardrobes'

type XYZ = [number, number, number]

// Share the screen's studio highlight map. The room environment provides
// view-dependent reflections without rendering the scene a second time.
function mirror(palette: Materials, color: string) {
  const surface = palette.screen(false).clone()
  surface.color.set(color)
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
  const grain = style === 'panel' ? '' : 'wood'
  const frame = palette.solid(red ? collisionRed : model.rgb, grain)
  const front = style === 'mirror' && !red
    ? mirror(palette, model.frontColor) : palette.solid(red ? collisionRed : model.frontColor, grain)
  const shadow = palette.solid(red ? '#84121b' : '#655e55')
  const plinth = 64, height = h - plinth - 2
  const door = style === 'panel' ? 19 : 18

  function run(left: boolean, start: number, end: number, depth: number, corner: number) {
    const xyz = (u: number, y: number, d: number): XYZ => left ? [d, y, u] : [u, y, d]
    const body = depth - door
    const width = end - start - 18
    piece.box(frame, xyz(start, plinth, 0), xyz(width, h - plinth, body))
    piece.box(frame, xyz(start, 0, 0), xyz(width, plinth, body - 27))
    piece.box(frame, xyz(end - 18, 0, 0), xyz(18, h, body), 1)

    const w = Math.min(495, end - corner - 6)
    const x = end - w - 3
    piece.box(shadow, xyz(x - 2, plinth, body), xyz(w + 4, height, 2))
    const y = plinth + height / 2
    if (style === 'panel') {
      // GRIMO has two recessed panels and a broad rail at hand height.
      piece.box(front, xyz(x, plinth, body + 2), xyz(w, height, door - 10), 1)
      const stile = 80
      for (const edge of [x, x + w - stile]) {
        piece.box(front, xyz(edge, plinth, depth - 8), xyz(stile, height, 8), 1.5)
      }
      for (const [bottom, size] of [[plinth, 92], [y - 95, 190], [h - 94, 92]]) {
        piece.box(front, xyz(x + stile, bottom, depth - 8), xyz(w - stile * 2, size, 8), 1.5)
      }
      if (!left) {
        const knob = palette.solid(red ? '#84121b' : '#353431', 'metal')
        piece.rod(knob, xyz(x + 40, y, depth), xyz(x + 40, y, depth + 15), 8, 8, 12)
        piece.rod(knob, xyz(x + 40, y, depth + 15), xyz(x + 40, y, depth + 23), 15, 14, 16)
      }
    } else if (style === 'mirror') {
      const rail = palette.solid(red ? '#84121b' : '#a9acaf', 'metal')
      piece.box(frame, xyz(x, plinth, body + 2), xyz(w, height, door - 5), 1)
      piece.box(front, xyz(x + 5, plinth + 5, depth - 3), xyz(w - 10, height - 10, 3), 1)
      piece.box(rail, xyz(x + 18, plinth, depth), xyz(5, height / 2, 17), 1)
      piece.box(rail, xyz(x + 18, plinth, depth + 17), xyz(16, height / 2, 4), 1)
    } else {
      const pull = palette.solid(red ? '#84121b' : '#78472c')
      piece.box(front, xyz(x, plinth, body + 2), xyz(w, height, door - 2), 2)
      for (const offset of [-23, 23]) {
        piece.box(pull, xyz(x + 39, y + offset - 4, depth), xyz(14, 8, 17), 2)
      }
      piece.box(pull, xyz(x + 39, y - 27, depth + 17), xyz(14, 54, 6), 2)
    }
  }

  run(false, model.backGapMm ?? 0, rightMm, rightDepth, leftDepth)
  run(true, rightDepth - door, leftMm, leftDepth, rightDepth)
  return piece.assemble()
}
