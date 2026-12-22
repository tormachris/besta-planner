import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { collisionRed, Materials } from '../src/materials3d'
import { PlantFace, PlantTop } from '../src/PlantDrawing'
import { makePlant } from '../src/plants3d'
import catalog from '../src/stock/plants.json'
import type { Plant } from '../src/types'

const palette=new Materials()
const forms:Plant['plant'][]=['tree','palm','grass','rosette','fern','broadleaf','cactus','bamboo','snake']

function specimen(plant:Plant['plant']):Plant {
  return {
    plant,w:480,d:425,h:plant==='rosette' ? 270 : 1020,potMm:185,potH:134,
    rgb:'#34623e',accent:'#90a76e',potColor:'#b76a53',shape:'round',pattern:'plain',
    store:'IKEA',articleNumber:'sample',nameHu:'Műnövény',color:'zöld',material:'műanyag',
    source:'',priceHuf:0,priceDate:'',available:false,
  }
}

describe('plant geometry',()=>{
  it.each([...forms.map(specimen),...catalog as Plant[]])('fits $plant $articleNumber into its placement bounds',p=>{
    const group=makePlant(p,palette,false)
    const box=new THREE.Box3().setFromObject(group,true)
    expect(box.min.y).toBeCloseTo(0)
    expect(box.max.y).toBeCloseTo(p.h)
    const size=box.getSize(new THREE.Vector3())
    expect(size.x).toBeGreaterThan(p.w*.65)
    expect(size.z).toBeGreaterThan(p.d*.65)
    expect(group.children).toHaveLength(2)
    let triangles=0
    for (const mesh of group.children as THREE.Mesh[]) {
      const {geometry}=mesh
      triangles+=geometry.index!.count/3
      const {position,normal}=geometry.attributes
      expect(normal.array.every(Number.isFinite)).toBe(true)
      let radius=0
      for (let i=0;i<position.count;i++) {
        radius=Math.max(radius,Math.hypot(position.getX(i)/p.w,position.getZ(i)/p.d))
      }
      expect(radius).toBeLessThanOrEqual(.500001)
    }
    expect(triangles).toBeLessThan(5000)
    for (const view of [PlantFace,PlantTop]) {
      const svg=renderToStaticMarkup(createElement(view,{plant:p}))
      expect(svg).toContain(p.potColor)
      expect(svg).toContain(p.rgb)
      expect(svg).not.toMatch(/NaN|Infinity|undefined/)
    }
  })

  it('preserves leaf placement when a collision changes the finish',()=>{
    const plant=specimen('broadleaf')
    const clear=makePlant(plant,palette,false).children as THREE.Mesh[]
    const hit=makePlant(plant,palette,true).children as THREE.Mesh[]
    expect(hit[0].material).toBe(palette.solid(collisionRed,'',.21))
    const {position,color}=hit[1].geometry.attributes
    const original=clear[1].geometry.attributes.position
    expect(position.count).toBe(original.count)
    expect(position.array.every((v,i)=>v===original.array[i])).toBe(true)
    expect(color.getX(0)).toBeGreaterThan(color.getY(0))
  })
})
