import type { Wardrobe } from './wardrobes'

type Bay = {width:number; shelves?:number; drawers?:number; rail?:boolean; oak?:boolean}
type Piece = {
  x:number; y:number; z:number; w:number; h:number; d:number
  finish:'frame'|'back'|'rod'|'oak'|'drawer'
}

// Order each arm outwards from the junction. The 20 cm extension opens sideways.
function layout(model:Wardrobe,left:boolean):{bays:Bay[];end:boolean;middle:boolean} {
  if(model.framePair) {
    const shelves=model.framePair.insertLeft===left?4:0
    return {bays:[{width:1,shelves}],end:false,middle:false}
  }
  const end=!left&&/tölgyfa|tölgy furnér/i.test(model.colorName)
  const middle=left&&model.leftMm>2200&&/tölgyfa/.test(model.colorName)
  let bays:Bay[]
  if(model.leftMm<1800) {
    bays=left?[{width:1,shelves:4},{width:1,shelves:6}]:[{width:1,shelves:1,rail:true},{width:2,shelves:4,drawers:5}]
  } else if(model.rightMm>2000) {
    bays=left?[{width:1,shelves:4},{width:1,shelves:2,drawers:5},{width:1,rail:true,drawers:5}]:
      [{width:1,rail:true,drawers:4},{width:1,rail:true,shelves:1},{width:1,rail:true,shelves:1}]
  } else {
    bays=left?[{width:1,shelves:4},{width:2,rail:true,drawers:4}]:
      [{width:1,rail:true,drawers:3},{width:1,rail:true,shelves:1,drawers:1}]
    if(middle) bays.splice(1,0,{width:0,shelves:6,oak:true})
  }
  return {bays,end,middle}
}

// Shared by the elevation, catalogue projection and 3D model. y is measured up from the floor.
export function openCorner(model:Wardrobe,left:boolean) {
  const length=left?model.leftMm:model.rightMm
  const depth=left?model.leftDepth:model.rightDepth
  const {h}=model, {bays,end,middle}=layout(model,left)
  const parts:Piece[]=[]
  function box(x:number,y:number,z:number,w:number,h:number,d:number,finish:Piece['finish']='frame'){
    parts.push({x,y,z,w,h,d,finish})
  }
  const parent=model.framePair && model.framePair.insertLeft!==left
  const start=parent?model.backGapMm!:left?model.rightDepth:model.leftDepth
  const span=length-start-(end?200:0)-(middle?350:0)
  const unit=span/bays.reduce((n,b)=>n+b.width,0)
  let x=start
  for(const {width,rail,shelves=0,drawers=0,oak} of bays) {
    const w=oak?350:unit*width
    const a=x+18, inner=w-36
    const color=oak?'oak':'frame', back=oak?Math.max(0,depth-350):0
    box(a,82,back,inner,h-100,6,'back')
    for(const side of [x,x+w-18]) box(side,0,back,18,h,depth-back,color)
    for(const y of [64,h-18]) box(a,y,back,inner,18,depth-back,color)
    box(a,0,back,inner,64,depth-back-25,color)
    for(let i=0;i<drawers;i++) box(a+4,88+i*186,14,inner-8,157,depth-34,'drawer')
    const low=82+drawers*186
    for(let i=1;i<=shelves;i++){
      const y=rail?h-252:low+(h-low-36)*i/(shelves+1)
      box(a,y,back+8,inner,18,depth-back-16,color)
    }
    if(rail) box(a,h-(shelves?334:105),depth/2-12,inner,24,24,'rod')
    x+=w
  }
  if(end){
    box(x,0,18,6,h,depth-36,'oak')
    for(const y of [64,340,h-678,h-458,h-238,h-18]) box(x,y,18,200,18,depth-36,'oak')
    for(const z of [0,depth-18]) box(x,0,z,200,h,18,'oak')
  }
  return parts
}
