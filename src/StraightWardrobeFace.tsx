import { memo, useId } from 'react'
import { straightWardrobeParts, type StraightWardrobeModel, type WardrobePart } from './straightWardrobes'

function Part({part,id}:{part:WardrobePart;id:string}) {
  const {x,y,w,h,color,surface,detail}=part
  const wood=surface==='wood'||surface==='walnut'
  const shine=surface==='glass'||surface==='mirror'||surface==='gloss'
  const bounds={x,y,width:w,height:h}
  const slab=<rect {...bounds} fill={color} rx={detail==='pull'?(w===h?w/2:4):0}
    stroke={detail==='front'?'#27241f99':'#27241f55'} strokeWidth={detail==='front'?6:3}/>
  if(surface!=='shelf'&&surface!=='ribbed'&&!wood&&!shine&&detail!=='back'&&detail!=='plinth'&&detail!=='basket') return slab
  return <g>
    {slab}
    {wood&&<rect {...bounds} fill={`url(#${id}-${surface})`}/>}
    {shine&&<rect {...bounds} fill={`url(#${id}-shine)`} opacity={surface==='mirror'?1:.24}/>}
    {detail==='back'&&<rect {...bounds} fill={`url(#${id}-shade)`}/>}
    {detail==='plinth'&&<rect {...bounds} fill="#20180e2b"/>}
    {detail==='basket'&&<path d={Array.from({length:6},(_,i)=>`M${x} ${y+i*h/6}h${w}`).join('')} stroke="#34333077" strokeWidth="5"/>}
    {surface==='ribbed'&&<path d={Array.from({length:5},(_,i)=>`M${x+(i+1)*w/6} ${y}v${h}`).join('')} stroke="#39383944" strokeWidth="6"/>}
    {surface==='shelf'&&<path d={`M${x} ${y}h${w}`} stroke="#eafff8" strokeWidth="4"/>}
  </g>
}

export const StraightWardrobeFace=memo(function StraightWardrobeFace({model}:{model:StraightWardrobeModel}) {
  const id=useId()
  const parts=straightWardrobeParts(model)
  const surfaces=new Set(parts.map(p=>p.surface))
  return <g>
    <defs>
      {(surfaces.has('glass')||surfaces.has('mirror')||surfaces.has('gloss'))&&
      <linearGradient id={id+'-shine'} gradientUnits="userSpaceOnUse" x2={model.w*.9} y2={model.h*.58}>
        <stop stopColor="#92abb7"/><stop offset=".38" stopColor="#ebf6f7"/>
        <stop offset=".4" stopColor="#fff"/><stop offset=".45" stopColor="#fff"/>
        <stop offset=".46" stopColor="#cad9de"/><stop offset=".52" stopColor="#e9f4f6"/>
        <stop offset=".54" stopColor="#cad9de"/><stop offset="1" stopColor="#a1b6c1"/>
      </linearGradient>}
      {parts.some(p=>p.detail==='back')&&<linearGradient id={id+'-shade'} x2="0" y2="100%">
        <stop stopColor="#2b1807" stopOpacity=".5"/><stop offset="1" stopColor="#51351a" stopOpacity=".28"/>
      </linearGradient>}
      {surfaces.has('wood')&&<pattern id={id+'-wood'} width="120" height="700" patternUnits="userSpaceOnUse" fill="none">
        <path d="M12 0Q41 440 12 700 M59 0Q40 330 59 700 M98 0V700" stroke="#351c0a2b" strokeWidth="5"/>
        <path d="M30 0V700 M83 0Q62 200 83 700" stroke="#fff4d51f" strokeWidth="9"/>
      </pattern>}
      {surfaces.has('walnut')&&<pattern id={id+'-walnut'} width="830" height="198" patternUnits="userSpaceOnUse" fill="none">
        <path d="M0 35C520 74 220 0 830 35 M0 77Q190 49 550 80T830 77 M0 157H830" stroke="#31140235" strokeWidth="6"/>
        <path d="M0 54Q370 83 830 54 M0 109Q620 134 830 109 M0 168H830" stroke="#ffd28b2b" strokeWidth="8"/>
      </pattern>}
    </defs>
    {parts.map((part,i)=><Part key={i} part={part} id={id}/>)}
  </g>
})
