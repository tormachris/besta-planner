import * as THREE from 'three'
import { rotatePoint, type PlacedDecor } from './decor'
import { collisionRed, Materials, paint } from './materials3d'
import type { Product } from './types'

// Only a placed rug needs a woven surface. Keep the pattern and weave in the
// same mipmapped image so the threads disappear cleanly at a distance.
function textile(product: Product) {
  const size = 512 / Math.max(product.w, product.d)
  const w = Math.max(32, Math.round(product.w * size)), d = Math.max(32, Math.round(product.d * size))
  let seed = 0
  for (const c of product.articleNumber) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const { rgb, accent, pattern } = product
  const map = paint(w, d, ctx => {
    ctx.fillStyle = rgb
    ctx.fillRect(0, 0, w, d)
    ctx.lineJoin = 'round'
    ctx.strokeStyle = ctx.fillStyle = accent
    const diameter = Math.min(w, d)
    const border = (inset: number, line: number) => {
      ctx.lineWidth = line
      if (product.shape === 'rect') ctx.strokeRect(inset, inset, w - 2 * inset, d - 2 * inset)
      else {
        ctx.beginPath()
        ctx.ellipse(w / 2, d / 2, w / 2 - inset, d / 2 - inset, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    const diamond = (x: number, y: number, r: number) => {
      ctx.beginPath()
      ctx.moveTo(x, y - r)
      ctx.lineTo(x + r, y)
      ctx.lineTo(x, y + r)
      ctx.lineTo(x - r, y)
      ctx.closePath()
      ctx.stroke()
    }
    if (pattern === 'striped') {
      const strip = diameter / (8 + Math.floor(random() * 20))
      for (let y = 0; y < d; y += strip) ctx.fillRect(0, y, w, strip * .38)
    } else if (pattern === 'traditional') {
      border(.025 * diameter, .02 * diameter)
      border(.063 * diameter, .045 * diameter)
      border(.107 * diameter, .009 * diameter)
      const r = diameter * .31
      ctx.translate(w / 2, d / 2)
      for (let i = 0; i < 16; i++) {
        ctx.rotate(Math.PI / 8)
        ctx.lineWidth = .018 * diameter
        diamond(r * .74, 0, r * .26)
        ctx.fillRect(r * .93, 0, .04 * r, .065 * r)
        ctx.lineWidth = .01 * diameter
        diamond(r * .27, 0, r * .18)
      }
      ctx.resetTransform()
    } else if (pattern === 'geometric') {
      const r = diameter / (4 + Math.floor(random() * 5))
      ctx.lineWidth = r * .12
      for (let x = 0; x <= w + r; x += 2 * r) {
        for (let y = 0; y <= d + r; y += 2 * r) diamond(x, y, r)
      }
    } else if (pattern === 'abstract') {
      for (let i = 0; i < 20; i++) {
        ctx.globalAlpha = .15 + random() * .3
        ctx.fillStyle = i % 3 ? accent : rgb
        ctx.beginPath()
        ctx.ellipse(random() * w, random() * d, w * .26, d * random() * .3, random() * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (pattern === 'woven') {
      ctx.globalAlpha = .36
      for (let i = 0; i < d; i += 4) ctx.fillRect(0, i, w, 2)
    }
    ctx.globalAlpha = .45
    border(2, 3)

    // Yarn, flecks and small random irregularities in the rows of pile.
    const pixels = ctx.getImageData(0, 0, w, d)
    for (let y = 0; y < d; y++) {
      const base = random() * 10 - 5
      for (let x = 0; x < w; x++) {
        const i = (x + y * w) * 4
        const shade = base + (x % 2 ? 3 : -3) + (random() - .5) * 29
        for (let c = 0; c < 3; c++) pixels.data[i + c] += shade
      }
    }
    ctx.putImageData(pixels, 0, 0)
  })
  map.colorSpace = THREE.SRGBColorSpace
  map.channel = 1
  return map
}

export function pileAt(rugs: PlacedDecor[], x: number, z: number) {
  let top = 0
  for (const rug of rugs) {
    const p = rotatePoint(x - rug.x, z - rug.y, -rug.rotationDeg)
    const u = 2 * p.x / rug.w, v = 2 * p.y / rug.d
    if (rug.product!.shape === 'rect' ? Math.abs(u) <= 1 && Math.abs(v) <= 1 : u * u + v * v <= 1) {
      top = Math.max(top, rug.h)
    }
  }
  return top
}

export function makeRug(p: PlacedDecor, index: number, palette: Materials, red: boolean,
  floorBounds: THREE.Box2, aoMap: THREE.Texture, overlay?: THREE.Material) {
  const h = p.h
  const texture = palette.rug(p.item.sku!, () => textile(p.product!))
  const material = new THREE.MeshStandardMaterial({
    map: texture, color: red ? '#ff1618' : '#ffffff', roughness: .97,
    emissive: red ? collisionRed : '#000000', emissiveIntensity: .65,
    aoMap, bumpMap: texture, bumpScale: Math.min(h * .08, 1),
    // Break ties between rugs with the same pile depth, even at a distance.
    polygonOffset: true, polygonOffsetUnits: -2 - 3 * index,
  })
  const rect = p.product!.shape === 'rect'
  const body = rect ? new THREE.BoxGeometry(p.w, h, p.d)
    : new THREE.CylinderGeometry(.5, .5, h, 64).scale(p.w, 1, p.d)

  // UV1 follows the textiles. UV0 projects the floor's contact shadows and
  // annotations straight down, even across a rotated or overlapping rug.
  body.setAttribute('uv1', body.attributes.uv.clone())
  const { x, y } = floorBounds.min
  const { x: width, y: depth } = floorBounds.getSize(new THREE.Vector2())
  body.rotateY(-THREE.MathUtils.degToRad(p.rotationDeg)).translate(p.x, h / 2, p.y)
  const { position, uv } = body.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - x) / width, 1 - (position.getZ(i) - y) / depth)
  }
  const mesh = new THREE.Mesh(body, material)
  mesh.receiveShadow = true
  if (!overlay) return { mesh }
  // Match the exact surface in the depth buffer. This avoids applying an area
  // multiple times where several rugs overlap on the same patch of floor.
  const tint = new THREE.Mesh(body, overlay.clone())
  tint.material.polygonOffset = true
  tint.material.polygonOffsetUnits = material.polygonOffsetUnits
  tint.renderOrder = -1
  return { mesh, tint }
}
