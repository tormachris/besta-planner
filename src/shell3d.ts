import * as THREE from 'three'
import { couchFootprints, footprint } from './geometry'
import { dimensions } from './model'
import { floorBoards, paint } from './materials3d'
import type { Point, Project, Wall } from './types'

const thickness = 92
const slab = 80
const miter = (angle: number) => Math.min(thickness * 4, thickness / Math.tan(THREE.MathUtils.degToRad(angle / 2)))

export function wallAngle(wall: Wall) {
  return Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x)
}

export function makeWall(project: Project, wall: Wall, previous: Wall) {
  const { ceilingHeightMm: height } = project.room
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
    ctx.shadowColor = '#000000c2'
    ctx.shadowBlur = 165 * scale
    ctx.fillStyle = '#8d8d8d'
    for (const item of project.objects) {
      if (item.wallId !== wall.id) continue
      const { bottom, w, h } = dimensions(item, project.objects)
      ctx.fillRect(item.offsetMm, height - bottom - h, w, h)
    }
  })
  const geometry = new THREE.BoxGeometry(w, height, thickness)
  geometry.translate(w / 2, height / 2, -thickness / 2)
  // Extend only the outside corners, so each inside edge matches its measured length.
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    if (positions.getZ(i) < 0) positions.setX(i, positions.getX(i) < w / 2 ? -miter(previous.angleDeg) : w + miter(wall.angleDeg))
  }
  const color = project.display.wallColor
  const inside = new THREE.MeshStandardMaterial({ color, map: shading })
  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(.82) })
  const mesh = new THREE.Mesh(geometry, [edge, edge, edge, edge, inside, edge])
  mesh.receiveShadow = true
  mesh.position.set(wall.start.x, 0, wall.start.y)
  mesh.rotation.y = -wallAngle(wall)
  return {
    mesh,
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
  return { mesh: floor, color: top.material.color }
}
