import { memo } from 'react'
import type { Plant } from './types'

type Props = { plant:Plant }

// The plan emphasises the canopy silhouette at a small screen size.
const topLeaf = {
  tree:'Q16 -18 50 0Q20 11 0 0',
  palm:'Q22 -2 49 -6L31 -1L47 4L29 2L38 8L24 4L27 10L18 5L16 10Z',
  fern:'L14 -6L17 -3L23 -9L24 -4L32 -8L32 -4L40 -6L40 -2L50 0L40 2L40 6L32 4L32 8L24 4L23 9L17 3L14 6Z',
  rosette:'C15 -13 40 -12 49 0C40 12 15 13 0 0',
  grass:'Q28 -9 50 0Q22 -4 0 0',
  broadleaf:'C14 -22 44 -16 49 0C40 13 8 20 0 0',
  snake:'Q15 -12 50 0Q18 7 0 0',
  bamboo:'Q22 -13 49 -3Q20 5 0 0',
  cactus:'',
}

export const PlantTop=memo(function PlantTop({plant:p}:Props) {
  const count=p.plant==='grass' ? 26 : p.plant==='rosette' || p.plant==='tree' ? 16 : 11
  return <g stroke="none">
    <circle r={p.potMm/2} fill={p.potColor}/>
    <circle r={p.potMm*.44} fill="#503d2c"/>
    <g transform={`scale(${p.w/100} ${p.d/100})`}>
      {p.plant==='cactus' ? [[-28,8,16],[19,19,17],[-1,-28,13],[0,0,26]].map(([x,y,r],i)=>
        <circle key={i} cx={x} cy={y} r={r} fill={p.rgb} stroke={p.accent} strokeWidth={4} strokeDasharray="4 3"/>) :
        Array.from({length:count},(_,i)=>
          <path key={i} d={'M0 0'+topLeaf[p.plant]} fill={i%3===2 ? p.accent : p.rgb}
            stroke="#173c2638" strokeWidth="1.25" strokeLinejoin="round"
            transform={`rotate(${i*137.5}) scale(${i<count*.55 ? 1 : .65})`}/>)}
    </g>
  </g>
})

function Fronds({plant:p}:Props) {
  const palm=p.plant==='palm'
  return <>
    <path d="M47 100Q43 69 37 40M50 100L51 19M54 100Q54 69 68 45"
      fill="none" stroke={p.rgb} strokeWidth="2.6"/>
    {[-1,1].map(side=><g key={side} transform={`translate(50 0) scale(${side} 1)`}>
      <path d={palm
        ? 'M0 49Q17 -7 49 31L32 23L46 37L24 22L37 39L15 25L22 40L11 31Z'
        : 'M1 82Q25 23 48 73L38 67L45 80L31 64L32 76L22 63L17 75L16 67Z'} fill={p.rgb}/>
      <path d={palm
        ? 'M4 63Q35 16 50 64L36 48L42 67L29 48L29 69L22 50L16 66L16 52Z'
        : 'M0 74Q5 9 40 14L37 21L44 24L31 27L39 35L25 35L31 43L20 42L22 51L14 52Z'}
        fill={p.accent}/>
      <path d="M0 77Q2 26 14 1L12 16L20 10L13 29L19 26L12 42L16 40Z" fill={p.rgb}/>
    </g>)}
  </>
}

