import * as THREE from 'three'
import type { PlacedDecor } from './decor'
import type { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'

// The satin cover bows out midway up the front and rolls around both ends.
function cover(w: number, h: number, front: number) {
  const panel = new THREE.BoxGeometry(w, h - 64, 42, 4, 6, 1)
  const positions = panel.attributes.position
  const columns = [-w / 2, -w / 2 + 4, 0, w / 2 - 4, w / 2]
  for (let i = 0; i < positions.count; i++) {
    const t = positions.getY(i) / (h - 64) + .5
    const x = columns[Math.round(positions.getX(i) * 4 / w + 2)]
    const edge = Math.abs(x) === w / 2
    const z = positions.getZ(i) > 0
      ? front - 32 * (t - .5) ** 2 - (edge ? 4 : 0)
      : front - 42
    positions.setXYZ(i, x, 64 + t * (h - 64), z)
  }
  panel.computeVertexNormals()
  return panel
}

export function airConditioner(piece: Piece, palette: Materials, {w,h,d}: PlacedDecor, red: boolean) {
  const satin = palette.solid(red ? collisionRed : '#f7f8f8', '', .32)
  const recess = palette.solid(red ? '#76121a' : '#656b70')
  const trim = palette.solid(red ? '#bd1f27' : '#cdd2d5')
  const left = -w / 2, back = -d / 2, front = d / 2
  piece.box(satin, [left + 2, 0, back], [w - 4, h - 12, d - 40], 5)
  piece.part(satin, cover(w, h, front))

  // The recessed filter sits under a slotted intake, visible from above.
  const span = w - 88, depth = 158
  piece.box(recess, [-span / 2, h - 12, back + 20], [span, 3, depth])
  for (const x of [left + 2, span / 2])
    piece.box(satin, [x, h - 13, back + 4], [42, 13, d - 46])
  piece.box(satin, [-span / 2, h - 13, back + 4], [span, 13, 16])
  piece.box(satin, [-span / 2, h - 13, back + 178], [span, 13, 25])
  for (let i = 1; i < 32; i++)
    piece.box(satin, [-span / 2 + i * span / 32 - 4, h - 8, back + 20], [8, 8, depth])
  for (const z of [72, 125])
    piece.box(satin, [-span / 2, h - 9, back + z - 4], [span, 8, 8])

  // The closed 627 mm vane slopes back toward the underside. The controls
  // follow the same slope on the wider right-hand end cap.
  const slope = new THREE.Matrix4().makeShear(0, 0, 0, .2, 0, 0)
  function lower(material: THREE.Material, x: number, y: number, width: number, height: number, offset = 0) {
    const depth = 38 + offset
    const part = new THREE.BoxGeometry(width, height, depth)
    part.translate(left + x + width / 2, y + height / 2, front - 21 + offset - depth / 2)
    piece.part(material, part.applyMatrix4(slope))
  }
  lower(recess, 6, 3, w - 12, 65, -7)
  lower(satin, 2, 1, 46, 60)
  lower(satin, 50, 2, 627, 59)
  lower(satin, 679, 1, 117, 60)
  lower(trim, 711, 2, 38, 18, 1.5)
  function mark(geometry: THREE.BufferGeometry, x: number, y: number) {
    piece.part(recess, geometry.translate(left + x, y, front - 19).applyMatrix4(slope))
  }
  for (let i = 0; i < 3; i++) {
    const diamond = new THREE.PlaneGeometry(1, 1).rotateZ(Math.PI / 4).scale(4, 7, 1)
    mark(diamond.translate(0, 5, 0).rotateZ(i * 2 * Math.PI / 3), 721, 40)
  }
  mark(new THREE.PlaneGeometry(33, 3), 750, 44)
  mark(new THREE.PlaneGeometry(22, 3), 745, 37)
  for (const y of [10, 20]) mark(new THREE.CircleGeometry(2.5, 8), 762, y)
}
