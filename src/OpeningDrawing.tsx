import { openingFinishes, openingLayout } from './openings'
import type { Opening } from './types'

export function OpeningMaterials() {
  return <>
    <linearGradient id="daylight" x2="0" y2="100%">
      <stop stopColor="#b5d5e8"/><stop offset=".68" stopColor="#e9f4f9"/><stop offset="1" stopColor="#d7e3df"/>
    </linearGradient>
    <linearGradient id="steel" x2="100%" y2="100%">
      <stop stopColor="#f4f6fa"/><stop offset=".6" stopColor="#8e98a3"/><stop offset="1" stopColor="#606b76"/>
    </linearGradient>
    <pattern id="door-grain" width="130" height="1350" patternUnits="userSpaceOnUse">
      <path d="M5 0Q35 600 5 1350 M79 0Q64 500 79 1350 M104 0V1350" stroke="#4830191b" strokeWidth="5" fill="none"/>
      <path d="M30 0V1350 M107 0Q136 500 107 1350" stroke="#fff2" strokeWidth="6" fill="none"/>
    </pattern>
  </>
}

function Glazing({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <rect width={w} height={h} fill="url(#daylight)" stroke="#354d5e" strokeWidth="9"/>
    <path d={`M0 0 H${w} v19 H18 V${h} H0Z`} fill="#37506422" stroke="none"/>
    <path transform={`scale(${w} ${h})`} d="M.6 0H.8L0 .72V.54Z M.87 0H.94L0 .846V.783Z" fill="#ffffff69" stroke="none"/>
  </g>
}

function Hardware({ w, h, door, hinge }: { w: number; h: number; door: boolean; hinge: 'left' | 'right' }) {
  const lever = door ? Math.max(h * .42, h - 1020) : h/2
  return <g transform={hinge === 'right' ? `translate(${w} 0) scale(-1 1)` : undefined}
    fill="url(#steel)" stroke="#3b4855" strokeWidth="4">
    {[.14,.86].map(y => <rect key={y} x="-9" y={y*h-33} width="18" height="66" rx="6"/>)}
    <g transform={`translate(${w-(door ? 55 : 30)} ${lever})`}>
      {door ? <>
        <circle r="26"/>
        <circle r="21" cy="79"/>
        <path d="M0 71v15" strokeWidth="7" strokeLinecap="round"/>
        <rect x="-116" y="-11" width="129" height="22" rx="9"/>
      </> : <>
        <rect x="-15" y="-28" width="30" height="56" rx="8"/>
        <rect x="-9" y="-8" width="18" height="106" rx="8"/>
      </>}
    </g>
  </g>
}

export function OpeningFace({ opening }: { opening: Opening }) {
  const { door, panes, scale, w, h, frame, pw, ph, wood } = openingLayout(opening)
  return <g transform={`scale(${scale})`} fill={openingFinishes[opening.finish].rgb} stroke="#2b364789" strokeWidth="6">
    <rect width={w} height={h}/>
    {wood && <rect width={w} height={h} fill="url(#door-grain)"/>}
    <path d={`M0 0 L${frame} ${frame} M${w} 0 l${-frame} ${frame}`} strokeWidth="3"/>
    {panes.map((hinge, i) => {
      const rail = door ? 100 : hinge === 'fixed' ? 18 : 58
      return <g key={i} transform={`translate(${frame+i*pw} ${frame})`}>
        <rect width={pw} height={ph} fill="#00000008"/>
        <path d={`M7 ${ph-6}V7H${pw-6}`} fill="none" stroke="#fff6" strokeWidth="7"/>
        {(opening.kind === 'window' || opening.glass) && <Glazing x={rail} y={rail} w={pw-rail*2} h={ph-rail*2-(door ? 62 : 0)}/>}
        {hinge !== 'fixed' && <Hardware w={pw} h={ph} door={door} hinge={hinge}/>}
      </g>
    })}
    {!door && opening.bottomMm > 0 && <rect y={h-24} width={w} height="24"/>}
  </g>
}
