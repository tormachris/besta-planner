import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { collisions, solveRoom } from '../src/geometry'
import { kitchenFor, type Kitchen } from '../src/kitchen'
import { makeKitchen, setKitchenLight } from '../src/kitchen3d'
import { Materials } from '../src/materials3d'
import { defaultRoom, makeOpening, newProject, sampleProject } from '../src/model'
import type { FloorArea, Room } from '../src/types'
import { makeWalkSpace } from '../src/walkGeometry'

const room: Room = {
  ...defaultRoom,
  walls:[4000,4000,4000,4000].map((lengthMm,i) => ({id:'ABCD'[i],lengthMm})),
  cornerAnglesDeg:{...defaultRoom.cornerAnglesDeg,'D/A':90},
}
const walls = solveRoom(room)!
const polygon = (...points: [number,number][]): FloorArea => ({
  id:'kitchen', name:'Konyha', color:'#078b82', shape:'polygon', snap:true,
  kitchen:true, points:points.map(([x,y]) => ({x,y})),
})
const zone = (w: number,d=600) => polygon([100,0],[100+w,0],[100+w,d],[100,d])
const lShape = polygon([0,0],[2800,0],[2800,600],[600,600],[600,2400],[0,2400])
const modules = (k: Kitchen) => k.runs.flatMap(r => r.modules)

describe('kitchen layout', () => {
  it('only fits full depth modules, with a continuous counter and a final filler', () => {
    expect(kitchenFor(zone(199),room,walls)).toBeUndefined()
    expect(kitchenFor(zone(599,599),room,walls)).toBeUndefined()
    for (const w of [200,450,760,1200,1642,3149,3800]) {
      const k = kitchenFor(zone(w),room,walls)!
      expect(k.layout).toBe('straight')
      expect(k.runs[0].wallId).toBe('A')
      let end = 0
      for (const m of modules(k)) {
        expect(m.offset).toBeCloseTo(end)
        if (m.kind === 'filler') expect(m.width).toBeLessThan(200)
        else expect([200,300,400,450,500,600,800]).toContain(m.width)
        end += m.width
      }
      expect(end).toBeCloseTo(w)
    }
  })

  it('preserves the compact sink and hob ahead of the large appliances', () => {
    const devices = (w: number) => modules(kitchenFor(zone(w),room,walls)!)
    expect(devices(450)).toMatchObject([{kind:'sink'}])
    expect(devices(750)).toMatchObject([{kind:'sink',width:450},{kind:'hob',width:300}])
    expect(devices(1350).map(m => m.kind)).toEqual(['fridge','sink','hob'])
    expect(devices(3000)).toEqual(expect.arrayContaining([
      expect.objectContaining({kind:'sink',width:800}),expect.objectContaining({kind:'dishwasher'}),
      expect.objectContaining({kind:'hob',width:600,upper:'hood'}), expect.objectContaining({kind:'fridge'}),
    ]))
  })

  it('supports either winding and collinear vertices at a wall corner', () => {
    const area = polygon([0,0],[1700,0],[2800,0],[2800,600],[600,600],[600,2400],[0,2400])
    for (const points of [area.points,area.points.toReversed()]) {
      const k = kitchenFor({...area,points},room,walls)!
      expect(k.layout).toBe('L')
      expect(k.runs.map(r => [r.wallId,Math.round(r.width)])).toEqual([['D',1800],['A',2200]])
      expect(k.corners[0].upper).toHaveLength(4)
      expect(k.lights.length).toBeGreaterThan(1)
      for (const {x,y,normal} of k.lights) {
        expect(Math.hypot(normal.x,normal.y)).toBeCloseTo(1)
        expect(Math.min(x,y)).toBeCloseTo(260)
      }
    }
  })

  it.each([80,100])('mitres the front edges at a %d degree wall join', angle => {
    const angled = {...room,cornerAnglesDeg:{...room.cornerAnglesDeg,'D/A':angle}}
    const edges = solveRoom(angled)!
    const x = edges[3].start.x*.55, y = edges[3].start.y*.55
    const area = polygon([x,y],[0,0],[2800,0],[2800,y])
    const k = kitchenFor(area,angled,edges)!
    expect(k.layout).toBe('L')
    const [a,b] = k.runs
    expect(a.wallId).toBe('D')
    expect(b.wallId).toBe('A')
    expect(a.origin.x + a.width*a.axis.x - 600*a.axis.y).toBeCloseTo(b.origin.x-600*b.axis.y)
    expect(a.origin.y + a.width*a.axis.y + 600*a.axis.x).toBeCloseTo(b.origin.y+600*b.axis.x)
    const project = newProject({...angled,areas:[area]})
    project.couch.removed = true
    expect(collisions(project,edges)).toEqual(new Set())
  })

  it('uses the room walls for a three-sided alcove and skips hanging cabinets away from walls', () => {
    const alcove = polygon([0,0],[4000,0],[4000,2000],[3400,2000],[3400,600],[600,600],[600,2000],[0,2000])
    const k = kitchenFor(alcove,room,walls)!
    expect(k.layout).toBe('U')
    expect(k.corners).toHaveLength(2)
    expect(k.runs.map(r => r.wallId)).toEqual(['D','A','B'])
    const island = polygon([700,900],[2900,900],[2900,1500],[700,1500])
    const detached = kitchenFor(island,room,walls)!
    expect(detached.lights).toEqual([])
    expect(modules(detached).every(m => !m.upper)).toBe(true)
  })

  it('reserves the entire opening and bump widths even above the counter', () => {
    const area = zone(3800)
    const window = makeOpening('single-window','A',1400)
    if (window.kind !== 'window') throw new Error('Expected a window')
    window.bottomMm = 1400
    window.widthMm = 900
    const openings = [window,makeOpening('single-door','A',250)]
    const protrusions = [{id:'bump',wallId:'A',offsetMm:3600,widthMm:300,depthMm:50}]
    const plan = {...room,openings,protrusions,areas:[area]}
    const [run] = kitchenFor(area,plan,walls)!.runs
    expect(run.origin.x).toBeCloseTo(2300)
    expect(run.width).toBeCloseTo(1300)
    const project = newProject(plan)
    project.couch.removed = true
    expect(collisions(project,walls)).toEqual(new Set())
    const blocked = {...room,openings:[{...window,offsetMm:0,widthMm:4000}]}
    expect(kitchenFor(area,blocked,walls)).toBeUndefined()
  })

  it('reuses the layout through power changes and recomputes when the ceiling or shape changes', () => {
    const area = zone(2500)
    const k = kitchenFor(area,room,walls)!
    expect(kitchenFor({...area,kitchenLight:false},room,walls)).toBe(k)
    expect(kitchenFor({...area,kitchen:false},room,walls)).toBeUndefined()
    expect(kitchenFor(zone(2800),room,walls)).not.toBe(k)
    const low = kitchenFor(area,{...room,ceilingHeightMm:1750},walls)!
    expect(low.lights).toHaveLength(0)
    expect(low.solids.every(s => s.top <= 1750)).toBe(true)
  })
})

