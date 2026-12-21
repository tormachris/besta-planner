import { memo, useId, type PointerEvent } from 'react'
import { decorName, tvSize, type PlacedDecor } from './decor'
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

const Footprint=memo(function Footprint(p:Pick<PlacedDecor,'item'|'w'|'d'|'product'>&{
  px:number;red:boolean;selected:boolean
}) {
  const {px,red,selected}=p
  const {item,w,d,product}=p
  const ink=red?'#bf172d':selected?'#315ce8':'#354357'
  const tv=item.kind==='tv'&&tvSize(item.inches!,!!item.wallId)
  const round=product&&product.shape!=='rect'
  return <g transform={`translate(${-w/2} ${-d/2})`} stroke={ink} strokeWidth={px}>
      {tv?<g>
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
        <rect width={w} height={d} fill="#98623f"/>
        <rect y={d*.74} width={w} height={d*.26} fill="#474649"/>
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
