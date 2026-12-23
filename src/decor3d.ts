import * as THREE from 'three'
import { lampFor } from './lamps'
import { makePlant } from './plants3d'
import { makeLamp } from './lamps3d'
import { airConditioner } from './airConditioner3d'
import { radiator } from './radiator3d'
import { baseHeight, plateHeight, speakerStand, standPost } from './speakerStands'
import { tvSize, type PlacedDecor } from './decor'
import { Piece } from './furniture3d'
import { collisionRed, Materials } from './materials3d'
import type { Product } from './types'

type XYZ = [number, number, number]
const { sin, cos, PI, exp } = Math
const dark = '#84121b'

// Millimetres, centred on the footprint, with +Z towards the viewer.
function television(piece: Piece, palette: Materials, { item, w, h }: PlacedDecor, red: boolean) {
  const { panelD, panelH, standW, standD, standH } = tvSize(item.inches!, !!item.wallId)
  const rim = palette.solid(red ? dark : '#202127', 'metal')
  const plastic = palette.solid(red ? collisionRed : '#282931')
  const base = h - panelH
  const lip = Math.min(7, panelH * .017)
  const face = panelD / 2
  // The OLED glass is thin above the lower electronics enclosure.
  piece.box(rim, [-w / 2, base, face - 7], [w, panelH, 6], 1.6)
  piece.box(palette.screen(red), [-w / 2 + lip, base + lip * 1.6, face - 1],
    [w - 2 * lip, panelH - lip * 2.6, 1])
  piece.box(plastic, [-w * .415, base + lip, -face], [w * .83, panelH * .45, panelD - 7], 6)
  piece.box(rim, [-w * .046, base, face - 2], [w * .092, lip, 3], 1)
  if (item.wallId) return
  const stand = palette.solid(red ? dark : '#4e4f56', 'metal')
  const thickness = Math.min(14, standH / 3)
  piece.box(stand, [-standW / 2, 0, -standD / 2], [standW, thickness, standD], 4)
  piece.box(rim, [-standW * .31, thickness, -face], [standW * .62, standH - thickness, panelD], 4)
  piece.box(stand, [-standW * .46, thickness, face - 6], [standW * .92, standH * .3, 10], 2, -.3)
}

function speaker(piece: Piece, palette: Materials, p: PlacedDecor, red: boolean) {
  const { item } = p
  const stand = speakerStand(item)
  const { w, h, d } = stand?.body ?? p
  const lift = stand?.height ?? 0
  const tall = item.kind === 's809', sub = item.kind === 's810'
  const walnut = palette.solid(red ? collisionRed : '#926240', 'wood')
  const grille = palette.solid(red ? '#cc1925' : '#59585b', 'fabric')
  const rubber = palette.solid(red ? dark : '#292728')
  if (stand) {
    const { base, posts, plate } = stand
    const metal = palette.solid(red ? dark : '#23242a', 'metal')
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const a = x * (base.w / 2 - 22), b = z * (base.d / 2 - 22)
      piece.rod(rubber, [a, 0, b], [a, 6, b], 12)
    }
    piece.box(metal, [-base.w / 2, 6, -base.d / 2], [base.w, baseHeight - 6, base.d], 3)
    for (const x of posts) {
      const top = lift - plateHeight
      piece.box(metal, [x - standPost.w / 2, baseHeight, -standPost.d / 2],
        [standPost.w, top - baseHeight, standPost.d], 4)
      // Recessed cable channel on the back of each post.
      piece.box(rubber, [x - 11, baseHeight + 20, -standPost.d / 2 - 1],
        [22, top - baseHeight - 40, 2], 1)
    }
    piece.box(metal, [-plate.w / 2, lift - plateHeight, -plate.d / 2], [plate.w, plateHeight, plate.d], 2)
  }
  const foot = tall ? 26 : sub ? 12 : 4
  const gap = tall ? 42 : sub ? 28 : 0
  const left = -w / 2, front = d / 2
  const bottom = lift + foot
  piece.box(walnut, [left, bottom, -front], [w, h - foot, d - 11], 4)
  piece.box(rubber, [left + 3, bottom + gap + 3, front - 11], [w - 6, h - foot - gap - 6, 3], 1)
  piece.pad(grille, [left + 1, bottom + gap, front - 8], [w - 2, h - foot - gap, 8], [6, 6, 4])
  if (gap) {
    piece.box(walnut, [left, foot, front - 12], [w, gap, 12], 2)
    if (tall) piece.box(rubber, [-w * .31, foot + 17, front - 1], [w * .62, 12, 2], 1)
  }
  for (const sign of [-1, 1]) {
    const z = sign * (d / 2 - 30)
    if (tall) piece.box(rubber, [left, 10, z - 10], [w, 16, 20], 3)
    for (const x of [left + 15, -left - 15]) {
      piece.rod(rubber, [x, lift, z], [x, tall ? 10 : bottom, z], 10)
    }
  }
  const inset = Math.min(70, h * .22)
  piece.box(rubber, [-33, bottom + 28, -front], [66, inset, 1])
}

