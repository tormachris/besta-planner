import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { dimensions } from './model'
import { makeCouch, makeItem } from './furniture3d'
import { makeFloor, makeWall, wallAngle } from './shell3d'
import { Materials } from './materials3d'
import type { Project, Wall } from './types'

export type CameraControls = { zoomBy: (factor: number) => void; reset: () => void }
type View = {
  project: Project
  walls: Wall[]
  colliding: Set<string>
  activeWall: string
  onUnavailable?: () => void
  controlsRef?: Ref<CameraControls>
}

function disposeScene(scene: THREE.Scene) {
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  scene.traverse(object => {
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      object.geometry.dispose()
      for (const mat of [object.material].flat()) materials.add(mat)
    }
    if (object instanceof THREE.Sprite) materials.add(object.material)
    if (object instanceof THREE.DirectionalLight) object.dispose()
  })
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) {
    texture.dispose()
    // Release the backing stores promptly on devices with tight canvas limits.
    if (texture.image instanceof HTMLCanvasElement) texture.image.width = texture.image.height = 0
  }
}

function lightScene(scene: THREE.Scene, renderer: THREE.WebGLRenderer, centre: THREE.Vector3, radius: number) {
  const studio = new RoomEnvironment()
  const generator = new THREE.PMREMGenerator(renderer)
  const reflections = generator.fromScene(studio, 0, .1, 100, { size: 128 })
  studio.dispose()
  generator.dispose()
  scene.environment = reflections.texture
  scene.environmentIntensity = .32

  const sun = new THREE.DirectionalLight('#fff9f0', 1.62)
  sun.target.position.copy(centre)
  sun.position.set(.52, 1, .76).multiplyScalar(radius * 2).add(centre)
  sun.castShadow = true
  const shadow = sun.shadow
  shadow.mapSize.set(2048, 2048)
  shadow.bias = -.00012
  shadow.normalBias = 2
  shadow.radius = 4
  Object.assign(shadow.camera, {
    left: -radius, right: radius, top: radius, bottom: -radius, near: 10, far: radius * 5,
  })
  shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target, new THREE.HemisphereLight('#f4f8ff', '#e3dcd4', 1.31))
  return reflections
}

// Fit the projected silhouette of the cutaway to the available space, allowing
// for perspective and the different proportions of each room and viewport.
function fit(camera: THREE.PerspectiveCamera, controls: OrbitControls, vertices: THREE.Vector3[], angle: number) {
  const axis = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(63), Math.PI / 6 - angle)
  const right = new THREE.Vector3().crossVectors(camera.up, axis).normalize()
  const up = new THREE.Vector3().crossVectors(axis, right)
  const centre = new THREE.Box3().setFromPoints(vertices).getCenter(new THREE.Vector3())
  const halfY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
  const halfX = halfY * camera.aspect
  // At each depth the left and right limits shift towards the observer.
  const projectedMidpoint = (direction: THREE.Vector3, half: number) => {
    let low = Infinity, high = -Infinity
    for (const point of vertices) {
      const v = point.clone().sub(centre)
      const delta = v.dot(axis) * half
      low = Math.min(low, v.dot(direction) - delta)
      high = Math.max(high, v.dot(direction) + delta)
    }
    return (low + high) / 2
  }
  controls.target.copy(centre)
    .addScaledVector(right, projectedMidpoint(right, halfX))
    .addScaledVector(up, projectedMidpoint(up, halfY))
  let distance = 0
  for (const point of vertices) {
    const v = point.clone().sub(controls.target)
    const limit = Math.max(Math.abs(v.dot(right)) / halfX, Math.abs(v.dot(up)) / halfY)
    distance = Math.max(distance, v.dot(axis) + limit * 1.1)
  }
  camera.position.copy(controls.target).addScaledVector(axis, distance)
  controls.update()
}

