import { useRef, useState, type PointerEvent } from 'react'
import { AlignEndHorizontal, RotateCcw, RotateCw, X } from 'lucide-react'
import { alignWall, degrees, normalise } from './planGeometry'
import type { PlanOrientation, Wall } from './types'

function Dial({angle,turn}: { angle:number; turn:(angle:number) => void }) {
  const drag = useRef<{ id:number; x:number; y:number; offset:number } | null>(null)
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = box.x+box.width/2, y = box.y+box.height/2
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id:e.pointerId,x,y,offset:angle-degrees(Math.atan2(e.clientY-y,e.clientX-x)) }
  }
  return <div className="plan-dial" role="slider" aria-label="Alaprajz forgatása" tabIndex={0}
    aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(angle*10)/10}
    title="Húzd körbe az alaprajz forgatásához"
    onPointerDown={start} onLostPointerCapture={() => { drag.current = null }}
    onPointerMove={e => {
      const d = drag.current
      if (!d || d.id !== e.pointerId || Math.hypot(e.clientY-d.y,e.clientX-d.x) < 6) return
      turn(Math.round((degrees(Math.atan2(e.clientY-d.y,e.clientX-d.x))+d.offset)*10)/10)
    }}
    onKeyDown={e => {
      const step = e.shiftKey ? 15 : 1
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') turn(angle+step)
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') turn(angle-step)
      else if (e.key === 'Home') turn(0)
      else return
      e.preventDefault()
    }}>
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
      <circle cx="20" cy="20" r="15" fill="#eff3ff" stroke="#a9bceb" strokeWidth="1.5"/>
      <g transform={`rotate(${angle} 20 20)`}>
        <path d="M20 5L25 20 20 18 15 20Z" fill="#315ce8"/>
        <path d="M20 35L25 20 20 22 15 20Z" fill="#9cafdc"/>
        <circle cx="20" cy="5" r="3.5" fill="#315ce8"/>
      </g>
    </svg>
  </div>
}

export function PlanControls({ angle, orientation, walls, change, aligning, toggle }: {
  angle:number; orientation?:PlanOrientation; walls:Wall[]; change:(plan:PlanOrientation) => void
  aligning:boolean; toggle:() => void
}) {
  const [draft,setDraft] = useState<string|null>(null)
  const wall = walls.find(w => w.id === orientation?.wallId)
  const turn = (value:number) => change({ rotationDeg:normalise(value) })
  return <div className="tool-group plan-tools" role="group" aria-label="Alaprajz tájolása">
    {aligning ? <>
      <span role="status">Válaszd ki az alsó falat</span>
      <button className="icon" aria-label="Mégse" onClick={toggle}><X/></button>
    </> : <>
      <Dial angle={angle} turn={turn}/>
      <label className="plan-angle">
        <input aria-label="Alaprajz szöge" inputMode="decimal" value={draft ?? String(Math.round(angle*100)/100).replace('.',',')}
          onFocus={e => e.currentTarget.select()} onBlur={() => setDraft(null)}
          onChange={e => {
            const text = e.target.value
            setDraft(text)
            const n = Number(text.replace(',','.'))
            if (text.trim() && Number.isFinite(n)) turn(n)
          }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}/>°
      </label>
      <button className="align-wall" aria-label="Fal igazítása" title="Fal igazítása alulra"
        aria-pressed={!!wall} onClick={toggle}><AlignEndHorizontal/>{wall ? wall.id+' fal' : 'Fal igazítása'}</button>
      <button className="icon" title="Átfordítás 180°-kal" aria-label="Átfordítás 180°-kal"
        onClick={() => wall ? change(alignWall(wall,!orientation?.flipped)) : turn(angle+180)}><RotateCw/></button>
      <button className="icon" title="Eredeti tájolás" aria-label="Eredeti tájolás" onClick={() => turn(0)}><RotateCcw/></button>
    </>}
  </div>
}
