import { expect, it } from 'vitest'
import * as THREE from 'three'
import { measureDistance, snapToEdges } from '../src/ruler'
import { surfaceRuler } from '../src/ruler3d'

it('snaps to a corner before an edge, including oblique and zero length segments',()=>{
  const shape=[{x:0,y:0},{x:600,y:800},{x:600,y:800}]
  expect(snapToEdges({x:597,y:795},[shape],10)).toEqual({x:600,y:800})
  expect(snapToEdges({x:308,y:394},[shape],11)).toEqual({x:300,y:400})
  expect(snapToEdges({x:308,y:394},[shape],9)).toEqual({x:308,y:394})
  expect(measureDistance({x:-300,y:0,z:30},{x:0,y:400,z:1230})).toBe(1300)
})

it('measures the nearest visible mesh while ignoring cutaway walls and walk markers',()=>{
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(90,1,1,5000)
  camera.position.z=1200
  camera.updateMatrixWorld()
  const surface=(z:number)=>{
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),new THREE.MeshBasicMaterial())
    mesh.position.z=z
    const parent=new THREE.Group()
    scene.add(parent)
    parent.add(mesh)
    return parent
  }
  surface(900).visible=false
  surface(800).userData.ignoreMeasurement=true
  const nearest=surface(200)
  surface(0)
  scene.updateMatrixWorld()
  const ruler=surfaceRuler(scene,()=>camera)
  const a=ruler.pick(.25,.5)!,b=ruler.pick(.75,.5)!
  expect(a.z).toBeCloseTo(200)
  expect(measureDistance(a,b)).toBeCloseTo(1000)
  nearest.visible=false
  expect(ruler.pick(.5,.5)?.z).toBeCloseTo(0)
  expect(ruler.pick(.99,.5)).toBeUndefined()
  camera.position.x=500
  camera.updateMatrixWorld()
  expect(ruler.project(b)?.x).toBeCloseTo(.5)
  expect(ruler.project({x:0,y:0,z:1600})).toBeUndefined()
})

it('respects camera clipping depth when picking away from the screen centre',()=>{
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(32,1.8,40,410)
  for(const z of [-38,-400]) {
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),new THREE.MeshBasicMaterial())
    mesh.position.z=z
    scene.add(mesh)
  }
  scene.updateMatrixWorld()
  const ruler=surfaceRuler(scene,()=>camera)
  const point=ruler.pick(.94,.5)!
  expect(point.z).toBeCloseTo(-400)
  expect(ruler.project(point)?.x).toBeCloseTo(.94)
})
