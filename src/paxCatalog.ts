import type { PaxFitting, StraightWardrobe } from './types'
import { paxModel, paxColors, paxWithExtras, type PaxListing } from './paxModel'
import { canFit, hinged, roomFor, sliding, type Fitting, type PaxExtra } from './paxExtra'
import { straightWardrobes, type StraightWardrobeModel } from './straightWardrobes'
import { wardrobes, type Wardrobe } from './wardrobes'
import products from './stock/pax.json'
import extrasData from './stock/paxExtras.json'

function paxCorner(row:PaxListing):Wardrobe {
  const {articleNumber:id,nameHu,w:leftMm,d:rightMm,h,colorName,priceHuf}=row
  const {rgb,frontColor,wood}=paxColors(row)
  const leftDepth=row.leftDepth!, rightDepth=row.rightDepth!
  const open=nameHu==='PAX'
  const style:Wardrobe['style']=open?'open':/BERGSBO|GULLABERG|TONSTAD/.test(nameHu)?'oakPanel':
    /GRIMO|FLISBERGET/.test(nameHu)?'panel':wood?'oak':'plain'
  const leaves=(span:number,side:number,mirror:boolean) => {
    const n=Math.max(1,Math.round((span-side)/(open?800:500)))
    return Array.from({length:n},(_,i)=>({
      style:mirror && i>0?'mirror' as const:style,
      pull:open?'none' as const:i%2?'end' as const:'start' as const,
    }))
  }
  const mirrored=nameHu.includes('ÅHEIM')
  return {
    id,nameHu,colorName,priceHuf,leftMm,rightMm,h,leftDepth,rightDepth,style,rgb,frontColor,
    minCeilingMm:h>2200?2370:2020,backGapMm:leftDepth<450?132:107,
    parts:[{...row,category:'wardrobes',finish:'',verified:true,stockUnknown:true,listed:true,store:'IKEA'}],
    doors:[leaves(leftMm,rightDepth,mirrored&&leftMm>=rightMm),leaves(rightMm,leftDepth,mirrored&&rightMm>leftMm)],
  }
}

export const straight=new Map<string,StraightWardrobeModel>()
export const corners=new Map<string,Wardrobe>()
for(const row of products) {
  if(row.kind==='corner') corners.set(row.articleNumber, paxCorner(row))
  else straight.set(row.articleNumber,paxModel(row))
}
// Preserve the detailed models and saved IDs already used by earlier projects.
for(const model of straightWardrobes) straight.set(model.articleNumber,model)
for(const model of wardrobes) corners.set(model.id,model)
export const allStraight=[...straightWardrobes,...[...straight.values()].filter(m=>m.pax)]
export const allCorners=[...corners.values()].filter(m=>!wardrobes.includes(m))

// Keep the single inserts available to existing straight layouts. A corner
// joins two real articles, with a stable saved ID for each handed assembly.
type FrameModel = Wardrobe & {framePair:NonNullable<Wardrobe['framePair']>}
export const cornerFrames=new Map<string,FrameModel[]>()
const frames=products.filter(row=>row.kind==='frame' && row.description==='Gardróbváz' &&
  (row.frameWidths?.[0]===750 || row.frameWidths?.[0]===1000)).sort((a,b)=>a.w-b.w || a.d-b.d)
for(const row of products) {
  if(row.kind!=='frame' || !row.description.includes('sarokelem')) continue
  const {articleNumber:id,h,colorName}=row
  const insert={...straight.get(id)!,nameHu:'PAX · '+row.description,size:row.size,category:'wardrobes'}
  const variants:FrameModel[]=[]
  // The host sits clear of the return wall. Its setback depends on
  // the depth of the insert, as in the FORSAND and GRIMO corner sets.
  const gap=insert.d<450?132:107
  for(const frame of frames){
    if(frame.h!==h || frame.colorName!==colorName) continue
    const base={...straight.get(frame.articleNumber)!,nameHu:'PAX · Gardróbváz',size:frame.size,category:'wardrobes'}
    const alongInsert=base.d+insert.w, alongBase=base.w+gap
    for(const insertLeft of [true,false]){
      const model:FrameModel={
        id:`pax-${id}-${base.articleNumber}-${insertLeft?'l':'r'}`,
        nameHu:'PAX sarokszekrényváz',style:'open',colorName,h,parts:[insert,base],
        framePair:{insertLeft,insert,base},priceHuf:insert.priceHuf+base.priceHuf,
        leftMm:insertLeft?alongInsert:alongBase, rightMm:insertLeft?alongBase:alongInsert,
        leftDepth:insertLeft?insert.d:base.d, rightDepth:insertLeft?base.d:insert.d,
        backGapMm:gap,minCeilingMm:h>2200?2370:2020,rgb:insert.rgb,frontColor:insert.rgb,
      }
      variants.push(model)
      corners.set(model.id,model)
    }
  }
  if(variants.length) cornerFrames.set(id,variants)
}
export const frameOptions=[...cornerFrames.values()].map(choices=>
  choices.find(({framePair:p})=>p.base.d===p.insert.d)??choices[0])

export const extras=new Map<string,PaxExtra>()
for(const row of extrasData) {
  const part={w:0,d:0,h:0,...row,category:'paxAccessories',store:'IKEA',listed:true,
    stockUnknown:true,verified:true,finish:''} as PaxExtra
  if (hinged(part)||sliding(part)) part.category='paxDoors'
  if (part.kind==='interior') part.category='paxInterior'
  extras.set(part.articleNumber,part)
}

export function accepts(model:StraightWardrobeModel,parts:Fitting[],part:PaxExtra,bay:number,count=1) {
  if (model.pax?.kind!=='frame' || !Number.isSafeInteger(count) || count<=0 || count>99) return false
  if (model.bays.length===1 && model.bays[0].width<500 && (hinged(part)||sliding(part))) return false
  return canFit(model,parts,part,bay,count) && roomFor(parts,part,bay,count,model.h)
}

export function validFittings(model:StraightWardrobeModel,item:StraightWardrobe) {
  if (model.pax?.kind!=='frame' || !Array.isArray(item.fittings) ||
      item.showInterior!==undefined && typeof item.showInterior!=='boolean') return false
  const fitted:Fitting[]=[]
  for(const entry of item.fittings) {
    const part=extras.get(entry.sku)
    if (!part || !Number.isSafeInteger(entry.count) || fitted.some(f=>f.part===part && f.bay===entry.bay) ||
      !accepts(model,fitted,part,entry.bay,entry.count)) return false
    fitted.push({part,bay:entry.bay,count:entry.count})
  }
  return true
}

export function resolveFittings(selections:PaxFitting[]=[]):Fitting[] {
  return selections.map(({sku,bay,count})=>({part:extras.get(sku)!,bay,count}))
}

// Translations leave the fittings array intact. Reuse its resolved geometry.
const configured=new WeakMap<PaxFitting[],{base:StraightWardrobeModel; inside:boolean; model:StraightWardrobeModel}>()
export function customize(base:StraightWardrobeModel,item:StraightWardrobe):StraightWardrobeModel {
  const selections=item.fittings!
  const previous=configured.get(selections)
  const inside=!!item.showInterior
  if (previous?.base===base && previous.inside===inside) return previous.model
  const model=paxWithExtras(base,resolveFittings(selections),inside)
  configured.set(selections,{base,inside,model})
  return model
}
