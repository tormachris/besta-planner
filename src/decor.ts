import { article } from './catalog'
import { defaultRoom, dimensions, newId } from './model'
import { productFor, selectable, sku } from './products'
import { lampFor } from './lamps'
import { baseHeight, isSmallSpeaker, plateHeight, speakerStand, speakerStands, standPost } from './speakerStands'
import { radiatorSize, RADIATOR_FLOOR } from './radiators'
import { centreOnWall } from './wallBounds'
import { airConditionerBottom, airConditionerSize, isWallFixture } from './wallFixtures'
import type { Decor, DecorKind, Item, Point, Product, Project, Wall } from './types'

export const names:Record<DecorKind,string> = {
  radiator:'Radiátor', ac:'Mitsubishi Electric MSZ-AY35VGKP',
  tv:'OLED TV', s809:'Jamo S 809', s801:'Jamo S 801', s81:'Jamo S 81 CEN', s810:'Jamo S 810 SUB',
  table:'Novel étkezőasztal', chair:'Dieter Knoll karosszék', rug:'Szőnyeg', beanbag:'Babzsákfotel', lamp:'Lámpa', plant:'Műnövény',
}
export const isCeiling = (item:Decor) => item.kind==='lamp' && lampFor(item.lampId)?.mount==='ceiling'
export function isAvailable(item:Decor) {
  if(item.kind==='lamp') return lampFor(item.lampId)?.available===true
  if(!item.sku) return true
  const p=productFor(item.sku)
  return !!p && selectable(p)
}
export const decorName = (item:Decor) => item.kind==='radiator' ? `${names.radiator} · ${item.lengthMm!/10} × ${item.heightMm!/10} cm` :
  item.standHeightMm ? `${names[item.kind]} · ${item.standHeightMm/10} cm-es állványon` :
  lampFor(item.lampId)?.nameHu ?? productFor(item.sku)?.nameHu ?? (item.kind==='tv' ? item.inches+'″ OLED TV' : names[item.kind])
const radians = Math.PI/180
export const direction = (w:Wall) => Math.atan2(w.end.y-w.start.y,w.end.x-w.start.x)/radians
export function rotatePoint(x:number,y:number,deg:number) {
  const c=Math.cos(deg*radians), s=Math.sin(deg*radians)
  return {x:x*c-y*s,y:x*s+y*c}
}
export function localPoint(p:Point & {rotationDeg:number},x:number,y:number) {
  const v=rotatePoint(x,y,p.rotationDeg)
  return { x:p.x+v.x, y:p.y+v.y }
}

