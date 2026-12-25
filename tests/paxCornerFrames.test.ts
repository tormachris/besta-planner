import {expect, it} from 'vitest'
import {Box3, Vector3} from 'three'
import {bill, total} from '../src/bom'
import {readProject} from '../src/files'
import {collisions, solveRoom} from '../src/geometry'
import {Materials} from '../src/materials3d'
import {newProject, defaultRoom} from '../src/model'
import {openCorner} from '../src/openCorner'
import {loadPax} from '../src/pax'
import {readSharedProject, shareLink} from '../src/sharedProject'
import rows from '../src/stock/pax.json'
import {straightFor} from '../src/straightWardrobes'
import {placedWardrobes, wardrobeFor} from '../src/wardrobes'
import {makeWardrobe} from '../src/wardrobe3d'

it('offers every four-shelf insert on either wall, paired with a matching PAX frame',async()=>{
  const {cornerFrames}=await loadPax()
  const inserts=rows.filter(p=>p.description.includes('sarokelem'))
  expect(inserts.length).toBeGreaterThanOrEqual(14)
  expect(cornerFrames.size).toBe(inserts.length)
  for(const insert of inserts){
    expect(straightFor(insert.articleNumber)?.w).toBe(525)
    const models=cornerFrames.get(insert.articleNumber)!
    const bases=rows.filter(b=>b.description==='Gardróbváz' && b.h===insert.h &&
      b.colorName===insert.colorName && b.w>=740)
    expect(bases.length).toBeGreaterThanOrEqual(2)
    expect(models).toHaveLength(bases.length*2)
    for(const base of bases) for(const left of [true,false]){
      const model=models.find(m=>m.framePair?.insertLeft===left && m.parts[1].articleNumber===base.articleNumber)!
      expect(wardrobeFor(model.id)).toBe(model)
      expect(model.priceHuf).toBe(insert.priceHuf+base.priceHuf)
      expect(left?model.leftMm:model.rightMm).toBe(base.d+insert.w)
      expect(left?model.rightMm:model.leftMm).toBe(base.w+(insert.d===580?107:132))
      for(const side of [true,false]){
        const pieces=openCorner(model,side)
        const shelves=pieces.filter(p=>p.h===18 && p.y>64 && p.y<model.h-18)
        expect(shelves).toHaveLength(side===left?4:0)
        expect(pieces.every(p=>p.w>0 && p.d>0 && p.h>0 && p.x>=0 &&
          p.x+p.w<=(side?model.leftMm:model.rightMm) && p.z+p.d<=(side?model.leftDepth:model.rightDepth))).toBe(true)
      }
    }
  }
})

it('matches the 3D envelope to the mounted frame with both insert depths and orientations',async()=>{
  class Palette extends Materials {
    override solid(rgb:string) { return super.solid(rgb) }
  }
  const palette=new Palette()
  const {cornerFrames}=await loadPax()
  for(const id of ['803.469.41','303.469.34']) for(const model of cornerFrames.get(id)!){
    const mesh=makeWardrobe(model,palette,false)
    mesh.updateMatrixWorld()
    const bounds=new Box3().setFromObject(mesh,true)
    expect(bounds.min.length()).toBeCloseTo(0)
    expect(bounds.max.distanceTo(new Vector3(model.rightMm,model.h,model.leftMm))).toBeCloseTo(0)
    expect(mesh.children.length).toBeLessThan(8)
  }
})

it('keeps the L shape, both purchase lines and the chosen side through save and share',async()=>{
  const {cornerFrames}=await loadPax()
  const model=cornerFrames.get('803.469.41')!.find(m=>m.framePair!.insertLeft && m.parts[1].articleNumber==='202.145.71')!
  const plan=newProject({...defaultRoom, walls:[5000,4200,5000,4200].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{...defaultRoom.cornerAnglesDeg,'D/A':90}})
  plan.couch.removed=true
  plan.objects=[]
  plan.wardrobes=[{id:'pax',wallId:'A',model:model.id}]
  const walls=solveRoom(plan.room)!
  const [placed]=placedWardrobes(plan,walls)
  expect(placed.model).toMatchObject({leftMm:1105,rightMm:880,leftDepth:355,rightDepth:580})
  expect(placed.outline).toHaveLength(6)
  expect(collisions(plan,walls).has('pax')).toBe(false)
  const lines=bill([],[],plan.wardrobes)
  expect(lines.map(l=>l.part.articleNumber).sort()).toEqual(['202.145.71','803.469.41'])
  expect(total(lines)).toBe(model.priceHuf)
  expect(lines.every(l=>l.part.category==='wardrobes')).toBe(true)
  expect(await readProject(JSON.stringify(plan))).toEqual(plan)
  const link=await shareLink(plan,'https://example.org')
  expect(await readSharedProject(new URL(link).hash)).toEqual(plan)
  for(const [wallId,offsetMm] of [['A',870],['D',walls[3].lengthMm-1100]] as const) {
    plan.objects=[{kind:'straight',id:'other',wallId,offsetMm,snap:true,model:'802.145.68'}]
    expect(collisions(plan,walls)).toEqual(new Set(['pax','other']))
  }
})
