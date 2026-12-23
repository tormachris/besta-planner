import * as THREE from 'three'
import type { RulerPoint } from './ruler'

// Normalized canvas coordinates keep picking independent of render resolution.
export function surfaceRuler(scene:THREE.Scene,camera:()=>THREE.PerspectiveCamera) {
  const ray=new THREE.Raycaster()
  const screen=new THREE.Vector2()
  const projected=new THREE.Vector3()
  const hits:THREE.Intersection[]=[]
  let nearest:RulerPoint|undefined

  function visit(object:THREE.Object3D) {
    if(!object.visible || object.userData.ignoreMeasurement || object.userData.sky) return
    if(object instanceof THREE.Mesh) {
      if(!object.geometry.boundingBox) object.geometry.computeBoundingBox()
      hits.length=0
      const hit=ray.intersectObject(object,false,hits).find(h=>
        Array.isArray(object.material) ? object.material[h.face?.materialIndex??0].visible : object.material.visible)
      if(hit && hit.distance<ray.far) {
        ray.far=hit.distance
        const {x,y,z}=hit.point
        nearest={x,y,z}
      }
    }
    for(const child of object.children) visit(child)
  }

  return {
    pick(u:number,v:number) {
      const view=camera()
      ray.setFromCamera(screen.set(u*2-1,1-v*2),view)
      // Clipping planes use camera depth, but Raycaster uses distance along the ray.
      const cosine=ray.ray.direction.dot(view.getWorldDirection(projected))
      ray.near=view.near/cosine
      ray.far=view.far/cosine
      nearest=undefined
      visit(scene)
      hits.length=0
      return nearest as RulerPoint|undefined
    },
    project(point:RulerPoint) {
      projected.set(point.x,point.y,point.z).project(camera())
      if(projected.z < -1 || projected.z > 1 || !Number.isFinite(projected.z)) return
      return {x:(projected.x+1)/2,y:(1-projected.y)/2}
    },
  }
}
