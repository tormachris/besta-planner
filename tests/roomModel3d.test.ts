import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { catalog } from '../src/catalog'
import { newDecor, rotatePoint } from '../src/decor'
import { footprint, solveRoom } from '../src/geometry'
import { Materials } from '../src/materials3d'
import { defaultRoom, makeUnit, newProject } from '../src/model'
import { RoomModel } from '../src/roomModel3d'
import type { Project } from '../src/types'

// Keep real furniture and transforms, skipping the canvas textures in Node.
vi.mock('../src/shell3d', async importOriginal => ({
  ...await importOriginal<typeof import('../src/shell3d')>(),
  makeWall: () => ({ mesh: new THREE.Group(), paint() {} }),
  makeFloor: () => ({
    mesh: new THREE.Group(), color: new THREE.Color(), ceiling: {}, swings: {}, areas: {}, labels: [],
  }),
}))

const room = { ...defaultRoom, cornerAnglesDeg: { ...defaultRoom.cornerAnglesDeg, 'D/A': 75 } }
const walls = solveRoom(room)!
afterEach(() => { vi.restoreAllMocks() })

function render(project: Project) {
  vi.spyOn(Materials.prototype, 'solid').mockReturnValue(new THREE.MeshStandardMaterial())
  project.couch.removed = true
  const scene = new THREE.Scene()
  new RoomModel(scene).sync(project, walls, new Set())
  return scene.children[0].children.slice(walls.length)
}

it.each(['floor', 'wall'] as const)('keeps repeated %s cabinets flush with their walls', mount => {
  const frame = catalog.frames.find(f => f.w === 600 && f.d === 400 && f.h === 640)!
  const project = newProject(room, walls)
  const bottomMm = mount === 'wall' ? 1400 : 0
  // Wall D faces past 90 degrees. Reuse its first model both here and on another wall.
  const units = [walls[3], walls[3], walls[0]].map((wall, i) => ({
    ...makeUnit(frame, wall.id, 500 + i * frame.w), mount, bottomMm,
  }))
  const groups = render({ ...project, objects: units })
  units.forEach((unit, i) => {
    const wall = walls.find(w => w.id === unit.wallId)!
    const back = footprint(wall, unit.offsetMm, frame.w, frame.d)
    for (const end of [0, 1]) {
      const actual = groups[i].localToWorld(new THREE.Vector3(end * frame.w, 0, 0))
      const expected = new THREE.Vector3(back[end].x, bottomMm, back[end].y)
      expect(actual.distanceTo(expected)).toBeLessThan(0.001)
    }
  })
})

it('orients each copy of a chair independently of the first chair', () => {
  const decor = [135, 30, 180].map((rotationDeg, i) => ({
    ...newDecor('chair', walls), x: 1000 + i * 1000, rotationDeg,
  }))
  const groups = render({ ...newProject(room, walls), decor })
  decor.forEach((chair, i) => {
    const front = groups[i].getWorldDirection(new THREE.Vector3())
    const expected = rotatePoint(0, 1, chair.rotationDeg)
    expect(front.x).toBeCloseTo(expected.x)
    expect(front.z).toBeCloseTo(expected.y)
  })
})