// Round-shouldered tabletops and seating use a loft of horizontal rings.
// Only the UV seam needs duplicate vertices.
function loft(rings: number, slices: number, point: (t: number, angle: number) => XYZ) {
  const mesh = new THREE.BufferGeometry()
  const positions: number[] = [], uv: number[] = [], faces: number[] = []
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= slices; j++) {
      const t = i / rings, u = j / slices
      positions.push(...point(t, u * 2 * PI))
      uv.push(u, t)
      if (!i || !j) continue
      const k = i * (slices + 1) + j
      faces.push(k - slices - 2, k - 1, k, k - slices - 2, k, k - slices - 1)
    }
  }
  mesh.setIndex(faces)
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  mesh.computeVertexNormals()
  const normals = mesh.attributes.normal
  for (let k = 0; k < normals.count; k += slices + 1) {
    const v = new THREE.Vector3().fromBufferAttribute(normals, k)
    v.add(new THREE.Vector3().fromBufferAttribute(normals, k + slices)).normalize()
    normals.setXYZ(k, v.x, v.y, v.z)
    normals.setXYZ(k + slices, v.x, v.y, v.z)
  }
  return mesh
}

// The struts are flat steel sections, with level cuts at the floor and hub.
function spiderBase(piece: Piece, metal: THREE.Material, chair: boolean) {
  const y1 = chair ? 35 : 0, y2 = chair ? 313 : 530
  const spread = chair ? 230 : 360
  piece.rod(metal, [0, y2 - 16, 0], [0, chair ? 390 : 659, 0], chair ? 24 : 38)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const bar = new THREE.BoxGeometry(1, y2 - y1, chair ? 9 : 19)
      const points = bar.attributes.position
      for (let i = 0; i < points.count; i++) {
        const top = points.getY(i) > 0
        points.setX(i, points.getX(i) * (chair ? top ? 46 : 14 : 54))
      }
      bar.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -(spread - 20) * Math.SQRT2 / (y2 - y1), 0, 0, 0))
      bar.rotateY(Math.atan2(-z, x)).translate((spread + 20) * x / 2, (y2 + y1) / 2, (spread + 20) * z / 2)
      bar.computeVertexNormals()
      piece.part(metal, bar)
      if (chair) piece.rod(metal, [x * spread, 0, z * spread], [x * spread, y1 + 4, z * spread], 6)
    }
  }
}

function table(piece: Piece, palette: Materials, { item, w, d, h }: PlacedDecor, red: boolean) {
  const black = palette.solid(red ? dark : '#2d2e31', 'metal')
  const frame = palette.solid(red ? dark : '#27282c')
  const ceramic = palette.solid(red ? collisionRed : '#989a9e', 'stone')
  spiderBase(piece, black, false)
  piece.box(black, [-330, 635, -305], [660, 45, 610], 4)
  piece.box(frame, [-w / 2 + 79, 680, -290], [w - 158, 44, 580], 4)
  for (const z of [-1, 1]) {
    piece.box(black, [-w / 2 + 82, 668, z * 290 - 8], [w - 164, 55, 16], 4)
  }
  piece.pad(frame, [-w / 2, h - 36, -d / 2], [w, 32, d], [54, 4, 54])
  piece.pad(ceramic, [-w / 2, h - 4, -d / 2], [w, 4, d], [54, 2, 54])
  for (const x of item.extended ? [-200, 200] : [0]) {
    piece.box(frame, [x - 1.4, h - 4, -d / 2], [2.8, 4.1, d])
  }
}

