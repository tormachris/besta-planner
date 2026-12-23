import { memo, useId, type PointerEvent } from 'react'
import { decorName, tvSize, type PlacedDecor } from './decor'
import { speakerStand } from './speakerStands'
import { centrisSpots, lampFor, type Lamp } from './lamps'
import { PlantFace, PlantTop } from './PlantDrawing'
import { lightHeight, spotReach } from './lighting'
import { RADIATOR_DEPTH, RADIATOR_GAP } from './radiators'
import type { Product } from './types'

export function Textile({ product:p,w,d }: {product:Product;w:number;d:number}) {
  const id=useId(), unit=p.pattern==='geometric'?w/3:w/6, a=p.accent
  return <>
    <defs>
      <pattern id={id} width={unit} height={unit} patternUnits="userSpaceOnUse" viewBox="0 0 100 100">
        <rect width="100" height="100" fill={p.rgb}/>
        {p.pattern==='geometric'?<path d="M0 50L50 0l50 50-50 50Z M9 50l41-41 41 41-41 41Z" fillRule="evenodd" fill={a}/>:
        p.pattern==='striped'?<path d="M0 0H100V24H0ZM0 36H100V43H0Z" fill={a}/>:
        p.pattern==='traditional'?<path d="M10 50L37 36 50 10 63 36 90 50 63 64 50 90 37 64Z" fill={a}/>:
        p.pattern==='abstract'?<path d="M0 0Q35 90 100 100H0Z" fill={a} opacity=".53"/>:
        <path d="M0 15H100M0 45H100M0 75H100" stroke={a} strokeWidth="8" opacity={p.pattern==='plain'?.08:.25}/>}
      </pattern>
    </defs>
    <rect width={w} height={d} rx={p.shape==='rect'?w*.012:w/2} ry={p.shape==='rect'?w*.012:d/2} fill={'url(#'+id+')'}/>
    {p.pattern==='traditional'&&<rect x={w*.04} y={w*.04} width={w*.92} height={d-w*.08} rx={p.shape==='rect'?0:w/2}
      ry={p.shape==='rect'?0:d/2} fill="none" stroke={a} strokeWidth={w*.045}/>}
  </>
}

export function LampBeams({p,px}:{p:PlacedDecor;px:number}) {
  const height = lightHeight(p.item, p.bottom)
  const radius = spotReach(height)
  return <g data-beams={p.item.id} pointerEvents="none" transform={`translate(${p.x} ${p.y}) rotate(${p.rotationDeg})`}
    fill="#fcb93b" fillOpacity=".18" stroke="#dc900c" strokeOpacity=".8" strokeWidth={px} strokeDasharray={px*4}>
    {p.item.lampId === 'centris' ? centrisSpots.map(({x,dx,dz}) => {
      const cx=x+dx*height, cy=dz*height
      return <g key={x}>
        <line x1={x} x2={cx} y2={cy}/>
        <circle cx={cx} cy={cy} r={radius}/>
      </g>
    }) : <circle r={Math.max(p.w/2, radius)}/>}
  </g>
}

