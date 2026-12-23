import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Piece } from '../src/furniture3d'
import { applyWalkPose, destinationMark, floorPicker, standingMark, zoomFov } from '../src/walkCamera'

describe('Walk camera', () => {
  const pose = { x: 900, y: 1700, eyeMm: 1850, yawDeg: 0, pitchDeg: -45, fovDeg: 60 }

  it('uses the same clockwise compass and millimetre positions as the plan', () => {
    const camera = new THREE.PerspectiveCamera(68, 1.5, 12, 30000)
    const pick = floorPicker(camera, [])
    for (const [yawDeg, x, y] of [[0, 2750, 1700], [90, 900, 3550], [180, -950, 1700], [270, 900, -150]]) {
      applyWalkPose(camera, { ...pose, yawDeg })
      const target = pick(.5, .5)!
      expect(target.x).toBeCloseTo(x)
      expect(target.y).toBeCloseTo(y)
    }
    expect(pick(.75, .5)!.x).toBeGreaterThan(pose.x)
    expect(pick(.5, .75)!.y).toBeGreaterThan(pick(.5, .5)!.y)
  })

  it('ignores the sky and rejects floor targets behind solid furniture', () => {
    const camera = new THREE.PerspectiveCamera(68, 1.5, 12, 30000)
    const obstacle = new THREE.Mesh(new THREE.BoxGeometry(600, 1920, 400))
    const pick = floorPicker(camera, [obstacle])
    applyWalkPose(camera, { ...pose, pitchDeg: 15 })
    expect(pick(.5, .5)).toBeUndefined()
    applyWalkPose(camera, pose)
    obstacle.position.set(2000, 960, 1700)
    obstacle.updateMatrixWorld()
    expect(pick(.5, .5)).toBeUndefined()
    obstacle.position.x = 3500
    obstacle.updateMatrixWorld()
    expect(pick(.5, .5)!.x).toBeCloseTo(2750)
  })

  it('outlines the 40 cm standing space on the floor without covering its centre', () => {
    const circle = standingMark()
    // The marker spans up to two floor heights when crossing a rug edge.
    expect(circle.material.depthTest).toBe(false)
    circle.position.set(900, 12, 1700)
    circle.visible = true
    circle.updateMatrixWorld()
    const hit = (dx:number,dz:number) => new THREE.Raycaster(
      new THREE.Vector3(900+dx,1850,1700+dz), new THREE.Vector3(0,-1,0)).intersectObject(circle)[0]
    expect(hit(0,0)).toBeUndefined()
    expect(hit(201,0)).toBeUndefined()
    expect(hit(190,0).point.y).toBeCloseTo(12)
    expect(hit(0,-190).point.y).toBeCloseTo(12)
    for (const mark of [circle,destinationMark()]) expect(mark.userData.ignoreMeasurement).toBe(true)
  })

  it('preserves a reversible zoom scale within sensible viewing angles', () => {
    expect(zoomFov(68, 10)).toBe(30)
    expect(zoomFov(68, .01)).toBe(100)
    expect(zoomFov(zoomFov(68, 1.25), .8)).toBeCloseTo(68)
  })
})

describe('Indexed furniture', () => {
  it.each([2, 15])('keeps every triangle, normal and UV at radius %i', radius => {
    const piece = new Piece()
    const material = new THREE.MeshStandardMaterial()
    const expected = new RoundedBoxGeometry(600, 640, 40, radius > 8 ? 3 : 1, radius)
      .rotateX(.1).translate(300, 320, 20)
    piece.box(material, [0, 0, 0], [600, 640, 40], radius, .1)
    const mesh = piece.assemble().children[0] as THREE.Mesh
    expect(mesh.geometry.attributes.position.count).toBeLessThan(expected.attributes.position.count / 2)
    const expanded = mesh.geometry.toNonIndexed()
    for (const name of ['position', 'normal', 'uv']) {
      expect(expanded.getAttribute(name).array).toEqual(expected.getAttribute(name).array)
    }
  })
})
