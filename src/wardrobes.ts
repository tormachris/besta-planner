import { pax } from './pax'
import type { Article, CornerWardrobe, Opening, Point, Project, Store, Wall } from './types'

type Style = 'open'|'plain'|'panel'|'mirror'|'oakPanel'|'oak'
type Door = {style:Style; pull:'start'|'end'|'none'; drawers?:number; doubleDrawers?:boolean}
export type WardrobeDoor = Door & {x:number; w:number}
export type Wardrobe = {
  id:string; nameHu:string; parts:Article[]; colorName:string; priceHuf:number; h:number
  leftMm:number; rightMm:number; leftDepth:number; rightDepth:number
  backGapMm?:number; minCeilingMm:number; style:Style; rgb:string; frontColor:string
  doors?:[Door[],Door[]]; note?:string
  framePair?:{insertLeft:boolean; insert:Article & {size:string}; base:Article & {size:string}}
}

// A connected run is one design object. Only the manufacturer's articles are purchased.
function part(store:Store, articleNumber:string, nameHu:string, colorName:string, priceHuf:number,
  w:number, d:number, h:number, source:string, available?:boolean):Article {
  return {store,articleNumber,nameHu,colorName,priceHuf,w,d,h,source,available,
    category:'wardrobes',finish:'',verified:true,listed:true,stockUnknown:available===undefined,priceDate:'2026-12-22'}
}

const oak = 'Fehérre pácolt tölgy hatású'
const sonoma = 'Sonoma tölgy'
const forsand = part('IKEA','396.027.74','PAX / FORSAND',oak,147000,1105,880,2012,
  'https://www.ikea.com/hu/hu/p/pax-forsand-sarok-gardrob-feherre-pacolt-toelgy-hatas-feherre-pacolt-toelgy-hatas-s39602774/',true)
const grimo = part('IKEA','392.185.12','PAX / GRIMO','Fehér, keretes',190000,1105,1105,2364,
  'https://www.ikea.com/hu/hu/p/pax-grimo-sarok-gardrob-feher-feher-s39218512/',true)
const alabama = part('XXXLutz','038004563D','Rauch ALABAMA',sonoma+', tükrös',227900,1001,1022,2290,
  'https://www.xxxlutz.hu/p/sarok-ruhasszekreny-00038004563D')
const grimoWide = part('IKEA','894.968.51','PAX / GRIMO · 100 cm','Fehér, keretes',113000,1000,600,2364,
  'https://www.ikea.com/hu/hu/p/pax-grimo-gardrob-feher-feher-s89496851/',true)
const forsandWide = part('IKEA','592.860.91','PAX / FORSAND · 150 cm',oak,175500,1500,600,2012,
  'https://www.ikea.com/hu/hu/p/pax-forsand-gardrob-feherre-pacolt-toelgy-hatas-feherre-pacolt-toelgy-hatas-s59286091/',true)
const bergsbo = part('IKEA','996.025.11','PAX / BERGSBO / ÅHEIM','Tölgy furnér, tükör',536500,1605,2105,2364,
  'https://www.ikea.com/hu/hu/p/pax-bergsbo-aheim-sarok-gardrob-feherre-pacolt-toelgy-hatas-toelgy-furner-s99602511/',true)
const solid = part('XXXLutz','038004563C','Rauch ALABAMA · sarokelem',sonoma,199900,1001,1022,2290,
  'https://www.xxxlutz.hu/p/sarok-ruhasszekreny-00038004563C')
const wide = part('XXXLutz','038004561P','Rauch ALABAMA · 4 ajtós',sonoma,169900,1810,540,2290,
  'https://www.xxxlutz.hu/p/nyiloajtos-szekreny-sonoma-toelgy-00038004561P')
const narrow = part('Mömax','0380045643','Rauch ALABAMA · 1 ajtós',sonoma,74990,470,540,2290,
  'https://www.moemax.hu/p/ruhasszekreny-1-ajtos-alabama-000380045643')
const drawers = part('Mömax','0380045645','Rauch ALABAMA · 4 ajtós, 3 fiókos',sonoma+', tükrös',249900,1810,540,2290,
  'https://www.moemax.hu/p/ruhasszekreny-4-ajtos-alabama-000380045645')
const novduni = part('Butor1','581506','Novduni 116 · sarokelem','Fehér',130600,980,980,1910,
  'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-novduni/sarok-gardrobszekreny-novduni-116.html',true)
const novduniWide = part('Butor1','442627','Novduni 108 · 4 ajtós, 2 fiókos','Fehér, tükrös',182700,1760,530,1910,
  'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-novduni/gardrobszekreny-novduni-108.html',true)
const veldalo = part('Butor1','633958','Veldalo 107 · sarokelem','Világos bézs, tölgy',197200,1050,1035,2060,
  'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-veldalo/sarok-gardrobszekreny-veldalo-107.html',true)
const veldaloPair = part('Butor1','634182','Veldalo 109 · 2 ajtós','Világos bézs, tölgy',141900,999,588,2060,
  'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-veldalo/gardrobszekreny-veldalo-109.html',true)

function corner(p:Article, style:Style, rgb:string, frontColor:string, leftDepth:number, rightDepth:number,
  minCeilingMm:number, backGapMm?:number, note?:string):Wardrobe {
  return {id:p.articleNumber,nameHu:p.nameHu,colorName:p.colorName!,priceHuf:p.priceHuf,parts:[p],
    leftMm:p.w,rightMm:p.d,h:p.h,style,rgb,frontColor,leftDepth,rightDepth,minCeilingMm,backGapMm,note}
}

