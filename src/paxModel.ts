import type { StraightWardrobeModel, WardrobeBay, WardrobePart } from './straightWardrobes'
import { hinged, type Fitting } from './paxExtra'

export type PaxListing = {
  articleNumber:string; nameHu:string; description:string; colorName:string; source:string
  w:number; h:number; d:number; priceHuf:number; priceDate:string; kind:string
  leftDepth?:number; rightDepth?:number; frameWidths?:number[]
}
type Finish = { color:string; surface:WardrobePart['surface'] }
type Front = { nameHu:string; colorName:string; w?:number }
export type PaxConfiguration = {
  depth:number; kind:string; description:string; fittings?:Fitting[]; inside?:boolean
  parts:typeof paxParts
}

function finish(text:string):Finish {
  const name=text.toLowerCase()
  if(name.includes('dió')) return {color:'#926744',surface:'walnut'}
  if(name.includes('tölgy')) return {
    color:name.includes('sötétbarna')?'#5c4535':name.includes('fehérre pácolt')?'#dfc9aa':'#c69b66',
    surface:'wood',
  }
  const color=/sötétszürke|antracit/.test(name)?'#595856':name.includes('szürke-bézs')?'#d9d2bf':
    name.includes('szürke-zöld')?'#8a9085':/világos ?szürke/.test(name)?'#c6c7c4':name.includes('szürke')?'#858682':
    name.includes('vörösbarna')?'#963e30':name.includes('kék')?'#305b73':name.includes('fekete')?'#282728':
    name.includes('sárgaréz')?'#c79950':/bronz|barna|bőr/.test(name)?'#83593f':
    name.includes('törtfehér')?'#efeae2':/alumínium|krómozott|rozsdamentes/.test(name)?'#bcbebb':'#f6f5f0'
  return {color,surface:name.includes('fényű')?'gloss':'plain'}
}

function paints(row:Front) {
  const [outside,inside=outside]=row.colorName.toLowerCase().split('/')
  const body=outside.match(/^(fehérre pácolt tölgy hatás|fehér|sötétszürke|szürke-bézs) /)?.[0]
  const frame=finish(body??outside)
  const separate=body&&outside.slice(body.length)
  const front=finish(separate&&!/AULI|MEHAMN|LUNDBRÄSMA|FÄRVIK|SVARTISDAL/.test(row.nameHu)?separate:inside)
  return {frame,front}
}
export function paxColors(row:Front) {
  const {frame,front}=paints(row)
  return {rgb:frame.color,frontColor:front.color,wood:frame.surface==='wood'}
}

function frameWidths(row:PaxListing) {
  // The included articles are grouped by SKU, not by their position in the room.
  if(row.kind==='open'&&row.w===2500) return [1000,500,1000]
  if(row.kind==='open'&&row.w===3750) return [1000,500,750,500,1000]
  if(row.frameWidths?.length) return row.frameWidths
  const w=Math.round(row.w/10)*10
  if(w<=1000) return [w]
  if(row.kind==='open') {
    if(w===1500) return row.colorName.includes('tölgy')?[750,750]:[1000,500]
    if(w===1750) return [500,500,750]
    if(w===2000) return [500,500,500,500]
  }
  const count=parseInt(row.description,10)||Math.ceil(w/1000)
  const units=Math.round(w/250)
  return Array.from({length:count},(_,i)=>250*(Math.floor((i+1)*units/count)-Math.floor(i*units/count)))
}

function leafType(name:string):WardrobeBay['type'] {
  return /ÅHEIM|KAMMARTORP|AULI/.test(name)?'mirror':/FÄRVIK|LUNDBRÄSMA/.test(name)?'glass':'door'
}

function stockBays(row:PaxListing):WardrobeBay[] {
  if(row.kind==='open'||row.kind==='frame') return frameWidths(row).map(width=>({width,type:'open'}))
  // A 35 cm centre shelf and a 20 cm end shelf can occur separately or together.
  const nominal=Math.round(row.w/50)*50
  const remainder=nominal%250
  const insert=remainder===100||remainder===50
  const end=remainder===200||remainder===50
  const sliding=row.kind==='sliding'
  const towers=sliding&&nominal===2500
  const run=nominal-(end?200:0)-(insert?350:0)-(towers?1000:0)
  const count=sliding?2:Math.ceil(run/500)
  const names=row.nameHu.replace(/^PAX\s*\/?/,'').split('/').map(name=>name.trim())
  const bays:WardrobeBay[]=[]
  for(let i=0;i<count;i++){
    const mixed=names.length>1&&i===(run%500&&!sliding?count-1:Math.floor(count/2))
    bays.push({width:sliding?run/2:Math.min(500,run-i*500),type:leafType(names[mixed?1:0])})
  }
  if(insert) bays.splice(Math.floor(count/2),0,{width:350,type:'open'})
  if(end) bays.push({width:200,type:'open'})
  if(towers) {
    bays.unshift({width:500,type:'open'})
    bays.push({width:500,type:'open'})
  }
  return bays
}

