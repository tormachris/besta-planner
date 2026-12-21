import * as THREE from 'three'
import { areaLabelText } from './areaTransforms'
import { labelPoint, protrusionPoints } from './floorGeometry'
import { couchFootprints, footprint } from './geometry'
import { dimensions } from './model'
import { collisionRed, floorBoards, paint, type Materials } from './materials3d'
import { makeOpening, makeSwing } from './openings3d'
import type { FloorArea, Opening, Point, Project, Wall } from './types'

const thickness = 92
const slab = 80
const miter = (angle: number) => Math.min(thickness * 4, thickness / Math.tan(THREE.MathUtils.degToRad(angle / 2)))

export function wallAngle(wall: Wall) {
  return Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x)
}

// Between consecutive jambs, the wall is a stack of solid spans. Skipping
// the union of the openings also handles touching and overlapping frames.
export function wallGeometry(wall: Wall, previous: Wall, height: number, openings: Opening[]) {
  const width = wall.lengthMm
  const left = -miter(previous.angleDeg)
  const right = width + miter(wall.angleDeg)
  const cube = new THREE.BoxGeometry()
  const { position, normal } = cube.attributes
  const points: number[] = [], uv: number[] = [], inside: number[] = [], edges: number[] = []
  function span(x1: number, x2: number, bottom: number, top: number) {
    if (bottom >= top) return
    const base = points.length / 3
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) < 0 ? x1 : x2
      const y = position.getY(i) < 0 ? bottom : top
      const back = position.getZ(i) < 0
      // Extend the outside corners, preserving the measured inside length.
      const outerX = x === 0 ? left : x === width ? right : x
      points.push(back ? outerX : x, y, back ? -thickness : 0)
      uv.push(x / width, y / height)
    }
    for (const index of cube.index!.array) {
      // The jambs close the cutouts. Suppress internal strip faces, which
      // would otherwise leak bright seams through the wall at grazing angles.
      if ((normal.getX(index) < 0 && x1 > 0) || (normal.getX(index) > 0 && x2 < width)) continue
      const face = normal.getZ(index) > 0 ? inside : edges
      face.push(base + index)
    }
  }
  const cuts = new Set([0, width])
  for (const op of openings) {
    for (const x of [op.offsetMm, op.offsetMm + op.widthMm]) if (x > 0 && x < width) cuts.add(x)
  }
  const xs = [...cuts].sort((a, b) => a - b)
  const byBottom = [...openings].sort((a, b) => a.bottomMm - b.bottomMm)
  for (let i = 1; i < xs.length; i++) {
    const x1 = xs[i - 1], x2 = xs[i]
    let bottom = 0
    for (const op of byBottom) {
      if (op.offsetMm >= x2 || op.offsetMm + op.widthMm <= x1) continue
      span(x1, x2, bottom, Math.min(height, op.bottomMm))
      bottom = Math.max(bottom, op.bottomMm + op.heightMm)
    }
    span(x1, x2, bottom, height)
  }
  cube.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(inside.concat(edges))
  geometry.addGroup(0, inside.length, 0)
  geometry.addGroup(inside.length, edges.length, 1)
  geometry.computeVertexNormals()
  return geometry
}

