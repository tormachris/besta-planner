import { memo } from 'react'
import { openCorner } from './openCorner'
import { wardrobeDoors, type Wardrobe, type WardrobeDoor } from './wardrobes'

const drawerHeight = 188
const plinth = 64

function Panels({ w, h, oak }: { w:number; h:number; oak:boolean }) {
  const count = oak ? 5 : 2
  const stile = oak ? 64 : 80
  const rail = oak ? 64 : 190
  const edge = oak ? 64 : 92
  const width = w - 2*stile
  const height = (h - 2*edge - (count-1)*rail)/count
  return Array.from({length:count},(_,i) =>
    <g key={i} transform={`translate(${stile} ${edge+i*(height+rail)})`}>
      <rect width={width} height={height} fill="#402c1510" stroke="#48372155"/>
      <path d={`M5 ${height-5}H${width-5}V5`} fill="none" stroke="#fff8" strokeWidth="8"/>
    </g>)
}

function Pull({ door, middle, height }: { door:WardrobeDoor; middle:number; height:number }) {
  const { style, pull, w } = door
  if (pull === 'none') return null
  const at = (offset:number) => pull === 'start' ? offset : w-offset
  if (style === 'panel' || style === 'oakPanel')
    return <circle cx={at(40)} cy={middle} r="15" fill={style==='panel' ? '#353431' : '#817565'}/>
  if (style === 'plain')
    return <rect x={at(46)-7} y={middle-27} width="14" height="54" rx="4" fill="#78472c"/>
  return <rect x={at(26)-8} y={middle} width="16" height={height-middle} fill="#b9bbbc" stroke="#686661"/>
}

// Each run uses the same outward door coordinates in the two projections.
const Fronts = memo(function Fronts({ model, left, preview }: { model:Wardrobe; left:boolean; preview:boolean }) {
  const { h, frontColor, rgb } = model
  const start = left ? model.rightDepth : model.leftDepth
  const width = (left ? model.leftMm : model.rightMm) - start
  const full = h - plinth - 2
  if(model.style==='open') return <>
    <rect x={start} width={width} height={h} fill={rgb}/>
    {openCorner(model,left).map((part,i)=>{
      // The parent frame extends behind the perpendicular shelf unit.
      const {y,finish}=part
      const x=Math.max(start,part.x), w=part.x+part.w-x
      if (w<=0) return null
      const color=finish==='rod'?'#bcc0be':finish==='oak'?'#c69b66':finish==='back'?'#30201355':rgb
      return <rect key={i} x={x} y={h-y-part.h} width={w} height={part.h} fill={color}
        strokeWidth={finish==='drawer'?7:3} rx={finish==='rod'?8:0}/>
    })}
  </>
  const doors = wardrobeDoors(model,left)
  return <>
    <rect x={start} width={width} height={h} fill={rgb}/>
    <rect x={start} y={h-plinth} width={width} height={plinth} fill="#362d2233"/>
    {doors.map((door,i) => {
      const { x, w, style, drawers=0, doubleDrawers } = door
      const height = full - drawers*drawerHeight
      const next = doors[i+1]
      const drawerSpan = doubleDrawers && next ? next.x+next.w-x : w
      const stack = drawers > 0 && !(doubleDrawers && doors[i-1]?.doubleDrawers)
      return <g key={i} transform={`translate(${x} 2)`}>
        <rect width={w} height={height} fill={style==='mirror' ? '#c9d8de' : frontColor}/>
        {style === 'mirror' ? <>
          {!preview && <rect width={w} height={height} fill="url(#shine)" stroke="none"/>}
          <path d={`M14 400L${w-14} 120v135L14 535Zm0 195L${w-14} 315v36L14 631Z`} fill="#fff7" stroke="none"/>
        </> : style !== 'panel' && !preview &&
          <rect width={w} height={height} fill="url(#wardrobe-grain)" stroke="none"/>}
        {(style === 'panel' || style === 'oakPanel') && <Panels w={w} h={height} oak={style==='oakPanel'}/>}
        <Pull door={door} middle={full/2} height={height}/>
        {stack && Array.from({length:drawers},(_,j) =>
          <g key={j} transform={`translate(0 ${height+j*drawerHeight+3})`}>
            <rect width={drawerSpan} height={drawerHeight-3} fill={frontColor}/>
            <rect x={drawerSpan/2-80} y="15" width="160" height="12" rx="3" fill="#bababa"/>
          </g>)}
      </g>
    })}
  </>
})

export function WardrobeFace({ model, left, red, selected }: {
  model:Wardrobe; left:boolean; red:boolean; selected:boolean
}) {
  const span = left ? model.leftMm : model.rightMm
  const side = left ? model.rightDepth : model.leftDepth
  return <g transform={left ? `translate(${span} 0) scale(-1 1)` : undefined} stroke="#29271f77" strokeWidth="5">
    <rect width={side} height={model.h} fill={model.rgb}/>
    {model.style !== 'panel' && <rect width={side} height={model.h} fill="url(#wardrobe-grain)" stroke="none"/>}
    <rect width={side} height={model.h} fill="#362d221c"/>
    <Fronts model={model} left={left} preview={false}/>
    <rect width={span} height={model.h} fill={red ? '#fa2032af' : 'transparent'}
      stroke={red ? '#de1721' : selected ? '#315ce8' : 'none'} strokeWidth="3" vectorEffect="non-scaling-stroke"/>
  </g>
}

// Oblique projection of the two runs and end panels, independent of WebGL.
export function WardrobePreview({ model }: { model:Wardrobe }) {
  const { leftMm:l, rightMm:r, leftDepth:d, rightDepth:t, h, rgb } = model
  const scale = .78, rise = .27, pad = 32
  const point = (x:number,z:number) => `${(x-z)*scale},${(x+z)*rise}`
  const top = [point(0,0),point(0,l),point(d,l),point(d,t),point(r,t),point(r,0)].join(' ')
  const view = [-l*scale-pad,-pad,(l+r)*scale+2*pad,h+Math.max(l+d,r+t)*rise+2*pad]
  return <svg viewBox={view.join(' ')} aria-hidden="true">
    <g stroke="#48413788" strokeWidth="12" strokeLinejoin="round">
      <polygon fill={rgb} points={top}/>
      <polygon fill="#fff4" points={top} stroke="none"/>
      {[true,false].map(left => {
        const depth = left ? d : t, length = left ? l : r
        const dx = left ? -scale : scale
        return <g key={left?'left':'right'}>
          <g transform={`matrix(${-dx} ${rise} 0 1 ${dx*length} ${rise*length})`}>
            <rect width={depth} height={h} fill={rgb}/>
            <rect width={depth} height={h} fill={left ? '#32251615' : '#32251630'} stroke="none"/>
          </g>
          <g transform={`matrix(${dx} ${rise} 0 1 ${-dx*depth} ${rise*depth})`}>
            <Fronts model={model} left={left} preview/>
            {left && <rect x={t} width={l-t} height={h} fill="#3225161c" stroke="none"/>}
          </g>
        </g>
      })}
    </g>
  </svg>
}
