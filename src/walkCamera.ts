import * as THREE from 'three'
import { radius } from './walkGeometry'
import type { Point, WalkBridge, WalkPose } from './types'

const { clamp, degToRad, radToDeg, euclideanModulo } = THREE.MathUtils

export function applyWalkPose(camera: THREE.PerspectiveCamera, pose: WalkPose) {
  camera.position.set(pose.x, pose.eyeMm, pose.y)
  // The floor plan uses clockwise degrees from +X. A Three camera faces -Z.
  camera.rotation.set(degToRad(pose.pitchDeg), -degToRad(90 + pose.yawDeg), 0, 'YXZ')
  if (camera.fov !== pose.fovDeg) {
    camera.fov = pose.fovDeg
    camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
}

export function zoomFov(fov: number, factor: number) {
  return clamp(radToDeg(2 * Math.atan(Math.tan(degToRad(fov / 2)) / factor)), 30, 100)
}

export function destinationMark() {
  const mark = new THREE.Group()
  mark.userData.ignoreMeasurement = true
  for (const [inner, outer, opacity] of [[0, 112, .23], [112, 132, .9]]) {
    const material = new THREE.MeshBasicMaterial({
      color: '#ffffff', opacity, transparent: true, depthWrite: false, toneMapped: false,
    })
    mark.add(new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), material))
  }
  mark.rotation.x = -Math.PI / 2
  mark.visible = false
  return mark
}

export function standingMark() {
  // Use one draw call for a blue ring with pale edges on both dark and light floors.
  const shape = new THREE.RingGeometry(radius-28,radius,64,5)
  const positions = shape.attributes.position
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count*3),3)
  const blue = new THREE.Color('#315ce8')
  for (let i=0; i<positions.count; i++) {
    const r = Math.hypot(positions.getX(i),positions.getY(i))
    if (r > radius-1 || r < radius-27) colors.setXYZ(i,1,1,1)
    else colors.setXYZ(i,blue.r,blue.g,blue.b)
  }
  shape.setAttribute('color',colors)
  const mark = new THREE.Mesh(shape,new THREE.MeshBasicMaterial({
    vertexColors:true, opacity:.94, transparent:true, depthTest:false, depthWrite:false, toneMapped:false,
  }))
  // The standing space is clear of furniture. Draw over both floor and rug
  // when the circle straddles the edge of a rug.
  mark.renderOrder = 1
  mark.rotation.x = -Math.PI / 2
  mark.userData.ignoreMeasurement = true
  mark.visible = false
  return mark
}

export function floorPicker(camera: THREE.PerspectiveCamera, blockers: THREE.Mesh[]) {
  const picker = new THREE.Raycaster()
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const point = new THREE.Vector3()
  const screen = new THREE.Vector2()
  const hits: THREE.Intersection[] = []
  return (u: number, v: number): Point | undefined => {
    picker.setFromCamera(screen.set(u * 2 - 1, 1 - v * 2), camera)
    if (!picker.ray.intersectPlane(floor, point)) return
    // Test only opaque solids up to the floor, excluding floor overlays.
    picker.far = point.distanceTo(camera.position)
    if (picker.far > camera.far) return
    hits.length = 0
    for (const object of blockers) {
      // Three can skip detailed triangle tests if the ray misses these bounds.
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      if (picker.intersectObject(object, false, hits).length) return
    }
    return { x: point.x, y: point.z }
  }
}

type WalkInput = {
  canvas: HTMLCanvasElement
  session: () => WalkBridge
  pick: (u: number, v: number) => Point | undefined
  hover: (target?: Point) => void
}

// Keep view gestures local to the canvas. A tap can become a drag or pinch
// without moving the visitor or committing intermediate poses to the project.
export function walkInput({ canvas, session, pick, hover }: WalkInput) {
  const pointers = new Map<number, Point>()
  let dragged = false
  let zoomTimer = 0
  let hoverFrame = 0
  let hoverPosition: Point
  const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
  const position = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY })

  function target({ x, y }: Point) {
    const rect = canvas.getBoundingClientRect()
    return pick((x - rect.left) / rect.width, (y - rect.top) / rect.height)
  }

  function clearMark() {
    cancelAnimationFrame(hoverFrame)
    hoverFrame = 0
    hover()
  }

  function down(event: PointerEvent) {
    if (event.button !== 0 || pointers.size >= 2) return
    clearMark()
    if (pointers.size === 0) session().stop()
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, position(event))
    dragged = pointers.size > 1
  }

  function move(event: PointerEvent) {
    const previous = pointers.get(event.pointerId)
    const point = position(event)
    if (!previous) {
      if (pointers.size || event.pointerType !== 'mouse' || canvas.closest('.measuring')) return
      hoverPosition = point
      if (!hoverFrame) hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0
        const to = target(hoverPosition)
        hover(to && session().canStand(to) ? to : undefined)
      })
      return
    }
    if (point.x === previous.x && point.y === previous.y) return
    if (!dragged && gap(previous, point) < 4) return
    dragged = true
    const walk = session()
    const pose = walk.getPose()
    pointers.set(event.pointerId, point)
    if (pointers.size === 2) {
      const [a, b] = pointers.values()
      const fixed = a === point ? b : a
      const factor = Math.max(1, gap(point, fixed)) / Math.max(1, gap(previous, fixed))
      walk.change({ fovDeg: zoomFov(pose.fovDeg, factor) }, false)
      return
    }
    const degrees = pose.fovDeg / Math.max(1, canvas.clientHeight)
    walk.change({
      yawDeg: euclideanModulo(pose.yawDeg + (previous.x - point.x) * degrees, 360),
      pitchDeg: clamp(pose.pitchDeg + (point.y - previous.y) * degrees, -89, 89),
    }, false)
  }

  function up(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return
    if (event.type === 'pointerup') move(event)
    pointers.delete(event.pointerId)
    if (pointers.size) return
    if (dragged) session().change({}, true)
    else if (event.type === 'pointerup' && !canvas.closest('.measuring')) {
      const point = target(position(event))
      if (point) session().destination(point)
    }
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()
    clearMark()
    const walk = session()
    if (!zoomTimer) walk.stop()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
    const factor = Math.exp(-event.deltaY * unit * .0015)
    walk.change({ fovDeg: zoomFov(walk.getPose().fovDeg, factor) }, false)
    clearTimeout(zoomTimer)
    zoomTimer = window.setTimeout(() => {
      zoomTimer = 0
      session().change({}, true)
    }, 140)
  }

  const abort = new AbortController()
  const options = { signal: abort.signal }
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', down, options)
  canvas.addEventListener('pointermove', move, options)
  canvas.addEventListener('pointerleave', clearMark, options)
  canvas.addEventListener('pointerup', up, options)
  canvas.addEventListener('pointercancel', up, options)
  canvas.addEventListener('lostpointercapture', up, options)
  canvas.addEventListener('wheel', wheel, { ...options, passive: false })
  return () => {
    abort.abort()
    clearMark()
    clearTimeout(zoomTimer)
    for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
}
