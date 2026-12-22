import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { bill } from '../src/bom'
import { catalog } from '../src/catalog'
import { decorSize, deleteItem, dragDecor, newDecor, placedDecor, remount, solids, supportFits } from '../src/decor'
import { decorKey, makeDecor } from '../src/decor3d'
import { parseProject } from '../src/files'
import { collisions, solveRoom } from '../src/geometry'
import { Materials } from '../src/materials3d'
import { defaultRoom, makeUnit, newProject } from '../src/model'
import { readSharedProject, shareLink } from '../src/sharedProject'
import type { Decor, Item } from '../src/types'
import { makeWalkSpace, radius } from '../src/walkGeometry'

const walls=solveRoom(defaultRoom)!
const cabinet=makeUnit(catalog.frames.find(f=>f.w===600 && f.d===400 && f.h===640 && !f.tvBench)!, 'B', 1000)
function room(decor:Decor[],objects:Item[]=[]){
  const project=newProject(defaultRoom,walls)
  project.couch.removed=true
  return {...project,decor,objects}
}
const first=(item:Decor)=>placedDecor(room([item],[cabinet]),walls)[0]
const reload=(item:Decor)=>parseProject(JSON.stringify(room([item],[cabinet])))

class Palette extends Materials {
  override solid(rgb:string) { return super.solid(rgb) }
}

describe('small Jamos on floor stands',()=>{
  it.each([['s801',600,250,280,285],['s81',400,450,290,184]] as const)(
    'moves %s off a cabinet onto a stand and back without changing its identity',
    (kind,height,w,d,h)=>{
      const speaker={...newDecor(kind,walls),supportId:cabinet.id,x:20,y:25,rotationDeg:30}
      const placed=first(speaker)
      const stand=remount(placed,undefined,undefined,[cabinet])
      expect(stand).toMatchObject({id:speaker.id,standHeightMm:height,rotationDeg:placed.rotationDeg})
      expect(stand.supportId).toBeUndefined()
      expect(decorSize(stand)).toEqual({w,d,h:height+h})
      expect(collisions(room([stand],[cabinet]),walls)).toEqual(new Set())
      expect(deleteItem(room([stand],[cabinet]),cabinet.id).decor).toEqual([stand])
      const back=remount(first(stand),walls[1],cabinet,[cabinet])
      expect(back.standHeightMm).toBeUndefined()
      expect(back.supportId).toBe(cabinet.id)
      expect(supportFits(back,[cabinet])).toBe(true)
      expect(decorSize(back)).toEqual(decorSize(speaker))
      expect(reload(back)).toBeTruthy()
    })

  it.each(['s801','s81'] as const)('batches %s and its stand within their measured footprint',kind=>{
    const item={...newDecor(kind,walls),standHeightMm:600}
    const p=first(item)
    const palette=new Palette()
    const group=makeDecor(p,palette,false)
    const bounds=new Box3().setFromObject(group,true)
    const size=bounds.getSize(new Vector3())
    expect(bounds.min.y).toBeCloseTo(0)
    expect(size.x).toBeCloseTo(p.w)
    expect(size.y).toBeCloseTo(p.h)
    expect(size.z).toBeCloseTo(p.d)
    expect(group.children.length).toBeLessThanOrEqual(4)
    const key=decorKey(p,false)
    expect(decorKey(first({...item,standHeightMm:700}),false)).not.toBe(key)
    expect(decorKey(first({...item,rotationDeg:90}),false)).toBe(key)
    expect(decorKey(p,true)).not.toBe(key)
  })

  it('uses the rotated base for dragging, collisions and walking',()=>{
    const item={...newDecor('s801',walls),standHeightMm:600,rotationDeg:90}
    const p=room([item])
    const other={...dragDecor(item,p,walls,279,0,0),id:'other'}
    expect(collisions(room([item,other]),walls)).toEqual(new Set([item.id,other.id]))
    expect(collisions(room([item,{...other,x:other.x+1}]),walls)).toEqual(new Set())
    const walk=makeWalkSpace(p,walls,1850)
    expect(walk.canStand({x:item.x+140+radius,y:item.y})).toBe(true)
    expect(walk.canStand({x:item.x+139+radius,y:item.y})).toBe(false)
    expect(solids(first(item)).at(-1)).toMatchObject({bottom:600,top:885})
  })

  it('shares the complete stand, excludes it from purchases and rejects conflicting mounts',async()=>{
    const item={...newDecor('s81',walls),standHeightMm:500}
    const project=room([item])
    const url=new URL(await shareLink(project,'https://example.org/'))
    expect(await readSharedProject(url.hash)).toEqual(project)
    expect(bill([],project.decor)).toEqual([])
    for (const patch of [
      {supportId:cabinet.id},{wallId:'A'},{kind:'s809'},{kind:'s810'},{kind:'table'},
      {standHeightMm:undefined},{standHeightMm:0},{standHeightMm:350},{standHeightMm:'600'},
    ]) expect(reload({...item,...patch} as Decor)).toBeNull()
  })
})
