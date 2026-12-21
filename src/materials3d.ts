import * as THREE from 'three'
import { finish } from './catalog'

// The same design must look identical when the planner is reopened.
function generator() {
  let seed = 164
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

// Monochrome maps modulate the selected swatch. Values are in linear light.
function grain(planks: boolean) {
  const random = generator()
  const size = planks ? 1024 : 512
  const rows = planks ? 12 : 1
  const texture = paint(size, size, ctx => {
    ctx.fillStyle = '#f9f9f9'
    ctx.fillRect(0, 0, size, size)
    for (let row = 0; row < rows; row++) {
      const height = size / rows
      const y = row * height
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, y, size, height)
      ctx.clip()
      if (planks) {
        const shift = random() * size / 2
        for (let k = -1; k < 2; k++) {
          const x = shift + k * size / 2
          ctx.fillStyle = `rgba(60,40,25,${random() * .25})`
          ctx.fillRect(x, y, size / 2, height)
          ctx.strokeStyle = '#675f52a5'
          ctx.lineWidth = 1.45
          ctx.strokeRect(x, y, size / 2, height)
        }
      }
      const phase = random() * Math.PI
      for (let i = 0; i < height; i++) {
        const start = random() * size - size * .5
        const base = y + random() * height
        const extent = random() * size
        ctx.strokeStyle = `rgba(80,60,45,${random() * .28})`
        ctx.lineWidth = random() * 1.9
        ctx.beginPath()
        for (let x = start; x < start + extent; x += 8) {
          ctx.lineTo(x, base + 3 * Math.sin(x / 77 + phase) + Math.cos(x / 29 + base / 13))
        }
        ctx.stroke()
      }
      ctx.restore()
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

function pattern(kind: string) {
  if (kind === 'wood' || kind === 'diagonal') {
    const map = grain(false)
    map.center.set(.5, .5)
    map.rotation = kind === 'wood' ? Math.PI / 2 : Math.PI / 4
    return map
  }
  const random = generator()
  const size = 512
  return paint(size, size, ctx => {
    ctx.fillStyle = '#f9f9f9'
    ctx.fillRect(0, 0, size, size)
    if (kind === 'woven' || kind === 'fabric') {
      const step = kind === 'woven' ? 8 : 2
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step * 2) {
          ctx.fillStyle = `rgba(0,0,0,${random() * .52})`
          ctx.fillRect(x + y % (step * 2), y, step, step)
        }
      }
    } else if (kind === 'stone') {
      for (let i = 0; i < 85; i++) {
        ctx.strokeStyle = `rgba(0,0,0,${random() * .16})`
        ctx.lineWidth = random() * 4
        ctx.beginPath()
        let x = random() * size * 2
        for (let y = 0; y < size; y += 12) {
          x -= random() * 25
          ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    } else {
      const step = kind === 'pleated' ? 48 : 16
      for (let i = 0; i < size; i += step) {
        const gradient = ctx.createLinearGradient(i, 0, i + step, 0)
        gradient.addColorStop(0, '#aaa')
        gradient.addColorStop(.4, '#fff')
        gradient.addColorStop(1, '#eaeaea')
        ctx.fillStyle = gradient
        ctx.fillRect(i, 0, step, size)
      }
    }
  })
}

export const collisionRed = '#e52924'

export class Materials {
  private materials = new Map<string, THREE.MeshStandardMaterial>()
  private maps = new Map<string, THREE.Texture>()

  floorBoards(width: number, depth: number) {
    if (!this.maps.has('floor')) this.maps.set('floor', grain(true))
    const texture = this.maps.get('floor')!
    texture.repeat.set(width / 3000, depth / 2160)
    return texture
  }

  resources() {
    return { materials: this.materials.values(), textures: this.maps.values() }
  }

  rug(id: string, create: () => THREE.Texture) {
    const key = 'rug:' + id
    if (!this.maps.has(key)) this.maps.set(key, create())
    return this.maps.get(key)!
  }

  // The retired floor will dispose of any unreferenced textile maps.
  keepRugs(keys: Set<string>) {
    for (const key of this.maps.keys()) {
      if (key.startsWith('rug:') && !keys.has(key.slice(4))) this.maps.delete(key)
    }
  }

  screen(red: boolean) {
    const key = red ? 'screen-red' : 'screen'
    if (!this.materials.has(key)) {
      this.materials.set(key, new THREE.MeshStandardMaterial({
        color: red ? '#a20c14' : '#0b0c13', roughness: .12, metalness: .25,
        emissive: '#b5c6e8', emissiveMap: this.strip(), emissiveIntensity: .042,
      }))
    }
    return this.materials.get(key)!
  }

  solid(rgb: string, texture = '', gloss = .1) {
    const key = [rgb, texture, gloss].join()
    const previous = this.materials.get(key)
    if (previous) return previous
    const metal = texture === 'metal'
    const textured = ['wood', 'stone', 'woven', 'fabric', 'ribbed', 'pleated', 'diagonal'].includes(texture)
    if (textured && !this.maps.has(texture)) this.maps.set(texture, pattern(texture))
    const map = this.maps.get(texture) ?? null
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(rgb).multiplyScalar(map ? 1.04 : 1),
      metalness: metal ? .66 : 0,
      roughness: metal ? .24 : Math.max(.085, .94 - gloss),
      map,
      bumpMap: map,
      bumpScale: texture === 'ribbed' || texture === 'pleated' ? 2 : .14,
    })
    this.materials.set(key, material)
    return material
  }

  // A soft studio strip supplements the view-dependent environment reflections
  // so glass and lacquer still read clearly against a plain wall.
  private strip() {
    if (!this.maps.has('strip')) {
      this.maps.set('strip', paint(256, 256, ctx => {
        const light = ctx.createLinearGradient(0, 0, 216, 256)
        light.addColorStop(0, '#555')
        light.addColorStop(.24, '#eee')
        light.addColorStop(.32, '#bbb')
        light.addColorStop(.33, '#333')
        light.addColorStop(.37, '#333')
        light.addColorStop(.38, '#aaa')
        light.addColorStop(.64, '#000')
        ctx.fillStyle = light
        ctx.fillRect(0, 0, 256, 256)
      }))
    }
    return this.maps.get('strip')!
  }

  surface(finishId: string, red: boolean, style = '') {
    const { rgb, gloss, texture } = finish(finishId)
    const color = red ? collisionRed : rgb
    if (style === 'gloss') {
      const key = 'gloss-' + color
      if (!this.materials.has(key)) {
        this.materials.set(key, new THREE.MeshPhysicalMaterial({
          color, clearcoat: 1, reflectivity: .9, roughness: .085,
          emissive: '#fff', emissiveMap: this.strip(), emissiveIntensity: .12,
        }))
      }
      return this.materials.get(key)!
    }
    const profileTexture = ['ribbed', 'pleated', 'woven', 'diagonal'].includes(style)
    return this.solid(color, profileTexture ? style : texture, gloss)
  }

  glass(frosted: boolean, red: boolean) {
    const key = `glass-${frosted}-${red}`
    const previous = this.materials.get(key)
    if (previous) return previous
    const glass = new THREE.MeshPhysicalMaterial({
      color: red ? collisionRed : frosted ? '#f0f3f1' : '#9dbece',
      emissive: '#fff', emissiveMap: this.strip(), emissiveIntensity: frosted ? .045 : .45,
      clearcoat: frosted ? .15 : 1,
      roughness: frosted ? .62 : .08,
      transparent: true,
      depthWrite: false,
      opacity: frosted ? .53 : .22,
    })
    this.materials.set(key, glass)
    return glass
  }
}
