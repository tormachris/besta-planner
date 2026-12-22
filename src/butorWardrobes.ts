import type { StraightWardrobeModel } from './straightWardrobes'

const listing = {
  store:'Butor1', category:'straightWardrobes', finish:'', verified:true, listed:true,
  available:true, priceDate:'2026-12-22',
} as const

export const butorWardrobes:StraightWardrobeModel[]=[
  {
    ...listing,articleNumber:'581456',nameHu:'Novduni 112',colorName:'Lefkas tölgy',
    w:900,h:1910,d:530,priceHuf:101000,rgb:'#77583c',wood:true,plinthMm:65,
    bays:[{width:1,type:'door',handle:'right'},{width:1,type:'door',handle:'left',drawers:3}],
    source:'https://www.butor1.hu/butorok-gyujtemenyei/butor-kollekcio-novduni/gardrobszekreny-novduni-112.html',
  },
  {
    ...listing,articleNumber:'84583',nameHu:'Closico Camera XI',colorName:'Fehér, tükrös',
    w:1500,h:2000,d:580,priceHuf:138900,rgb:'#f5f4f1',trimColor:'#b9b9b5',sliding:true,plinthMm:90,
    bays:[{width:1,type:'mirror',panels:4,handle:'left'},{width:1,type:'mirror',panels:4,handle:'right'}],
    source:'https://www.butor1.hu/gardrobszekrenyek/gardrobszekreny-closico-camera-xi.html',
  },
]