function LampSymbol({lamp,px,ink,on,red,selected}:{
  lamp:Lamp; px:number; ink:string; on:boolean; red:boolean; selected:boolean
}) {
  const {w,d,model,baseZ,baseMm,rgb}=lamp
  const glow = on ? '#ffc03b' : '#f1f0eb'
  const hitW = Math.max(w,32*px), hitD = Math.max(d,32*px)
  return <g stroke={ink} strokeWidth={px} fill={glow}>
    <rect x={-hitW/2} y={-hitD/2} width={hitW} height={hitD} fill="transparent" stroke="none"/>
    {model==='centris' ? <>
      <rect x={-w/2} y={-d/2} width={w} height={d} rx="10" fill={rgb}/>
      <rect x="-386" y="-38" width="516" height="76" rx="8"/>
      {centrisSpots.map(({x})=><circle key={x} cx={x} r="30" strokeWidth={px*.6}/>)}
    </> : model==='paranday' ? <>
      <rect x="-97" y="-56" width="194" height="112" fill={rgb}/>
      {[-1,1].map(side=><g key={side} fill="none" transform={`translate(${side*107.5} 0)`}>
        <rect x="-146" y="-146" width="292" height="292" strokeWidth={18+px*1.6}/>
        <rect x="-146" y="-146" width="292" height="292" stroke={glow} strokeWidth={Math.max(14,px)}/>
      </g>)}
    </> : baseZ ? <>
      <circle cy={baseZ} r={baseMm/2} fill={rgb}/>
      <line y1={baseZ} y2={d/2-36} strokeWidth={px*2}/>
      <circle cy={model==='tagarp' ? baseZ : d/2-w/2} r={w/2}/>
      {model==='tagarp' && <circle cy="146" r="44"/>}
    </> : <>
      <circle r={w/2} fill={on ? glow : rgb}/>
      <circle r={w*.18} fill={model==='varmblixt' ? '#fff' : on ? '#fff5cd' : '#bec3c9'}/>
    </>}
    {(red || selected) && <rect x={-w/2} y={-d/2} width={w} height={d} rx={lamp.shape==='round' ? w/2 : 8}
      fill={red?'#fb485388':'none'} strokeWidth={px*(selected?3:1)}/>}
  </g>
}

const AirConditionerTop=memo(function AirConditionerTop() {
  return <>
    <rect width="798" height="245" fill="#fafafa" rx="14"/>
    <g strokeWidth="5" stroke="#a2abb2">
      <rect x="44" y="20" width="710" height="158" rx="8" fill="#d2d7da"/>
      <path d="M56 99H745" strokeWidth="146" stroke="#737e87" strokeDasharray="9 13"/>
      <path d="M46 72H751M46 125H751M4 203H794" stroke="#f8fafa" strokeWidth="9"/>
      <path d="M4 203H794"/>
    </g>
  </>
})

const AirConditionerFace=memo(function AirConditionerFace() {
  return <g strokeLinejoin="round">
    <rect width="798" height="299" fill="#e1e4e6" stroke="#89949e" strokeWidth="5" rx="10"/>
    <rect x="3" y="6" width="792" height="230" rx="6" fill="#fafafa"/>
    <path d="M50 237H677L675 295H52Z" fill="#f3f4f4" stroke="#8e999f" strokeWidth="4"/>
    <path d="M4 237H794" stroke="#818990" strokeWidth="5"/>
    <rect x="711" y="279" width="38" height="18" rx="2" fill="#c6cbce"/>
    <g fill="#747e85">
      <path d="M721 250l5 8-5 8-5-8zM716 258l5 8h-10zM726 258l-5 8h10z"/>
      <path d="M734 255h33m-33 7h22" stroke="#92999c" strokeWidth="4"/>
      <circle cx="762" cy="279" r="3"/><circle cx="762" cy="289" r="3"/>
    </g>
  </g>
})

const RadiatorTop=memo(function RadiatorTop({w}:{w:number}) {
  const brackets=w>=1800?[133,w/2,w-133]:[133,w-133]
  return <>
    <path d={brackets.map(x=>`M${x} 0v${RADIATOR_GAP}`).join('')} stroke="#747e87" strokeWidth="30"/>
    <g transform={`translate(0 ${RADIATOR_GAP})`}>
      <rect width={w} height={RADIATOR_DEPTH} rx="8" fill="#f8f8f6"/>
      <path d={`M20 ${RADIATOR_DEPTH/2}H${w-20}`} stroke="#64707b" strokeWidth="57" strokeDasharray="9 8"/>
    </g>
  </>
})