// Width, panel height, panel depth, full height, stand width and depth in mm.
const oled:Record<number,number[]> = {
  55:[1222,703,45.1,757,470,230],
  65:[1441,826,45.1,880,470,230],
  77:[1711,982,47.1,1035,520,267],
  83:[1842,1055,52.9,1096,460,297],
}
export function tvSize(inches:number,mounted:boolean) {
  const factor=inches/55
  const [w,panelH,panelD,full,standW,standD]=oled[inches] ?? oled[55].map((n,i)=>i===2?n:Math.round(n*factor))
  return {w,h:mounted?panelH:full,d:mounted?panelD:standD,panelH,panelD,standW,standD,standH:mounted?0:full-panelH}
}
export function decorSize(item:Decor) {
  switch(item.kind){
    case 'ac': return airConditionerSize
    case 'radiator': return radiatorSize(item)
    case 'tv': return tvSize(item.inches!,!!item.wallId)
    case 's809': return {w:191,d:252,h:1042}
    case 's810': return {w:404,d:226,h:507}
    case 's801':
    case 's81': {
      const {body,base}=speakerStands[item.kind]
      return item.standHeightMm ? {...base,h:body.h+item.standHeightMm} : body
    }
    case 'table': return {w:item.extended?1300:900,d:900,h:760}
    case 'chair': return {w:640,d:630,h:860}
    case 'lamp': {
      const { w,d,h } = lampFor(item.lampId)!
      return { w,d,h }
    }
    default: {
      const {w,d,h}=productFor(item.sku!)!
      return {w,d,h}
    }
  }
}
export type PlacedDecor = Point & { item:Decor; rotationDeg:number; bottom:number; w:number; d:number; h:number; product?:Product }
export function supportTop(o:Item,objects:Item[]) {
  const {w,d,bottom,h}=dimensions(o,objects)
  return {x:o.offsetMm+w/2,y:d/2, bottom:bottom+h,w,d}
}
export function placedDecor(project:Project,walls:Wall[]):PlacedDecor[] {
  return (project.decor??[]).map(item=>{
    const support=item.supportId && project.objects.find(o=>o.id===item.supportId)
    const size=decorSize(item)
    const place={item,...size,product:productFor(item.sku)}
    if (!support && !item.wallId) return {...place,x:item.x,y:item.y,rotationDeg:item.rotationDeg,
      bottom:isCeiling(item) ? project.room.ceilingHeightMm-size.h : 0}
    const wall=walls.find(w=>w.id===(support?support.wallId:item.wallId))!
    const surface=support && supportTop(support,project.objects)
    const angle=direction(wall)
    return {...place,...localPoint({...wall.start,rotationDeg:angle},item.x+(surface?surface.x:0),surface?surface.y+item.y:size.d/2),
      bottom:surface?surface.bottom:item.y,rotationDeg:angle+item.rotationDeg}
  })
}
export function outline(p:PlacedDecor,w=p.w,d=p.d,x=0,y=0,rounded=true) {
  if (rounded && ((p.product && p.product.shape!=='rect') || lampFor(p.item.lampId)?.shape==='round')) {
    return Array.from({length:24},(_,i)=>localPoint(p,Math.cos(i*Math.PI/12)*w/2,Math.sin(i*Math.PI/12)*d/2))
  }
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>localPoint(p,x+i*w/2,y+j*d/2))
}
export function solids(p:PlacedDecor) {
  const {item,bottom,w,d,h}=p
  const parts:{base:Point[];id:string;bottom:number;top:number}[]=[]
  function part(width:number,depth:number,from:number,to:number,x=0,y=0) {
    parts.push({base:outline(p,width,depth,x,y),id:item.id,bottom:bottom+from,top:bottom+to})
  }
  function legs(radius:number,thickness:number,top:number) {
    for(const a of [-1,1]) for(const b of [-1,1]) for(let i=0;i<5;i++){
      const gap=(radius-35)/5, v=radius-(i+.5)*gap
      part(thickness+gap,thickness+gap,top*i/5,top*(i+1)/5,a*v,b*v)
    }
  }
  const stand=speakerStand(item)
  if(stand) {
    const {plate,height,body,posts}=stand
    part(w,d,0,baseHeight)
    for (const x of posts) part(standPost.w,standPost.d,baseHeight,height-plateHeight,x)
    part(plate.w,plate.d,height-plateHeight,height)
    part(body.w,body.d,height,h)
  } else if(item.kind==='table'){
    part(w,d,724,h)
    part(660,610,635,724)
    part(80,80,530,635)
    legs(360,48,530)
  } else if(item.kind==='chair'){
    part(530,560,370,490,0,35)
    part(510,185,440,860,0,-222.5)
    for (const sign of [-1,1]) part(90,415,450,665,sign*275,-37.5)
    part(70,70,313,370)
    legs(235,26,313)
  } else if(item.kind==='tv'&&!item.wallId) {
    const {standW,standD,standH,panelD}=tvSize(item.inches!,false)
    part(standW,standD,0,standH)
    part(w,panelD,standH,h)
  } else if(item.kind!=='rug') part(w,d,0,h)
  return parts
}
export function touchSize(item:Decor) {
  const lamp=lampFor(item.lampId)
  if (lamp) return {w:lamp.baseMm,d:lamp.baseMm}
  const plant=productFor(item.sku)
  if (plant?.plant) return {w:plant.potMm,d:plant.potMm}
  const size=decorSize(item)
  const footprint=item.kind==='tv' && !item.wallId?tvSize(item.inches!,false):null
  const w=footprint?.standW??size.w, d=footprint?.standD??size.d
  const c=Math.abs(Math.cos(item.rotationDeg*radians)),s=Math.abs(Math.sin(item.rotationDeg*radians))
  return { w:w*c+d*s,d:w*s+d*c }
}

