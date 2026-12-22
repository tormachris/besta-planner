import * as THREE from 'three'
import { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'
import { openingFinishes, openingLayout } from './openings'
import type { Door, Opening } from './types'

// Keep the horizon at the same physical height across adjacent glazing.
function daylight(opening: Opening) {
  const { widthMm, heightMm, bottomMm } = opening
  const geometry = new THREE.PlaneGeometry(widthMm, heightMm, 1, 16)
  const { position } = geometry.attributes
  const sky = new THREE.Color('#a3cde7')
  const horizon = new THREE.Color('#f5fcff')
  const ground = new THREE.Color('#c1cec8')
  const colors: number[] = []
  for (let i = 0; i < position.count; i++) {
    const dy = position.getY(i) + heightMm / 2 + bottomMm - 1200
    const color = horizon.clone().lerp(dy > 0 ? sky : ground, Math.min(1, Math.abs(dy) / 1150))
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
}

function hardware(piece: Piece, metal: THREE.Material, x: number, y: number, z: number,
  w: number, h: number, door: boolean, left: boolean) {
  const pivot = left ? x : x + w
  const handle = (left ? x + w : x) + (left ? -1 : 1) * (door ? 55 : 30)
  const level = y + (door ? Math.min(h * .58, 1020) : h / 2)
  for (const centre of [y + h * .14, y + h * .86]) {
    piece.rod(metal, [pivot, centre - 33, 6], [pivot, centre + 33, 6], 9)
  }
  if (door) {
    for (const cy of [level, level - 79]) {
      piece.rod(metal, [handle, cy, z], [handle, cy, z + 10], 26)
    }
    const tip = handle + (left ? -115 : 115)
    piece.rod(metal, [handle, level, z + 48], [tip, level, z + 48], 12, 10)
  } else {
    piece.box(metal, [handle - 15, level - 28, z], [30, 56, 10], 4)
    piece.box(metal, [handle - 10, level - 100, z + 38], [20, 110, 22], 6)
  }
  piece.rod(metal, [handle, level, z], [handle, level, z + 52], 12)
}

export function makeOpening(opening: Opening, palette: Materials, red: boolean, thickness: number) {
  const { door, panes, scale, w, h, frame, pw, ph, wood } = openingLayout(opening)
  const glazed = opening.kind === 'window' || opening.glass
  const piece = new Piece()
  const trim = palette.solid(red ? collisionRed : openingFinishes[opening.finish].rgb, wood ? 'wood' : '', .32)
  const metal = palette.solid('#a9acaf', 'metal')
  const base = h - frame - ph
  const depth = thickness + (door ? 10 : 4)
  for (const x of [0, w - frame]) piece.box(trim, [x, 0, -thickness], [frame, h, depth], 2)
  piece.box(trim, [frame, h - frame, -thickness], [w - frame * 2, frame, depth], 2)
  if (!door) {
    piece.box(trim, [frame, 0, -thickness], [w - frame * 2, frame, depth], 2)
    if (opening.bottomMm > 0) piece.box(trim, [0, 0, -15], [w, 24, 78], 3)
  }
  piece.seam(0, 0, depth - thickness, w, h)

  panes.forEach((hinge, i) => {
    const x = frame + i * pw
    const z = door ? -5 : hinge === 'fixed' ? -18 : 1
    const rail = door ? 100 : hinge === 'fixed' ? 18 : 58
    if (glazed) {
      const bottom = rail + (door ? 62 : 0)
      const gw = pw - 2 * rail
      const gh = ph - rail - bottom
      for (const side of [x, x + pw - rail]) {
        piece.box(trim, [side, base, z - 42], [rail, ph, 42], 2)
      }
      piece.box(trim, [x + rail, base, z - 42], [gw, bottom, 42], 2)
      piece.box(trim, [x + rail, base + ph - rail, z - 42], [gw, rail, 42], 2)
      piece.box(palette.glass(false, red), [x + rail, base + bottom, z - 22], [gw, gh, 4])
      piece.seam(x + rail, base + bottom, z, gw, gh)
    } else {
      piece.box(trim, [x, base, z - 42], [pw, ph, 42], 3)
    }
    piece.seam(x, base, z, pw, ph)
    if (hinge !== 'fixed') hardware(piece, metal, x, base, z, pw, ph, door, hinge === 'left')
  })

  const group = piece.assemble()
  // The cutaway walls use baked contact shading. Keep their joinery out of
  // the static shadow map too, so hidden walls never leave floating shadows.
  for (const child of group.children) child.castShadow = false
  group.scale.set(scale, scale, 1)
  group.position.set(opening.offsetMm, opening.bottomMm, 0)
  if (glazed) {
    const outside = daylight(opening)
    outside.userData.sky = true
    outside.position.set(w / 2, h / 2, -thickness)
    outside.scale.set(1 / scale, 1 / scale, 1)
    group.add(outside)
  }
  return group
}

export function makeSwing(door: Door) {
  const group = new THREE.Group()
  const radius = door.widthMm / door.leaves
  const ink = new THREE.MeshBasicMaterial({
    color: '#31556c', side: THREE.DoubleSide, transparent: true, opacity: .8, depthWrite: false,
  })
  for (let i = 0; i < door.leaves; i++) {
    const left = door.leaves === 1 ? door.hinge === 'left' : i === 0
    const mark = new THREE.Group()
    mark.position.x = left ? 0 : door.widthMm
    mark.rotation.x = Math.PI / 2
    mark.scale.set(left ? 1 : -1, door.swing === 'in' ? 1 : -1, 1)
    const arc = new THREE.RingGeometry(Math.max(0, radius - 13), radius, 36, 1, 0, Math.PI / 2)
    const leaf = new THREE.PlaneGeometry(22, radius).translate(0, radius / 2, 0)
    mark.add(new THREE.Mesh(arc, ink), new THREE.Mesh(leaf, ink))
    group.add(mark)
  }
  return group
}