const RadiatorFace=memo(function RadiatorFace({w,h}:{w:number;h:number}) {
  const count=Math.round(w*30/1000)
  const channels=Array.from({length:count},(_,i)=>`M${(i+.5)*w/count} 40V${h-40}`).join('')
  return <g strokeLinecap="round">
    <path d={`M7 25H${w-7}M7 ${h-25}H${w-7}`} stroke="#848e95" strokeWidth="14"/>
    <rect x="8" width={w-16} height={h} rx="9" stroke="#828c95" strokeWidth="5" fill="#f6f7f5"/>
    <path d={`M15 10H${w-15}M15 ${h-11}H${w-15}`} stroke="#c1c8cc" strokeWidth="5"/>
    <path d={channels} stroke="#fff" strokeWidth="17"/>
    <path d={channels} transform="translate(-2 -2)" stroke="#b3bcc2" strokeWidth="13"/>
    <path d={channels} stroke="#dce0e1" strokeWidth="10"/>
  </g>
})

const Footprint=memo(function Footprint(p:Pick<PlacedDecor,'item'|'w'|'d'|'product'>&{
  px:number;red:boolean;selected:boolean
}) {
  const {px,red,selected}=p
  const {item,w,d,product}=p
  const ink=red?'#bf172d':selected?'#315ce8':'#354357'
  if(item.kind==='lamp') return <LampSymbol lamp={lampFor(item.lampId)!} px={px} ink={ink}
    on={item.on!==false} red={red} selected={selected}/>
  if(product?.plant) return <>
    <PlantTop plant={product}/>
    <ellipse rx={Math.max(w/2,px*16)} ry={Math.max(d/2,px*16)} fill="transparent"/>
    {(red||selected)&&<ellipse rx={w/2} ry={d/2} fill={red?'#fb485388':'none'} stroke={ink} strokeWidth={px*2}/>}
  </>
  const tv=item.kind==='tv'&&tvSize(item.inches!,!!item.wallId)
  const speaker=speakerStand(item)?.body
  const round=product&&product.shape!=='rect'
  return <g transform={`translate(${-w/2} ${-d/2})`} stroke={ink} strokeWidth={px}>
      {item.kind==='ac'?<AirConditionerTop/>:item.kind==='radiator'?<RadiatorTop w={w}/>:tv?<g>
        {!item.wallId&&<rect x={(w-tv.standW)/2} width={tv.standW} height={d} rx="10" fill="#75808a"/>}
        <rect width={w} y={(d-tv.panelD)/2} height={tv.panelD} fill="#152233" rx="8"/>
        <path d={`M${w/2-55} ${d/2}h110l-55 38Z`} fill="#70c8d1"/>
      </g>:item.kind==='chair'?<>
        <rect width={w} height={d} rx="165" fill="#636669"/>
        <rect x="95" y="126" width={w-190} height={d-126} rx="100" fill="#858681"/>
      </>:item.kind==='table'?<>
        <rect width={w} height={d} rx="18" fill="#9a9796"/>
        {item.extended&&<path d={`M450 0V900M850 0V900`} stroke="#615d60"/>}
      </>:product?<g stroke="none">
        {product.model?<g>
          <rect width={w} height={d} rx={w*.45} ry={d*.45} fill={product.rgb}/>
          {product.model==='neo'&&product.color.includes(' / ')&&<path
            d={`M${w*.06} ${d*.72}Q${w*.5} ${-d*.14} ${w*.94} ${d*.72}A${w*.48} ${d*.5} 0 1 0 ${w*.06} ${d*.72}`} fill={product.accent}/>}
          <ellipse cx={w/2} cy={d*.55} rx={w*.34} ry={d*.29} fill="#171927" opacity=".17"/>
          <path d={`M${w*.15} ${d*.6}Q${w*.5} ${-d*.08} ${w*.85} ${d*.6}`} stroke="#fff7" strokeWidth={px*2} fill="none"/>
        </g>:<Textile product={product} w={w} d={d}/>}
      </g>:<>
        {speaker&&<rect width={w} height={d} rx="12" fill="#23242a"/>}
        <g transform={speaker?`translate(${(w-speaker.w)/2} ${(d-speaker.d)/2})`:undefined}>
          <rect width={speaker?.w??w} height={speaker?.d??d} fill="#98623f"/>
          <rect y={(speaker?.d??d)*.74} width={speaker?.w??w} height={(speaker?.d??d)*.26} fill="#545459"/>
        </g>
      </>}
      <rect rx={round?w/2:0} ry={round?d/2:0} width={w} height={d}
        fill={red?'#fb485388':'transparent'} strokeWidth={px*(selected?3:1)} stroke={red||selected||product?ink:'transparent'}/>
      {d<px*18&&<rect y={d/2-px*9} width={w} height={px*18} fill="transparent" stroke="none"/>}
    </g>
})

