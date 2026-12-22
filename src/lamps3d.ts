import * as THREE from 'three'
import { Piece } from './furniture3d'
import { centrisSpots, type Lamp } from './lamps'
import { collisionRed, type Materials } from './materials3d'

type XYZ = [number, number, number]
type Surface = THREE.Material

// Dimensions are in mm. Bodies are centred over the footprint, with +Z
// towards the illuminated end of the reading lamps.
function centris(p: Piece, body: Surface, light: Surface) {
  p.box(body, [-391, 70, -42.5], [782, 58, 85], 4)
  p.box(light, [-386, 67, -38], [516, 4, 76], 2)
  for (const {x,dx,dz} of centrisSpots) {
    const axis = new THREE.Vector3(dx, -1, dz).normalize()
    // Keep every tilted bezel within the manufacturer's height envelope.
    const bottom = 30 * Math.hypot(axis.x, axis.z)
    const length = (67 - bottom) / -axis.y
    const at = (t: number): XYZ => [x + t * axis.x, 67 + t * axis.y, t * axis.z]
    p.rod(body, [x, 73, 0], at(15), 10)
    p.rod(body, at(7), at(length), 30, 30, 28)
    p.rod(light, at(length), at(length + .6), 24, 24, 24)
  }
}

function paranday(p: Piece, body: Surface, light: Surface) {
  p.box(body, [-97, 35, -56], [194, 25, 112], 2)
  // Two overlapping squares are mounted at different heights.
  for (const sign of [-1, 1]) {
    const x = sign * 107.5, y = sign < 0 ? 0 : 18
    for (const side of [-1, 1]) {
      const centre = side * 146
      p.box(body, [x - 155, y + 2, centre - 9], [310, 16, 18], 1)
      p.box(body, [x + centre - 9, y + 2, -137], [18, 16, 274], 1)
      p.box(light, [x - 153, y, centre - 7], [306, 3, 14])
      p.box(light, [x + centre - 7, y, -139], [14, 3, 278])
    }
    p.box(body, [x - sign * 146 - 9, y + 17, -50], [18, 21 - y, 100])
  }
}

function shade(p: Piece, mat: Surface, bottom: number, top: number, r: number, upper: number, pleats = 0) {
  const mesh = new THREE.CylinderGeometry(upper,r,top-bottom,pleats ? pleats*2 : 32,1,true)
  if (pleats) {
    const pos = mesh.attributes.position
    for (let i=0; i<pos.count; i++) {
      if (i % (pleats*2+1) % 2) pos.setXYZ(i,pos.getX(i)*.95,pos.getY(i),pos.getZ(i)*.95)
    }
    mesh.computeVertexNormals()
  }
  p.part(mat, mesh.translate(0,(top+bottom)/2,0))
  for (const [radius,height] of [[r,bottom + 1.5],[upper,top - 1.5]]) {
    p.part(mat,new THREE.TorusGeometry(radius-1.5,1.5,5,32).rotateX(Math.PI/2).translate(0,height,0))
  }
}

function tripod(p: Piece, wood: Surface, spread: number, top: number, hub: number, size: number) {
  for (let i=0; i<3; i++) {
    const angle = 2*Math.PI*i/3
    const leg = new THREE.BoxGeometry(size,top,size)
    leg.applyMatrix4(new THREE.Matrix4().makeShear(0,0,(hub-spread)/top,0,0,0))
    leg.translate((spread+hub)/2,top/2,0).rotateY(angle)
    leg.computeVertexNormals()
    p.part(wood,leg)
  }
}

