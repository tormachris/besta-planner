import * as THREE from 'three'
import type { PlacedDecor } from './decor'
import type { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'
import { RADIATOR_GAP } from './radiators'

// A single pressed sheet with 30 water channels per metre. The grooves
// taper out at both ends where the channels join the horizontal headers.
function panel(span: number, h: number, front: number, channels: number) {
  const columns = (channels - 1) * 4
  const sheet = new THREE.PlaneGeometry(span, h, columns, 3)
  const vertices = sheet.attributes.position
  const rows = [h - 8, h - 34, 34, 8]
  for (let i = 0; i < vertices.count; i++) {
    const row = Math.floor(i / (columns + 1))
    const column = i % (columns + 1)
    const groove = (row === 1 || row === 2) && (column % 4 === 1 || column % 4 === 2)
    vertices.setY(i, rows[row])
    vertices.setZ(i, groove ? front - 6 : front)
  }
  sheet.computeVertexNormals()
  return sheet
}

// Leave alternate strips open over the recessed convector. Reusing the
// indexed plane keeps even a 3 m grille to two triangles per bar.
function grille(width: number, depth: number) {
  const bars = Math.round(width / 14)
  const top = new THREE.PlaneGeometry(width, depth, 2 * bars - 1)
  const indices = []
  for (let i = 0; i < 2 * bars; i += 2) {
    const next = i + 2 * bars
    indices.push(i, next, i + 1, i + 1, next, next + 1)
  }
  top.setIndex(indices)
  return top.rotateX(-Math.PI / 2)
}

export function radiator(piece: Piece, palette: Materials, { w, h, d }: PlacedDecor, red: boolean) {
  const enamel = palette.solid(red ? collisionRed : '#f6f7f5', '', .46)
  const core = palette.solid(red ? '#84121b' : '#60656a')
  const metal = palette.solid(red ? '#b41920' : '#bcc1c5', 'metal')
  const wall = -d / 2, back = wall + RADIATOR_GAP, front = d / 2
  const depth = front - back, axis = (back + front) / 2
  const channels = Math.round(w * .03), span = w - w / channels
  const left = -span / 2
  piece.box(enamel, [left, 0, back], [span, h, 13])
  // Recess the dark convector so it doesn't bleed through the pressed
  // sheet at room-scale camera distances on lower-precision depth buffers.
  piece.box(core, [left, 8, back + 13], [span, h - 16, depth - 13 - 29])
  piece.part(enamel, panel(span, h, front, channels))
  for (const y of [0, h - 8]) piece.box(enamel, [left, y, front - 13], [span, 8, 13])
  piece.part(enamel, grille(span, depth - 26).translate(0, h, axis))
  piece.box(enamel, [left, h - 8, axis - 2], [span, 7, 4])

  // The left and right covers carry the four side connections.
  const side = w / 2 - 8, edge = side - span / 2
  for (const sign of [-1, 1]) {
    piece.box(enamel, [sign < 0 ? -side : -left, 0, back], [edge, h, depth])
    const x = sign * side
    for (const y of [25, h - 25]) {
      piece.rod(metal, [x, y, axis], [x + sign * 3, y, axis], 14, 14, 12)
      piece.rod(enamel, [x + sign * 3, y, axis], [x + sign * 8, y, axis], 11, 11, 6)
    }
  }
  const inset = w / 2 - 133
  for (const x of w >= 1800 ? [-inset, 0, inset] : [-inset, inset]) {
    piece.box(metal, [x - 12, 50, wall], [24, h - 100, 4])
    for (const y of [65, h - 74]) piece.box(metal, [x - 11, y, wall + 4], [22, 9, RADIATOR_GAP - 4])
  }
}
