import { expect, it } from 'vitest'
import { bill, csv } from '../src/bom'
import { decorName, decorSize, dragDecor, newDecor, placedDecor } from '../src/decor'
import { parseProject } from '../src/files'
import { collisions, placeWallFixture, solveRoom } from '../src/geometry'
import { makeOpening, newProject } from '../src/model'
import { readSharedProject, shareLink } from '../src/sharedProject'
import { makeWalkSpace } from '../src/walkGeometry'
import { resizeWallFixtures } from '../src/wallFixtures'

function room(width=5400,ceilingHeightMm=2700,angle=90) {
  const project=newProject({
    ceilingHeightMm,
    walls:[width,4400,width,4400].map((lengthMm,i)=>({lengthMm,id:'ABCD'[i]})),
    cornerAnglesDeg:{'A/B':null,'B/C':null,'C/D':null,'D/A':angle},
  })
  project.couch.removed=true
  const walls=solveRoom(project.room)!
  const ac=newDecor('ac',walls,undefined,ceilingHeightMm)
  return {project,walls,ac}
}

it('keeps the fixed-size indoor unit in shared plans and out of purchases and CSV',async()=>{
  const {project,walls,ac}=room()
  expect(decorName(ac)).toContain('MSZ-AY35VGKP')
  expect(decorSize(ac)).toEqual({w:798,h:299,d:245})
  project.decor=[ac]
  expect(placedDecor(project,walls)[0]).toMatchObject({bottom:2251,x:2700,y:122.5,rotationDeg:0})
  expect(bill([],project.decor)).toEqual([])
  project.objects=[{kind:'stand',id:'stand',model:'405.978.18',wallId:'A',offsetMm:600,snap:true}]
  expect(collisions(project,walls).size).toBe(0)
  expect(csv(bill(project.objects,project.decor))).toBe(csv(bill(project.objects)))
  const link=await shareLink(project,'https://example.org/')
  expect(await readSharedProject(new URL(link).hash)).toEqual(project)
  for(const patch of [{wallId:undefined},{wallId:'X'},{rotationDeg:90},{supportId:'stand'},
      {heightMm:400},{lengthMm:1000},{sku:'stand'},{y:-1}]) {
    expect(parseProject(JSON.stringify({...project,decor:[{...ac,...patch}]}))).toBeNull()
  }
})

it('finds a clear wall section above low objects and detects overlap at the actual mounting height',()=>{
  const {project,walls,ac}=room()
  const window=makeOpening('double-window','A',1950)
  window.heightMm=1400
  const radiator=newDecor('radiator',walls)
  project.room.openings=[window]
  project.decor=[radiator]
  const placed=placeWallFixture(ac,project,walls[0],walls)
  expect(Math.abs(placed.x-ac.x)).toBeGreaterThanOrEqual(750+399)
  project.decor=[radiator,placed]
  expect(collisions(project,walls).size).toBe(0)
  project.decor=[radiator,ac]
  expect(collisions(project,walls)).toEqual(new Set([ac.id,window.id]))
  ac.y=2300
  expect(collisions(project,walls).size).toBe(0)
  ac.y=2402
  expect(collisions(project,walls)).toContain(ac.id)
})

it('moves to a clear gap when a wardrobe is taller than the AC mounting height',()=>{
  const {project,walls,ac}=room()
  project.decor=[ac]
  project.objects=[{kind:'straight',id:'wardrobe',model:'396.073.33',wallId:'A',offsetMm:1400,snap:true}]
  expect(collisions(project,walls)).toEqual(new Set([ac.id,'wardrobe']))
  project.decor=[placeWallFixture(ac,project,walls[0],walls)]
  expect(collisions(project,walls).size).toBe(0)
})

it('respects headroom in walk mode and keeps the full depth inside angled walls',()=>{
  const {project,walls,ac}=room(5000,2700,60)
  project.decor=[ac]
  const point={x:2500,y:300}
  expect(makeWalkSpace(project,walls,1850).canStand(point)).toBe(true)
  ac.y=1600
  expect(makeWalkSpace(project,walls,1850).canStand(point)).toBe(false)
  const moved=dragDecor(ac,project,walls,-5000,4000,0)
  expect(moved).toMatchObject({x:541,y:1600})
  project.decor=[moved]
  expect(collisions(project,walls).size).toBe(0)
  moved.x--
  expect(collisions(project,walls)).toContain(ac.id)
})

it('preserves the ceiling gap and proportional left offset when the room is resized',()=>{
  const {project,ac}=room()
  ac.x=1479
  ac.y=2201
  const larger=room(8100,3100)
  const [moved]=resizeWallFixtures([ac],project.room,larger.project.room,larger.walls)!
  expect(moved).toEqual({...ac,x:2019,y:2601})
  const narrow=room(700)
  narrow.project.decor=resizeWallFixtures([ac],project.room,narrow.project.room,narrow.walls)
  expect(narrow.project.decor![0].x).toBe(350)
  expect(collisions(narrow.project,narrow.walls)).toContain(ac.id)
})