export function makeWall(project: Project, wall: Wall, previous: Wall, palette: Materials, colliding: Set<string>) {
  const { ceilingHeightMm: height } = project.room
  const openings = project.room.openings?.filter(op => op.wallId === wall.id) ?? []
  const protrusions = project.room.protrusions?.filter(p => p.wallId === wall.id) ?? []
  const w = wall.lengthMm
  const scale = 512 / Math.max(w, height)
  const shading = paint(Math.ceil(w * scale), Math.ceil(height * scale), ctx => {
    ctx.scale(scale, scale)
    ctx.fillStyle = '#e9e9e9'
    ctx.fillRect(0, 0, w, height)
    for (const [x, y, dx, dy] of [[0, 0, 250, 0], [w, 0, -250, 0], [0, height, 0, -340]]) {
      const shadow = ctx.createLinearGradient(x, y, x + dx, y + dy)
      shadow.addColorStop(0, '#00000042')
      shadow.addColorStop(.35, '#00000014')
      shadow.addColorStop(1, '#00000000')
      ctx.fillStyle = shadow
      ctx.fillRect(0, 0, w, height)
    }
    ctx.shadowBlur = 35 * scale
    ctx.shadowColor = '#00000068'
    ctx.fillStyle = '#aaa'
    for (const op of openings) {
      ctx.fillRect(op.offsetMm, height - op.bottomMm - op.heightMm, op.widthMm, op.heightMm)
    }
    ctx.shadowColor = '#000000c2'
    ctx.shadowBlur = 165 * scale
    ctx.fillStyle = '#8d8d8d'
    for (const p of protrusions) ctx.fillRect(p.offsetMm, 0, p.widthMm, height)
    for (const item of project.objects) {
      if (item.wallId !== wall.id) continue
      const { bottom, w, h } = dimensions(item, project.objects)
      ctx.fillRect(item.offsetMm, height - bottom - h, w, h)
    }
  })
  const geometry = wallGeometry(wall, previous, height, openings)
  const color = project.display.wallColor
  const inside = new THREE.MeshStandardMaterial({ color, map: shading })
  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(.82) })
  const panel = new THREE.Mesh(geometry, [inside, edge])
  for (const op of openings) panel.add(makeOpening(op, palette, colliding.has(op.id), thickness))
  panel.receiveShadow = true
  const projections = new THREE.Group()
  for (const p of protrusions) {
    const material = colliding.has(p.id) ? palette.solid(collisionRed) : edge
    const box = new THREE.Mesh(new THREE.BoxGeometry(p.widthMm, height, p.depthMm), material)
    box.position.set(p.offsetMm + p.widthMm / 2, height / 2, p.depthMm / 2)
    box.receiveShadow = true
    projections.add(box)
  }
  const mesh = new THREE.Group()
  mesh.add(panel, projections)
  mesh.position.set(wall.start.x, 0, wall.start.y)
  mesh.rotation.y = -wallAngle(wall)
  return {
    mesh,
    cutaway(visible: boolean) {
      panel.visible = visible
      // Keep the footprint visible on the near side without blocking the room.
      projections.scale.y = visible ? 1 : 35 / height
    },
    paint(color: string) {
      edge.color.set(color).multiplyScalar(.82)
      inside.color.set(color)
    },
  }
}

function path(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath()
  points.forEach(({ x, y }) => ctx.lineTo(x, y))
  ctx.closePath()
}

const labelWidth = 190, labelHeight = 42

function areaLabel(area: FloorArea) {
  const { x, y } = labelPoint(area.points)
  const { title, size } = areaLabelText(area)
  const map = paint(labelWidth * 2, labelHeight * 2, ctx => {
    ctx.scale(2, 2)
    ctx.textAlign = 'center'
    ctx.font = '800 13px "Manrope Variable", sans-serif'
    const width = Math.min(labelWidth - 2, Math.max(72, ctx.measureText(title).width + 20))
    ctx.fillStyle = '#ffffffe3'
    ctx.strokeStyle = area.color + '99'
    ctx.beginPath()
    ctx.roundRect((labelWidth - width) / 2, 1, width, labelHeight - 2, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#202c33'
    ctx.fillText(title, labelWidth / 2, 17, width - 16)
    ctx.font = '650 11px "Manrope Variable", sans-serif'
    ctx.fillText(size, labelWidth / 2, 33, width - 16)
  })
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, sizeAttenuation: false, depthTest: false, depthWrite: false, toneMapped: false,
  }))
  sprite.position.set(x, 4, y)
  sprite.renderOrder = 10
  return sprite
}

