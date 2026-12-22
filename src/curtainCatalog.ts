import type {Article, CurtainLayer, Store} from './types'

export type Fabric = Article & {
  store:Store; source:string; layer:CurtainLayer; panelsPerPack:1|2
  rgb:string; material:string; opacity:'Áttetsző'|'Fényáteresztő'|'Dekor'|'Sötétítő'|'Fényzáró'
}

const verified={verified:true,listed:true,priceDate:'2026-12-22',finish:''}
const moemax='https://www.moemax.hu/p/'
const lutz='https://www.xxxlutz.hu/p/'
const ikea='https://www.ikea.com/hu/hu/p/'
function track(w:number,sku:string,priceHuf:number):Article {
  return {...verified,articleNumber:sku,nameHu:'Modern Living kétsínes karnis · '+w/10+' cm',
    category:'curtainRails',store:'Mömax',colorName:'Fehér műanyag',w,h:17,d:78,priceHuf,stockUnknown:true,
    source:moemax+'modern-living-fueggoenysin-2-sines-'+w/10+'cm-00'+sku}
}

export const tracks=[track(1200,'6935009301',2590),track(1800,'6935009302',3590),track(2500,'6935009303',4990)]

function fabric(store:Fabric['store'],name:string,articleNumber:string,opacity:Fabric['opacity'],
  colorName:string,rgb:string,w:number,h:number,panelsPerPack:1|2,priceHuf:number,source:string,material='Poliészter'):Fabric {
  const layer=opacity==='Áttetsző'||opacity==='Fényáteresztő'?'sheer':'dark'
  return {...verified,store,nameHu:name+' · '+w/10+' × '+h/10+' cm · '+panelsPerPack+' db',articleNumber,opacity,
    category:layer==='sheer'?'sheers':'drapes',layer,colorName,rgb,w,h,d:1,material,panelsPerPack,priceHuf,source,
    available:store==='IKEA'?true:undefined,stockUnknown:store!=='IKEA'}
}

// Width and drop are per panel in mm. Price is per retail pack.
export const fabrics:Fabric[]=[
  fabric('IKEA','GJERTRUD','303.865.38','Áttetsző','Fehér','#faf9f5',1450,3000,2,7990,
    ikea+'gjertrud-attetszo-fueggoeny-1-par-feher-fueggoenyrancolo-szalaggal-30386538/'),
  fabric('IKEA','SILVERLÖNN','104.939.78','Áttetsző','Bézs','#e4d7bf',1450,3000,2,7990,
    ikea+'silverloenn-attetszo-fueggoeny-1-par-bezs-fueggoenyrancolo-szalaggal-10493978/','Pamut'),
  fabric('IKEA','STENFRÖ','005.948.88','Áttetsző','Szürke','#acb0b1',1450,3000,2,5990,
    ikea+'stenfroe-attetszo-fueggoeny-1-par-szuerke-fueggoenyrancolo-szalaggal-00594888/'),
  fabric('IKEA','BENGTA','306.020.90','Sötétítő','Bézs','#c2ad92',2100,3000,1,4990,
    ikea+'bengta-soetetitofueggoeny-1-db-bezs-fueggoenyrancolo-szalaggal-30602090/','Poliészter, poliuretán hátoldal'),
  fabric('IKEA','ROSENMANDEL','705.390.68','Fényzáró','Sötétzöld','#364e42',1350,3000,2,8990,
    ikea+'rosenmandel-fenyzaro-fueggoeny-1-par-soetetzoeld-fueggoenyrancolo-szalaggal-70539068/','Poliészter, poliuretán hátoldal'),
  fabric('IKEA','VILBORG','904.234.15','Sötétítő','Szürke','#767779',1450,3000,2,29990,
    ikea+'vilborg-soetetitofueggoeny-1-par-szuerke-fueggoenyrancolo-szalaggal-90423415/'),
  fabric('XXXLutz','Esposa','4789049308','Áttetsző','Fehér','#f6f5f0',3000,3000,1,15990,
    lutz+'esposa-keszfueggoeny-attetsz-004789049308'),
  fabric('XXXLutz','Boxxx','6435000401','Áttetsző','Fehér','#fffefa',3000,2450,1,5990,
    lutz+'boxxx-keszfueggoeny-attetsz-006435000401'),
  fabric('XXXLutz','Boxxx','8681025505','Áttetsző','Homokszínű','#d9c8ac',1400,2450,1,1990,
    lutz+'boxxx-keszfueggoeny-attetsz-008681025505'),
  fabric('XXXLutz','Esposa','6435001002','Sötétítő','Sötétszürke','#4e5056',1400,3000,1,8990,
    lutz+'esposa-soetetitofueggoeny-soetetit-006435001002'),
  fabric('XXXLutz','Esposa','4987004102','Sötétítő','Türkiz','#347e86',1350,3000,1,11990,
    lutz+'esposa-keszfueggoeny-soetetit-004987004102'),
  fabric('XXXLutz','Esposa','5144000401','Sötétítő','Fehér','#faf8f3',1400,3000,1,9990,
    lutz+'esposa-keszfueggoeny-soetetit-005144000401'),
  fabric('Mömax','Premium Living Sigrid','4789066401','Áttetsző','Fehér','#f7f8f6',1400,3000,1,10990,
    moemax+'premium-living-keszfueggoeny-sigrid-140-300cm-004789066401'),
  fabric('Mömax','Premium Living Sigrid','4789066403','Fényáteresztő','Zöld','#9da68b',1400,3000,1,7500,
    moemax+'premium-living-keszfueggoeny-sigrid-140-300cm-004789066403'),
  fabric('Mömax','Modern Living Bella','7696037301','Fényáteresztő','Fehér','#f9f8f1',1400,2450,1,4990,
    moemax+'modern-living-keszfueggoeny-bella-007696037301'),
  fabric('Mömax','Thermo Anton','6032012501','Sötétítő','Bézs','#cebca1',1350,2550,1,7990,
    moemax+'thermo-fueggoeny-anton-135-255-006032012501'),
  fabric('Mömax','Premium Living Roman','6995092601','Sötétítő','Fehér','#f4f1eb',1350,2550,1,9990,
    moemax+'premium-living-soetetitofueggoeny-roman-006995092601'),
  fabric('Mömax','Modern Living Ulrich','6995085405','Dekor','Antracit','#454247',1350,3000,1,11990,
    moemax+'modern-living-keszfueggoeny-ulrich-135-300cm-006995085405'),
  fabric('Mömax','Premium Living Carlo','8681019703','Fényzáró','Mentazöld','#90b7a5',1400,2450,1,12990,
    moemax+'premium-living-soetetitofueggoeny-carlo-140-245cm-008681019703'),
  fabric('Mömax','Premium Living Carlo','8681019701','Fényzáró','Bézs','#cbb898',1400,2450,1,7500,
    moemax+'premium-living-soetetitofueggoeny-carlo-140-245-008681019701'),
]

export const curtainFor=(sku:string)=>fabrics.find(p=>p.articleNumber===sku)
