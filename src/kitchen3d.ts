import * as THREE from 'three'
import { Piece } from './furniture3d'
import {
  kitchenLightHeight as y, upperDepth, kitchenDepth, overhead, tall,
  type Kitchen, type KitchenModule, type KitchenRun,
} from './kitchen'
import { collisionRed, type Materials } from './materials3d'
import type { Point } from './types'

function finishes(palette: Materials, red: boolean) {
  const solid = (color: string, texture = '', gloss?: number) =>
    palette.solid(red ? collisionRed : color,texture,gloss)
  return {
    face:solid('#f6f2e7'), oak:solid('#dbb785','wood'),
    inset:solid('#b9b4a9'), gap:palette.solid(red ? '#761118' : '#514d47'),
    metal:solid('#c3c6c6','metal',.55), basin:solid('#848f93','metal'),
    glass:palette.glass(false,red), tile:solid('#fffdf7','',.52),
    dark:solid('#20252a','',.62), black:solid('#0c0e13','',.75),
    strip:new THREE.MeshBasicMaterial({ color:0xffefbf, toneMapped:false }),
  }
}
type Finish = ReturnType<typeof finishes>

// Feed the local geometry directly into a single batch per finish, regardless
// of the number of modules, worktop joints or runs.
class Run extends Piece {
  private matrix: THREE.Matrix4
  constructor(private kitchen: Piece, {axis,origin}: KitchenRun) {
    super()
    this.matrix = new THREE.Matrix4().makeRotationY(-Math.atan2(axis.y,axis.x))
    this.matrix.setPosition(origin.x,0,origin.y)
  }
  override part(material: THREE.Material, geometry: THREE.BufferGeometry) {
    this.kitchen.part(material,geometry.applyMatrix4(this.matrix))
  }
  outlines() {
    const group = this.assemble()
    for (const lines of group.children) (lines as THREE.LineSegments).geometry.applyMatrix4(this.matrix)
    return group.children
  }
}

// A box with its four corners projected onto the true (possibly skew) joint.
function corner(piece: Piece, material: THREE.Material, base: Point[], bottom: number, top: number) {
  const box = new THREE.BoxGeometry(1,top-bottom,1)
  const p = box.attributes.position
  for (let i=0; i<p.count; i++) {
    const right = p.getX(i) > 0
    const v = base[p.getZ(i) > 0 ? (right ? 2 : 3) : (right ? 1 : 0)]
    p.setXYZ(i,v.x,p.getY(i)+(top+bottom)/2,v.y)
  }
  box.computeVertexNormals()
  piece.part(material,box)
}

function sink(p: Piece, f: Finish, x: number, w: number) {
  const centre = x+w/2
  // Leave the bowl open through the full thickness of the worktop.
  p.box(f.oak,[x,864,0],[w,36,125])
  p.box(f.oak,[x,864,535],[w,36,65])
  for (const side of [x,x+w-40]) p.box(f.oak,[side,864,125],[40,36,410])
  for (const side of [x+25,x+w-47]) p.box(f.metal,[side,898,107],[22,4,446],2)
  for (const side of [107,531]) p.box(f.metal,[x+47,898,side],[w-94,4,22],2)
  p.box(f.basin,[x+40,700,125],[w-80,8,410])
  for (const side of [x+40,x+w-47]) p.box(f.metal,[side,704,125],[7,195,410])
  for (const side of [125,528]) p.box(f.metal,[x+40,704,side],[w-80,195,7])
  if (w >= 800) p.box(f.metal,[centre-10,706,132],[20,196,396],4)
  for (const dx of w >= 800 ? [-180,180] : [0]) {
    const a = centre+dx
    p.rod(f.metal,[a,708,279],[a,710,279],46)
    p.rod(f.dark,[a,710,279],[a,712,279],29)
  }
  p.rod(f.metal,[centre,900,60],[centre,1002,60],23)
  p.rod(f.metal,[centre,976,60],[centre+39,976,60],14)
  p.rod(f.metal,[centre+39,976,60],[centre+39,1055,60],5)
  const curve = new THREE.CatmullRomCurve3([
    [900,60],[1090,60],[1150,80],[1182,156],[1150,232],[1090,252],[1052,252],
  ].map(([h,z]) => new THREE.Vector3(centre,h,z)))
  p.part(f.metal,new THREE.TubeGeometry(curve,22,14,10,false))
  p.rod(f.basin,[centre,1052,252],[centre,1079,252],17)
}