export function paxModel(row:PaxListing):StraightWardrobeModel {
  const sliding=row.kind==='sliding'
  const {rgb,wood}=paxColors(row)
  const bays=stockBays(row)
  const depth=row.d-(sliding?80:row.kind==='hinged'?20:0)
  return {...row,category:'straightWardrobes',store:'IKEA',listed:true,verified:true,stockUnknown:true,
    finish:'',rgb,wood,bays,sliding,pax:{depth,kind:row.kind,description:row.description,parts:paxParts}}
}

export function paxWithExtras(model:StraightWardrobeModel,fittings:Fitting[],inside=false):StraightWardrobeModel {
  if(!model.pax || !fittings.length) return model
  const sliding=fittings.some(({part})=>part.kind==='slidingDoor'||part.kind==='rail')
  const doors=fittings.filter(f=>hinged(f.part))
  const handles=fittings.some(f=>f.part.kind==='handle'&&doors.some(o=>o.bay===f.bay))
  const d=model.pax.depth+(sliding?80:handles?44:doors.length?20:0)
  return {...model,d,sliding,pax:{...model.pax,fittings,inside}}
}

type Interior={description:string; colorName:string; w?:number; d?:number}

// Each pair shares a layout between the two available frame heights.
function equipped(row:StraightWardrobeModel,index:number) {
  const oak=row.colorName.includes('tölgy')
  const compact=row.articleNumber==='892.278.73'||row.articleNumber==='492.278.70'
  if(row.w===1500) return oak ? ['prdggt','prt'][index] : compact ? ['pptddddd','rr'][index] : ['prb','ppppbb'][index]
  if(row.w===1750) return ['ppppp','pr','prddd'][index]
  if(row.w===2000) return ['prpdddb','rpdddb','rpdddb','rb'][index]
  if(row.w===2500) return ['prddp','ppppdddd','prdddd'][index]
  if(row.w===3750) return ['prdddb','prpppb','prp','ppppdddb','prp'][index]
}

const contents:Record<string,string>={p:'Polc',r:'Ruhatartó sín',d:'Fiók',g:'Fiók üveg előlappal',b:'Kosár',t:'Tálca'}

