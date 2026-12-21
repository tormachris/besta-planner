import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Check, Magnet, RotateCw, Undo2, X } from 'lucide-react'
import { AreaInspector, AreaList, palette } from './AreaPanel'
import {
  areaLabelText, centre, constrainDrag, delta, distance, dragCorner, projectToEdge, rotateArea, sizeRectangle, snapPoint, translateArea,
} from './areaTransforms'
import { labelPoint, placeRectangle, protrusionPoints, usablePath, usablePolygon } from './floorGeometry'
import { newId } from './model'
import type { FloorArea, Point, Project, Wall } from './types'

type Options = {
  project: Project; walls: Wall[]; selected: string | null; select: (id: string | null) => void
  update: (areas: FloorArea[]) => void; active: boolean; preview: boolean
}
type Drag = { pointerId: number; start: Point; area: FloorArea; handle: 'move' | 'rotate' | number }
type Draft = { project: Project; points: Point[]; snap: boolean }

const blue = '#315ce8'
const maximum = 256
const invalid = 'Maradj a falakon belül, kerüld a falkiugrásokat és a kereszteződő éleket.'
const coords = (pts: Point[]) => pts.map(p => p.x+','+p.y).join(' ')
const at = (p: Point, px: number) => 'translate('+p.x+' '+p.y+') scale('+px+')'

function position(e: PointerEvent<SVGElement>): Point {
  const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!
  const { x, y } = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  return { x, y }
}

function Badge({ area, px }: { area: FloorArea; px: number }) {
  const { title, size } = areaLabelText(area)
  const w = Math.max(72,Array.from(title).length*8+20,size.length*7+12)
  return <g transform={at(labelPoint(area.points),px)} pointerEvents="none" textAnchor="middle" fill="#202c33">
    <rect x={-w/2} y="-20" width={w} height="40" rx="8" fill="white" fillOpacity=".89" stroke={area.color} strokeOpacity=".6"/>
    <text y="-3" fontSize="13" fontWeight="800" textLength={title.length > 12 ? w-18 : undefined}
      lengthAdjust="spacingAndGlyphs">{title}</text>
    <text y="12" fontSize="11" fontWeight="650">{size}</text>
  </g>
}

function Rotation({ points, px, down }: { points: Point[]; px: number; down: (e: PointerEvent<SVGGElement>) => void }) {
  const c = centre(points)
  const far = points.reduce((a,b) => distance(c,a)+.01 < distance(c,b) ? b : a)
  const v = delta(c,far), k = px*38/distance(c,far)
  const p = { x: far.x+v.x*k, y: far.y+v.y*k }
  return <g className="area-handle" aria-label="Terület forgatása" transform={at(p,px)} onPointerDown={down}>
    <line x2={-v.x*k/px} y2={-v.y*k/px} stroke={blue} strokeWidth="2"/>
    <circle r="18" fill="white" stroke={blue} strokeWidth="2"/>
    <RotateCw x={-10} y={-10} size={20} color={blue}/>
  </g>
}