const signedPower = (x: number, power: number) => Math.sign(x) * Math.abs(x) ** power

function chair(piece: Piece, palette: Materials, red: boolean) {
  const metal = palette.solid(red ? dark : '#222327', 'metal')
  const leather = palette.solid(red ? collisionRed : '#56555a', '', .42)
  const piping = palette.solid(red ? dark : '#39383e', '', .25)
  spiderBase(piece, metal, true)
  piece.rod(metal, [0, 365, 0], [0, 387, 0], 38, 90)
  piece.part(leather, loft(20, 52, (t, angle) => {
    const r = sin(PI * t) ** .68
    const x = signedPower(cos(angle), .47) * r
    const z = signedPower(sin(angle), .5) * r
    return [265 * x, 430 - 60 * cos(PI * t) - 6 * (1 - x * x) * r, 35 + 280 * z]
  }))
  const seam: THREE.Vector3[] = []
  for (let i = 0; i < 36; i++) {
    const a = i * PI / 18
    seam.push(new THREE.Vector3(265 * signedPower(cos(a), .47), 426, 35 + 280 * signedPower(sin(a), .5)))
  }
  piece.part(piping, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam, true), 80, 1.6, 4, true))

  // Gather the leather around the join between the two back cushions.
  const back = new THREE.BoxGeometry(2, 1, 2, 76, 28, 1)
  const points = back.attributes.position
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i), t = points.getY(i) + .5, front = points.getZ(i) > 0
    const v = t - 15 / 28
    const rise = Math.max(0, sin(t * PI)) ** .38
    const waves = u * 34 * (1 - .31 * v) + .8 * cos(u * 15)
    const pleat = (1 + sin(waves)) ** 4 * exp(-12 * v * v)
    const pillow = (1 - u ** 6) * rise
    const face = 25 + (59 - pleat - 49 * exp(-1400 * v * v)) * pillow
    points.setXYZ(i, u * (236 + 16 * rise), 440 + 420 * t - 8 * (1 - u * u),
      -218 - 79 * t + 36 * rise * u * u + (front ? face : -18 - 4 * pillow))
  }
  back.computeVertexNormals()
  piece.part(leather, back)
  for (const sign of [-1, 1]) {
    const arm = loft(20, 40, (t, angle) => {
      const r = sin(PI * t) ** .1
      const x = signedPower(cos(angle), .45) * r, z = signedPower(sin(angle), .32) * r
      return [sign * (223 + 66 * t ** .76 - 13 * z * z) + x * 42, 425 + 240 * t, -58 + (187 + t * 57) * z]
    })
    piece.part(leather, arm)
  }
}

const twoTone = (product?: Product) => product?.model === 'neo' && product.color.includes(' / ')

