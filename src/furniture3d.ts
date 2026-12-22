import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { article, catalog, finish, frameOf, frontOf, profile } from './catalog'
import { shelfHeights } from './model'
import { collisionRed, Materials } from './materials3d'
import type { BestaItem, Couch, Handle, Leg, Unit } from './types'

type XYZ = [number, number, number]

// RoundedBoxGeometry expands a BoxGeometry's index before shaping its corners.
// Each side has its own normals and UVs. Restore only the original shared
// vertices on that side, keeping seams and all triangle positions exact.
function roundedBox(w: number, h: number, d: number, radius: number, segments: number) {
  const source = new RoundedBoxGeometry(w, h, d, segments, radius)
  const divisions = segments * 2 + 1
  const box = new THREE.BoxGeometry(1, 1, 1, divisions, divisions, divisions)
  const index = box.index!.array
  for (const name of ['position', 'normal', 'uv']) {
    const from = source.getAttribute(name) as THREE.BufferAttribute
    const to = box.getAttribute(name) as THREE.BufferAttribute
    for (let i = 0; i < index.length; i++) to.copyAt(index[i], from, i)
  }
  return box
}

// Build each piece from its back, bottom, left corner in mm. The assembled
// geometry costs only one draw call per finish, even for an entire cabinet.
export class Piece {
  private seams: number[] = []
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private rounded = new Map<string, THREE.BufferGeometry>()

  private shape(w: number, h: number, d: number, radius: number, segments: number) {
    const key = [w, h, d, radius, segments].join()
    if (!this.rounded.has(key)) this.rounded.set(key, roundedBox(w, h, d, radius, segments))
    return new THREE.BufferGeometry().copy(this.rounded.get(key)!)
  }

  part(material: THREE.Material, geometry: THREE.BufferGeometry) {
    if (!this.parts.has(material)) this.parts.set(material, [])
    this.parts.get(material)!.push(geometry)
  }

  box(material: THREE.Material, [x, y, z]: XYZ, [w, h, d]: XYZ, radius = 0, tilt = 0) {
    const geometry = radius
      ? this.shape(w, h, d, radius, radius > 8 ? 3 : 1)
      : new THREE.BoxGeometry(w, h, d)
    geometry.rotateX(tilt)
    this.part(material, geometry.translate(x + w / 2, y + h / 2, z + d / 2))
  }

  // Independent radii keep the upholstery seams tight across the seat while
  // letting the fabric roll over a much softer front edge.
  pad(material: THREE.Material, [x, y, z]: XYZ, [w, h, d]: XYZ, [rx, ry, rz]: XYZ) {
    if (w <= 0 || h <= 0 || d <= 0) return
    const geometry = this.shape(w / rx, h / ry, d / rz, 1, 3)
    geometry.scale(rx, ry, rz)
    this.part(material, geometry.translate(x + w / 2, y + h / 2, z + d / 2))
  }

  pillow(material: THREE.Material, [x, y, z]: XYZ, size: number, yaw: number, roll: number) {
    // Pinch the perimeter into a shallow seam, leaving the corners proud.
    const geometry = new THREE.BoxGeometry(1, 1, 1, 14, 14, 1)
    const points = geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i) * 2, v = points.getY(i) * 2
      const loft = Math.sqrt((1 - u * u) * (1 - v * v))
      points.setXYZ(i, u * (.46 + .04 * v * v), v * (.44 + .05 * u * u), points.getZ(i) * (.03 + .49 * loft))
    }
    geometry.computeVertexNormals()
    geometry.scale(size, size, size).rotateX(-.24).rotateY(yaw).rotateZ(roll)
    this.part(material, geometry.translate(x, y, z))
  }

  foot(material: THREE.Material, [x, y, z]: XYZ, dx: number, dz: number) {
    if (y <= 0) return
    const leg = new THREE.CylinderGeometry(31, 12, y, 4)
    leg.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, dx / y, dz / y, 0, 0))
    this.part(material, leg.translate(x + dx / 2, y / 2, z + dz / 2))
  }

  seam(x: number, y: number, z: number, w: number, h: number) {
    this.seams.push(
      x, y, z, x + w, y, z, x + w, y, z, x + w, y + h, z,
      x + w, y + h, z, x, y + h, z, x, y + h, z, x, y, z,
    )
  }

  turnedLeg(material: THREE.Material, x: number, z: number, width: number, h: number) {
    const curve = [[.32, 0], [.35, .08], [.25, .16], [.21, .29], [.25, .44],
      [.42, .61], [.5, .76], [.46, .88], [.37, .95], [.39, 1]]
    const points = curve.map(([r, y]) => new THREE.Vector2(width * r, h * y))
    this.part(material, new THREE.LatheGeometry(points, 24).translate(x, -h, z))
  }

  rod(material: THREE.Material, start: XYZ, end: XYZ, radius: number, endRadius = radius, sides = 20) {
    const a = new THREE.Vector3(...start)
    const b = new THREE.Vector3(...end)
    const centre = a.clone().lerp(b, .5)
    const axis = b.sub(a)
    const geometry = new THREE.CylinderGeometry(endRadius, radius, axis.length(), sides)
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
    this.part(material, geometry.translate(centre.x, centre.y, centre.z))
  }

  assemble() {
    const group = new THREE.Group()
    for (const [material, shapes] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material)
      mesh.castShadow = !material.transparent
      mesh.receiveShadow = true
      group.add(mesh)
    }
    if (this.seams.length) {
      // Preserve the fine gaps between fronts even when they are smaller than one pixel.
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.seams, 3))
      const material = new THREE.LineBasicMaterial({ color: '#231e1a', transparent: true, opacity: .21, depthWrite: false })
      group.add(new THREE.LineSegments(geometry, material))
    }
    return group
  }
}