export function makeFloor(project: Project, walls: Wall[]) {
  const points = walls.map(w => w.start)
  const bounds = new THREE.Box2().setFromPoints(points.map(({ x, y }) => new THREE.Vector2(x, y)))
  const { x, y } = bounds.min
  const { x: width, y: depth } = bounds.getSize(new THREE.Vector2())
  const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, -p.y)))
  const board = new THREE.ShapeGeometry(shape)
  const { position, uv } = board.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - x) / width, 1 + (position.getY(i) + y) / depth)
  }

  // Localised contact shadows stay put when the viewer orbits the scene.
  const scale = 1024 / Math.max(width, depth)
  const occlusion = paint(Math.ceil(width * scale), Math.ceil(depth * scale), ctx => {
    ctx.scale(scale, scale)
    ctx.translate(-x, -y)
    ctx.fillStyle = '#fff'
    ctx.fillRect(x, y, width, depth)
    ctx.shadowBlur = 130 * scale
    ctx.shadowColor = '#000'
    ctx.strokeStyle = '#777'
    ctx.lineWidth = 45
    path(ctx, points)
    ctx.stroke()
    ctx.shadowBlur = 245 * scale
    ctx.fillStyle = '#565656'
    for (const p of project.room.protrusions ?? []) {
      path(ctx, protrusionPoints(p, walls))
      ctx.fill()
    }
    for (const arm of couchFootprints(project.couch)) {
      path(ctx, arm)
      ctx.fill()
    }
    for (const item of project.objects) {
      const { w, d, bottom } = dimensions(item, project.objects)
      const wall = walls.find(w => w.id === item.wallId)
      if (!wall || bottom > 225) continue
      path(ctx, footprint(wall, item.offsetMm, w, d))
      ctx.fill()
    }
  })

  const floor = new THREE.Group()
  const areas = new THREE.Group()
  const regions = project.room.areas ?? []
  const labels = regions.map(areaLabel)
  if (regions.length) {
    // Reuse the board's UVs so the overlay is clipped to the floor perimeter.
    const map = paint(Math.ceil(width * scale), Math.ceil(depth * scale), ctx => {
      ctx.scale(scale, scale)
      ctx.translate(-x, -y)
      ctx.lineWidth = Math.max(16, 2 / scale)
      ctx.lineJoin = 'round'
      for (const area of regions) {
        path(ctx, area.points)
        ctx.fillStyle = ctx.strokeStyle = area.color
        ctx.globalAlpha = .35
        ctx.fill()
        ctx.globalAlpha = .85
        ctx.stroke()
      }
    })
    map.colorSpace = THREE.SRGBColorSpace
    const overlay = new THREE.Mesh(board.clone(), new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetUnits: -1,
    }))
    overlay.rotation.x = -Math.PI / 2
    overlay.position.y = 1
    overlay.renderOrder = -1
    areas.add(overlay, ...labels)
    areas.visible = project.display.showAreas !== false
    floor.add(areas)
  }
  const swings = new THREE.Group()
  for (const door of project.room.openings ?? []) {
    if (door.kind !== 'door') continue
    const wall = walls.find(w => w.id === door.wallId)
    if (!wall) continue
    const swing = makeSwing(door)
    swing.position.set(wall.start.x, 3, wall.start.y)
    swing.rotation.y = -wallAngle(wall)
    swing.translateX(door.offsetMm)
    swings.add(swing)
  }
  swings.visible = !!project.display.showDoorSwings
  floor.add(swings)
  const boards = floorBoards(width, depth)
  const top = new THREE.Mesh(board, new THREE.MeshStandardMaterial({
    color: project.display.floorColor,
    map: boards, bumpMap: boards, bumpScale: .32, roughness: .75, aoMap: occlusion,
  }))
  top.rotation.x = -Math.PI / 2
  top.receiveShadow = true
  floor.add(top)
  const base = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: slab, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: '#b7aa99' }),
  )
  base.rotation.x = -Math.PI / 2
  // The floor already supplies the upper surface. Draw just the cut edges to
  // keep coplanar faces from interfering at a distance.
  const edges = base.geometry.groups[1]
  base.geometry.setDrawRange(edges.start, edges.count)
  base.position.y = -slab
  floor.add(base)

  const margin = 950
  const footprintShadow = paint(512, 512, ctx => {
    ctx.scale(512 / (width + margin * 2), 512 / (depth + margin * 2))
    ctx.translate(margin - x, margin - y)
    ctx.fillStyle = '#393325'
    ctx.shadowColor = '#393325'
    ctx.shadowBlur = 27
    path(ctx, points)
    ctx.fill()
  })
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + margin * 2, depth + margin * 2),
    new THREE.MeshBasicMaterial({ map: footprintShadow, transparent: true, opacity: .25, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(x + width / 2, -slab - 3, y + depth / 2)
  floor.add(shadow)
  return {
    mesh: floor, color: top.material.color, swings, areas,
    resizeLabels(camera: THREE.PerspectiveCamera, height: number) {
      // Sprites without distance attenuation use the camera's unit-depth plane.
      const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / height
      for (const label of labels) label.scale.set(labelWidth * pixel, labelHeight * pixel, 1)
    },
  }
}