function beanbag(piece: Piece, palette: Materials, { product, w, h, d }: PlacedDecor, red: boolean) {
  const { model, rgb, accent } = product!
  const cloth = palette.solid(red ? collisionRed : rgb, 'fabric')
  const colour = '#' + new THREE.Color(rgb).multiplyScalar(.62).getHexString()
  const stitch = palette.solid(red ? dark : colour)
  if (model === 'pillow') {
    // Sewn edge, fuller centre and four projecting corners on the XL cushion.
    const pillow = new THREE.BoxGeometry(2, 2, 2, 32, 1, 32)
    const p = pillow.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i), front = p.getY(i) > 0
      const loft = ((1 - u * u) * (1 - v * v)) ** .37
      const dent = .43 * exp(-4 * u * u - 10 * (v - .24) ** 2)
      const crease = .046 * sin(u * (21 - 5 * v)) ** 4
      const fill = front ? loft * (1 - crease - dent) : 0
      const raised = .16 * v * v + .33 * Math.max(0, -v) ** 3
      p.setXYZ(i, u * w / 2 * (.83 + .17 * v * v), h * (raised + fill + (front ? .04 : 0)), v * d / 2)
    }
    pillow.computeVertexNormals()
    piece.part(cloth, pillow)
    return
  }
  // The sewn panels converge in a depression just forward of centre.
  // From below the bag to the shoulder and then across the seat, each row
  // specifies radius, front height, back height and forward displacement.
  const tall = model === 'neo', long = model === 'hb'
  const profile = [
    [0, 0, 0, 0], [.76, 0, 0, 0], [.91, .04, .08, 0], [.98, .14, .26, 0],
    [1, tall ? .22 : .32, .58, 0], [.95, tall ? .28 : .42, .86, 0],
    [.84, tall ? .31 : .48, 1, -.06], [.66, .32, .92, .02],
    [.54, .31, .62, .13], [.32, .275, .36, .18], [0, .28, .28, .2],
  ]
  const sections = profile.map(([r, front, back, shift]) => new THREE.Vector4(r, front, back, shift))
  function point(t: number, a: number): XYZ {
    const n = t * (sections.length - 1), i = Math.min(sections.length - 2, Math.floor(n))
    const { x: radius, y: front, z: back, w: shift } = sections[i].clone().lerp(sections[i + 1], n - i)
    const x = cos(a), z = sin(a)
    const drape = sin(PI * t)
    const crease = .021 * cos(a * 12 + t * 7) ** 6 + .013 * cos(8 * a - t * 11)
    const seam = .027 * Math.abs(cos(3 * a)) ** 24
    const r = radius * (1 - (crease + seam) * drape)
    const slope = long ? 4 : tall ? 1.6 : 1.25
    const y = front + (back - front) * ((1 - z) / 2) ** slope
    return [w / 2 * r * signedPower(x, long ? .65 : 1),
      h * y * (1 - drape * (crease + seam)), d / 2 * (r * signedPower(z, long ? .68 : 1) + shift)]
  }
  if (twoTone(product)) {
    const side = palette.solid(red ? dark : accent, 'fabric')
    piece.part(side, loft(17, 96, (t, a) => point(17 * t / 30, a)))
    piece.part(cloth, loft(13, 96, (t, a) => point((17 + 13 * t) / 30, a)))
  } else piece.part(cloth, loft(30, 96, point))
  for (let i = 0; i < 6; i++) {
    const points = Array.from({ length: 27 }, (_, j) => new THREE.Vector3(...point((j + 4) / 30, i * PI / 3)))
    const seam = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 44, 2, 4)
    piece.part(stitch, seam)
  }
  if (long) piece.pad(palette.solid(red ? dark : accent, 'fabric'), [-w / 2, 0, -d / 2], [w, h * .2, d],
    [w * .25, h * .1, d * .12])
}

export function makeDecor(p: PlacedDecor, palette: Materials, red: boolean) {
  const piece = new Piece()
  switch (p.item.kind) {
    case 'plant':
      if (!p.product?.plant) throw new Error('Missing plant model')
      return makePlant(p.product,palette,red)
    case 'lamp': return makeLamp(lampFor(p.item.lampId)!,palette,red,p.item.on!==false)
    case 'ac': airConditioner(piece, palette, p, red); break
    case 'radiator': radiator(piece, palette, p, red); break
    case 'tv': television(piece, palette, p, red); break
    case 'table': table(piece, palette, p, red); break
    case 'chair': chair(piece, palette, red); break
    case 'beanbag': beanbag(piece, palette, p, red); break
    case 'rug': throw new Error('Rug geometry belongs to the floor')
    default: speaker(piece, palette, p, red)
  }
  const group = piece.assemble()
  if (p.item.kind === 'beanbag') {
    // Include the seams and base when fitting the bag to its footprint.
    const bounds = new THREE.Box3().setFromObject(group)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    for (const mesh of group.children as THREE.Mesh[]) {
      mesh.geometry.translate(-center.x, -bounds.min.y, -center.z)
    }
    group.scale.set(p.w / size.x, p.h / size.y, p.d / size.z)
  }
  return group
}

export function decorKey(p: PlacedDecor, red: boolean) {
  if (p.item.kind === 'plant') return JSON.stringify(['plant',p.item.sku,red])
  if (p.item.kind === 'lamp') return JSON.stringify(['lamp',p.item.lampId,p.item.on!==false,red])
  const { kind, wallId } = p.item
  return JSON.stringify([kind, !!wallId, p.w, p.d, p.h,
    p.product?.model, p.product?.rgb, p.product?.accent, twoTone(p.product), red])
}