export function contactPatch(item:Decor) {
  const offset=lampFor(item.lampId)?.baseZ
  const centre=offset ? rotatePoint(0,offset,item.rotationDeg) : {x:0,y:0}
  return {...centre,...touchSize(item)}
}
export function supportFits(item:Decor, objects:Item[]) {
  if (!item.supportId) return true
  const o=objects.find(o=>o.id===item.supportId)
  if (!o) return false
  const top=supportTop(o,objects), footprint=contactPatch(item)
  return 2*Math.abs(item.x+footprint.x)+footprint.w<=top.w+.001 && 2*Math.abs(item.y+footprint.y)+footprint.d<=top.d+.001
}
export function newDecor(kind:DecorKind,walls:Wall[],product?:Product,ceiling=defaultRoom.ceilingHeightMm):Decor {
  if (kind==='ac') return {id:newId(),kind,wallId:walls[0].id,x:walls[0].lengthMm/2,
    y:airConditionerBottom(ceiling),rotationDeg:0}
  if (kind==='radiator') return {id:newId(),kind,wallId:walls[0].id,x:walls[0].lengthMm/2,
    y:RADIATOR_FLOOR,lengthMm:1000,heightMm:600,rotationDeg:0}
  const x=Math.round(walls.reduce((sum,w)=>sum+w.start.x,0)/walls.length)
  const y=Math.round(walls.reduce((sum,w)=>sum+w.start.y,0)/walls.length)
  return {id:newId(),kind,x,y,rotationDeg:0,...(kind==='tv'?{inches:55}:{}),...(product?{sku:sku(product)}:{})}
}
// A top panel becomes the actual support regardless of which part was added first.
export function onSurface(item:Decor,base:Item,objects:Item[]):Decor {
  const relative={...item,standHeightMm:undefined,supportId:base.id,snap:item.snap??true}
  if(base.kind!=='unit'||base.mount!=='floor')return relative
  const top=supportTop(base,objects)
  const x=top.x+item.x
  const panel=objects.find(o=>o.kind==='topPanel'&&o.wallId===base.wallId&&x>=o.offsetMm&&x<=o.offsetMm+article(o.article).w)
  if(!panel)return relative
  const cover=supportTop(panel,objects)
  return {...relative,supportId:panel.id,x:x-cover.x,y:item.y+top.y-cover.y}
}

export function remount(p:PlacedDecor, wall?:Wall, support?:Item, objects:Item[]=[]):Decor {
  const item={...p.item,standHeightMm:undefined,wallId:undefined,supportId:undefined,snap:undefined}
  if(!wall) {
    if(isSmallSpeaker(item.kind)) {
      const next={...item,standHeightMm:p.item.standHeightMm??speakerStands[item.kind].defaultHeight}
      const cabinet=objects.find(o=>o.id===p.item.supportId)
      // Move out past the front edge of the old support, even on an angled wall.
      const shift=cabinet ? supportTop(cabinet,objects).d/2-item.y+touchSize(next).d/2+20 : 0
      const point=localPoint({...p,rotationDeg:p.rotationDeg-item.rotationDeg},0,shift)
      return {...next,...point,rotationDeg:p.rotationDeg}
    }
    const shift=p.item.wallId?(tvSize(item.inches!,false).d-p.d)/2:0
    return {...item,...localPoint(p,0,shift),rotationDeg:p.rotationDeg}
  }
  if(support) {
    const top=supportTop(support,objects)
    const relative=rotatePoint(p.x-wall.start.x,p.y-wall.start.y,-direction(wall))
    const {w,d,x,y}=contactPatch({...item,rotationDeg:0})
    const fit=(n:number,r:number)=>r<=0?0:Math.max(-r,Math.min(n,r))
    return onSurface({...item,rotationDeg:0,x:fit(relative.x-top.x+x,(top.w-w)/2)-x,y:fit(relative.y-top.y+y,(top.d-d)/2)-y},support,objects)
  }
  const along=rotatePoint(p.x-wall.start.x,p.y-wall.start.y,-direction(wall)).x
  return {...item,x:Math.max(p.w/2,Math.min(wall.lengthMm-p.w/2,Math.round(along))),
    y:p.item.wallId?p.bottom:Math.max(0,1100-tvSize(item.inches!,true).h/2),rotationDeg:0,wallId:wall.id}
}