describe('kitchen rendering and space', () => {
  it('blocks only the cabinet runs and their join while leaving the working aisle open', () => {
    const area = polygon([0,0],[2800,0],[2800,2400],[0,2400])
    const project = newProject({...room,areas:[area]})
    project.couch.removed = true
    const space = makeWalkSpace(project,walls,1850)
    expect(space.canStand({x:300,y:300})).toBe(false)
    expect(space.canStand({x:300,y:1700})).toBe(false)
    expect(space.canStand({x:1700,y:300})).toBe(false)
    expect(space.canStand({x:1500,y:1500})).toBe(true)
    project.room.areas = [{...area,kitchen:false}]
    expect(makeWalkSpace(project,walls,1850).canStand({x:300,y:300})).toBe(true)
  })

  it('reports the kitchen and the obstructing item but ignores an ordinary area', () => {
    const project = newProject({...room,areas:[lShape]})
    project.couch.removed = true
    project.decor = [{kind:'s809',id:'speaker',rotationDeg:0,x:1800,y:300}]
    expect(collisions(project,walls)).toEqual(new Set(['kitchen','speaker']))
    project.room.areas = [{...lShape,kitchen:false}]
    expect(collisions(project,walls)).toEqual(new Set())
  })

  it('batches the demo scene by finish and switches the strips in place', () => {
    class Palette extends Materials {
      override solid(color: string) { return super.solid(color) }
      override glass() { return new THREE.MeshPhysicalMaterial({transparent:true}) }
    }
    const project = sampleProject()
    const area = project.room.areas!.find(a => a.kitchen)!
    const k = kitchenFor(area,project.room,solveRoom(project.room)!)!
    expect(k.layout).toBe('L')
    const group = makeKitchen(k,new Palette(),false,true)
    const bounds = new THREE.Box3().setFromObject(group,true)
    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.max.y).toBeCloseTo(k.height)
    expect(bounds.max.x).toBeCloseTo(9680)
    expect(bounds.max.z).toBeCloseTo(7250)
    expect(group.children.length).toBeLessThan(16)
    const strip = group.children.find(o => o instanceof THREE.Mesh &&
      o.material instanceof THREE.MeshBasicMaterial) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>
    const on = strip.material.color.getHex()
    setKitchenLight(group,false)
    expect(strip.material.color.getHex()).not.toBe(on)
    setKitchenLight(group,true)
    expect(strip.material.color.getHex()).toBe(on)
  })
})
