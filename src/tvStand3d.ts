import * as THREE from 'three'
import { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'
import { tvStandLayout } from './tvStandLayout'
import type { TvStand } from './tvStands'

// Front and side screens use the same open steel grid. All wires share
// one opaque draw call with the frame, including in the shadow pass.
function screen(piece:Piece, material:THREE.Material, x:number, y:number, z:number,
  width:number, height:number, side:boolean, grille:boolean) {
  function bar(u:number, v:number, w:number, h:number) {
    if (side) piece.box(material, [x, y + v, z + u], [3, h, w])
    else piece.box(material, [x + u, y + v, z], [w, h, 3])
  }
  const pitch = grille ? 22 : 17
  const thickness = grille ? 11 : 3
  const count = Math.floor(width / pitch)
  for (let i = 1; i <= count; i++) bar(width * i / (count + 1) - thickness / 2, 0, thickness, height)
  if (!grille) for (let v = 8; v < height - 3; v += pitch) bar(0, v, width, 3)
}

export function makeTvStand(model:TvStand, palette:Materials, red:boolean) {
  const piece = new Piece()
  for (const part of tvStandLayout(model)) {
    const { x, z, w, h, d, detail, finish } = part
    const y = model.h - part.y - h
    const dark = detail === 'back' || detail === 'caster' || finish === 'metal'
    const color = red ? (dark ? '#8a1519' : collisionRed) : part.color
    const texture = finish === 'wood' || finish === 'metal' ? finish : ''
    const surface = palette.solid(color, texture, finish === 'gloss' ? .82 : .1)
    const cx = x + w / 2, cy = y + h / 2, cz = z + d / 2
    switch (detail) {
      case 'back': {
        const shade = '#' + new THREE.Color(color).multiplyScalar(.54).getHexString()
        piece.box(palette.solid(shade), [x, y, z], [w, h, d])
        break
      }
      case 'round':
        piece.rod(surface, [cx, y, cz], [cx, y + h, cz], w / 2, w / 2, 12)
        break
      case 'caster': {
        const r = h * .38
        piece.rod(surface, [cx, y + r, cz - 11], [cx, y + r, cz + 11], r, r, 16)
        piece.box(surface, [cx - 9, y + r, cz - 14], [18, h - r, 28], 2)
        break
      }
      case 'splayed': {
        const leg = new THREE.CylinderGeometry(w / 2, w / 3, h, 12)
        const slope = (at:number, middle:number) => (at < middle ? 1 : -1) * 26 / h
        leg.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, slope(cx, model.w/2), slope(cz, model.d/2), 0, 0))
        piece.part(surface, leg.translate(cx, cy, cz))
        break
      }
      case 'sideMesh':
        for (const edge of [z, z + d - w]) piece.box(surface, [x, y, edge], [w, h, w])
        screen(piece, surface, cx - 1.5, y, z + w, d - w * 2, h, true, false)
        break
      case 'mesh':
      case 'grille':
        screen(piece, surface, x, y, z, w, h, false, detail === 'grille')
        break
      case 'glass':
        piece.box(palette.glass(false, red), [x, y, z], [w, h, d], 1)
        break
      case 'band':
      case 'vertical':
      case 'horizontal': {
        piece.box(surface, [x, y, z], [w, h, d - 6])
        const horizontal = detail === 'horizontal'
        const span = horizontal ? h : w
        const count = Math.round(span / (detail === 'band' ? 28 : 18))
        const size = span / count
        for (let i = 0; i < count; i++) {
          const at = i * size + 2
          if (horizontal) piece.box(surface, [x, y + at, z + d - 6], [w, size - 4, 6])
          else piece.box(surface, [x + at, y, z + d - 6], [size - 4, h, 6])
        }
        if (detail === 'band') {
          const strip = palette.solid(red ? collisionRed : '#ffe4ad')
          piece.box(strip, [x, y + h - 7, z + d], [w, 7, 4])
        }
        break
      }
      case 'knob':
        piece.rod(surface, [cx, cy, z], [cx, cy, z + d - 10], 8, 8, 12)
        piece.rod(surface, [cx, cy, z + d - 10], [cx, cy, z + d], 15, 14, 16)
        break
      case 'bar':
        for (const at of [x + 14, x + w - 24]) piece.box(surface, [at, cy - 5, z], [10, 10, d - 9])
        piece.box(surface, [x, y, z + d - 9], [w, h, 9], 2)
        break
      case 'tab':
        piece.box(surface, [x, y + h - 4, z], [w, 4, d - 4])
        piece.box(surface, [x, y, z + d - 4], [w, h, 4], 1)
        break
      default: {
        const radius = detail === 'front' ? 2 : model.base === 'casters' ? 6 : part.y === 0 ? 1 : 0
        piece.box(surface, [x, y, z], [w, h, d], radius)
      }
    }
  }
  return piece.assemble()
}
