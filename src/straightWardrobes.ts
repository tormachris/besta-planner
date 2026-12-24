import { butorWardrobes } from './butorWardrobes'
import type { PaxConfiguration } from './paxModel'
import type { Article, Store, StraightWardrobe } from './types'
import { pax } from './pax'

export type WardrobeBay = {
  width:number; type:'door'|'open'|'mirror'|'glass'; color?:string; wood?:boolean
  panels?:number; handle?:'left'|'right'; drawers?:number
}
export type StraightWardrobeModel = Article & {
  store:Store; source:string; colorName:string; rgb:string; note?:string
  bays:WardrobeBay[]; trimColor?:string; sliding?:boolean; wood?:boolean; plinthMm?:number
  pax?:PaxConfiguration
}

const listing = {
  category:'straightWardrobes', finish:'', listed:true, verified:true, priceDate:'2026-12-22',
}
const forsand = {
  ...listing, store:'IKEA', nameHu:'PAX / FORSAND', available:true,
  w:2350, h:2364, d:600, priceHuf:294000, plinthMm:64,
  note:'A fogantyúk külön kaphatók.',
  bays:[
    {width:500,type:'door'}, {width:500,type:'door'},
    {width:350,type:'open',color:'#c69b66',wood:true},
    {width:500,type:'door'}, {width:500,type:'door'},
  ],
} satisfies Omit<StraightWardrobeModel,'articleNumber'|'rgb'|'colorName'|'source'>

export const straightWardrobes:StraightWardrobeModel[]=[
  {
    ...forsand, articleNumber:'396.073.33', colorName:'Szürke-bézs, tölgyfa hatású', rgb:'#d9d2bf',
    source:'https://www.ikea.com/hu/hu/p/pax-forsand-gardrob-komb-szuerke-bezs-szuerke-bezs-toelgyfa-hatasu-s39607333/',
  },
  {
    ...forsand, articleNumber:'896.234.82', colorName:'Sötétszürke, tölgyfa hatású', rgb:'#595856',
    source:'https://www.ikea.com/hu/hu/p/pax-forsand-gardrob-komb-soetetszuerke-soetetszuerke-toelgyfa-hatasu-s89623482/',
  },
  {
    ...listing, store:'IKEA', articleNumber:'996.303.78', nameHu:'PAX / MEHAMN', available:true,
    w:2000, h:2364, d:660, priceHuf:271000, colorName:'Dió, fekete keret, sötétszürke',
    rgb:'#505050', trimColor:'#232223', sliding:true, plinthMm:32,
    bays:[
      {width:1,type:'door',color:'#926744',wood:true,panels:4},
      {width:1,type:'door',color:'#926744',wood:true,panels:4},
    ],
    source:'https://www.ikea.com/hu/hu/p/pax-mehamn-gardrobszekreny-toloajtokkal-soetetszuerke-fekete-ketoldalas-dio-s99630378/',
  },
  {
    ...listing, store:'Mömax', articleNumber:'1787067201', nameHu:'Aberdeen', stockUnknown:true,
    w:1800, h:1980, d:650, priceHuf:199900, colorName:'Kasmír, zöld üveg',
    rgb:'#cfc0b6', trimColor:'#302f31', sliding:true, plinthMm:40,
    bays:[{width:1,type:'glass',color:'#6e8068'},{width:1,type:'glass',color:'#6e8068'}],
    source:'https://www.moemax.hu/p/toloajtos-szekreny-aberdeen-001787067201',
  },
  ...butorWardrobes,
]
const standard = new Map(straightWardrobes.map(model=>[model.articleNumber,model]))
export const straightFor = (id:string) => standard.get(id) ?? pax?.straight.get(id)
export function straightModel(item:StraightWardrobe) {
  const model=straightFor(item.model)!
  return item.fittings?.length ? pax!.customize(model,item) : model
}

type Surface = 'plain'|'wood'|'walnut'|'metal'|'mirror'|'glass'|'shelf'|'gloss'|'ribbed'
export type WardrobePart = {
  x:number; y:number; z:number; w:number; h:number; d:number; color:string; surface:Surface
  detail?:'back'|'plinth'|'pull'|'front'|'rod'|'basket'
}