function hob(p: Piece, f: Finish, x: number, w: number) {
  p.box(f.black,[x+12,900,42],[w-24,7,516],3)
  const cols = w === 300 ? 1 : 2
  for (let i=0; i<cols*2; i++) {
    const a = x+(i%cols+.5)*w/cols, b = i<cols ? 166 : 397
    const r = i%3 ? 85 : 103
    p.part(f.inset,new THREE.RingGeometry(r-2.6,r,40).rotateX(-Math.PI/2).translate(a,908,b))
    p.box(f.inset,[a-12,907,b-1],[24,1,2])
    p.box(f.inset,[a-1,907,b-12],[2,1,24])
  }
  for (let i=-3; i<=3; i++) p.box(f.metal,[x+w/2+i*25-5,907,524],[10,1,7])
}

function fronts(p: Piece, f: Finish, m: KitchenModule, height: number, wall: boolean) {
  const {offset:x,width:w,kind} = m
  const top = tall(m) ? height : 864
  const face = (a: number,b: number,width: number,h: number,finish = f.face) => {
    if (width <= 5) return
    p.box(finish,[a+2,b+2,565],[width-4,h-4,20],2)
    p.seam(a+2,b+2,586,width-4,h-4)
  }
  // Recessed plinth, closed matching back panel and dark finger pulls.
  p.box(f.gap,[x,0,18],[w,95,505])
  p.box(f.face,[x,95,0],[w,top-95,16])
  // Keep the recessed sink block and pull channel between the end panels.
  const edge = Math.min(18,w/3)
  const inner = x+edge, span = w-2*edge
  for (const side of [x,x+w-edge]) p.box(f.face,[side,95,16],[edge,top-95,548])
  if (kind === 'sink') {
    p.box(f.inset,[inner,95,16],[span,603,548])
    p.box(f.gap,[inner,698,548],[span,166,16])
  } else {
    p.box(f.face,[inner,95,16],[span,top-95,532])
    p.box(f.gap,[inner,95,548],[span,top-95,16])
  }
  if (kind === 'fridge') {
    const finish = wall ? f.face : f.metal
    face(x,95,w,674,finish)
    face(x,796,w,top-796,finish)
    p.box(f.basin,[x+5,768,567],[w-10,28,8])
  } else if (kind === 'pantry') {
    face(x,95,w,744)
    face(x,864,w,top-864)
  } else if (kind === 'dishwasher') {
    face(x,95,w,661)
    face(x,756,w,108,f.metal)
    p.box(f.dark,[x+w*.57,778,584],[w*.32,61,2],1)
    p.box(f.black,[x+35,780,584],[w*.38,28,3],1)
  } else if (kind === 'hob' && w === 600) {
    face(x,95,w,148)
    face(x,264,w,600,f.black)
    p.box(f.dark,[x+66,320,585],[w-132,335,2],1)
    p.box(f.basin,[x+3,859,585],[w-6,4,3])
    p.box(f.basin,[x+w/2-61,769,585],[122,61,3],1)
    for (const a of [x+95,x+w-95]) {
      p.rod(f.metal,[a,800,585],[a,800,600],29)
      p.box(f.dark,[a-2,775,599],[4,14,1])
      p.rod(f.metal,[a,705,585],[a,705,592],10)
    }
    p.box(f.metal,[x+45,694,590],[w-90,22,10],4)
  } else if (kind === 'drawers' || kind === 'hob') {
    face(x,95,w,265)
    face(x,376,w,265)
    face(x,657,w,185)
  } else if (w >= 800) {
    face(x,95,w/2,748)
    face(x+w/2,95,w/2,748)
  } else face(x,95,w,748)
}

