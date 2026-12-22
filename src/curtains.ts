import type { Article, CurtainLayer, Curtains, Opening, Room, RoomWindow } from './types'
import { curtainFor, tracks, type Fabric } from './curtainCatalog'

export const RAIL_HEIGHT=17
export const RAIL_DEPTH=78
// Approximate the light reaching the room through both layers. Only the
// fraction of the window actually covered by each panel reduces daylight.
export function curtainTransmission(o:Opening,room:Room) {
  if (o.kind!=='window' || !o.curtains) return 1
  const layout=curtainLayout(o,room)!
  let light=1
  for (const layer of layers) {
    const choice=o.curtains[layer]
    if (!choice) continue
    const product=curtainFor(choice.sku)!
    const transmission={'Áttetsző':.72,'Fényáteresztő':.55,'Dekor':.28,'Sötétítő':.12,'Fényzáró':.02}[product.opacity]
    let area=0
    for (const panel of layout.panels) {
      if (panel.sheer!==(layer==='sheer')) continue
      const w=Math.min(panel.x+panel.w,o.offsetMm+o.widthMm)-Math.max(panel.x,o.offsetMm)
      const h=Math.min(panel.top,o.bottomMm+o.heightMm)-Math.max(panel.bottom,o.bottomMm)
      area+=Math.max(0,w)*Math.max(0,h)
    }
    light*=1-(1-transmission)*area/(o.widthMm*o.heightMm)
  }
  return light
}

export const curtainFolds=(w:number,open:boolean)=>Math.min(42,Math.max(1,Math.round(w/(open?34:110))))
export const layers:CurtainLayer[]=['sheer','dark']
export const layerNames={sheer:'Fényáteresztő',dark:'Sötétítő'}
export type CurtainLayout = {
  x:number; w:number; gap:number; ceiling:number
  panels:{x:number;w:number;top:number;bottom:number;z:number;rgb:string;sheer:boolean;open:boolean}[]
}

export function newCurtains(o:RoomWindow):Curtains {
  return {gapMm:150,overhangMm:100,drop:o.bottomMm>0?'sill':'floor'}
}

export function validCurtains(c:Curtains) {
  return c && Number.isSafeInteger(c.gapMm) && c.gapMm>=0 && c.gapMm<=1000 &&
    Number.isSafeInteger(c.overhangMm) && c.overhangMm>=0 && c.overhangMm<=2000 &&
    (c.drop==='sill' || c.drop==='floor') && layers.every(k=>{
      const layer=c[k]
      return layer===undefined || (layer && typeof layer.open==='boolean' && curtainFor(layer.sku)?.layer===k)
    })
}

// Two neighbouring windows can meet flush, even when their sills differ.
// Split any space between them so their rails never overlap.
export function railSpan(o:RoomWindow,room:Room) {
  const end=o.offsetMm+o.widthMm
  const extra=o.curtains!.overhangMm
  let left=Math.min(extra,o.offsetMm)
  let right=Math.min(extra,room.walls.find(w=>w.id===o.wallId)!.lengthMm-end)
  for (const other of room.openings??[]) {
    if(other.id===o.id || other.wallId!==o.wallId)continue
    const gap=o.offsetMm-other.offsetMm-other.widthMm
    if(gap>=0)left=Math.min(left,Math.floor(gap/2))
    if(other.offsetMm>=end)right=Math.min(right,Math.floor((other.offsetMm-end)/2))
  }
  left=Math.max(0,left)
  return {x:o.offsetMm-left,w:o.widthMm+left+Math.max(0,right)}
}

// The heading sits 13 mm below the track on gliders. Reserve 2 cm at
// the floor or 1 cm above the sill and shorten longer fabric to suit.
export function curtainDrop(o:RoomWindow,room:Room) {
  const bottom=o.curtains!.drop==='sill' && o.bottomMm>0 ? o.bottomMm+10 : 20
  return Math.max(0,room.ceilingHeightMm-RAIL_HEIGHT-13-bottom)
}

export function curtainLayout(o:Opening,room:Room):CurtainLayout|undefined {
  if(o.kind!=='window' || !o.curtains)return
  const {x,w}=railSpan(o,room)
  const gap=o.curtains.gapMm, ceiling=room.ceilingHeightMm
  const top=ceiling-RAIL_HEIGHT-13
  const drop=curtainDrop(o,room)
  const panels:CurtainLayout['panels']=[]
  for(const key of layers){
    const layer=o.curtains[key]
    if(!layer || !drop)continue
    const {h,rgb}=curtainFor(layer.sku)!
    const {open}=layer
    const sheer=key==='sheer'
    const width=open ? w*.15 : w/2
    for (const start of [x,x+w-width]) panels.push({x:start,w:width,top,bottom:top-Math.min(h,drop),
      z:gap+(sheer?19:59),rgb,sheer,open})
  }
  return {x,w,gap,ceiling,panels}
}

// Plan a matching stack on each side with at least 1.5 times the rail
// span in flat fabric. Stock is sold as either singles or pairs.
export const fabricPacks=(w:number,p:Fabric)=>2*Math.ceil(.75*w/p.w)/p.panelsPerPack

// Minimise joins first, then price. Only the excess length of one
// long section is available to trade down to cheaper stock.
export function railLengths(w:number) {
  const [short,medium,long]=tracks
  if (w<=long.w) return [{part:tracks.find(p=>p.w>=w)!,count:1}]
  const n=Math.ceil(w/long.w)
  const spare=n*long.w-w
  let best=[0,0,n], cost=n*long.priceHuf
  for(let i=0;i<=n && i*(long.w-short.w)<=spare;i++) {
    const remaining=spare-i*(long.w-short.w)
    const j=Math.min(n-i,Math.floor(remaining/(long.w-medium.w)))
    const price=i*short.priceHuf+j*medium.priceHuf+(n-i-j)*long.priceHuf
    if (price<cost) {
      cost=price
      best=[i,j,n-i-j]
    }
  }
  return tracks.map((part,i)=>({part,count:best[i]})).filter(t=>t.count).reverse()
}

export function curtainParts(o:RoomWindow,room:Room) {
  const {w}=railSpan(o,room)
  const parts:{part:Article;count:number}[]=railLengths(w)
  for(const key of layers) {
    const layer=o.curtains![key]
    if(!layer)continue
    const part=curtainFor(layer.sku)!
    parts.push({part,count:fabricPacks(w,part)})
  }
  return parts
}
