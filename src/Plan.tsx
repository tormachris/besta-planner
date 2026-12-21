import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { article, cm, finish, frameOf } from './catalog'
import { couchFootprints, footprint } from './geometry'
import { dimensions } from './model'
import type { Couch, Point, Project, Wall } from './types'

const coords = (pts: Point[]) => pts.map(p => p.x + ',' + p.y).join(' ')
const angle = (w: Wall) => Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x)
const deg = (r: number) => r * 180/Math.PI

export function bounds(walls: Wall[]) {
  const x = walls.map(w => w.start.x), y = walls.map(w => w.start.y)
  const left = Math.min(...x), top = Math.min(...y)
  return { left, top, width: Math.max(...x) - left, height: Math.max(...y) - top }
}

type Props = {
  project: Project; walls: Wall[]; selected: string | null; colliding: Set<string>
  onSelect: (id: string | null) => void; onWall: (id: string) => void; onMove: (couch: Couch) => void
}

export function Plan({ project, walls, colliding, selected, onSelect, onWall, onMove }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 650 })
  const drag = useRef<{ couch: Couch; p: Point; rotate: boolean; pointerId: number } | null>(null)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const { couch, objects } = project
  // Keep the couch reachable after a room edit. Freeze the scale during a drag.
  const [held, setHeld] = useState<Couch | null>(null)
  const corners = couchFootprints(held ?? couch).flat()
  const room = bounds(walls)
  const left = Math.min(room.left, ...corners.map(p => p.x))
  const top = Math.min(room.top, ...corners.map(p => p.y))
  const width = Math.max(room.left+room.width, ...corners.map(p => p.x)) - left
  const height = Math.max(room.top+room.height, ...corners.map(p => p.y)) - top
  const px = Math.max(width / Math.max(100, size.w-154), height / Math.max(100, size.h-128))
  const { shape: s, xMm, yMm, rotationDeg } = couch
  const { widthMm: w, depthMm: d, chaiseWidthMm: cw, chaiseDepthMm: cd, armWidthMm: arm } = s
  const back = s.seatDepthMm ? d - s.seatDepthMm : arm
  const returnLength = s.sideBackLengthMm ?? d
  const red = colliding.has('couch')
  const point = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(ref.current!.getScreenCTM()!.inverse())
  function down(e: PointerEvent, rotate: boolean) {
    if (drag.current || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { couch, p: point(e), rotate, pointerId: e.pointerId }
    setHeld(couch)
    onSelect('couch')
  }
  function release(e: PointerEvent) {
    if (e.pointerId !== drag.current?.pointerId) return
    drag.current = null
    setHeld(null)
  }
  function move(e: PointerEvent) {
    const start = drag.current
    if (!start || e.pointerId !== start.pointerId) return
    const p = point(e)
    const { couch: original, p: a } = start
    if (start.rotate) {
      const diff = deg(Math.atan2(p.y-yMm,p.x-xMm) - Math.atan2(a.y-yMm,a.x-xMm))
      onMove({ ...original, rotationDeg: (original.rotationDeg + diff + 720) % 360 })
    } else {
      onMove({ ...original, xMm: Math.round(original.xMm+p.x-a.x), yMm: Math.round(original.yMm+p.y-a.y) })
    }
  }
  const points = coords(walls.map(w => w.start))
  const viewW = size.w * px, viewH = size.h * px
  return <svg ref={ref} className="drawing plan" role="group" aria-label="Alaprajz"
    viewBox={[left+(width-viewW)/2, top+(height-viewH)/2, viewW, viewH].join(' ')}
    onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    onPointerDown={e => { if (e.target === e.currentTarget) onSelect(null) }}>
    <polygon points={points} fill="white" stroke="#435268" strokeWidth={px*17} strokeLinejoin="miter"/>
    <polygon points={points} fill="#fcfcfb" onPointerDown={() => onSelect(null)}/>
    {walls.map((wall,i) => {
      const a = angle(wall), b = angle(walls[(i+1)%walls.length])
      const end = wall.end, middle = b + wall.angleDeg / 360 * Math.PI
      const x = (wall.start.x+end.x)/2 + Math.sin(a)*px*36
      const y = (wall.start.y+end.y)/2 - Math.cos(a)*px*36
      return <g key={wall.id} className="wall-label" role="button" aria-label={wall.id + ' fal'} tabIndex={0}
        onClick={() => onWall(wall.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onWall(wall.id) }}>
        <line x1={wall.start.x} y1={wall.start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth={px*25}/>
        <g transform={`translate(${x},${y}) rotate(${deg(a) + (Math.cos(a)<-.01 ? 180 : 0)}) scale(${px})`}>
          <rect x="-63" y="-22" width="126" height="44" rx="12" fill="transparent"/>
          <rect className="marker" x="-54" y="-15" width="30" height="30" rx="9" fill="#315ce8"/>
          <text x="-39" y="5" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">{wall.id}</text>
          <text x="-15" y="5" fill="#273346" fontSize="14" fontWeight="700">{cm(wall.lengthMm)} cm</text>
        </g>
        <g transform={`translate(${end.x},${end.y}) scale(${px})`}>
          <path d={`M${-17*Math.cos(a)},${-17*Math.sin(a)} A17 17 0 0 0 ${17*Math.cos(b)} ${17*Math.sin(b)}`}
            stroke="#a1acb9" strokeWidth="1.5" fill="none"/>
          <text x={Math.cos(middle)*46} y={Math.sin(middle)*46+4} fill="#5a677c" fontSize="12" textAnchor="middle"
            fontWeight="600">{wall.angleDeg.toLocaleString('hu-HU',{ maximumFractionDigits: 1 })}°</text>
        </g>
      </g>
    })}
    {[...objects].sort((a,b) => Number(colliding.has(a.id))-Number(colliding.has(b.id)) ||
      Number(a.id === selected)-Number(b.id === selected)).map(o => {
      const wall = walls.find(w => w.id === o.wallId)!
      const box = dimensions(o, objects)
      const part = o.kind === 'unit' ? frameOf(o) : article(o.article)
      const hit = colliding.has(o.id)
      return <g key={o.id} tabIndex={0} role="button" aria-label={part.nameHu} data-object={o.id}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onSelect(o.id) }}
        onClick={e => {
          const layers = document.elementsFromPoint(e.clientX,e.clientY).map(el => el.parentElement?.dataset.object)
          const ids = objects.map(obj => obj.id).filter(id => layers.includes(id)).reverse()
          const next = selected ? ids.indexOf(selected)+1 : 0
          onSelect(ids[next] ?? ids[0] ?? o.id)
        }}>
        <polygon points={coords(footprint(wall,o.offsetMm,box.w,box.d))}
          fill={hit ? '#fb4853' : finish(part.finish).rgb} fillOpacity={o.kind === 'topPanel' ? .8 : 1}
          stroke={hit ? '#c61426' : o.id === selected ? '#315ce8' : '#697483'}
          strokeDasharray={o.kind === 'unit' && o.mount === 'wall' ? '6 3' : undefined}
          vectorEffect="non-scaling-stroke" strokeWidth={o.id === selected ? 3.5 : 1.5}/>
      </g>
    })}
    <g transform={`translate(${xMm},${yMm}) rotate(${rotationDeg}) translate(${-w/2},${-cd/2})`}
      role="button" tabIndex={0} aria-label="Kanapé" className="sofa" onPointerDown={e => down(e,false)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onSelect('couch') }}>
      <g transform={s.side === 'right' ? `translate(${w} 0) scale(-1 1)` : undefined}>
        <path d={`M0 0H${w}V${d}H${cw}V${cd}H0Z`} fill={red ? '#d0202b' : '#7b9489'}
          stroke={red ? '#be141e' : selected === 'couch' ? '#315ce8' : '#657b73'} strokeWidth={px*(selected === 'couch' ? 5 : 1)} strokeLinejoin="round"/>
        <g fill={red ? '#fc4d58' : '#a9bcb0'} stroke={red ? '#bd1a2e' : '#657f74'} strokeWidth={px}>
          <rect x="0" y={returnLength} width={back} height={cd-returnLength} rx="44"/>
          {[0,1].map(i => <rect key={i} x={back+(cw-back)*i/2} y={back} width={(cw-back)/2} height={cd-back} rx="40"/>)}
          {[0,1,2,3].map(i => <rect key={i} x={cw+(w-cw-arm)*i/4} y={back} width={(w-cw-arm)/4} height={d-back} rx="40"/>)}
          {[0,1,2].map(i => <rect key={i} x={i*cw/3} width={cw/3} height={back} rx="52"/>)}
          {[0,1,2,3].map(i => <rect key={i} x={cw+i*(w-cw-arm)/4} width={(w-cw-arm)/4} height={back} rx="52"/>)}
          {[0,1,2].map(i => <rect key={i} x={0} y={back+(returnLength-back)*i/3} width={back} height={(returnLength-back)/3} rx="48"/>)}
          <rect x={w-arm} y="0" width={arm} height={d} rx="58"/>
        </g>
      </g>
      {selected === 'couch' && <g transform={`translate(${w/2},${-px*37}) scale(${px})`}
        aria-label="Szabad forgatás" role="button" onPointerDown={e => down(e,true)}>
        <path d="M0 12V37" stroke="#315ce8" strokeWidth="2"/>
        <circle r="19" fill="white" stroke="#315ce8" strokeWidth="2"/>
        <path d="M7 1A7.5 7.5 0 1 1 5 -5L8 -2M8 -8V-2H2" stroke="#315ce8" strokeWidth="2" fill="none"/>
      </g>}
    </g>
  </svg>
}