function legs(piece: Piece, unit: Unit, palette: Materials, red: boolean) {
  const { w, d } = frameOf(unit)
  const leg = article(unit.legs!) as Leg
  const material = palette.surface(leg.finish, red)
  const h = leg.h
  const width = leg.w || 38
  const pairs = catalog.rules.legsByFrameWidth[w] / 2
  for (let i = 0; i < pairs; i++) {
    const x = pairs === 1 ? w / 2 : 56 + i * (w - 112) / (pairs - 1)
    for (const z of [56, d - 56]) {
      switch (leg.shape) {
        case 'square':
          piece.box(material, [x - width / 2, -h, z - width / 2], [width, h, width], 2)
          break
        case 'tapered':
          if (leg.nameHu.startsWith('KABBARP')) piece.turnedLeg(material, x, z, width, h)
          else piece.rod(material, [x, -h, z], [x, 0, z], width * .28, width / 2, 6)
          break
        case 'hairpin':
          piece.rod(material, [x, -h, z], [x, 0, z - 38], 6)
          piece.rod(material, [x, -h, z], [x, 0, z + 38], 6)
          break
        default: {
          const footX = x + (leg.shape === 'angled' ? Math.sign(x - w / 2) * 29 : 0)
          const footRadius = width * (leg.shape === 'angled' ? .28 : .5)
          piece.rod(material, [footX, -h, z], [x, 0, z], footRadius, width / 2)
        }
      }
    }
  }
  const supports = catalog.rules.supportLegsByFrameWidth[w]
  const support = catalog.legs.find(leg => leg.shape === 'support')
  if (support) {
    for (let i = 1; i <= supports; i++) {
      const x = i * w / (supports + 1)
      piece.rod(palette.surface(support.finish, red), [x, -h, d / 2], [x, 0, d / 2], support.w / 2)
    }
  }
}

function pull(piece: Piece, handle: Handle, palette: Materials, red: boolean, [x, top, z]: XYZ, side: number) {
  const material = palette.surface(handle.finish, red)
  const { w, h, d } = handle
  const y = top - 52
  const cx = x + side * (handle.shape === 'knob' ? 275 : 266 - w / 2)
  if (handle.shape === 'knob') {
    piece.rod(material, [cx, y, z], [cx, y, z + .7 * d], w / 4)
    piece.rod(material, [cx, y, z + .6 * d], [cx, y, z + d], w / 2)
  } else if (handle.shape === 'edge') {
    piece.box(material, [cx - w / 2, top - h, z], [w, h, 3])
    piece.box(material, [cx - w / 2, top - 3, z], [w, 3, d])
  } else {
    piece.box(material, [cx - w / 2, y - h / 2, z + d - h], [w, h, h], 2)
    for (const sx of [-1, 1]) {
      const px = cx + sx * w * .4
      piece.rod(material, [px, y, z], [px, y, z + d - h / 2], h * .4)
    }
  }
}