function run(base:Wardrobe, id:string, nameHu:string, left:Article[], right:Article[], doors:[Door[],Door[]]):Wardrobe {
  const parts = [...left,...base.parts,...right]
  return {...base,id,nameHu,parts,doors,priceHuf:parts.reduce((sum,p)=>sum+p.priceHuf,0),
    leftMm:left.reduce((mm,p)=>mm+p.w,base.leftMm), rightMm:right.reduce((mm,p)=>mm+p.w,base.rightMm),
    leftDepth:Math.max(base.leftDepth,...left.map(p=>p.d)), rightDepth:Math.max(base.rightDepth,...right.map(p=>p.d))}
}

const oakCorner = corner(forsand,'plain','#d6bb94','#dfc9aa',373,598,2020,132)
const whiteCorner = corner(grimo,'panel','#e6e5df','#faf9f4',599,599,2370,107,
  'A sarokelem méretrajza alapján oldalanként 110,5 cm-rel számolunk. A termékleírásban 110,2 cm szerepel.')
const alabamaNote = 'A 52,2 cm mély vázhoz az ajtókkal együtt kb. 54 cm-t számolunk.'
const mirrorCorner = corner(alabama,'mirror','#c9ae8a','#c9ae8a',540,540,2290,0,alabamaNote)
const solidCorner = corner(solid,'oak','#c9ae8a','#c9ae8a',540,540,2290,0,alabamaNote)
const novduniCorner = corner(novduni,'plain','#f5f4f1','#f5f4f1',530,530,1910)
const veldaloCorner = corner(veldalo,'plain','#dbcebf','#e8ded3',595,595,2060,0,
  'A sarokelem 59,5 cm mély, a két egyenes szekrény 58,8 cm. A terv a nagyobb mélységgel számol.')
const door = (style:Style,pull:Door['pull']='start'):Door=>({style,pull})
const pair = (style:Style) => [door(style,'end'),door(style)]
const mirrorDrawers = pair('mirror').map(d=>({...d,drawers:3,doubleDrawers:true}))
const novduniMirror = {...door('mirror','none'),drawers:2,doubleDrawers:true}

// Door order runs outwards from the inner corner along each wall.
export const longWardrobes:Wardrobe[] = [
  run(whiteCorner,'grimo-3105','PAX / GRIMO L',[],[grimoWide,grimoWide],
    [[door('panel','none')],[door('panel'),...pair('panel'),...pair('panel')]]),
  run(oakCorner,'forsand-2380','PAX / FORSAND L',[],[forsandWide],
    [[door('plain')],[door('plain'),...pair('plain'),door('plain')]]),
  {...corner(bergsbo,'oakPanel','#d6b890','#d6b890',599,599,2370,107,
    'Tükrözött sarokszerelés a hosszabbik szárral a jobb oldalon.'),
    doors:[[door('oakPanel'),door('oakPanel')],[door('oakPanel'),...pair('mirror')]]},
  run(mirrorCorner,'alabama-2832','ALABAMA L',[],[wide],
    [[door('mirror')],[door('mirror'),...pair('oak'),...pair('oak')]]),
  {...run(solidCorner,'alabama-2832-drawers','ALABAMA L · fiókos',[narrow],[drawers],
    [[door('oak'),door('oak')],[door('oak'),door('oak','end'),...mirrorDrawers,door('oak')]]),
    colorName:sonoma+', tükrös, 3 fiókos'},
  {...run(novduniCorner,'novduni-2740','Novduni L',[],[novduniWide],
    [[door('plain')],[door('plain','none'),door('plain','end'),novduniMirror,novduniMirror,door('plain')]]),
    colorName:'Fehér, tükrös, 2 fiókos'},
  run(veldaloCorner,'veldalo-3033','Veldalo L',[],[veldaloPair,veldaloPair],
    [[door('plain')],[door('plain'),...pair('plain'),...pair('plain')]]),
]
export const cornerUnits = [oakCorner,whiteCorner,mirrorCorner]
export const wardrobes = [...longWardrobes,...cornerUnits]
const originals = new Map(wardrobes.map(m=>[m.id,m]))
export const wardrobeFor = (id:string) => originals.get(id) ?? pax?.corners.get(id)

export function wardrobeDoors(m:Wardrobe,left:boolean):WardrobeDoor[] {
  const leaves = m.doors?.[left?0:1] ?? [door(m.style,left && m.style==='panel'?'none':'start')]
  const span = left ? m.leftMm : m.rightMm
  const side = left ? m.rightDepth : m.leftDepth
  const pitch = Math.min(m.style==='open'?1000:500,(span-side)/leaves.length)
  return leaves.map((leaf,i)=>({...leaf,x:span-(leaves.length-i)*pitch+3,w:pitch-6}))
}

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

export function preferredCorner(options: Corner[], active?: string):Corner {
  const candidates = active ? options.filter(c => c.left.id === active || c.right.id === active) : options
  const long = candidates.filter(c => longWardrobes.some(m => fitCorner(c,m).fits))
  if (!long.length && active) return preferredCorner(options)
  const suitable = long.length ? long : candidates.filter(c => cornerUnits.some(m => fitCorner(c,m).fits))
  const models = long.length ? longWardrobes : cornerUnits
  const clear = suitable.filter(c => models.some(m => {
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