export function makeLamp(lamp: Lamp, palette: Materials, red: boolean, on: boolean): THREE.Group {
  const p = new Piece()
  const { h, model, baseZ, mount } = lamp
  const floor = mount === 'floor'
  const finish = (color: string, texture = '') => palette.solid(red ? collisionRed : color, texture)
  const metal = finish(lamp.rgb, 'metal')
  const amber = model === 'varmblixt' || model === 'taernaby'
  const light = new THREE.MeshStandardMaterial({
    color: red ? collisionRed : model === 'varmblixt' ? lamp.rgb : model === 'taernaby' ? '#e3964c' : '#f8f6f1',
    emissive: red ? collisionRed : amber ? '#ff7b12' : '#ffe0ac',
    emissiveIntensity: on ? (red ? .42 : mount === 'ceiling' ? 2 : .82) : 0,
    roughness: ['dejsa','fado','varmblixt'].includes(model) ? .21 : .7,
    side: THREE.DoubleSide,
  })
  const post = (mat: Surface, bottom: number, top: number, radius: number, z = 0) =>
    p.rod(mat,[0,bottom,z],[0,top,z],radius,radius,radius>36 ? 32 : 16)
  const turn = (mat: Surface, points: number[][], z = 0) =>
    p.part(mat,new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),32).translate(0,0,z))
  const bulb = (y:number, r = 30) => p.part(light,new THREE.SphereGeometry(r,16,10).translate(0,y,0))
  const tube = (mat: Surface, path: XYZ[], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(path.map(q => new THREE.Vector3(...q)))
    p.part(mat,new THREE.TubeGeometry(curve,path.length*3,radius,8))
  }
  switch (model) {
    case 'centris':
      centris(p,metal,light)
      break
    case 'paranday':
      paranday(p,metal,light)
      break
    case 'lauters': {
      const ash = finish(lamp.rgb,'wood')
      tripod(p,ash,291,812,45,33)
      post(ash,765,815,72)
      post(ash,460,1292,12)
      post(ash,435,458,35)
      post(ash,458,480,26)
      post(ash,480,500,35)
      post(ash,1120,1190,14)
      tube(finish('#eeeae0'),[[0,460,16],[12,535,24],[25,710,45],[22,770,53]],3)
      tube(finish('#eeeae0'),[[0,1225,16],[20,1100,24],[23,980,26],[22,775,42]],3)
      shade(p,light,1220,h,185,185)
      post(ash,1190,1300,18)
      bulb(1332)
      break
    }
    case 'vidja':
      post(metal,0,25,85)
      post(metal,20,h-10,6)
      for (let i=0; i<3; i++) {
        const y = 25+i*450
        shade(p,light,y,y+448,95,95)
        post(metal,y+445,y+455,95)
      }
      break
    case 'tagarp': {
      post(metal,0,16,105,baseZ)
      turn(metal,[[105,16],[98,23],[70,32],[8,32]],baseZ)
      post(metal,32,1650,9,baseZ)
      turn(metal,[[15,1610],[33,1705],[0,1705]],baseZ)
      turn(light,[[0,1695],[45,1695],[76,1710],[104,1738],[120,h],[0,h]],baseZ)
      tube(metal,[[0,1080,baseZ],[0,1160,-20],[0,1160,54],[0,1117,90]],7)
      post(metal,1000,1095,14,baseZ)
      tube(metal,[[0,1040,baseZ],[13,913,-60],[18,445,-45],[2,25,baseZ]],3)
      p.rod(metal,[0,1117,90],[0,1064,122],15,26)
      p.rod(light,[0,1064,122],[0,1007,150],26,44,28)
      break
    }
    case 'arstid': {
      const r = lamp.baseMm/2, start = floor ? 1210 : 350
      turn(metal,[[0,0],[r,0],[r,15],[r*.9,22],[r*.9,28],[r*.6,34],[r*.37,43],[16,57],[9,72]])
      post(metal,60,start+51,8)
      post(metal,53,64,16)
      post(metal,start-10,start+48,15)
      shade(p,light,start,h,lamp.w/2,lamp.w*.28,floor ? 68 : 48)
      bulb(start+78)
      const end = start-(floor?170:105)
      p.rod(metal,[38,start+24,0],[38,end,0],1.3,1.3,8)
      p.part(metal,new THREE.SphereGeometry(6,10,6).translate(38,end,0))
      break
    }
    case 'barlast': {
      const r = lamp.baseMm/2, start = floor ? 1240 : 160
      p.box(metal,[-r,0,-12],[2*r,5,24],2)
      p.box(metal,[-12,0,-r],[24,5,2*r],2)
      post(metal,5,start+30,floor ? 9 : 6)
      post(metal,start-10,start+39,14)
      const width = floor ? 150 : 80
      shade(p,light,start,h,width,width*.9)
      bulb(start+65,26)
      tube(metal,[[0,start,0],[10,start*.63,0],[14,start*.25,0],[0,4,0]],2)
      if (floor) p.box(metal,[7,682,-8],[13,54,16],3)
      break
    }
    case 'oekensand': {
      const beech = finish(lamp.rgb,'wood')
      tripod(p,beech,225,370,130,19)
      post(beech,342,360,144)
      shade(p,light,312,h,175,102,62)
      post(beech,350,h-15,7)
      for(const y of [435,890,1360]) bulb(y)
      break
    }
    case 'sambord':
      post(metal,0,19,110,baseZ)
      tube(metal,[[0,11,-45],[0,930,-45],[0,1045,-37],[0,1090,26],[0,1133,130]],7)
      post(metal,1118,h,33,130)
      p.rod(light,[0,1120,130],[0,1060,130],37,65,28)
      break
    case 'fado':
      post(metal,0,7,55)
      turn(light,Array.from({ length: 22 },(_,i)=>{
        const angle = i*Math.acos(-.888)/21
        return [125*Math.sin(angle),115+125*Math.cos(angle)]
      }).reverse())
      break
    case 'dejsa':
      post(finish('#ae7956'),0,4,62)
      turn(finish(lamp.rgb),[[64,4],[66,10],[66,162],[0,164]])
      turn(light,[[0,142],[80,143],[108,148],[122,158],[129,173],[130,194],[127,217],
        [120,234],[108,250],[94,262],[80,270],[62,276],[37,279],[0,h]])
      break
    case 'blasverk':
      post(metal,0,10,80)
      post(metal,10,233,16)
      turn(light,[[0,217],[53,217],[71,220],[82,229],[88,245],[91,288],[0,288]])
      turn(palette.solid(red ? collisionRed : lamp.rgb,'',.78),
        [[0,285],[95,285],[94,301],[91,323],[84,339],[72,350],[55,357],[26,h],[0,h]])
      break
    case 'taernaby': {
      const brass = finish('#ad9057','metal')
      turn(metal,[[0,0],[69.5,0],[75,10],[75,33],[43,54],[39,60],[39,79],[0,79]])
      p.rod(brass,[0,62,34],[0,62,47],9)
      post(brass,77,84,39)
      post(brass,84,95,23)
      turn(light,[[0,94],[16,94],[13,118],[7,141],[0,150]])
      const glass = new THREE.MeshStandardMaterial({
        color: red ? collisionRed : '#f1efdf', roughness: .12, transparent: true, opacity: .31, depthWrite: false,
      })
      turn(glass,[[37,84],[43,91],[49,111],[50,186],[46,205],[29,225],[24,234],[24,h-3]])
      p.part(glass,new THREE.TorusGeometry(24,2,8,32).rotateX(Math.PI/2).translate(0,h-2,0))
      break
    }
    case 'varmblixt':
      post(finish('#9e4212'),0,12,102)
      p.part(light,new THREE.TorusGeometry(100,50,20,40).rotateX(Math.PI/2).translate(0,60,0))
      break
    case 'ranarp': {
      const brass = finish('#b48b45','metal')
      turn(metal,[[0,0],[87.5,0],[84,14],[69,22],[0,22]],baseZ)
      post(metal,21,278,7,baseZ)
      post(brass,249,284,10,baseZ)
      p.rod(metal,[0,244,-227],[0,377,138],8)
      p.rod(brass,[-16,281,baseZ],[16,281,baseZ],17)
      p.rod(brass,[0,352,138],[0,389,138],15)
      const cord = finish('#2b2721')
      tube(cord,[[0,387,138],[0,416,126],[0,414,101],[0,350,65]],2)
      tube(cord,[[0,244,-224],[0,190,-220],[0,182,-185],[0,236,-137],[0,248,baseZ]],2)
      post(brass,348,357,25,135)
      turn(metal,[[95,255],[91,277],[79,297],[41,326],[29,340],[26,357],[0,357]],135)
      post(light,254,257,90,135)
      break
    }
  }
  const group=p.assemble()
  // The cutaway sun is above the roof. Ceiling fixtures should not project
  // its shadow onto the room when revealed or hidden in the overhead view.
  if (mount==='ceiling') for (const part of group.children) part.castShadow=false
  return group
}