function cabinet(piece: Piece, unit: Unit, palette: Materials, red: boolean) {
  const { w, d, h, finish: frameFinish, tvBench } = frameOf(unit)
  const frame = palette.surface(frameFinish, red)
  const inset = palette.solid(red ? '#b71016' : `#${new THREE.Color(frame.color).multiplyScalar(.62).getHexString()}`)
  const gap = palette.solid(red ? '#800c12' : '#443e38')
  const board = 18
  const colWidth = w / unit.columns.length
  piece.box(inset, [2, 2, 1], [w - 4, h - 4, 6])
  piece.box(frame, [0, 0, 0], [w, board, d], 1)
  piece.box(frame, [0, h - board, 0], [w, board, d], 1)
  for (let i = 0; i <= unit.columns.length; i++) {
    const x = THREE.MathUtils.clamp(i * colWidth - board / 2, 0, w - board)
    piece.box(frame, [x, board, 0], [board, h - 2 * board, d], 1)
  }
  if (tvBench) piece.box(gap, [w / 2 - 100, h - 4, 1], [200, 5, 58], 2)
  if (unit.legs && unit.mount === 'floor') legs(piece, unit, palette, red)

  unit.columns.forEach((column, i) => {
    const x = i * colWidth
    const centre = x + colWidth / 2
    const shelf = column.shelf && article(column.shelf)
    const glassShelf = shelf && finish(shelf.finish).texture === 'glass'
    const shelfMaterial = glassShelf ? palette.glass(false, red) : shelf ? palette.surface(shelf.finish, red) : frame
    const thickness = shelf ? shelf.h : board
    const shelfWidth = shelf ? shelf.w : colWidth - 40
    const shelfDepth = shelf ? shelf.d : d - 40
    for (const y of shelfHeights(unit, column)) {
      piece.box(shelfMaterial, [centre - shelfWidth / 2, y - thickness / 2, d - 22 - shelfDepth],
        [shelfWidth, thickness, shelfDepth], 1)
    }

    let y = 0
    for (const section of column.fronts) {
      const bottom = y
      y += section.heightMm
      const front = frontOf(section)
      if (!front) continue
      const drawer = section.type === 'drawer'
      const style = profile(front.line)
      const glass = section.type === 'glass'
      const material = palette.surface(front.finish, red, style)
      const depth = front.d
      const width = colWidth - 5
      const height = section.heightMm - 5
      const left = x + 2.5
      const base = bottom + 2.5
      const z = d + depth
      piece.seam(left, base, z, width, height)
      if (bottom > 0) piece.box(gap, [left, bottom - 4, d - 5], [width, 8, 4])
      if (glass || style === 'recessed') {
        const border = glass ? (front.line === 'SINDVIK' ? 45 : 16) : 53
        piece.seam(left + border, base + border, z, width - 2 * border, height - 2 * border)
        for (const rail of [base, base + height - border]) {
          piece.box(material, [left, rail, d], [width, border, depth], 1.8)
        }
        for (const stile of [left, left + width - border]) {
          piece.box(material, [stile, base + border, d], [border, height - 2 * border, depth], 1.8)
        }
        piece.box(glass ? palette.glass(style === 'frosted', red) : material,
          [left + border, base + border, d + 2], [width - 2 * border, height - 2 * border, glass ? 4 : depth * .49], 1)
      } else {
        piece.box(material, [left, base, d], [width, height, depth], 2)
      }
      if (front.builtInHandle || style === 'slotted') {
        piece.box(gap, [left + 6, base + height - 22, z], [width - 12, 14, 1], 1)
      } else if (unit.handle) {
        pull(piece, article(unit.handle) as Handle, palette, red, [centre, base + height, z], drawer ? 0 : i % 2 ? -1 : 1)
      } else if (drawer) {
        piece.box(gap, [left + 3, base + height - 1, d + 2], [width - 6, 2, depth - 3])
      }
    }
  })
}

export function makeItem(item: BestaItem, palette: Materials, red: boolean) {
  const piece = new Piece()
  if (item.kind === 'topPanel') {
    const { w, h, d, finish: id, nameHu } = article(item.article)
    const material = palette.surface(id, red)
    if (nameHu.includes('TV-hez')) {
      const side = (w - 220) / 2
      piece.box(material, [0, 0, 60], [w, h, d - 60], 1)
      piece.box(material, [0, 0, 0], [side, h, 60])
      piece.box(material, [w - side, 0, 0], [side, h, 60])
    } else {
      piece.box(material, [0, 0, 0], [w, h, d], 1.5)
    }
  } else {
    cabinet(piece, item, palette, red)
  }
  return piece.assemble()
}

