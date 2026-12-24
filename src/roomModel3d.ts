import { makeStraightWardrobe } from './straightWardrobe3d'
import { straightModel } from './straightWardrobes'
import { cabinetFor } from './tvStands'
import { makeTvStand } from './tvStand3d'
import { placedWardrobes } from './wardrobes'
import { makeWardrobe } from './wardrobe3d'
import * as THREE from 'three'
import { kitchensFor } from './kitchenLayouts'
import { makeKitchen, setKitchenLight } from './kitchen3d'
import type { Kitchen } from './kitchen'
import { LightField } from './lightField3d'
import { isCeiling, placedDecor } from './decor'
import { decorKey, makeDecor } from './decor3d'
import { makeCouch, makeItem } from './furniture3d'
import { Materials } from './materials3d'
import { dimensions } from './model'
import { makeFloor, makeWall, wallAngle } from './shell3d'
import type { Decor, Project, WalkBridge, Wall } from './types'

function disposeParts(objects: THREE.Object3D[], palette: Materials, releasePalette = false) {
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const geometry = new Set<THREE.BufferGeometry>()
  for (const root of objects) root.traverse(object => {
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      geometry.add(object.geometry)
      for (const mat of [object.material].flat()) materials.add(mat)
    }
    if (object instanceof THREE.Sprite) materials.add(object.material)
    if (object instanceof THREE.DirectionalLight) object.dispose()
  })
  for (const shape of geometry) shape.dispose()
  const shared = palette.resources()
  for (const mat of shared.materials) {
    if (releasePalette) materials.add(mat)
    else materials.delete(mat)
  }
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const map of shared.textures) {
    if (releasePalette) textures.add(map)
    else textures.delete(map)
  }
  for (const texture of textures) {
    texture.dispose()
    // Release the backing stores promptly on devices with tight canvas limits.
    if (typeof HTMLCanvasElement !== 'undefined' && texture.image instanceof HTMLCanvasElement) texture.image.width = texture.image.height = 0
  }
}

function wallPanel(project: Project, wall: Wall, previous: Wall, palette: Materials, hits: Set<string>) {
  const panel = makeWall(project, wall, previous, palette, hits)
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(panel.mesh.quaternion)
  const inside = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, panel.mesh.position)
  const base = panel.mesh.position.clone().setY(-80)
  const top = base.clone().setY(project.room.ceilingHeightMm)
  const end = new THREE.Vector3(wall.end.x, top.y, wall.end.y)
  return { ...panel, inside, base, corners: [top, end] }
}

const wallContents = (p: Project) => [...p.objects, ...(p.room.openings ?? []), ...(p.room.protrusions ?? [])]
const noHits = new Set<string>()
const onFloor = (item: Decor) => !item.supportId && !item.wallId && !isCeiling(item)

function samePlacement(a:Decor,b:Decor) {
  return a===b || (a.kind==='lamp' && a.lampId===b.lampId && a.id===b.id &&
    a.x===b.x && a.y===b.y && a.supportId===b.supportId && a.rotationDeg===b.rotationDeg)
}

function sameAreas(a:Project,b:Project) {
  const before=a.room.areas??[], after=b.room.areas??[]
  return before===after || (before.length===after.length && before.every((area,i)=>{
    const next=after[i]
    return area===next || (area.id===next.id && area.points===next.points && area.color===next.color &&
      area.name===next.name && area.kitchen===next.kitchen)
  }))
}

// The only opening geometry on the floor is the door swing.
function sameDoors(a:Project,b:Project) {
  if (a.room.openings===b.room.openings) return true
  const before=a.room.openings?.filter(o=>o.kind==='door')??[]
  const after=b.room.openings?.filter(o=>o.kind==='door')??[]
  return before.length===after.length && before.every((o,i)=>o===after[i])
}

// Keep board, textile and label buffers during wall-mounted and supported
// accessory edits. Only objects touching the floor change its contact shadows.
function floorChanged(previous: Project, project: Project, old: Set<string>, hits: Set<string>) {
  const { room } = project
  if (!sameAreas(previous,project) || !sameDoors(previous,project) ||
      previous.room.protrusions !== room.protrusions || previous.objects !== project.objects || previous.wardrobes !== project.wardrobes ||
      previous.couch !== project.couch) return true
  const a = previous.decor?.filter(onFloor) ?? []
  const b = project.decor?.filter(onFloor) ?? []
  return a.length !== b.length || b.some((item, i) => !samePlacement(item,a[i]) ||
    (item.kind === 'rug' && old.has(item.id) !== hits.has(item.id)))
}