export function dragDecor(item:Decor,project:Project,walls:Wall[],dx:number,dy:number,threshold:number) {
  const o=project.objects.find(o=>o.id===item.supportId)
  const wall=walls.find(w=>w.id===(o?.wallId??item.wallId))
  const delta=rotatePoint(dx,dy,wall?-direction(wall):0)
  const x=item.x+delta.x,y=item.wallId?item.y:item.y+delta.y
  if (isWallFixture(item.kind) && wall) {
    const {w,d}=decorSize(item)
    return {...item,x:centreOnWall(Math.round(x),w,d,wall,walls)}
  }
  if (o && item.snap!==false) {
    const top=supportTop(o,project.objects), footprint=contactPatch(item)
    const snap=(n:number,r:number)=>[0,r,-r].reduce((a,b)=>Math.abs(n-b)<Math.min(threshold,Math.abs(n-a))?b:a,Infinity)
    const tx=snap(x+footprint.x,(top.w-footprint.w)/2)-footprint.x
    const ty=snap(y+footprint.y,(top.d-footprint.d)/2)-footprint.y
    return {...item,x:Number.isFinite(tx)?tx:Math.round(x),y:Number.isFinite(ty)?ty:Math.round(y)}
  }
  return {...item,x:Math.round(x),y:item.wallId?item.y:Math.round(y)}
}

export function fourChairs(table:Decor):Decor[] {
  const {w,d}=decorSize(table)
  return [0,90,180,270].map(angle=>{
    const point=rotatePoint(0,-((angle%180?w:d)/2+180),angle)
    return {id:newId(),kind:'chair',tableId:table.id,...localPoint(table,point.x,point.y),rotationDeg:table.rotationDeg+angle}
  })
}

export function changeDecor(all:Decor[], next:Decor) {
  const prev=all.find(o=>o.id===next.id)!
  return all.map(o=>{
    if (o.id===next.id) return next
    if (o.tableId!==next.id || !prev.linked) return o
    const v=rotatePoint(o.x-prev.x,o.y-prev.y,-prev.rotationDeg)
    if (Math.abs(v.x)>Math.abs(v.y)) v.x+=Math.sign(v.x)*(decorSize(next).w-decorSize(prev).w)/2
    return {...o,...localPoint(next,v.x,v.y),rotationDeg:o.rotationDeg+next.rotationDeg-prev.rotationDeg}
  })
}
export function removeDecor(all:Decor[],id:string) {
  return all.filter(o=>o.id!==id).map(o=>o.tableId===id?{...o,tableId:undefined}:o)
}

export function supports(panel:Item,objects:Item[]) {
  if (panel.kind!=='topPanel') return []
  const right=panel.offsetMm+article(panel.article).w
  return objects.filter(o=>o.kind==='unit'&&o.mount==='floor'&&o.wallId===panel.wallId&&
    o.offsetMm<right&&o.offsetMm+article(o.frame).w>panel.offsetMm)
}
export function deleteItem(project:Project,id:string) {
  const deleted=new Set([id])
  for (const panel of project.objects) {
    const bases=supports(panel,project.objects)
    if (bases.length===1 && bases[0].id===id) deleted.add(panel.id)
  }
  return {objects:project.objects.filter(o=>!deleted.has(o.id)),decor:project.decor?.filter(o=>!o.supportId||!deleted.has(o.supportId))}
}
export function copyItem(project:Project,parent:Item) {
  const dx=dimensions(parent,project.objects).w
  const items=[parent,...project.objects.filter(o=>{
    const bases=supports(o,project.objects)
    return bases.length===1 && bases[0].id===parent.id
  })]
  const ids=new Map(items.map(o=>[o.id,newId()]))
  const copies=items.map(o=>({...o,id:ids.get(o.id)!,offsetMm:o.offsetMm+dx}))
  const extras=project.decor?.filter(o=>o.supportId&&ids.has(o.supportId)&&isAvailable(o)).map(o=>({...o,id:newId(),supportId:ids.get(o.supportId!)!}))
  return {objects:[...project.objects,...copies],decor:extras&&[...project.decor!,...extras],id:copies[0].id}
}
