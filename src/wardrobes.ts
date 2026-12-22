import type { Article, CornerWardrobe, Opening, Point, Project, Store, Wall } from './types'

export type Wardrobe = Article & {
  store: Store; source: string; colorName: string
  leftMm: number; rightMm: number; leftDepth: number; rightDepth: number
  backGapMm?: number; minCeilingMm: number; style: 'plain' | 'panel' | 'mirror'
  rgb: string; frontColor: string; note?: string
}

// Lengths follow the two walls as seen from inside the room. Depths include the doors.
export const wardrobes: Wardrobe[] = ([
  {
    store:'IKEA', available:true, articleNumber:'396.027.74', nameHu:'PAX / FORSAND', priceHuf:147000,
    leftMm:1105, rightMm:880, leftDepth:373, rightDepth:598, backGapMm:132, h:2012, minCeilingMm:2020,
    style:'plain', colorName:'Fehérre pácolt tölgy hatású', rgb:'#d6bb94', frontColor:'#dfc9aa',
    source:'https://www.ikea.com/hu/hu/p/pax-forsand-sarok-gardrob-feherre-pacolt-toelgy-hatas-feherre-pacolt-toelgy-hatas-s39602774/',
  },
  {
    store:'IKEA', available:true, articleNumber:'392.185.12', nameHu:'PAX / GRIMO', priceHuf:190000,
    leftMm:1105, rightMm:1105, leftDepth:599, rightDepth:599, backGapMm:107, h:2364, minCeilingMm:2370,
    style:'panel', colorName:'Fehér, keretes', rgb:'#e6e5df', frontColor:'#faf9f4',
    note:'A méretrajz alapján oldalanként 110,5 cm-rel számolunk. A termékleírásban 110,2 cm szerepel.',
    source:'https://www.ikea.com/hu/hu/p/pax-grimo-sarok-gardrob-feher-feher-s39218512/',
  },
  {
    store:'XXXLutz', available:false, stockUnknown:true, articleNumber:'038004563D', nameHu:'Rauch ALABAMA', priceHuf:227900,
    leftMm:1001, rightMm:1022, leftDepth:540, rightDepth:540, h:2290, minCeilingMm:2290,
    style:'mirror', colorName:'Sonoma tölgy, tükrös', rgb:'#c9ae8a', frontColor:'#c9d8de',
    note:'A 52,2 cm mély vázhoz a tükrös ajtókkal együtt kb. 54 cm-t számolunk.',
    source:'https://www.xxxlutz.hu/p/sarok-ruhasszekreny-00038004563D',
  },
] as const).map((p): Wardrobe => ({...p,
  category:'wardrobes', w:p.leftMm, d:p.rightMm, finish:'', listed:true, verified:true,
  priceDate:'2026-12-22'}))

export const wardrobeFor = (sku: string) => wardrobes.find(m => m.articleNumber === sku)

export function corners(walls: Wall[], openings: Opening[] = []) {
  return walls.map((right,i) => {
    const left = walls[(i + walls.length - 1) % walls.length]
    let leftDoor = Infinity, rightDoor = Infinity
    for (const o of openings) {
      if (o.kind !== 'door') continue
      if (o.wallId === left.id) leftDoor = Math.min(leftDoor,left.lengthMm - o.offsetMm - o.widthMm)
      if (o.wallId === right.id) rightDoor = Math.min(rightDoor,o.offsetMm)
    }
    const skew = Math.tan((90 - left.angleDeg)*Math.PI/180)
    return {left, right, leftDoor, rightDoor, skew}
  })
}

export type Corner = ReturnType<typeof corners>[number]

export function fitCorner({left,right,skew}: Corner, model: Wardrobe) {
  // A solved polygon may differ from 90° by a fraction of a millimetre.
  // Keep the cabinet rigid and move it just enough to clear an acute join.
  const drift = skew * model.leftMm
  const square = Math.abs(drift) <= 1
  const inset = square && drift > 1e-6 ? 1 : 0
  return {square, inset, fits: square && left.lengthMm >= model.leftMm && right.lengthMm >= model.rightMm + inset}
}

export function preferredCorner(options: Corner[], active?: string) {
  const candidates = active ? options.filter(c => c.left.id === active || c.right.id === active) : options
  const suitable = candidates.filter(c => wardrobes.some(m => fitCorner(c,m).fits))
  const clear = suitable.filter(c => wardrobes.some(m => {
    const {fits,inset} = fitCorner(c,m)
    return fits && c.leftDoor >= m.leftMm && c.rightDoor >= m.rightMm + inset
  }))
  const closestAngle = (a:Corner,b:Corner) => Math.abs(a.skew)-Math.abs(b.skew)
  if (!suitable.length) return candidates.slice().sort(closestAngle)[0]
  const distance = (c:Corner) => Math.min(c.leftDoor,c.rightDoor)
  return (clear.length ? clear : suitable).sort((a,b) => distance(a)-distance(b) || closestAngle(a,b))[0]
}

function layoutWardrobe(item: CornerWardrobe, corner: Corner) {
  const model = wardrobeFor(item.model)!
  const {left,right} = corner
  const {inset, fits} = fitCorner(corner,model)
  const ux = (right.end.x-right.start.x)/right.lengthMm
  const uy = (right.end.y-right.start.y)/right.lengthMm
  const at = (x:number,z:number): Point => ({
    x:right.start.x + ux*(x+inset) - uy*z,
    y:right.start.y + uy*(x+inset) + ux*z,
  })
  const {leftMm:l, rightMm:r, leftDepth:ld, rightDepth:rd} = model
  const outline = [at(0,0),at(r,0),at(r,rd),at(ld,rd),at(ld,l),at(0,l)]
  const joint = at(0,rd)
  const bases: [Point[],Point[]] = [
    [outline[0],outline[1],outline[2],joint],
    [joint,outline[3],outline[4],outline[5]],
  ]
  return {item,model,left,right,inset,fits,origin:outline[0],outline,bases}
}

export function placedWardrobes(project: Project, walls: Wall[]) {
  if (!project.wardrobes?.length) return []
  const options = corners(walls)
  return project.wardrobes.map(item => layoutWardrobe(item,options.find(c => c.right.id === item.wallId)!))
}

export type WallSpan = { x:number; w:number; top:number; atStart:boolean }

export function wardrobeSpans(placed: ReturnType<typeof placedWardrobes>, wallId: string): WallSpan[] {
  const spans: WallSpan[] = []
  for (const {model:m,left,right,inset} of placed) {
    if (left.id === wallId) spans.push({x:left.lengthMm-m.leftMm,w:m.leftMm,top:m.h,atStart:false})
    if (right.id === wallId) spans.push({x:inset,w:m.rightMm,top:m.h,atStart:true})
  }
  return spans
}