// Keep one set of GPU resources for the current design. Only re-evaluate
// geometry when a 3D view becomes visible after editing or changing warnings.
export class RoomModel {
  private readonly palette = new Materials()
  private readonly contents = new THREE.Group()
  private readonly field = new LightField()
  private readonly ceilingLights:THREE.Group[]=[]
  private readonly sky:THREE.MeshBasicMaterial[]=[]
  private readonly kitchenIds=new WeakMap<Kitchen,number>()
  private kitchenId=0
  private project?: Project
  private hits = noHits
  private assemblies = new Map<string, THREE.Group>()
  private floor?: ReturnType<typeof makeFloor>
  panels: ReturnType<typeof wallPanel>[] = []
  blockers: THREE.Mesh[] = []
  constructor(private scene: THREE.Scene) {
    scene.add(this.contents)
  }

  sync(project: Project, walls: Wall[], colliding: Set<string>, walk?: WalkBridge) {
    const last = this.project
    const hits = walk && !walk.showCollisions ? noHits : colliding
    const edited = !last || project.room !== last.room ||
      project.objects !== last.objects || project.wardrobes !== last.wardrobes || project.couch !== last.couch || project.decor !== last.decor
    const newRoom = !last || last.room.walls !== project.room.walls ||
      last.room.cornerAnglesDeg !== project.room.cornerAnglesDeg ||
      last.room.ceilingHeightMm !== project.room.ceilingHeightMm
    const changed = edited || hits.size !== this.hits.size || [...hits].some(id => !this.hits.has(id))
    if (changed) {
      const retired: THREE.Object3D[] = []
      const decor = placedDecor(project, walls)
      if (!last || newRoom || floorChanged(last, project, this.hits, hits)) {
        if (this.floor) {
          this.scene.remove(this.floor.mesh)
          retired.push(this.floor.mesh)
        }
        this.floor = makeFloor(project, walls, this.palette, decor, hits)
        this.scene.add(this.floor.mesh)
      }

      const dirty = new Set<string>()
      if (last && !newRoom) {
        const previous = new Map(wallContents(last).map(o => [o.id, o]))
        for (const o of wallContents(project)) {
          const old = previous.get(o.id)
          if (old !== o || hits.has(o.id) !== this.hits.has(o.id)) {
            if (old) dirty.add(old.wallId)
            dirty.add(o.wallId)
          }
          previous.delete(o.id)
        }
        for (const o of previous.values()) dirty.add(o.wallId)
      }
      this.contents.clear()
      if (newRoom) retired.push(...this.panels.map(p => p.mesh))
      this.panels = walls.map((wall, i) => {
        const old = this.panels[i]
        if (!newRoom && !dirty.has(wall.id)) return old
        if (!newRoom) retired.push(old.mesh)
        return wallPanel(project, wall, walls[(i + walls.length - 1) % walls.length], this.palette, hits)
      })
      for (const panel of this.panels) this.contents.add(panel.mesh)

      // Cloning a rotated group can turn a yaw past 90° into three Euler angles.
      // Set all three axes when placing each instance of the shared geometry.
      const assemblies = new Map<string, THREE.Group>()
      const instance = (key: string, create: () => THREE.Group) => {
        const copy = assemblies.get(key)
        if (copy) return copy.clone()
        const mesh = this.assemblies.get(key) ?? create()
        assemblies.set(key, mesh)
        return mesh
      }
      const { couch, objects } = project
      if (!couch.removed) {
        const red = hits.has('couch')
        const sofa = instance(JSON.stringify(['couch', couch.shape, red]), () => makeCouch(couch, this.palette, red))
        sofa.position.set(couch.xMm, 0, couch.yMm)
        sofa.rotation.set(0, -THREE.MathUtils.degToRad(couch.rotationDeg), 0)
        this.contents.add(sofa)
      }
      for (const item of objects) {
        const wall = walls.find(w => w.id === item.wallId)
        if (!wall) continue
        const red = hits.has(item.id)
        const key = item.kind==='straight' ? JSON.stringify([item.model,item.fittings,item.showInterior,red]) :
          'model' in item ? item.kind+'-'+item.model+'-'+red : item.kind === 'topPanel' ? JSON.stringify([item.article, red]) :
          JSON.stringify([item.frame, item.legs, item.mount, item.columns, item.handle, red])
        const cabinet = instance(key, () => {
          if (item.kind==='straight') return makeStraightWardrobe(straightModel(item),this.palette,red)
          if (item.kind==='stand' || item.kind==='cabinet') return makeTvStand(cabinetFor(item)!,this.palette,red)
          return makeItem(item,this.palette,red)
        })
        cabinet.rotation.set(0, -wallAngle(wall), 0)
        cabinet.position.set(wall.start.x, dimensions(item, objects).bottom, wall.start.y)
        cabinet.translateX(item.offsetMm)
        this.contents.add(cabinet)
      }
      for (const {item,model,origin,right} of placedWardrobes(project,walls)) {
        const red = hits.has(item.id)
        const mesh = instance('wardrobe-'+item.model+'-'+red, () => makeWardrobe(model,this.palette,red))
        mesh.rotation.set(0,-wallAngle(right),0)
        mesh.position.set(origin.x,0,origin.y)
        this.contents.add(mesh)
      }
      for (const [id,kitchen] of kitchensFor(project.room,walls)) {
        if (!this.kitchenIds.has(kitchen)) this.kitchenIds.set(kitchen,++this.kitchenId)
        const red=hits.has(id)
        const on=project.room.areas?.find(a=>a.id===id)?.kitchenLight!==false
        const mesh=instance('kitchen-'+this.kitchenIds.get(kitchen)+'-'+red,()=>makeKitchen(kitchen,this.palette,red,on))
        setKitchenLight(mesh,on)
        this.contents.add(mesh)
      }
      this.ceilingLights.length=0
      for (const p of decor) {
        if (p.item.kind === 'rug') continue
        const red = hits.has(p.item.id)
        const mesh = instance(decorKey(p, red), () => makeDecor(p, this.palette, red))
        mesh.rotation.set(0, -THREE.MathUtils.degToRad(p.rotationDeg), 0)
        mesh.position.set(p.x, p.bottom, p.y)
        if (isCeiling(p.item)) this.ceilingLights.push(mesh)
        this.contents.add(mesh)
      }
      // Keep at most one spare power state for each lamp model in the room.
      // Repeated group switching then only exchanges references to GPU buffers.
      for (const p of decor) {
        if (p.item.kind !== 'lamp') continue
        const other = { ...p, item: { ...p.item, on:p.item.on===false } }
        const key = decorKey(other, hits.has(p.item.id))
        const cached = this.assemblies.get(key)
        if (cached && !assemblies.has(key)) assemblies.set(key,cached)
      }
      for (const [key, mesh] of this.assemblies) if (!assemblies.has(key)) retired.push(mesh)
      this.assemblies = assemblies
      this.hits = hits
      if (retired.length) disposeParts(retired, this.palette)
      this.sky.length=0
      this.scene.traverse(object=>{
        if (!(object instanceof THREE.Mesh)) return
        if (object.userData.sky) this.sky.push(object.material)
        if (Array.isArray(object.material)) object.material.forEach(m=>this.field.bind(m))
        else this.field.bind(object.material)
      })
      this.blockers.length = 0
      this.contents.traverse(object => {
        if (object instanceof THREE.Mesh && !object.material.transparent) this.blockers.push(object)
      })
    }

    const { wallColor, floorColor, showDoorSwings, showAreas, showAreaLabels } = project.display
    const { night, showCeilingLights } = project.display
    if (changed || night!==last?.display.night) {
      this.field.update(project,walls)
      for (const sky of this.sky) sky.color.set(night?'#203256':'#ffffff')
    }
    for (const lamp of this.ceilingLights) lamp.visible=!!walk || !!showCeilingLights
    this.project = project
    const floor = this.floor!
    floor.color.set(floorColor)
    floor.ceiling.visible = !!walk
    floor.swings.visible = walk ? walk.showSwings : !!showDoorSwings
    floor.areas.visible = walk ? walk.showAreas : showAreas !== false
    for (const label of floor.labels) label.visible = !walk && showAreaLabels !== false
    for (const wall of this.panels) wall.paint(wallColor)
    const geometryChanged=newRoom || (edited && (!last || !sameAreas(last,project) ||
      last.objects!==project.objects || last.wardrobes!==project.wardrobes || last.couch!==project.couch || last.room.openings!==project.room.openings ||
      last.room.protrusions!==project.room.protrusions || last.decor?.length!==project.decor?.length ||
      project.decor?.some((o,i)=>!samePlacement(o,last.decor![i]))))
    return { edited:geometryChanged, newRoom, changed }
  }

  resizeLabels(camera: THREE.PerspectiveCamera, height: number) {
    this.floor?.resizeLabels(camera, height)
  }

  floorHeight(x: number, z: number) {
    return this.floor?.floorHeight(x, z) ?? 0
  }

  dispose() {
    this.field.dispose()
    disposeParts([this.scene,...this.assemblies.values()], this.palette, true)
  }
}