function paxParts(model:StraightWardrobeModel,pax:PaxConfiguration) {
  const {h,w,d,bays}=model
  const {depth,fittings=[],inside}=pax
  const parts:WardrobePart[]=[]
  const {frame,front}=paints(model)
  const edge=18, bottom=h-64
  const metal:Finish={color:'#a7a9a7',surface:'metal'}
  function box(x:number,y:number,z:number,w:number,h:number,d:number,paint:Finish,detail?:WardrobePart['detail']) {
    parts.push({x,y,z,w,h,d,...paint,detail})
  }
  function carcass(x:number,width:number,depth:number,body:Finish,insert:boolean) {
    const back=insert?Math.max(0,depth-350):0
    const a=x+edge, inner=width-2*edge
    box(a,edge,back,inner,bottom-2*edge,6,body,'back')
    for(const side of [x,x+width-edge]) box(side,0,back,edge,h,depth-back,body)
    for(const y of [0,bottom-edge]) box(a,y,back,inner,edge,depth-back,body)
    box(a,bottom,back,inner,h-bottom,depth-back-22,body,'plinth')
    if(insert) {
      const shelves=h>2200?6:5
      for(let i=1;i<=shelves;i++){
        const glass=i<=3
        box(a,edge+i*(bottom-2*edge)/(shelves+1),back+6,inner,glass?6:edge,depth-back-12,
          glass?{surface:'shelf',color:'#b8ced7'}:body)
      }
    }
  }

  // The shelves on a 20 cm extension face the exposed end of the run.
  function endShelves(x:number,width:number,body:Finish) {
    box(x,0,edge,6,bottom,depth-2*edge,body,'back')
    for(const z of [0,depth-edge]) box(x,0,z,width,h,edge,body)
    for(const y of [0,220,440,660,bottom-280,bottom-edge]) box(x,y,edge,width,edge,depth-2*edge,body)
    box(x,bottom,edge,width-16,h-bottom,depth-2*edge,body,'plinth')
  }

  function interior(x:number,width:number,depth:number,items:Interior[]) {
    if(!items.length) return
    const a=x+edge, inner=width-2*edge, floor=bottom-edge
    let low=floor
    const upper:Interior[]=[]
    for(let i=items.length-1;i>=0;i--){
      const {description,colorName,w,d}=items[i]
      const color=colorName?finish(colorName):frame
      if(/lyuktakaró|ajtónyitó|fiókvédő|sín kosárhoz/i.test(description)) continue
      if(/^doboz/i.test(description)) {
        low-=95
        const span=Math.min(w||inner/2,inner-12), reach=Math.min(d||depth-30,depth-30)
        box(a+6,low+4,depth-reach-16,span,87,reach,color,'front')
      } else if(/^(fiók|hálós kosár|kosár)/i.test(description)) {
        low-=180
        const basket=/kosár/i.test(description)
        const drawer:Finish=/üveg/i.test(description)?{color:'#acbabe',surface:'glass'}:color
        box(a+5,low+12,14,inner-10,155,depth-32,drawer,basket?'basket':'front')
      } else if(/tálca|betét|cipőspolc|nadrágtartó/i.test(description)) {
        low-=90
        box(a,low+24,14,inner,42,depth-32,color,'front')
      } else if(/elosztó kerethez/i.test(description)) {
        const height=Math.min(810,low-2*edge)
        box(a+inner/2-9,low-height,10,18,height,depth-27,color)
        box(a,low-height-18,10,inner,18,depth-27,color)
      } else upper.unshift(items[i])
    }
    const gap=(low-edge)/(upper.length+1)
    for(const [i,{description,colorName}] of upper.entries()){
      const color=colorName?finish(colorName):frame
      const y=edge+(i+1)*gap
      if(/ruhatartó|akasztó/i.test(description)) {
        const at=i===0||/polc/i.test(upper[i-1].description)?edge+i*gap+Math.min(96,gap):y
        box(a,at,depth/2-12,inner,24,24,metal,'rod')
      } else {
        const glass=/üveg/i.test(description)
        box(a,y,10,inner,glass?6:18,depth-22,glass?{color:'#b8ced7',surface:'shelf'}:color)
      }
    }
  }

  function door(x:number,width:number,row:Front,type:WardrobeBay['type'],paint:Finish,sliding:boolean,second:boolean,handle?:Front) {
    const name=row.nameHu==='PAX'?row.colorName.toUpperCase():row.nameHu
    const face=sliding?d-(second?32:0):depth+20
    const mirror=type==='mirror'
    const glass=type==='glass'||(/TYSSEDAL|TONSTAD/.test(name)&&row.colorName.includes('üveg'))
    const panel:Finish=mirror?{surface:'mirror',color:'#c9d8de'}:glass?
      {surface:'glass',color:name.includes('LUNDBRÄSMA')?'#494949':'#d2d7d4'}:paint
    const l=x+2,span=width-4
    if(sliding&&!/HASVIK|GRIMO/.test(name)) {
      const trim:Finish={surface:'metal',color:row.colorName.includes('fekete')?'#252529':row.colorName.includes('fehér fehér')?'#edece8':'#b0b3b4'}
      const height=(bottom-24-3*12)/4
      box(x,0,face-26,width,bottom,10,trim)
      for(const side of [x,x+width-17]) box(side,0,face-16,17,bottom,16,trim)
      for(let i=0;i<4;i++) box(x+17,12+i*(height+12),face-16,width-34,height,15,panel,'front')
      return
    }
    const panels=/BERGSBO/.test(name)?5:/GRIMO/.test(name)?2:/GULLABERG/.test(name)?1:
      /FLISBERGET|TYSSEDAL/.test(name)||(/TONSTAD/.test(name)&&glass)?3:0
    if(!panels) {
      box(l,2,face-18,span,bottom-4,18,panel,'front')
    } else {
      const stile=panels===2?78:60
      const inner=span-2*stile, opening=(bottom-4-(panels+1)*stile)/panels
      for(const side of [l,l+span-stile]) box(side,2,face-18,stile,bottom-4,18,paint)
      for(let i=0;i<=panels;i++){
        const y=2+i*(opening+stile)
        box(l+stile,y,face-18,inner,stile,18,paint)
        if(i<panels) box(l+stile,y+stile,face-18,inner,opening,11,panels===1?{...panel,surface:'ribbed'}:panel,'front')
      }
    }
    if(handle) {
      const trim:Finish={...finish(handle.colorName),surface:'metal'}
      const length=Math.min(Math.max(16,handle.w||160),bottom-40)
      const width=length<60?Math.min(length,42):18
      box((second?l+35:l+span-35)-width/2,(h-length)/2,face,width,length,d-face,trim,'pull')
    }
  }

  const total=bays.reduce((sum,b)=>sum+b.width,0)
  const towers=model.sliding&&pax.kind==='sliding'&&total===2500
  const fullSlider=fittings.some(f=>f.part.kind==='slidingDoor')||
    fittings.reduce((n,f)=>n+(f.part.kind==='panel'?f.count:0),0)===2
  let x=0
  for(const [index,bay] of bays.entries()){
    const width=w*bay.width/total
    if(bay.type==='open'&&bay.width===200) {
      endShelves(x,width,model.colorName.includes('tölgyfa')?finish('tölgy'):frame)
    } else if(bay.type==='open') {
      const insert=bay.width===350
      const oak=insert&&model.colorName.includes('tölgyfa')
      const reach=towers?350:depth
      carcass(x,width,reach,oak?finish('tölgy'):frame,insert)
      const all=fittings.filter(f=>f.bay===index)
      const doors=all.filter(f=>hinged(f.part))
      const covered=fullSlider||doors.reduce((mm,f)=>mm+f.count*f.part.w,0)>=bay.width
      if(inside||!covered){
        const content=all.filter(f=>f.part.kind==='interior').flatMap(f=>Array<Interior>(f.count).fill(f.part))
        if(pax.kind==='open'||towers){
          const layout=towers?(h>2200?'ppppddddd':'pppddddd'):equipped(model,index)
          if(layout) for(const key of layout) content.push({description:contents[key],colorName:model.colorName})
        }
        if(pax.description.includes('sarokelem')) for(let i=0;i<4;i++) content.push({description:'Polc',colorName:model.colorName})
        interior(x,width,reach,content)
        if(all.some(f=>f.part.kind==='lighting'&&/LED|világítás/i.test(f.part.description))) {
          box(x+edge,edge,depth-52,width-2*edge,14,32,{surface:'gloss',color:'#fff4cf'})
        }
      }
      if(!inside) {
        const handle=all.find(f=>f.part.kind==='handle')?.part
        let edge=x
        for(const {part,count} of doors) for(let j=0;j<count;j++){
          const span=part.w*width/bay.width
          door(edge,span,part,leafType(part.nameHu),finish(part.colorName),false,edge!==x,handle)
          edge+=span
        }
      }
    } else {
      box(x,0,0,width,bottom,depth,frame)
      box(x,bottom,0,width,h-bottom,depth-22,frame,'plinth')
      door(x,width,model,bay.type,front,!!model.sliding,index%2===1)
    }
    x+=width
  }
  if(model.sliding) {
    const header=fittings.find(f=>f.part.kind==='rail'||f.part.kind==='slidingDoor')?.part
    if(!header) {
      const from=towers?500:0
      for(const y of [0,bottom-12]) box(from,y,depth,w-2*from-(bays.at(-1)?.width===200?200:0),12,d-depth-32,metal)
      return parts
    }
    const trim:Finish={...finish(header.colorName),surface:'metal'}
    for(const y of [0,bottom-12]) box(0,y,depth,w,12,d-depth,trim)
    const panels=fittings.filter(f=>f.part.kind==='panel').flatMap(f=>Array<Front>(f.count).fill(f.part))
    for(let i=0;i<2&&!inside;i++){
      const panel=header.kind==='rail'?panels[i]:header
      if(panel) {
        const name=panel.nameHu.split('/')[i]?.trim()??panel.nameHu
        door(i*w/2,w/2,panel,leafType(name),finish(panel.colorName),true,i===1)
      } else {
        for(const x of [i*w/2,(i+1)*w/2-18]) box(x,12,d-28,18,bottom-24,28,trim)
      }
    }
  }
  return parts
}