export function DecorPlan({p,px,red,selected,preview,start,select}:{
  p:PlacedDecor;px:number;red:boolean;selected:boolean;preview:boolean
  start:(e:PointerEvent,turn:boolean)=>void;select:()=>void
}) {
  const {item,rotationDeg,d}=p
  return <g transform={`translate(${p.x} ${p.y}) rotate(${rotationDeg})`} data-decor={item.id} data-kind={item.kind}
    role="button" aria-label={decorName(item)} tabIndex={0} cursor={preview?'pointer':'grab'}
    onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();select()} }} onPointerDown={e=>start(e,false)}>
    <Footprint item={item} w={p.w} d={d} product={p.product} px={px} red={red} selected={selected}/>
    {selected&&!preview&&!item.wallId&&<g onPointerDown={e=>start(e,true)} role="button" aria-label="Szabad forgatás"
      transform={`translate(0 ${-d/2}) scale(${px})`}>
      <path d="M0 0V-30" stroke="#315ce8" strokeWidth="2"/>
      <circle cy="-33" r="15" fill="white" stroke="#315ce8" strokeWidth="2"/>
      <path d="M5 -31a6 6 0 1 1-3-7l3 2M0-36h6v-6" fill="none" stroke="#315ce8" strokeWidth="2"/>
    </g>}
  </g>
}

export function DecorFace({p}:{p:PlacedDecor}) {
  const {item,w,h}=p
  if(item.kind==='ac') return <AirConditionerFace/>
  if(item.kind==='radiator') return <RadiatorFace w={w} h={h}/>
  if(p.product?.plant) return <PlantFace plant={p.product}/>
  if (item.kind==='lamp') {
    const {model,baseMm,rgb,emitterY}=lampFor(item.lampId)!
    const glow=item.on!==false?'#ffd478':'#f3f0e9'
    const shade=(h-emitterY)*2
    return <g stroke="#3d434a" strokeWidth="5" strokeLinejoin="round" fill={glow}>
      {model==='fado' ? <ellipse cx={w/2} cy={h/2} rx={w/2} ry={h/2}/> :
        model==='varmblixt' ? <rect width={w} height={h} rx={h/2} fill={item.on!==false ? '#ff9f3c' : rgb}/> :
        model==='taernaby' ? <>
          <rect x="28" width={w-56} height={h-62} rx="34"/>
          <rect width={w} y={h-90} height="90" rx="20" fill={rgb}/>
        </> : <>
          <rect x={(w-baseMm)/2} y={h-15} width={baseMm} height="15" rx="6" fill={rgb}/>
          <rect x={w/2-8} y={shade*.6} width="16" height={h-shade*.6-15} fill={rgb}/>
          {model==='dejsa'||model==='blasverk' ? <>
            <rect x={w/2-baseMm/4} y={shade*.6} width={baseMm/2} height={h-shade*.6-15} fill={rgb}/>
            <rect width={w} height={shade} rx={shade*.45}/>
          </> : <path d={`M${w*.18} 0H${w*.82}L${w} ${shade}H0Z`}/>}
        </>}
    </g>
  }
  if(item.kind==='tv'){
    const {panelH,standH,standW}=tvSize(item.inches!,!!item.wallId)
    return <>
      <rect width={w} height={panelH} fill="#101623" stroke="#32363e" strokeWidth="9" rx="8"/>
      <path d={`M10 10H${w*.67}L10 ${panelH*.9}Z`} fill="#ffffff0a"/>
      {standH>0&&<rect x={(w-standW)/2} width={standW} height={standH} y={panelH} fill="#555e67"/>}
    </>
  }
  return <rect width={w} height={h} fill="#545459" stroke="#955e39" strokeWidth="12" rx="8"/>
}