function Branches({plant:p}:Props) {
  const bamboo=p.plant==='bamboo'
  return <>
    <path d={bamboo ? 'M45 100L32 24M50 100L53 8M56 100L71 32' :
      'M50 100Q53 58 45 37M50 67L28 36M48 54L69 25M45 38L53 14'}
      fill="none" stroke={bamboo ? '#887a38' : '#745238'} strokeWidth={bamboo ? 2 : 4}/>
    {[[51,4],[33,22],[69,27],[25,44],[52,37],[74,47],[46,53]].map(([x,y],i)=>
      <g key={i} transform={`translate(${x} ${y})`}>
        <path d={bamboo ? 'M0 5Q-16 -12 -24 3Q-7 -4 0 8Q-15 -1 -23 21Q-9 7 0 8Q23 19 24 28Q23 8 0 5' :
          'M-23 4Q-24 -6 -11 -4Q-3 -7 4 0Q19 -4 19 9Q29 19 7 21Q-6 28 -12 17Q-24 19 -23 4'} fill={p.rgb}/>
        <path d={bamboo ? 'M0 7Q9 -8 23 1L0 10Q-4 18 -13 19L-2 6Z' :
          'M-21 7Q-8 -3 -1 4Q12 -3 15 6Q10 10 5 10Q-4 19 -10 8Z'} fill={p.accent}/>
      </g>)}
  </>
}

function Crown({plant:p}:Props) {
  if (p.plant==='fern' || p.plant==='palm') return <Fronds plant={p}/>
  if (p.plant==='tree' || p.plant==='bamboo') return <Branches plant={p}/>
  if (p.plant==='cactus') return <>
    {[[6,57,34],[58,39,35],[27,0,46]].map(([x,y,w],i)=>
      <g key={i} transform={`translate(${x} ${y}) scale(${w/100} ${(100-y)/100})`}>
        <rect width="100" height="100" rx="50" fill={p.rgb}/>
        <path stroke={p.accent} strokeWidth="6" fill="none" d="M34 93Q9 37 48 3Q83 18 69 93M50 100V5"/>
      </g>)}
  </>
  if (p.plant==='broadleaf') return <>
    <path d="M50 101L39 49M49 101L46 29M52 101L62 43M49 101Q51 76 41 66M52 101Q54 66 64 61"
      stroke={p.rgb} strokeWidth="2" fill="none"/>
    {[[48,0,5],[8,18,-41],[91,10,42],[46,27,-9],[2,56,-78],[99,50,73]].map(([x,y,a],i)=>
      <g key={i} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path d="M0 0Q-26 20 0 47Q26 20 0 0" fill={p.rgb}/>
        <path d="M0 0Q-26 20 0 47Q-6 18 0 0" fill={p.accent}/>
      </g>)}
  </>
  const grass=p.plant==='grass', snake=p.plant==='snake'
  const blade=grass ? 'M-2 0Q-11 -64 0 -99Q-6 -44 3 0Z' :
    snake ? 'M-4 0Q-10 -66 -1 -99Q5 -80 4 -48L5 0Z' : 'M0 0C-12 -14 -13 -88 0 -99C13 -88 12 -14 0 0Z'
  const span=grass ? 11 : 6
  return <g transform="translate(50 102) scale(.5 1)">
    {Array.from({length:span*2+1},(_,i)=>{
      const j=i-span
      return <path key={j} d={blade} fill={j%3===1 ? p.accent : p.rgb}
        stroke={snake ? p.accent : '#173c2638'} strokeWidth={snake ? 2.5 : .8}
        transform={`rotate(${j*(snake ? 8 : grass ? 6 : 13)}) scale(1 ${1-.15*Math.abs(j%3)})`}/>
    })}
  </g>
}

export const PlantFace=memo(function PlantFace({plant:p}:Props) {
  const rim=p.h-p.potH
  return <g stroke="none">
    <g transform={`scale(${p.w/100} ${rim/100})`}><Crown plant={p}/></g>
    <g transform={`translate(${(p.w-p.potMm)/2} ${rim}) scale(${p.potMm/100} ${p.potH/100})`}>
      <path d="M2 5H98L87 96Q86 100 82 100H18Q14 100 13 96Z" fill={p.potColor} stroke="#0003" strokeWidth="1.25"/>
      <path d="M62 7H98L87 96Q86 100 82 100H56Z" fill="#14100922"/>
      <path d="M2 0H98Q100 0 100 2V11H0V2Q0 0 2 0" fill={p.potColor} stroke="#0003" strokeWidth="1.25"/>
      <path d="M2 12H97" stroke="#18110f33" strokeWidth="2"/>
    </g>
  </g>
})
