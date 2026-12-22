import * as THREE from 'three'
import { curtainFolds, RAIL_DEPTH, RAIL_HEIGHT, type CurtainLayout } from './curtains'
import { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'

type Panel = CurtainLayout['panels'][number]

// One continuous sheet per panel. The pleats are pinned at the top and drift
// slightly towards the hem. Vertex shading keeps the folds visible in flat light.
function drape(panel: Panel, folds: number) {
  const { x, w, top, bottom, z, sheer } = panel
  const height = top - bottom
  const band = Math.min(42, height * .08)
  const rows = [0, band, band * 1.1, height * .48, height - band * 1.1, height - band, height]
  const columns = folds * 8
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows.length - 1)
  const { position } = geometry.attributes
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let col = 0; col <= columns; col++) {
    const u = col / columns
    const wave = Math.sin(col * Math.PI / 4)
    const drift = Math.sin(u * Math.PI) * Math.sin(col * .27) * Math.min(12, .12 * w / folds)
    for (let row = 0; row < rows.length; row++) {
      const i = row * (columns + 1) + col
      const t = rows[row] / height
      const seam = row < 2 || row >= rows.length - 2
      const lift = t * t * Math.abs(wave) * Math.min(band * .1, 3)
      position.setXYZ(i, x + w * u + drift * t, top - rows[row] + lift, z + wave * (12 + t * 3))
      const shade = (.82 + .18 * wave) * (seam ? .87 : 1)
      colors.setXYZW(i, shade, shade, shade, sheer && !seam ? .72 - wave * .12 : 1)
    }
  }
  geometry.setAttribute('color', colors)
  geometry.computeVertexNormals()
  return geometry
}

export function makeCurtains(layout: CurtainLayout, palette: Materials, red: boolean) {
  const { x, w, gap, ceiling, panels } = layout
  const piece = new Piece()
  const plastic = palette.solid(red ? collisionRed : '#fafaf7', '', .25)
  const recess = palette.solid(red ? '#962c27' : '#899199')
  const base = ceiling - RAIL_HEIGHT
  const lip = RAIL_HEIGHT - 5
  piece.box(plastic, [x, ceiling - 5, gap], [w, 5, RAIL_DEPTH])
  for (const [offset, depth] of [[0, 15], [23, 32], [63, RAIL_DEPTH - 63]]) {
    piece.box(plastic, [x, base, gap + offset], [w, lip, depth])
  }
  for (const slot of [19, 59]) {
    const z = gap + slot - 4
    piece.box(recess, [x, ceiling - 7, z], [w, 2, 8])
    for (const end of [x, x + w - 4]) piece.box(plastic, [end, base, z], [4, lip - 2, 8])
  }

  const fabrics = new Map<string, THREE.MeshStandardMaterial>()
  for (const panel of panels) {
    if (panel.w <= 0 || panel.top <= panel.bottom) continue
    const folds = curtainFolds(panel.w, panel.open)
    const pitch = panel.w / folds
    const width = Math.min(9, pitch * .3)
    for (let i = 0; i <= folds; i++) {
      const left = panel.x + i * (panel.w - width) / folds
      piece.box(plastic, [left, panel.top - 1, panel.z - 3], [width, ceiling - 6 - panel.top, 6])
    }
    const color = red ? collisionRed : panel.rgb
    const key = color + panel.sheer
    if (!fabrics.has(key)) {
      fabrics.set(key, new THREE.MeshStandardMaterial({
        color, vertexColors: true, roughness: 1, side: THREE.DoubleSide,
        transparent: panel.sheer, opacity: panel.sheer ? .74 : 1, depthWrite: !panel.sheer,
        forceSinglePass: true,
      }))
    }
    piece.part(fabrics.get(key)!, drape(panel, folds))
  }
  const group = piece.assemble()
  // Like the windows, this wall can disappear after the shadow map is baked.
  for (const mesh of group.children) mesh.castShadow = false
  return group
}
