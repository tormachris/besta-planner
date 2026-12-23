import { memo, useId } from 'react'
import { tvStandLayout, zigzag, type StandPart } from './tvStandLayout'
import type { CabinetModel } from './tvStands'

function stripes(length:number, span:number, horizontal = false, pitch = 18) {
  const count = Math.round(length / pitch)
  return Array.from({length: count - 1}, (_, i) => {
    const at = (i + 1) * length / count
    return horizontal ? `M0 ${at}h${span}` : `M${at} 0v${span}`
  }).join('')
}

function Part({ part, id, model }: {part:StandPart; id:string; model:CabinetModel}) {
  const { x, y, w, h, color, detail, finish } = part
  if (y >= model.h - model.legsMm && part.z + part.d < model.d / 2) return null
  const transform = `translate(${x} ${y})`
  if (detail === 'marble') return <g transform={transform}>
    <rect width={w} height={h} fill={color}/>
    <path d={`M160 0l38 ${h}m428 0l32 -${h}m340 0l27 ${h}m455 0l29 -${h}`} stroke="#bcae9988"/>
  </g>
  if (detail === 'zigzagUp' || detail === 'zigzagDown') {
    const {y, divisions} = zigzag(part)
    const ribs = Array.from({length:divisions-1}, (_,i) => {
      const t = (i+1)/divisions
      return `M${w*t} ${y(t)}V${h}`
    }).join('')
    return <g transform={transform}>
      <rect width={w} height={h} fill={color}/>
      <rect width={w} height={h} fill={`url(#${id}-grain)`} stroke="none"/>
      <path d={`M0 ${y(0)}L${w} ${y(1)}${ribs}`} stroke="#34261f" strokeWidth="5" fill="none"/>
    </g>
  }
  if (detail === 'knob') return <circle cx={x + w/2} cy={y + h/2} r={w/2} fill={color}/>
  if (detail === 'splayed') {
    const dx = x < model.w / 2 ? 13 : -13
    return <path transform={transform} d={`M${dx} 0h${w}L${w*.84 - dx} ${h}H${w*.16 - dx}Z`} fill={color}/>
  }
  if (detail === 'caster') return <g transform={transform} fill={color}>
    <circle cx={w/2} cy={h*.62} r={h*.38}/>
    <rect x={w/2 - 9} width="18" height={h*.68} rx="4"/>
    <circle cx={w/2} cy={h*.62} r="5" fill="#969697"/>
  </g>
  if (detail === 'mesh' || detail === 'grille') return <g transform={transform}>
    <rect width={w} height={h} fill="#120f0c55"/>
    <path d={stripes(w, h, false, detail === 'mesh' ? 17 : 22)} stroke={color} strokeWidth={detail === 'mesh' ? 4 : 11}/>
    {detail === 'mesh' && <path d={stripes(h, w, true, 17)} stroke={color}/>}
  </g>
  const overlay = detail === 'back' ? 'shade' : detail === 'glass' || finish === 'gloss' ? 'shine'
    : finish === 'wood' ? 'grain' : null
  const ribs = detail === 'vertical' || detail === 'horizontal' || detail === 'band'
  const radius = detail === 'round' ? 6 : model.base === 'casters' ? 8 : 2
  return <g transform={transform}>
    <rect width={w} height={h} rx={radius} fill={detail === 'glass' ? '#bbd7e678' : color}/>
    {overlay && (detail === 'drawer' ? <rect width={h} height={w} transform={`translate(${w} 0) rotate(90)`}
      stroke="none" fill={`url(#${id}-grain)`}/> :
      <rect width={w} height={h} rx={radius} stroke="none" fill={`url(#${id}-${overlay})`}/>)}
    {ribs && <path d={detail === 'horizontal' ? stripes(h, w, true) : stripes(w, h, false, detail === 'band' ? 28 : 18)}
      stroke="#3b24176b" strokeWidth="5"/>}
    {detail === 'band' && <rect width={w} height="9" stroke="none" fill="#ffe4ad"/>}
  </g>
}

// These definitions also travel with standalone product thumbnails.
export const TvStandFace = memo(function TvStandFace({model}: {model:CabinetModel}) {
  const id = useId()
  return <g stroke="#29271f66" strokeWidth="4">
    <defs>
      <linearGradient id={id + '-shade'} x2="0" y2="100%">
        <stop stopOpacity=".54"/><stop offset="1" stopOpacity=".18"/>
      </linearGradient>
      <linearGradient id={id + '-shine'} x2="100%" y2="40%">
        <stop stopColor="white" stopOpacity=".64"/><stop offset=".48" stopColor="white" stopOpacity=".08"/>
        <stop offset=".5" stopColor="white" stopOpacity=".6"/><stop offset="1" stopColor="#989897" stopOpacity=".08"/>
      </linearGradient>
      <pattern id={id + '-grain'} width="94" height="620" patternUnits="userSpaceOnUse" fill="none">
        <path d="M5 0Q15 200 5 620 M53 0Q34 380 53 620 M82 0V620" stroke="#6939171a" strokeWidth="4"/>
        <path d="M26 0V620 M66 0Q54 330 66 620" stroke="#ffffff22" strokeWidth="7"/>
      </pattern>
    </defs>
    {tvStandLayout(model).map((part,i) => <Part key={i} part={part} model={model} id={id}/>)}
  </g>
})
