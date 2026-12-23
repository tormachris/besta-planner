import type {Article, Cabinet, Stand, Store} from './types'

export type Bay = {
  width:number; type:'door'|'open'|'shelf'|'drawers'|'drawer'|'media'|'glass'|'panel'|'grille'|'mesh'|'sliding'|'triple'|'drawerDoor'|'bookcase'
  color?:string; fluting?:'vertical'|'horizontal'; divided?:boolean
}
export type CabinetModel = Article & {
  store:Store; source:string; colorName:string; rgb:string; frontColor:string; topColor:string
  footColor:string; legsMm:number; base:'feet'|'plinth'|'frame'|'sides'|'casters'|'splayed'|'rail'|'pins'|'edge'|'sled'
  bays:Bay[]; handle:'none'|'knob'|'bar'|'tab'|'recess'; handleColor?:string
  trimMm?:number; band?:string; wood?:boolean
  front?:'cross'|'zigzag'|'moulded'; marble?:boolean; cableGapMm?:number; note?:string
}

export type TvStand = CabinetModel & {category:'tvStands'}
type Model = Omit<TvStand,'verified'|'finish'|'priceDate'|'category'|'listed'|'stockUnknown'>
const oak='#c99c68', bone='#e0d9ca', metal='#afb3b6', white='#f6f5f2', graphite='#363638'
const maravio = {
  store:'Butor1', colorName:'Zöld, fekete', available:true, d:365,
  rgb:'#737f65',frontColor:'#838f73',topColor:'#859176',
  footColor:'#232326',legsMm:135,base:'sled',handle:'none',trimMm:15,
} as const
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
  {
    store:'IKEA', articleNumber:'405.978.18', nameHu:'RÅDMANSÖ', colorName:'Barna dióhatás, fekete', available:true,
    w:1764,h:661,d:482, priceHuf:89990, rgb:'#745438',frontColor:'#815f41',topColor:'#826144',wood:true,
    footColor:'#222224',legsMm:163,base:'rail',handle:'knob',handleColor:'#d1a569',trimMm:18,
    bays:[{type:'sliding',width:1},{type:'triple',width:1},{type:'sliding',width:1}],
    cableGapMm:23,note:'A kábeleket a felső lap hátsó éle mentén futó résen vezetheted le.',
    source:'https://www.ikea.com/hu/hu/p/radmansoe-tv-allvany-barna-dio-hat-40597818/',
  },
  {
    store:'Butor1', articleNumber:'585379', nameHu:'Comfivo Belviro I', colorName:'Dió, fekete márványhatás',available:true,
    w:2000,h:500,d:370, priceHuf:65600, rgb:'#72492e',frontColor:'#785138',topColor:'#282324',wood:true,marble:true,
    footColor:'#1e1e21',legsMm:150,base:'pins',handle:'none',trimMm:16,
    bays:[{type:'door',width:1},{type:'door',width:1},{type:'door',width:1},{type:'door',width:1}],
    note:'Nincs gyári kábelnyílás. A kábelek átvezetéséhez neked kell lyukat fúrnod a hátlapba.',
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-comfivo-belviro/tv-allvany-comfivo-belviro-i.html',
  },
  {
    store:'Mömax', articleNumber:'0127001003', nameHu:'Cross', colorName:'Bézs, fekete hornyokkal',
    w:1800,h:480,d:400, priceHuf:74990, rgb:'#bda995',frontColor:'#bfae9c',topColor:'#c4b29e',
    footColor:'#282528',legsMm:6,base:'feet',handle:'none',front:'cross',
    bays:[{type:'drawers',width:1},{type:'drawers',width:1},{type:'drawers',width:1}],
    source:'https://www.moemax.hu/p/tv-elem-cross-000127001003',
  },
  {
    store:'XXXLutz', articleNumber:'1849026103', nameHu:'Livetastic', colorName:'Sötét tölgy, mart cikkcakkminta, fekete',
    w:1550,h:620,d:400, priceHuf:99990, rgb:'#b4895d',frontColor:'#bf996f',topColor:'#222123',wood:true,
    footColor:'#232326',legsMm:195,base:'edge',handle:'none',front:'zigzag',
    bays:[{type:'door',width:1},{type:'door',width:1},{type:'door',width:1},{type:'door',width:1}],
    source:'https://www.xxxlutz.hu/p/livetastic-tv-szekreny-155-62-40-cm-001849026103',
  },
  {
    store:'Butor1', articleNumber:'441498', nameHu:'Salmeru 104', colorName:'Anderson fenyő',available:true,
    w:1580,h:590,d:460, priceHuf:121500, rgb:'#e7e7e4',frontColor:'#f2f1ef',topColor:'#efefed',wood:true,
    footColor:'#e7e7e4',legsMm:50,base:'plinth',handle:'knob',handleColor:'#8c7147',front:'moulded',trimMm:18,
    bays:[{type:'door',width:1},{type:'media',width:1},{type:'door',width:1}],
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-salmeru-f/tv-allvany-salmeru-104.html',
  },
  {
    ...maravio, articleNumber:'672897', nameHu:'Maravio 101', w:2085,h:502,priceHuf:84400,
    bays:[{type:'door',width:1},{type:'door',width:1},{type:'door',width:1},{type:'door',width:1}],
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-maravio/tv-allvany-maravio-101.html',
  },
]

export const tvStands:TvStand[] = models.map(m=>({...m,category:'tvStands', finish:'', listed:true, verified:true,
  priceDate:'2026-12-22', stockUnknown:m.available===undefined}))
export const standFor = (sku:string) => tvStands.find(m=>m.articleNumber===sku)

const storage = {
  ...maravio, category:'cabinets', finish:'', listed:true, verified:true, priceDate:'2026-12-23',
} as const
export type StorageCabinet = CabinetModel & {category:'cabinets'}
export const cabinets:StorageCabinet[] = [
  {
    ...storage, articleNumber:'672959', nameHu:'Maravio 103 komód', w:1568,h:834,priceHuf:109400,
    bays:[{type:'drawerDoor',width:1},{type:'drawerDoor',width:1},{type:'drawerDoor',width:1}],
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-maravio/komod-maravio-103.html',
    note:'Három fiók és három ajtó, nyomásra nyíló előlapokkal.',
  },
  {
    ...storage, articleNumber:'673071', nameHu:'Maravio 105 könyvespolc', w:534,h:1800,priceHuf:68200,
    bays:[{type:'bookcase',width:1}],
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-maravio/koenyvespolc-maravio-105.html',
    note:'Három nyitott polcrekesz és két nyomásra nyíló ajtó.',
  },
]
export const cabinetFor = (item:Stand|Cabinet) => item.kind==='stand' ? standFor(item.model) :
  cabinets.find(m=>m.articleNumber===item.model)
