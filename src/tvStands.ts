import type {Article, Store} from './types'

export type Bay = {
  width:number; type:'door'|'open'|'shelf'|'drawers'|'drawer'|'media'|'glass'|'panel'|'grille'|'mesh'|'sliding'
  color?:string; fluting?:'vertical'|'horizontal'; divided?:boolean
}
export type TvStand = Article & {
  store:Store; source:string; colorName:string; rgb:string; frontColor:string; topColor:string
  footColor:string; legsMm:number; base:'feet'|'plinth'|'frame'|'sides'|'casters'|'splayed'
  bays:Bay[]; handle:'none'|'knob'|'bar'|'tab'|'recess'; handleColor?:string
  trimMm?:number; band?:string; wood?:boolean
}

type Model = Omit<TvStand,'verified'|'finish'|'priceDate'|'category'|'listed'|'stockUnknown'>
const oak='#c99c68', bone='#e0d9ca', metal='#afb3b6', white='#f6f5f2', graphite='#363638'
const models: Model[] = [
  {
    store:'IKEA', articleNumber:'304.988.90', nameHu:'LACK', colorName:'Fehér', available:true,
    w:1200,h:360,d:350, priceHuf:17990, rgb:white,frontColor:white,topColor:white,
    footColor:white,legsMm:100,base:'feet',handle:'none',trimMm:50,
    bays:[{type:'open',width:1}],
    source:'https://www.ikea.com/hu/hu/p/lack-tv-allvany-feher-30498890/',
  },
  {
    store:'IKEA', articleNumber:'802.970.21', nameHu:'HEMNES', colorName:'Fehérre pácolt fenyő',available:true,
    w:1480,h:570,d:470, priceHuf:79990, rgb:'#e7e4dc',frontColor:'#f3f0e9',topColor:'#eeebe4',wood:true,
    footColor:'#e7e4dc',legsMm:100,base:'feet',handle:'knob',handleColor:'#292522',
    bays:[{type:'media',width:1},{type:'media',width:1},{type:'media',width:1}],
    source:'https://www.ikea.com/hu/hu/p/hemnes-tv-allvany-feherre-pacolt-80297021/',
  },
  {
    store:'IKEA', articleNumber:'903.392.90', nameHu:'FJÄLLBO', colorName:'Fekete acél, fenyő',available:true,
    w:1500,h:540,d:360, priceHuf:79990, rgb:'#232422',frontColor:'#30312e',topColor:'#ad7847',wood:true,
    footColor:'#232422',legsMm:100,base:'feet',handle:'none',
    bays:[{type:'mesh',width:1},{type:'mesh',width:1},{type:'mesh',width:1}],
    source:'https://www.ikea.com/hu/hu/p/fjaellbo-tv-allvany-fekete-90339290/',
  },
  {
    store:'IKEA', articleNumber:'405.865.08', nameHu:'STOCKHOLM 2025', colorName:'Tölgy furnér',available:true,
    w:1788,h:562,d:420, priceHuf:149900, rgb:'#c99f6b',frontColor:'#d6af7c',topColor:'#d3aa76',wood:true,
    footColor:'#c99f6b',legsMm:180,base:'sides',handle:'none',
    bays:[{type:'sliding',width:1},{type:'sliding',width:1}],
    source:'https://www.ikea.com/hu/hu/p/stockholm-2025-tv-allvany-toloajtokkal-toelgy-furner-40586508/',
  },
  {
    store:'XXXLutz', articleNumber:'2858001401', nameHu:'Xora', colorName:'Magasfényű fehér',
    w:1200,h:460,d:450, priceHuf:69990, rgb:white,frontColor:white,topColor:white,
    footColor:graphite, legsMm:45, base:'casters',handle:'tab',handleColor:metal,
    bays:[{type:'media',width:1},{type:'media',width:1}],
    source:'https://www.xxxlutz.hu/p/xora-tv-elem-120-46-45-cm-002858001401',
  },
  {
    store:'XXXLutz', articleNumber:'2737040701', nameHu:'Carryhome', colorName:'Artisan tölgy, grafit',
    w:1920,h:530,d:470, priceHuf:159900, rgb:graphite,frontColor:oak,topColor:oak, wood:true,
    footColor:graphite, legsMm:20,base:'feet',handle:'recess',handleColor:graphite,
    bays:[{type:'door',width:460},{type:'media',width:1000,divided:true},{type:'door',width:460}],
    source:'https://www.xxxlutz.hu/p/carryhome-tv-elem-192-53-47-cm-002737040701',
  },
  {
    store:'XXXLutz', articleNumber:'2737047210', nameHu:'Stylife', colorName:'Kasmír, tölgy',
    w:2100,h:560,d:440, priceHuf:109900, rgb:oak,frontColor:bone,topColor:oak, wood:true,
    footColor:oak, legsMm:120,base:'splayed',handle:'tab',handleColor:metal,
    bays:[{type:'door',width:550},{type:'media',width:1000,color:oak,divided:true,fluting:'horizontal'},{type:'door',width:550}],
    source:'https://www.xxxlutz.hu/p/stylife-tv-elem-210-56-44-cm-002737047210',
  },
  {
    store:'Mömax', articleNumber:'1803060001', nameHu:'Leonardo', colorName:'Magasfényű fehér, Stirling tölgy',
    w:1600,h:560,d:450, priceHuf:124900, rgb:white,frontColor:white,topColor:'#b99e7f',
    footColor:metal, legsMm:25,base:'feet',handle:'bar',handleColor:metal,trimMm:95,band:'#bd9a70',
    bays:[{type:'door',width:1},{type:'door',width:1},{type:'door',width:1}],
    source:'https://www.moemax.hu/p/tv-elem-leonardo-001803060001',
  },
  {
    store:'Mömax', articleNumber:'0834015203', nameHu:'Belfort', colorName:'Kasmír, Artisan tölgy',
    w:1635,h:520,d:400, priceHuf:54990, rgb:bone,frontColor:bone,topColor:bone,
    footColor:oak, legsMm:100,base:'feet',handle:'bar',handleColor:oak,
    bays:[{type:'door',width:400},{type:'panel',width:130,color:oak,fluting:'vertical'},
      {type:'shelf',width:575,color:oak},{type:'panel',width:130,color:oak,fluting:'vertical'},{type:'door',width:400}],
    source:'https://www.moemax.hu/p/tv-elem-belfort-000834015203',
  },
  {
    store:'Mömax', articleNumber:'2178001308', nameHu:'Zandiara Everest', colorName:'Mangófa, fekete',
    w:1750,h:570,d:400, priceHuf:169900, rgb:'#b57d49',frontColor:'#b88050',topColor:'#bd8854',wood:true,
    footColor:'#222224',legsMm:150,base:'frame',handle:'tab',handleColor:'#222224',trimMm:45,
    bays:[{type:'grille',width:1},{type:'grille',width:1},{type:'shelf',width:1},{type:'drawers',width:1}],
    source:'https://www.moemax.hu/p/zandiara-tv-elem-everest-002178001308',
  },
]

export const tvStands:TvStand[] = models.map(m=>({...m,category:'tvStands', finish:'', listed:true, verified:true,
  priceDate:'2026-12-22', stockUnknown:m.available===undefined}))
export const standFor = (sku:string) => tvStands.find(m=>m.articleNumber===sku)
