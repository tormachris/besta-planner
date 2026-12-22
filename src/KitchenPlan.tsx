import { memo } from 'react'
import { counterHeight, kitchenDepth, kitchenLightHeight, tall, upperDepth, type Kitchen, type KitchenModule } from './kitchen'
import type { Wall } from './types'

const oak = '#ddb78b', face = '#f9f7ef', dark = '#2c333b', steel = '#9ca7ac'

function Counter({ module: m }: { module: KitchenModule }) {
  const w = m.width
  if (tall(m)) return <>
    <rect width={w} height={kitchenDepth} fill={face}/>
    <path d={`M0 0L${w} 600M${w} 0L0 600M0 554h${w}`} opacity=".55"/>
  </>
  if (m.kind === 'sink') {
    const n = w >= 800 ? 2 : 1
    return <>
      <rect x="22" y="104" width={w-44} height="448" rx="38" fill={steel}/>
      {Array.from({ length:n },(_,i) =>
        <rect key={i} x={40+i*(w-60)/n} y="128" width={(w-60)/n-20} height="404" rx="48" fill="#e1e9ed"/>)}
      <path d={`M${w/2} 60v174`} strokeWidth="33" strokeLinecap="round"/>
    </>
  }
  if (m.kind === 'hob') {
    const cols = w === 300 ? 1 : 2
    return <>
      <rect x="16" y="50" width={w-32} height="500" rx="16" fill={dark}/>
      {Array.from({ length:cols*2 },(_,i) =>
        <circle key={i} cx={(i%cols+.5)*w/cols} cy={i < cols ? 175 : 401} r={i%3 ? 81 : 95} stroke="#b8c2ca"/>)}
    </>
  }
  if (m.kind === 'dishwasher') return <path d={`M60 482h${w-120}v56H60Z`} fill={steel}/>
  return null
}

type Props = { kitchen: Kitchen; red: boolean }
export const KitchenPlan = memo(function KitchenPlan({ kitchen,red,px }: Props & {px:number}) {
  const ink = red ? '#be1628' : '#63584b'
  return <g pointerEvents="none" data-kitchen={kitchen.layout} stroke={ink} strokeWidth={px} strokeLinejoin="round" fill="none">
    {kitchen.corners.map(({base},i) => <polygon key={i} fill={red ? '#fc7983' : oak}
      points={base.map(p => p.x+','+p.y).join(' ')}/>)}
    {kitchen.runs.map(({origin,axis,width,modules},i) =>
      <g key={i} transform={`matrix(${axis.x} ${axis.y} ${-axis.y} ${axis.x} ${origin.x} ${origin.y})`}>
        <rect width={width} height={kitchenDepth} fill={oak}/>
        {modules.map(m => <g key={m.offset} transform={`translate(${m.offset} 0)`} data-module={m.kind}>
          <path d="M0 0V600" opacity=".55"/>
          <Counter module={m}/>
          {m.upper && <path d={`M0 ${upperDepth}h${m.width}`} strokeDasharray={px*4} opacity=".68"/>}
        </g>)}
        {red && <rect width={width} height={kitchenDepth} fill="#fb485399" strokeWidth={px*2}/>}
      </g>)}
  </g>
})

const y = kitchenLightHeight
export function KitchenElevation({kitchen,wall,red}: Props & {wall:Wall}) {
  const {height} = kitchen
  return <g pointerEvents="none" data-kitchen-elevation={wall.id} stroke={red ? '#be1628' : '#84786e'} strokeWidth="5" fill={face}>
    {kitchen.runs.map((r,i) => {
      if (r.wallId !== wall.id) return null
      const x = (r.origin.x-wall.start.x)*r.axis.x+(r.origin.y-wall.start.y)*r.axis.y
      const full = r.width+r.startCorner+r.endCorner
      return <g key={i} transform={`translate(${x} 0)`}>
        <rect x={-r.startCorner} width={full} height={counterHeight} y={-counterHeight} fill={face}/>
        <rect x={-r.startCorner} width={full} height="36" y={-counterHeight} fill={oak}/>
        <rect x={-r.startCorner} width={full} height="95" y="-95" fill="#aa9e91"/>
        {r.modules.map(m => {
          const w = m.width
          return <g key={m.offset} transform={`translate(${m.offset} 0)`}>
            <rect width={w} y={tall(m) ? -height : -864} height={(tall(m) ? height : 864)-95}/>
            {m.kind === 'drawers' && <path d={`M0 -380h${w}M0 -674h${w}`}/>}
            {m.kind === 'fridge' && <path d={`M0 -780h${w}`} strokeWidth="16"/>}
            {m.kind === 'sink' && <path d={`M${w/2} -900v-285`} stroke={steel} strokeWidth="36"/>}
            {m.kind === 'hob' && w >= 600 && <>
              <rect x="8" y="-856" width={w-16} height="596" fill={dark}/>
              <rect x="60" y="-690" width={w-120} height="344" rx="18" fill="#4a535e"/>
              <path d={`M50 -734h${w-100}`} stroke={steel} strokeWidth="24"/>
            </>}
            {m.kind === 'dishwasher' && <rect x="6" y="-855" width={w-12} height="88" fill={steel}/>}
            {m.upper && <>
              <rect width={w} height={height-y} y={-height}
                fill={m.upper==='glass' ? '#c7d4d7' : m.upper==='open' ? oak : face}/>
              {(m.upper==='glass'||m.upper==='open') && <path d={`M0 ${-(height+y)/2}h${w}`}/>}
              {m.upper==='hood' && <rect width={w} height="66" y={-y-66} fill={dark}/>}
            </>}
          </g>
        })}
        {red && <rect x={-r.startCorner} width={full} y={-height} height={height} fill="#fb485388"/>}
      </g>
    })}
  </g>
}