export function useAreaEditor({ project, walls, selected, select, update, active, preview }: Options) {
  const { areas = [], protrusions = [] } = project.room
  const [draft,setDraft] = useState<Draft | null>(null)
  const [cursor,setCursor] = useState<Point | null>(null)
  const [corner,setCorner] = useState<number | null>(null)
  const [error,setError] = useState('')
  const drag = useRef<Drag | null>(null)
  const drawing = !!draft && active && !preview && draft.project === project && !selected
  const chosen = active && !preview ? areas.find(a => a.id === selected) : undefined
  const valid = (points: Point[]) => usablePolygon(points,walls,protrusions)
  const targets = () => [
    walls.map(w => w.start), ...protrusions.map(p => protrusionPoints(p,walls)),
    ...areas.filter(a => a.id !== selected).map(a => a.points),
  ]

  useEffect(() => {
    if (!drawing) setDraft(null)
    setCorner(null)
    setCursor(null)
    setError('')
  },[active,selected,drawing])

  function add(shape: FloorArea['shape'], points: Point[], snap: boolean) {
    const id = newId()
    update([...areas,{ id, name: 'Terület '+(areas.length+1), color: palette[areas.length%palette.length][1], points, shape, snap }])
    select(id)
    setDraft(null)
  }
  function rectangle() {
    for (const width of [1800,1200,600,300,100]) {
      const points = placeRectangle(walls,protrusions,width,width*2/3)
      if (points) return add('rectangle',points,true)
    }
    setError('Nincs elég hely a téglalapnak.')
  }
  function change(patch: Partial<FloorArea>) {
    if (!chosen) return
    if (patch.points && !valid(patch.points)) return setError(invalid)
    setError('')
    update(areas.map(a => a.id === selected ? { ...a, ...patch } : a))
  }

  function begin(e: PointerEvent<SVGElement>, area: FloorArea, handle: Drag['handle']) {
    if (e.button !== 0 || !e.isPrimary || preview) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { pointerId: e.pointerId, start: position(e), area, handle }
    if (area.id !== selected) select(area.id)
    setCorner(typeof handle === 'number' ? handle : null)
    setError('')
  }
  function move(e: PointerEvent<SVGElement>, px: number) {
    if (!drag.current || drag.current.pointerId !== e.pointerId || !chosen) return
    const { start, area, handle } = drag.current
    if (area.id !== chosen.id) return
    const p = position(e), move = delta(start,p), points = area.points
    if (handle === 'rotate') {
      const c = centre(points)
      const angle = Math.atan2(p.y-c.y,p.x-c.x)-Math.atan2(start.y-c.y,start.x-c.x)
      const rotated = rotateArea(points,angle,area.snap)
      if (valid(rotated)) change({ points: rotated })
      return
    }
    const radius = area.snap ? 11*px : 0
    let next: Point[]
    if (handle === 'move') next = translateArea(points,move,targets(),radius)
    else {
      const original = points[handle], n = points.length
      const neighbours = area.shape === 'polygon' ? [points[(handle+n-1)%n],points[(handle+1)%n]] : []
      const q = snapPoint({ x: original.x+move.x, y: original.y+move.y },targets(),radius,neighbours)
      next = area.shape === 'rectangle' ? dragCorner(points,handle,q) : points.map((p,i) => i === handle ? q : p)
    }
    change({ points: constrainDrag(chosen.points,next,valid) })
  }
  function release(e: PointerEvent) {
    if (e.pointerId === drag.current?.pointerId) drag.current = null
  }
  function events(px: number) {
    return { onPointerMove: (e: PointerEvent<SVGElement>) => move(e,px), onLostPointerCapture: release,
      onPointerUp: release, onPointerCancel: release }
  }
  function insert(e: PointerEvent<SVGLineElement>, area: FloorArea, i: number) {
    if (e.button !== 0 || !e.isPrimary || area.points.length >= maximum) return
    const points = area.points.slice()
    const p = projectToEdge(position(e),points[i],points[(i+1)%points.length])
    points.splice(i+1,0,p)
    if (!valid(points)) return
    change({ points })
    begin(e,{ ...area, points },i+1)
  }

  function finish() {
    if (!draft || !valid(draft.points)) return setError(invalid)
    add('polygon',draft.points,draft.snap)
  }
  function sketch(px: number, draft: Draft) {
    const { points, snap } = draft, first = points[0]
    const resolve = (p: Point) => snapPoint(p,targets(),snap ? px*11 : 0,first ? [points.at(-1)!,first] : [])
    const closing = (p: Point) => points.length >= 3 && distance(first,p) < 15*px
    const line = cursor ? [...points,cursor] : points
    return <g data-area-drawing="" cursor="crosshair"
      onPointerMove={e => setCursor(resolve(position(e)))} onPointerLeave={() => setCursor(null)}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return
        const p = resolve(position(e))
        if (closing(p)) return finish()
        if (points.length >= maximum) return setError('Legfeljebb 256 csúcsot adhatsz meg.')
        const next = [...points,p]
        if (!usablePath(next,walls,protrusions)) return setError(invalid)
        setError('')
        setCursor(null)
        setDraft({ ...draft, points: next })
      }}>
      <rect x="-100%" y="-100%" width="300%" height="300%" fill="transparent"/>
      <polygon points={coords(line)} fill={blue} fillOpacity=".13" stroke={blue} strokeWidth={px*1.5} strokeDasharray={px*5}/>
      <polyline points={coords(points)} fill="none" stroke={blue} strokeWidth={px*2.5}/>
      {points.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r={px*(i ? 5 : 8)}
        fill={i ? blue : 'white'} stroke={i ? 'white' : blue} strokeWidth={px*2}/>)}
    </g>
  }

  function layer(px: number) {
    return areas.map(area => <polygon key={area.id} data-area={area.id} role="button" aria-label={area.name} tabIndex={0}
      className="area-hit" points={coords(area.points)} fill={area.color} fillOpacity=".27" stroke={preview && selected === area.id ? blue : area.color}
      strokeWidth={px*2} strokeLinejoin="round" onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(area.id) }
      }} onPointerDown={e => preview ? select(area.id) : begin(e,area,'move')} {...events(px)}/>)
  }
  function overlay(px: number) {
    if (drawing) return sketch(px,draft)
    return <>
      {areas.filter(a => a !== chosen).map(area => <Badge key={area.id} area={area} px={px}/>)}
      {chosen && <g {...events(px)}>
        <polygon className="area-hit" data-area-move={chosen.id} points={coords(chosen.points)}
          stroke={blue} strokeWidth={px*2.5} strokeLinejoin="round" fill={chosen.color} fillOpacity=".13"
          onPointerDown={e => begin(e,chosen,'move')}/>
        <Badge area={chosen} px={px}/>
        <g data-area-rotation={chosen.id}><Rotation points={chosen.points} px={px} down={e => begin(e,chosen,'rotate')}/></g>
        {chosen.shape === 'polygon' && chosen.points.map((a,i) => {
          const b = chosen.points[(i+1)%chosen.points.length]
          return <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-area-edge={i} stroke="transparent" strokeWidth={px*20}
              cursor="copy" onPointerDown={e => insert(e,chosen,i)}/>
            {distance(a,b) > px*54 && <g pointerEvents="none" transform={at(centre([a,b]),px)}>
              <circle r="8" fill="white" stroke={blue} strokeWidth="1.5"/>
              <path d="M-4 0H4M0 -4V4" stroke={blue} strokeWidth="1.5"/>
            </g>}
          </g>
        })}
        {chosen.points.map((p,i) => <g key={i} data-area-vertex={i} transform={at(p,px)}
          className="area-handle" onPointerDown={e => begin(e,chosen,i)}>
          <circle r="16" fill="transparent"/>
          <circle r="7" stroke={blue} fill={corner === i ? blue : 'white'} strokeWidth="2.5"/>
        </g>)}
      </g>}
    </>
  }

  const panel = <>
    {error && !drawing && <p className="area-alert" role="alert">{error}</p>}
    {drawing ? <section>
      <h3>Sokszög · {draft.points.length} csúcs</h3>
      <span>Érintsd meg a csúcsok helyét az alaprajzon. A lezáráshoz érintsd meg az első csúcsot vagy a Befejezés gombot.</span>
    </section> : chosen ? <AreaInspector key={chosen.id} area={chosen} corner={corner} change={change}
      resize={(w,d) => change({ points: sizeRectangle(chosen.points,w,d) })}
      rotate={() => change({ points: rotateArea(chosen.points,Math.PI/2) })}
      deleteCorner={() => { change({ points: chosen.points.filter((_,i) => i !== corner) }); setCorner(null) }}
      remove={() => { update(areas.filter(a => a !== chosen)); select(null) }} done={() => select(null)}/> :
      <AreaList areas={areas} preview={preview} choose={select} rectangle={rectangle}
        polygon={() => { select(null); setDraft({ project, points: [], snap: true }) }}/>}
  </>
  const toolbar = drawing && <div className="tool-group area-tools">
    {error && <p className="area-alert" role="alert">{error}</p>}
    <button className="icon" title="Illesztés" aria-label="Illesztés" aria-pressed={draft.snap}
      onClick={() => setDraft({ ...draft, snap: !draft.snap })}><Magnet/></button>
    <button className="icon" title="Visszavonás" aria-label="Visszavonás" disabled={!draft.points.length}
      onClick={() => { setDraft({ ...draft, points: draft.points.slice(0,-1) }); setError(''); setCursor(null) }}><Undo2/></button>
    <button onClick={() => setDraft(null)}><X/>Mégse</button>
    <button className="primary" disabled={draft.points.length < 3} onClick={finish}><Check/>Befejezés</button>
  </div>
  return { panel, layer, overlay, toolbar, editing: !!chosen, drawing }
}
