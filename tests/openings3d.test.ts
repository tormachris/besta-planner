import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { solveRoom } from '../src/geometry'
import { defaultRoom, makeOpening } from '../src/model'
import { makeSwing } from '../src/openings3d'
import { wallGeometry } from '../src/shell3d'
import type { Door } from '../src/types'

describe('3D openings', () => {
  it('cuts through both faces of the wall for adjacent, overlapping and clipped openings', () => {
    const walls = solveRoom(defaultRoom)!
    const wall = walls[0], height = defaultRoom.ceilingHeightMm
    const openings = [
      makeOpening('single-door', wall.id, 500),
      makeOpening('single-window', wall.id, 1400),
      { ...makeOpening('single-window', wall.id, 1000), heightMm: 2100 },
      makeOpening('double-window', wall.id, wall.lengthMm - 350),
    ]
    const geometry = wallGeometry(wall, walls.at(-1)!, height, openings)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    const ray = new THREE.Raycaster()
    for (let x = 25; x < wall.lengthMm; x += 100) {
      for (let y = 25; y < height; y += 100) {
        const hole = openings.some(o => x >= o.offsetMm && x < o.offsetMm + o.widthMm &&
          y >= o.bottomMm && y < o.bottomMm + o.heightMm)
        ray.set(new THREE.Vector3(x, y, 100), new THREE.Vector3(0, 0, -1))
        expect(ray.intersectObject(mesh).length > 0, `wall at ${x},${y}`).toBe(!hole)
      }
    }
    geometry.computeBoundingBox()
    expect(geometry.boundingBox!.max.y).toBe(height)
  })

  it('shows the correct hinge sides, sweep directions and radii', () => {
    const door = makeOpening('single-door', 'A', 0) as Door
    const bounds = (o: Door) => new THREE.Box3().setFromObject(makeSwing(o))
    const left = bounds(door)
    expect(left.min.x).toBeLessThan(0)
    expect(left.max.z).toBeCloseTo(door.widthMm)
    const right = bounds({ ...door, hinge: 'right', swing: 'out' })
    expect(right.max.x).toBeGreaterThan(door.widthMm)
    expect(right.min.z).toBeCloseTo(-door.widthMm)
    const pair = bounds({ ...door, leaves: 2 })
    expect(pair.min.x).toBeCloseTo(left.min.x)
    expect(pair.max.x).toBeCloseTo(right.max.x)
    expect(pair.max.z).toBeCloseTo(door.widthMm / 2)
  })
})