export function makeCouch(couch: Couch, palette: Materials, red: boolean) {
  const { widthMm: w, depthMm: d, seatHeightMm: seat, backHeightMm: back,
    chaiseWidthMm: chaise, chaiseDepthMm: length, armWidthMm: arm, armHeightMm: side,
    seatDepthMm = d - arm, sideBackLengthMm, legHeightMm = 50 } = couch.shape
  const cloth = palette.solid(red ? collisionRed : '#a5b1aa', 'fabric')
  const base = palette.solid(red ? '#cc2020' : '#969f99', 'fabric')
  const metal = palette.solid(red ? '#840f16' : '#242527', 'metal')
  const piece = new Piece()
  const backDepth = d - seatDepthMm
  const sideDepth = sideBackLengthMm ?? d
  const seatEnd = w - arm
  const platform = legHeightMm + (seat - legHeightMm) * .54

  // Each half has its own upholstered base and splayed black metal feet.
  for (const [left, right, depth] of [[0, chaise, length], [chaise, w, d]]) {
    const inset = Math.min(93, (right - left) / 4, depth / 4)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx === -1 ? left : right
        const z = sz === -1 ? 0 : depth
        piece.foot(metal, [x - sx * inset * .45, legHeightMm, z - sz * inset * .45],
          -sx * inset * .55, -sz * inset * .55)
      }
    }
    const edge = right === w ? seatEnd : right
    piece.box(base, [left, legHeightMm, 0], [edge - left, platform - legHeightMm, depth * .986], 21)
  }
  const lowArm = (x: number) => {
    const cap = Math.min((side - legHeightMm) * .43, 175)
    piece.pad(base, [x, legHeightMm, 0], [arm, side - cap - legHeightMm, d], [70, 96, 52])
    piece.pad(cloth, [x, side - cap, 0], [arm, cap, d], [97, 82, 91])
  }
  lowArm(seatEnd)
  if (!sideBackLengthMm) lowArm(0)

  function seatChannels(left: number, right: number, start: number, end: number, count: number) {
    const width = (right - left) / count
    for (let i = 0; i < count; i++) {
      piece.pad(cloth, [left + width * i, platform, start],
        [width, seat - platform, end - start], [22, 75, 96])
    }
  }
  seatChannels(0, backDepth, sideDepth, length, 1)
  seatChannels(backDepth, chaise, backDepth, length, 2)
  seatChannels(chaise, seatEnd, backDepth, d, 4)

  // Build the rear and return in the same local coordinates along each run.
  function backrest(start: number, end: number, sections: number, alongSide = false) {
    const headHeight = Math.min(168, (back - seat) * .4)
    const hinge = back - headHeight
    const shell = backDepth * .45
    const pad = (material: THREE.Material, at: XYZ, size: XYZ, radius: XYZ) => {
      const axes = ([x, y, z]: XYZ): XYZ => alongSide ? [z, y, x] : [x, y, z]
      piece.pad(material, axes(at), axes(size), axes(radius))
    }
    pad(base, [start, platform, 0], [end - start, hinge - platform, shell], [28, 54, 46])
    const width = (end - start) / sections
    for (let i = 0; i < sections; i++) {
      const x = start + i * width
      pad(cloth, [x, platform, shell], [width, hinge - platform, backDepth - shell], [24, 100, 64])
      pad(cloth, [x, hinge, 0], [width, headHeight, backDepth], [19, 85, 126])
    }
  }
  backrest(sideBackLengthMm ? 0 : arm, chaise, 3)
  backrest(chaise, seatEnd, 4)
  if (sideBackLengthMm) backrest(backDepth, sideDepth, 3, true)

  const pillow = Math.min(405, back - seat, (chaise - backDepth) * .58, seatDepthMm * .67)
  if (pillow > 120) {
    const fabric = (rgb: string) => palette.solid(red ? collisionRed : rgb, 'fabric')
    piece.pillow(fabric('#635c57'), [backDepth + pillow * .53, seat + pillow * .46, backDepth + pillow * .42],
      pillow, .56, .08)
    piece.pillow(fabric('#897b70'), [backDepth + pillow, seat + pillow * .38, backDepth + pillow * .63],
      pillow * .87, .31, -.11)
  }

  const blocks = piece.assemble()
  blocks.position.set(-w / 2, 0, -length / 2)
  const sofa = new THREE.Group()
  sofa.add(blocks)
  if (couch.shape.side === 'right') sofa.scale.x = -1
  sofa.position.set(couch.xMm, 0, couch.yMm)
  sofa.rotation.y = -THREE.MathUtils.degToRad(couch.rotationDeg)
  return sofa
}
