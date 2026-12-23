import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { surfaceRuler } from './ruler3d'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoomModel } from './roomModel3d'
import { wallAngle } from './shell3d'
import { applyWalkPose, destinationMark, floorPicker, standingMark, walkInput, zoomFov } from './walkCamera'
import type { Project, WalkBridge, Wall } from './types'

type RulerCamera = ReturnType<typeof surfaceRuler> & { redraw?: () => void }
export type CameraControls = { ruler: () => RulerCamera | undefined; zoomBy: (factor: number) => void; reset: () => void }
type View = {
  project: Project
  walls: Wall[]
  colliding: Set<string>
  activeWall: string
  visible: boolean
  walk?: WalkBridge
  onUnavailable?: () => void
  controlsRef?: Ref<CameraControls>
}

function lightScene(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const studio = new RoomEnvironment()
  const generator = new THREE.PMREMGenerator(renderer)
  const reflections = generator.fromScene(studio, 0, .1, 100, { size: 128 })
  studio.dispose()
  generator.dispose()
  scene.environment = reflections.texture

  const sun = new THREE.DirectionalLight('#fff9f0', 1.62)
  sun.castShadow = true
  const shadow = sun.shadow
  shadow.mapSize.set(2048, 2048)
  shadow.bias = -.00012
  shadow.normalBias = 2
  shadow.radius = 4
  const sky=new THREE.HemisphereLight('#f4f8ff', '#e3dcd4')
  scene.add(sun,sun.target,sky)
  return {
    reflections,
    setNight(night:boolean) {
      scene.environmentIntensity=night ? .036 : .27
      sun.color.set(night ? '#91afff' : '#fff9f0')
      sun.intensity=night ? .12 : 1.42
      sky.intensity=night ? .17 : 1.14
      sky.color.set(night ? '#82a6ed' : '#f4f8ff')
      sky.groundColor.set(night ? '#827c9c' : '#e3dcd4')
    },
    fit(centre: THREE.Vector3, radius: number) {
      sun.target.position.copy(centre)
      sun.position.set(.52, 1, .76).multiplyScalar(radius * 2).add(centre)
      Object.assign(shadow.camera, {
        left: -radius, right: radius, top: radius, bottom: -radius, near: 10, far: radius * 5,
      })
      shadow.camera.updateProjectionMatrix()
    },
  }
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

function mount(host: HTMLDivElement) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!context) return null
  host.appendChild(canvas)
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  const pixelRatio=Math.min(window.devicePixelRatio,2)
  canvas.style.width = canvas.style.height = '100%'
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const scene = new THREE.Scene()
  const backing = new THREE.Color('#a69f96')
  const model = new RoomModel(scene)
  const light = lightScene(scene, renderer)
  const camera = new THREE.PerspectiveCamera(32, 1, 40)
  const visitor = new THREE.PerspectiveCamera(68, 1, 12)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 150
  controls.maxPolarAngle = Math.PI * .49
  controls.zoomToCursor = true
  const mark = destinationMark()
  const standing = standingMark()
  scene.add(mark,standing)
  const pick = floorPicker(visitor, model.blockers)
  let visible = false
  let walk: WalkBridge | undefined
  let unsubscribe: (() => void) | undefined
  let detach: (() => void) | undefined
  let activeWall = ''
  let angle = 0
  let moved = false
  let frame = 0
  let width = 0, height = 0
  let resizePending = false
  let pendingRestore=0, lastMotion=-Infinity
  let display: Project['display'] | undefined
  let orbitDrawn = false
  let measurement: RulerCamera | undefined

  const render = () => {
    frame = 0
    if (!visible || !width || !height) return
    // Resizing clears WebGL's drawing buffer. Always redraw in the same
    // callback so a camera gesture cannot present a transparent frame.
    const ratio = pendingRestore ? Math.min(pixelRatio,.9) : pixelRatio
    if (resizePending || renderer.getPixelRatio() !== ratio) {
      renderer.setDrawingBufferSize(width,height,ratio)
      resizePending = false
    }
    for (const { cutaway, inside } of model.panels) cutaway(!!walk || inside.distanceToPoint(camera.position) > 0)
    renderer.render(scene, walk ? visitor : camera)
    measurement?.redraw?.()
    orbitDrawn = !walk
  }
  const schedule = () => {
    orbitDrawn = false
    if (visible && !frame) frame = requestAnimationFrame(render)
  }
  function restoreResolution() {
    clearTimeout(pendingRestore)
    pendingRestore=0
    lastMotion=-Infinity
    if (renderer.getPixelRatio()!==pixelRatio) schedule()
  }
  function motion() {
    const now=performance.now()
    if (visible && (pendingRestore || now-lastMotion<100)) {
      clearTimeout(pendingRestore)
      pendingRestore=window.setTimeout(restoreResolution,180)
    }
    lastMotion=now
    schedule()
  }
  controls.addEventListener('change', () => moved ? motion() : schedule())
  controls.addEventListener('start', () => { moved = true })

  const updatePose = () => {
    if (!walk) return
    const pose = walk.getPose()
    applyWalkPose(visitor, pose)
    standing.position.set(pose.x, 0, pose.y)
    standing.visible = true
    mark.visible = false
    motion()
  }

  function setWalk(next?: WalkBridge) {
    const orbit = visible && !next
    if (controls.enabled !== orbit) {
      controls.enabled = orbit
      if (orbit) controls.connect(canvas)
      else controls.disconnect()
    }
    if (walk === next) return
    unsubscribe?.()
    if (walk?.getPose !== next?.getPose) {
      detach?.()
      detach = unsubscribe = undefined
    }
    walk = next
    standing.visible = false
    // Keep fine joints at grazing angles in the shadow colour of the room.
    scene.background = walk ? backing : null
    if (walk) {
      unsubscribe = walk.subscribe(updatePose)
      updatePose()
      detach ??= walkInput({
        canvas, pick, session: () => walk!,
        hover(target) {
          if (!target && !mark.visible) return
          if (target) mark.position.set(target.x, 6 + model.floorHeight(target.x, target.y), target.y)
          mark.visible = !!target
          schedule()
        },
      })
    }
  }

  function resize(force = false) {
    if (!visible || !host.clientWidth || !host.clientHeight) return
    if (width !== host.clientWidth || height !== host.clientHeight) {
      width = host.clientWidth
      height = host.clientHeight
      resizePending = true
      visitor.aspect = camera.aspect = width / height
      visitor.updateProjectionMatrix()
      camera.updateProjectionMatrix()
    } else if (!force) return
    model.resizeLabels(camera, height)
    if (!walk && !moved) {
      const floorVertices = model.panels.map(w => w.base)
      fit(camera, controls, floorVertices, angle)
      const facing = model.panels.filter(w => w.inside.distanceToPoint(camera.position) > 0)
      fit(camera, controls, [...floorVertices, ...facing.flatMap(w => w.corners)], angle)
    }
    schedule()
  }
  const observer = new ResizeObserver(() => resize())
  observer.observe(host)
  canvas.addEventListener('webglcontextrestored', schedule)
  return {
    sync(view: View) {
      const wasVisible = visible
      visible = view.visible
      if (!visible) {
        setWalk()
        restoreResolution()
        cancelAnimationFrame(frame)
        frame = 0
        return
      }
      const { project, walls, colliding } = view
      const { edited, newRoom, changed } = model.sync(project, walls, colliding, view.walk)
      if (newRoom) {
        const bounds = new THREE.Box3().setFromPoints(model.panels.map(w => w.base))
        bounds.max.y = project.room.ceilingHeightMm
        const radius = bounds.getSize(new THREE.Vector3()).length() * .54
        light.fit(bounds.getCenter(new THREE.Vector3()), radius)
        camera.far = visitor.far = radius * 70
        camera.updateProjectionMatrix()
        visitor.updateProjectionMatrix()
        controls.maxDistance = radius * 50
      }
      if (!display || display.night!==project.display.night) {
        light.setNight(!!project.display.night)
        backing.set(project.display.night?'#181e32':'#a69f96')
      }
      if (edited) renderer.shadowMap.needsUpdate = true
      const face = newRoom || activeWall !== view.activeWall
      if (face) {
        activeWall = view.activeWall
        angle = wallAngle(walls.find(w => w.id === activeWall) ?? walls[0])
        moved = false
      }
      const changedMode = !!walk !== !!view.walk
      setWalk(view.walk)
      // Showing the unchanged canvas reuses its last composited image. Any
      // pending camera move, context restore, edit or size change redraws it.
      const reuse = !wasVisible && orbitDrawn && !walk && !changed && !face && display === project.display
      display = project.display
      if (!wasVisible || changedMode || face || edited) resize(!reuse)
      else schedule()
    },
    ruler() {
      return measurement ??= surfaceRuler(scene, () => walk ? visitor : camera)
    },
    zoomBy(factor: number) {
      if (walk) {
        walk.stop()
        walk.change({ fovDeg: zoomFov(walk.getPose().fovDeg, factor) }, true)
        return
      }
      moved = true
      camera.position.sub(controls.target).divideScalar(factor).add(controls.target)
      controls.update()
    },
    reset() {
      if (walk) {
        walk.stop()
        walk.change({ pitchDeg: 0, fovDeg: 68 }, true)
        return
      }
      moved = false
      resize(true)
    },
    dispose() {
      visible = false
      setWalk()
      clearTimeout(pendingRestore)
      observer.disconnect()
      canvas.removeEventListener('webglcontextrestored', schedule)
      cancelAnimationFrame(frame)
      controls.dispose()
      model.dispose()
      light.reflections.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

export default function Room3D(view: View) {
  const host = useRef<HTMLDivElement>(null)
  const viewport = useRef<ReturnType<typeof mount>>(null)
  useImperativeHandle(view.controlsRef, () => ({
    ruler: () => viewport.current?.ruler(),
    zoomBy: factor => viewport.current?.zoomBy(factor),
    reset: () => viewport.current?.reset(),
  }), [])
  useEffect(() => {
    if (view.visible && !viewport.current) {
      viewport.current = mount(host.current!)
      if (!viewport.current) view.onUnavailable?.()
    }
    viewport.current?.sync(view)
  }, [view.visible, view.walk, view.activeWall, view.walls, view.colliding,
    view.project.room, view.project.objects, view.project.wardrobes, view.project.couch, view.project.decor, view.project.display])
  useEffect(() => () => {
    viewport.current?.dispose()
    viewport.current = null
  }, [])
  return <div ref={host} role="img" aria-label={view.walk ? 'Bejárás saját nézőpontból' : 'A nappali térbeli nézete'}
    style={{ width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none' }} />
}