function upper(p: Piece, f: Finish, {offset:x,width:w,upper:kind}: KitchenModule, top: number) {
  const h = top-y
  if (kind === 'glass' || kind === 'open') {
    const shell = kind === 'open' ? f.oak : f.face
    p.box(kind === 'open' ? f.oak : f.inset,[x,y,0],[w,h,18])
    for (const a of [x,x+w-18]) p.box(shell,[a,y,18],[18,h,312])
    for (const b of [y,y+h/2-9,top-18]) p.box(shell,[x+18,b,18],[w-36,18,312])
    // Ceramics distinguish the shelving behind the clear doors.
    for (const base of [y+18,y+h/2+9]) {
      for (let j=0;j<3;j++) {
        const a = x+w/2, b = base+13*j
        p.rod(f.tile,[a,b,165],[a,b+21,165],83,110,24)
      }
    }
    if (kind === 'glass') {
      for (const a of [x+2,x+w-34]) p.box(f.face,[a,y+2,330],[32,h-4,20],1)
      for (const b of [y+2,top-34]) p.box(f.face,[x+34,b,330],[w-68,32,20],1)
      p.box(f.glass,[x+34,y+34,339],[w-68,h-68,4])
    }
  } else {
    const extra = kind === 'hood' ? 66 : 0
    p.box(f.face,[x,y+extra,0],[w,h-extra,329])
    const count = w >= 800 ? 2 : 1
    for (let j=0;j<count;j++) {
      const a = x+w*j/count, width = w/count
      if (width > 5) {
        p.box(f.face,[a+2,y+extra+2,330],[width-4,h-extra-4,20],2)
        p.seam(a+2,y+extra+2,351,width-4,h-extra-4)
      }
    }
    if (extra) {
      p.box(f.metal,[x+1,y,2],[w-2,66,346],2)
      p.box(f.black,[x+3,y+10,347],[w-6,40,3])
      p.box(f.basin,[x+46,y,48],[w-92,2,193])
    }
  }
}

function tiles(p: Piece, f: Finish, start: number, end: number) {
  const w = end-start
  p.box(f.inset,[start,900,0],[w,550,8])
  const width = Math.max(220,w/64)
  for (let row=0; row<5; row++) {
    for (let dx = row%2 ? -width/2 : 0; dx<w; dx+=width) {
      const left = Math.max(dx,0), right = Math.min(w,dx+width)
      if (right-left > 4) p.box(f.tile,[start+left+2,902+110*row,8],[right-left-4,106,4])
    }
  }
}

function cabinets(p: Piece, f: Finish, run: KitchenRun, height: number) {
  const { modules, width, wallId } = run
  let counter = 0
  for (const m of modules) {
    fronts(p,f,m,height,!!wallId)
    if (m.upper) upper(p,f,m,height)
    if (tall(m) || m.kind === 'sink') {
      if (m.offset-counter > .1) p.box(f.oak,[counter,864,0],[m.offset-counter,36,kitchenDepth])
      if (m.kind === 'sink') sink(p,f,m.offset,m.width)
      counter = m.offset+m.width
    }
    if (m.kind === 'hob') hob(p,f,m.offset,m.width)
  }
  if (width-counter > .1) p.box(f.oak,[counter,864,0],[width-counter,36,kitchenDepth])
  const bank = overhead(run)
  if (bank) {
    const {start,end,from,to} = bank
    for (const [a,w] of [[from,start-from],[end,to-end]]) {
      if (w > 0) p.box(f.face,[a,y,0],[w,height-y,upperDepth])
    }
    tiles(p,f,bank.tileFrom,bank.tileTo)
    p.box(f.strip,[start,y-3,247],[end-start,4,26])
  }
}

export function setKitchenLight(group: THREE.Group, on: boolean) {
  for (const part of group.children) {
    if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshBasicMaterial) {
      part.material.color.set(on ? '#fff1bf' : '#989690')
    }
  }
}

export function makeKitchen(kitchen: Kitchen, palette: Materials, red: boolean, on: boolean) {
  const f = finishes(palette,red)
  const batch = new Piece()
  const outlines: THREE.Object3D[] = []
  for (const run of kitchen.runs) {
    const local = new Run(batch,run)
    cabinets(local,f,run,kitchen.height)
    outlines.push(...local.outlines())
  }
  for (const {base,upper} of kitchen.corners) {
    corner(batch,f.oak,base,864,900)
    corner(batch,f.face,base,95,864)
    corner(batch,f.gap,base,0,95)
    if (upper && kitchen.height >= 1800) corner(batch,f.face,upper,y,kitchen.height)
  }
  const group = batch.assemble()
  if (outlines.length) group.add(...outlines)
  setKitchenLight(group,on)
  return group
}
