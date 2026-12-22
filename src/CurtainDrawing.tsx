import { memo, useId } from 'react'
import type { Room, RoomWindow } from './types'
import { curtainLayout, curtainFolds, RAIL_DEPTH, RAIL_HEIGHT, type CurtainLayout } from './curtains'

type Props = {opening: RoomWindow; room: Room; red: boolean}
type Panel = CurtainLayout['panels'][number]

function PanelFace({panel, ceiling, red}: {panel: Panel; ceiling: number; red: boolean}) {
  const { x, w, top, bottom, open, sheer, rgb } = panel
  const id = useId()
  const folds = curtainFolds(w, open)
  const h = top - bottom, y = ceiling - top
  const band = Math.min(42, h * .08)
  const slider = Math.min(9, w / folds * .3)
  const hooks = Array.from({length: folds + 1}, (_, i) =>
    `M${slider/2+i*(w-slider)/folds} ${RAIL_HEIGHT}V${y}`).join('')
  return <g transform={`translate(${x} 0)`}>
    <defs>
      <linearGradient id={id} x2={1/folds} spreadMethod="repeat">
        <stop stopColor="#263443" stopOpacity=".09"/>
        <stop offset=".23" stopColor="#fff" stopOpacity=".22"/>
        <stop offset=".48" stopColor="#263443" stopOpacity=".025"/>
        <stop offset=".76" stopColor="#172232" stopOpacity=".28"/>
        <stop offset="1" stopColor="#263443" stopOpacity=".09"/>
      </linearGradient>
    </defs>
    <path d={hooks} stroke="#8a959e" strokeWidth={slider}/>
    <g transform={`translate(0 ${y})`} opacity={sheer ? .58 : 1}>
      <rect width={w} height={h} fill={red ? '#f34c51' : rgb}/>
      <rect width={w} height={h} fill={`url(#${id})`} stroke={red ? '#b3232a' : '#475669'} strokeWidth="4"/>
      <path d={`M0 ${band/2}h${w}M0 ${h-band/2}h${w}`} stroke="#263443" strokeWidth={band} opacity=".1"/>
    </g>
  </g>
}

export const CurtainFace = memo(function CurtainFace({opening, room, red}: Props) {
  const { x, w, ceiling, panels } = curtainLayout(opening,room)!
  return <g fill="none" stroke="none">
    <rect x={x} width={w} height={RAIL_HEIGHT} rx="3" fill={red ? '#f34c51' : '#fafaf7'}
      stroke={red ? '#b3232a' : '#76828d'} strokeWidth="4"/>
    {panels.map((panel, i) => <PanelFace key={i} panel={panel} ceiling={ceiling} red={red}/>)}
  </g>
})

function wave({x, z, w, open}: Panel) {
  const folds = curtainFolds(w, open)
  const half = w / folds / 2
  // Quadratic control points at twice the amplitude keep the crests inside each track.
  return `M${x} ${z}` + `q${half/2} 28 ${half} 0q${half/2} -28 ${half} 0`.repeat(folds)
}

export const CurtainPlan = memo(function CurtainPlan({opening, room, red, px}: Props & {px: number}) {
  const { x, w, gap, panels } = curtainLayout(opening,room)!
  const ink = red ? '#b3232a' : '#53616f'
  const thread = Math.min(13, Math.max(6, px * 1.7))
  return <g stroke={ink} fill="none" strokeLinecap="round">
    <rect x={x} y={gap} width={w} height={RAIL_DEPTH} rx="4" strokeWidth={Math.min(7, px)}
      fill={red ? '#ffd4d4' : '#fafaf7'}/>
    <path d={`M${x+4} ${gap+19}h${w-8}M${x+4} ${gap+59}h${w-8}`} strokeWidth="8" opacity=".7"/>
    {panels.map((panel, i) => {
      const d = wave(panel)
      return <g key={i} fill="none">
        <path d={d} strokeWidth={thread+5}/>
        <path d={d} strokeWidth={thread} stroke={red ? '#f34c51' : panel.rgb}/>
      </g>
    })}
  </g>
})