function mount(host: HTMLDivElement, { project, walls, colliding, activeWall }: View) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!context) return null
  host.appendChild(canvas)
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const scene = new THREE.Scene()
  const palette = new Materials()
  const floor = makeFloor(project, walls)
  scene.add(floor.mesh, makeCouch(project.couch, palette, colliding.has('couch')))
  const floorVertices: THREE.Vector3[] = []
  const wallMeshes = walls.map((wall, index) => {
    const { mesh, paint, cutaway } = makeWall(project, wall, walls[(index + walls.length - 1) % walls.length], palette, colliding)
    scene.add(mesh)
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion)
    const inside = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, mesh.position)
    const base = mesh.position.clone().setY(-80)
    floorVertices.push(base)
    const top = base.clone().setY(project.room.ceilingHeightMm)
    const end = new THREE.Vector3(wall.end.x, top.y, wall.end.y)
    return { cutaway, inside, paint, corners: [top, end] }
  })
  for (const item of project.objects) {
    const wall = walls.find(w => w.id === item.wallId)
    if (!wall) continue
    const cabinet = makeItem(item, palette, colliding.has(item.id))
    cabinet.rotation.y = -wallAngle(wall)
    cabinet.position.set(wall.start.x, dimensions(item, project.objects).bottom, wall.start.y)
    cabinet.translateX(item.offsetMm)
    scene.add(cabinet)
  }
  const bounds = new THREE.Box3().setFromPoints(floorVertices)
  bounds.max.y = project.room.ceilingHeightMm
  const centre = bounds.getCenter(new THREE.Vector3())
  const radius = bounds.getSize(new THREE.Vector3()).length() * .54
  const reflections = lightScene(scene, renderer, centre, radius)

  const camera = new THREE.PerspectiveCamera(32, 1, 40, radius * 70)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 150
  controls.maxDistance = radius * 50
  controls.maxPolarAngle = Math.PI * .49
  controls.enableDamping = false
  controls.zoomToCursor = true
  let moved = false
  let frame = 0
  const render = () => {
    frame = 0
    for (const { cutaway, inside } of wallMeshes) cutaway(inside.distanceToPoint(camera.position) > 0)
    renderer.render(scene, camera)
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render) }
  controls.addEventListener('change', schedule)
  controls.addEventListener('start', () => { moved = true })
  const resize = () => {
    const width = host.clientWidth, height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    floor.resizeLabels(camera, height)
    if (!moved) {
      const angle = wallAngle(walls.find(w => w.id === activeWall) ?? walls[0])
      fit(camera, controls, floorVertices, angle)
      const visible = wallMeshes.filter(w => w.inside.distanceToPoint(camera.position) > 0)
      fit(camera, controls, [...floorVertices, ...visible.flatMap(w => w.corners)], angle)
    }
    schedule()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  return {
    face(wallId: string) {
      if (wallId === activeWall) return
      activeWall = wallId
      moved = false
      resize()
    },
    zoomBy(factor: number) {
      moved = true
      camera.position.sub(controls.target).divideScalar(factor).add(controls.target)
      controls.update()
    },
    reset() {
      moved = false
      resize()
    },
    paint({ wallColor, floorColor, showDoorSwings, showAreas }: Project['display']) {
      floor.color.set(floorColor)
      floor.swings.visible = !!showDoorSwings
      floor.areas.visible = showAreas !== false
      for (const wall of wallMeshes) wall.paint(wallColor)
      schedule()
    },
    dispose() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      controls.dispose()
      disposeScene(scene)
      reflections.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

export default function Room3D(view: View) {
  const host = useRef<HTMLDivElement>(null)
  const viewport = useRef<ReturnType<typeof mount>>(null)
  const { project, activeWall } = view
  useImperativeHandle(view.controlsRef, () => ({
    zoomBy: factor => viewport.current?.zoomBy(factor),
    reset: () => viewport.current?.reset(),
  }), [])
  useEffect(() => {
    viewport.current = mount(host.current!, view)
    if (!viewport.current) view.onUnavailable?.()
    return () => viewport.current?.dispose()
  }, [project.room, project.objects, project.couch])
  useEffect(() => viewport.current?.face(activeWall), [activeWall])
  useEffect(() => viewport.current?.paint(project.display), [project.display])
  return <div ref={host} role="img" aria-label="A nappali térbeli nézete" style={{ width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none' }} />
}
