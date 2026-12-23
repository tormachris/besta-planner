import { describe, expect, it } from 'vitest'
import { bill } from '../src/bom'
import { catalog } from '../src/catalog'
import { decorSize, dragDecor, newDecor, placedDecor } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, placeWallFixture, solveRoom } from '../src/geometry'
import { makeOpening, makeUnit, newProject } from '../src/model'
import { resizeRoom } from '../src/openings'
import { radiatorBottom, radiatorCentre, radiatorHeights, radiatorLengths } from '../src/radiators'
import { resizeWallFixtures } from '../src/wallFixtures'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { makeWalkSpace } from '../src/walkGeometry'

function room(width=5400,angle=90) {
  const project=newProject({
    ceilingHeightMm:2600,
    walls:[width,4400,width,4400].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':null,'B/C':null,'C/D':null,'D/A':angle},
  })
  project.couch.removed=true
  const walls=solveRoom(project.room)!
  const radiator=newDecor('radiator',walls)
  return {project,walls,radiator}
}

describe('wall-mounted hot water radiators',()=>{
  it('uses the 96 listed C22 sizes and keeps fixtures out of purchasing',async()=>{
    const {project,walls,radiator}=room()
    expect(radiator).toMatchObject({lengthMm:1000,heightMm:600,y:100,wallId:'A'})
    expect(radiatorLengths).toEqual([400,500,600,700,800,900,1000,1100,1200,1400,1600,1800,2000,2300,2600,3000])
    expect(radiatorHeights).toEqual([300,450,500,550,600,900])
    for(const lengthMm of radiatorLengths) for(const heightMm of radiatorHeights){
      const o={...radiator,lengthMm,heightMm}
      expect(decorSize(o)).toEqual({w:lengthMm,h:heightMm,d:133})
      project.decor=[o]
      expect(parseProject(JSON.stringify(project))).toEqual(project)
    }
    const [p]=placedDecor(project,walls)
    expect(p).toMatchObject({bottom:100,y:66.5,h:900,w:3000})
    expect(bill([],project.decor)).toEqual([])
    const link=await shareLink(project,'https://example.org/')
    expect(await readSharedProject(new URL(link).hash)).toEqual(project)
  })

  it('rejects floor, furniture, rotated and invalid-sized radiators on import',()=>{
    const {project,radiator}=room()
    project.objects.push(makeUnit(catalog.frames[0],'A',0))
    for(const patch of [{wallId:undefined},{wallId:'X'},{rotationDeg:180},{y:99},{supportId:project.objects[0].id},
      {heightMm:400},{lengthMm:1300},{lengthMm:undefined},{heightMm:'600'},{lengthMm:-10}]){
      expect(parseProject(JSON.stringify({...project,decor:[{...radiator,...patch}]}))).toBeNull()
    }
  })

  it('chooses a clear window and finds a separate gap for a duplicate',()=>{
    const {project,walls,radiator}=room()
    const door=makeOpening('single-door','A',0)
    const window=makeOpening('double-window','A',1400)
    project.room.openings=[door,window]
    const first=placeWallFixture(radiator,project,walls[0],walls)
    expect(first.x).toBe(2150)
    project.decor=[first]
    const second=placeWallFixture({...first,id:'second'},project,walls[0],walls)
    project.decor.push(second)
    expect(second.x).toBeGreaterThanOrEqual(first.x+1000)
    expect(collisions(project,walls).size).toBe(0)
    project.decor[1]={...second,x:2150}
    expect(collisions(project,walls)).toEqual(new Set([first.id,second.id]))
    project.decor=[{...first,y:300}]
    expect(collisions(project,walls).size).toBe(0)
    project.decor=[{...first,y:301}]
    expect(collisions(project,walls)).toEqual(new Set([first.id,window.id]))
    project.decor=[{...first,x:500}]
    expect(collisions(project,walls)).toEqual(new Set([first.id,door.id]))
  })

  it('checks furniture, walkers and a rotated obstacle near a window against the installed depth',()=>{
    const {project,walls,radiator}=room()
    const window=makeOpening('single-window','A',1550)
    project.room.openings=[window]
    const chair={...newDecor('chair',walls),x:2650,y:500,rotationDeg:45}
    project.decor=[chair]
    const first=placeWallFixture(radiator,project,walls[0],walls)
    expect(first.x).toBe(2000)
    project.decor.push(first)
    expect(collisions(project,walls).size).toBe(0)
    const space=makeWalkSpace(project,walls,1650)
    expect(space.canStand({x:1800,y:330})).toBe(false)
    expect(space.canStand({x:1800,y:340})).toBe(true)
    const frame=catalog.frames.find(f=>f.w===600 && f.h===640)!
    const cabinet=makeUnit(frame,'A',1800)
    project.decor=[first]
    project.objects=[cabinet]
    expect(collisions(project,walls)).toEqual(new Set([first.id,cabinet.id]))
    expect(placeWallFixture(first,project,walls[0],walls).x).not.toBe(2000)
  })

  it('constrains dragging at an acute corner, along a rotated wall and above the floor',()=>{
    const {project,walls,radiator}=room(5000,60)
    const x=radiatorCentre(-100,1000,walls[0],walls)
    expect(x).toBe(577)
    project.decor=[{...radiator,x}]
    expect(collisions(project,walls).size).toBe(0)
    project.decor=[{...radiator,x:x-1}]
    expect(collisions(project,walls)).toContain(radiator.id)
    const side=walls[1]
    const dx=(side.end.x-side.start.x)/side.lengthMm
    const dy=(side.end.y-side.start.y)/side.lengthMm
    const o={...radiator,wallId:side.id,x:1400,y:140}
    expect(dragDecor(o,project,walls,dx*500,dy*500,0)).toMatchObject({x:1900,y:140,wallId:side.id})
    expect(radiatorBottom(-400,600,2600)).toBe(100)
    expect(radiatorBottom(2300,600,2600)).toBe(2000)
  })

  it('retains the size and window alignment through a resize and flags a wall that is too short',()=>{
    const {project,walls,radiator}=room()
    project.room.openings=[makeOpening('double-window','A',1400)]
    project.decor=[placeWallFixture(radiator,project,walls[0],walls)]
    const wider=room(8100)
    const resized=resizeRoom(project.room,wider.project.room)
    const [moved]=resizeWallFixtures(project.decor,project.room,resized,wider.walls)!
    expect(moved.x).toBe(resized.openings![0].offsetMm+750)
    expect(moved.lengthMm).toBe(1000)
    const tiny=room(800)
    tiny.project.decor=resizeWallFixtures(project.decor,project.room,tiny.project.room,tiny.walls)
    expect(tiny.project.decor![0]).toMatchObject({x:400,lengthMm:1000})
    expect(collisions(tiny.project,tiny.walls)).toContain(radiator.id)
  })
})