// Coordinates in mm from the top left of the elevation, z measured from the wall.
export function straightWardrobeParts(model:StraightWardrobeModel) {
  if(model.pax) return model.pax.parts(model,model.pax)
  const { w,h,d,rgb,bays,sliding,plinthMm=60,trimColor='#292723' }=model
  const parts:WardrobePart[]=[]
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,
    surface:Surface='plain',detail?:WardrobePart['detail']) {
    parts.push({x,y,z,w,h,d,color,surface,detail})
  }
  const grain=model.wood?'wood':'plain'
  const mirror=bays.some(b=>b.type==='mirror')
  const pulls=bays.some(b=>b.handle)
  const sides=mirror||model.wood?16:0
  const top=mirror?80:model.wood?72:0
  const bottom=h-plinthMm
  const depth=d-(sliding?64:pulls?46:18)
  if(sides) {
    for (const x of [0,w-sides]) box(x,0,0,sides,h,d,rgb,grain)
    box(sides,0,0,w-2*sides,top,d-5,rgb,grain)
  }

  function oakBay(x:number,width:number,color:string) {
    const edge=16, span=width-2*edge, inner=x+edge
    // The 35 cm deep PAX insert aligns with the fronts of the deeper frames.
    const shelfDepth=350, back=depth-shelfDepth
    box(inner,edge,back,span,bottom-2*edge,8,color,'wood','back')
    for(const side of [x,x+width-edge]) box(side,0,back,edge,bottom,shelfDepth,color,'wood')
    for(const y of [0,bottom-edge]) box(inner,y,back,span,edge,shelfDepth,color,'wood')
    box(x,bottom,back,width,plinthMm,shelfDepth-12,color,'wood','plinth')
    // Three clear glass shelves over three solid shelves.
    for(let i=1;i<=6;i++){
      const y=edge+(bottom-2*edge)*i/7
      if(i<=3) {
        box(inner,y-3,back+8,span,6,shelfDepth-14,'#bad0c7','shelf')
        for(const pin of [inner,inner+span-10]) for (const z of [back+40,depth-40])
          box(pin,y+3,z,10,7,9,'#92918b','metal')
      } else box(inner,y-8,back+8,span,16,shelfDepth-8,color,'wood')
    }
  }

  function slidingDoor(bay:WardrobeBay,x:number,width:number,left:boolean) {
    const forward=bay.type==='door'?left:!left
    const face=d-(forward?0:30)-(mirror?4:0)
    const rail=mirror?54:18, height=bottom-top
    const a=x+rail, span=width-2*rail
    const trim=mirror?rgb:trimColor
    const edge=mirror?'plain':'metal'
    for(const y of [top,bottom-16]) box(x,y,depth,width,16,face-depth-26,trimColor,'metal')
    for(const at of [x,x+width-rail]) box(at,top,face-26,rail,height,26,trim,edge)
    if (bay.type==='glass') {
      // The glass is confined to the outer half of each Aberdeen door.
      const glass=span*.45
      box(left?a:a+span-glass,top,face-21,glass,height,18,bay.color!,'glass','front')
      box(left?a+glass:a,top,face-21,span-glass,height,18,rgb,'plain','front')
    } else {
      const count=bay.panels??1
      const gap=mirror?5:12
      box(a,top,face-26,span,height,8,trimColor,'metal')
      const size=(height-gap*(count+1))/count
      for(let i=0;i<count;i++) {
        const color=mirror?'#c9d8de':bay.color??rgb
        box(a,top+gap+i*(size+gap),face-18,span,size,15,color,mirror?'mirror':'walnut','front')
      }
    }
    if (bay.handle) {
      const at=bay.handle==='left'?x+rail/2:x+width-rail/2
      box(at-10,h/2-125,face,20,250,4,trimColor,'metal','pull')
    }
  }

  function hingedDoor(bay:WardrobeBay,x:number,width:number) {
    const count=bay.drawers??0, drawerHeight=166
    const end=bottom-count*drawerHeight
    const color=bay.color??rgb
    box(x+2,top+1,depth,width-4,end-top-3,18,color,grain,'front')
    if (bay.handle) {
      const at=bay.handle==='right'?x+width-36:x+36
      box(at-10,h/2-80,depth+18,20,160,28,trimColor,'metal','pull')
    }
    for(let i=0;i<count;i++){
      const y=end+i*drawerHeight
      box(x+2,y+2,depth,width-4,drawerHeight-4,18,color,grain,'front')
      box(x+width/2-80,y+31,depth+18,160,16,28,trimColor,'metal','pull')
    }
  }

  const sum=bays.reduce((n,b)=>n+b.width,0)
  let x=sides
  for(const bay of bays) {
    const width=(w-2*sides)*bay.width/sum
    if(bay.type==='open') oakBay(x,width,bay.color!)
    else {
      box(x,bottom,0,width,plinthMm,d-36,rgb,grain,'plinth')
      box(x,top,0,width,bottom-top,depth,rgb,grain)
      if(sliding) slidingDoor(bay,x,width,x<w/2)
      else hingedDoor(bay,x,width)
    }
    x+=width
  }
  return parts
}
