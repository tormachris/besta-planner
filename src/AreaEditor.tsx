import { lazy, memo, Suspense, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Check, Magnet, Plus, RotateCw, Trash2, Undo2, X } from 'lucide-react'
import { AreaInspector, AreaList, palette } from './AreaPanel'
import type { Dimensions } from './AreaDimensions'
import { flexVertex } from './areaMeasurements'
import {
  areaLabelText, centre, constrainDrag, delta, distance, dragCorner, projectToEdge, rotateArea, sizeRectangle, snapPoint, translateArea,
} from './areaTransforms'
import { fitArea, fitsFloor, labelPoint, placeRectangle, protrusionPoints, usablePath, usablePolygon } from './floorGeometry'
import { wallId } from './geometry'
import { nextLayer } from './planSelection'
import { newId } from './model'
import type { Kitchens } from './kitchenLayouts'
import type { FloorArea, Point, Project, Wall } from './types'

type Options = {
  project: Project; walls: Wall[]; selected: string | null; select: (id: string | null) => void
  kitchens: Kitchens; hits: Set<string>
  update: (areas: FloorArea[]) => void; active: boolean; preview: boolean; rotationDeg: number
}
type Drag = { moved: boolean; cycle: boolean; pointerId: number; start: Point; area: FloorArea; handle: 'move' | 'rotate' | number }
type VertexSelection = { kind: 'vertex'; index: number } | { kind: 'edge'; index: number; point: Point }
type Draft = { room: Project['room']; points: Point[]; snap: boolean }

const AreaDimensions=lazy(async()=>({default:(await import('./AreaDimensions')).AreaDimensions}))
const blue = '#315ce8'
const maximum = 256
const invalid = 'Maradj a falakon belül, kerüld a falkiugrásokat és a kereszteződő éleket.'
const coords = (pts: Point[]) => pts.map(p => p.x+','+p.y).join(' ')
const at = (p: Point, px: number) => 'translate('+p.x+' '+p.y+') scale('+px+')'

function position(e: PointerEvent<SVGElement>): Point {
  const world = e.currentTarget.closest<SVGGElement>('[data-plan-world]') ?? e.currentTarget.ownerSVGElement!
  const matrix = world.getScreenCTM()!
  const { x, y } = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  return { x, y }
}

const Badge = memo(function Badge({ area, px, rotationDeg }: { area: FloorArea; px: number; rotationDeg: number }) {
  const { title, size } = areaLabelText(area)
  const w = Math.max(72,Array.from(title).length*8+20,size.length*7+12)
  return <g transform={at(labelPoint(area.points),px)+' rotate('+(-rotationDeg)+')'} pointerEvents="none" textAnchor="middle" fill="#202c33">
    <rect x={-w/2} y="-20" width={w} height="40" rx="8" fill="white" fillOpacity=".89" stroke={area.color} strokeOpacity=".6"/>
    <text y="-3" fontSize="13" fontWeight="800" textLength={title.length > 12 ? w-18 : undefined}
      lengthAdjust="spacingAndGlyphs">{title}</text>
    <text y="12" fontSize="11" fontWeight="650">{size}</text>
  </g>
})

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

export function useAreaEditor({ project, walls, selected, select, update, active, preview, rotationDeg, kitchens, hits }: Options) {
  const { areas = [], protrusions = [] } = project.room
  const [draft,setDraft] = useState<Draft | null>(null)
  const [cursor,setCursor] = useState<Point | null>(null)
  const [selection,setSelection] = useState<VertexSelection | null>(null)
  const [error,setError] = useState('')
  const [measuring,setMeasuring] = useState(false)
  const drag = useRef<Drag | null>(null)
  const drawing = !!draft && active && !preview && draft.room === project.room && !selected
  const chosen = active && !preview ? areas.find(a => a.id === selected) : undefined
  const mode = chosen?.mode ?? 'free'
  const polygon = chosen?.shape === 'polygon' && mode === 'free' ? chosen : undefined
  const showLabels = project.display.showAreaLabels !== false
  const flexible = mode === 'free' || (mode === 'lengths' && chosen?.shape === 'polygon' && chosen.points.length > 3)
  const valid = (points: Point[]) => usablePolygon(points,walls,protrusions)
  const targets = () => [
    walls.map(w => w.start), ...protrusions.map(p => protrusionPoints(p,walls)),
    ...areas.filter(a => a.id !== selected).map(a => a.points),
  ]

  useEffect(() => {
    if (!drawing) setDraft(null)
    setMeasuring(false)
    setSelection(null)
    setCursor(null)
    setError('')
    if (!active) drag.current = null
  },[active,selected,drawing,mode])

  function pick(value: VertexSelection | null) {
    setSelection(value)
    setError('')
  }

  function add(shape: FloorArea['shape'], points: Point[], snap: boolean, extra?: Dimensions) {
    const id = newId()
    update([...areas,{ id, name: 'Terület '+(areas.length+1), color: palette[areas.length%palette.length][1], points, shape, snap,
      ...(extra && {mode:'locked',...extra}) }])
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
    if (!chosen) return false
    if (patch.points && !valid(patch.points)) {
      setError(invalid)
      return false
    }
    if (patch.points && selection?.kind === 'edge') setSelection(null)
    setError('')
    update(areas.map(a => a.id === selected ? { ...a, ...patch } : a))
    return true
  }
  function resize(w: number,d: number) {
    if (!chosen) return
    const points = fitArea(sizeRectangle(chosen.points,w,d,chosen.reference),walls,protrusions)
    if (points) change({points})
    else setError(invalid)
  }
  function applyDimensions(value: Dimensions) {
    if (chosen) change(value)
    else add('polygon',value.points,true,value)
    setMeasuring(false)
  }

  function begin(e: PointerEvent<SVGElement>, area: FloorArea, handle: Drag['handle'], edge?: number) {
    if (e.button !== 0 || !e.isPrimary || preview) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const start = position(e)
    const cycle = area.id === selected && handle === 'move' && edge === undefined
    drag.current = { moved: false, cycle, pointerId: e.pointerId, start, area, handle }
    if (area.id !== selected) select(area.id)
    if (edge !== undefined) {
      const point = projectToEdge(start,area.points[edge],area.points[(edge+1)%area.points.length])
      pick({ kind: 'edge', index: edge, point })
    } else pick(typeof handle === 'number' ? { kind: 'vertex', index: handle } : null)
  }
  function move(e: PointerEvent<SVGElement>, px: number) {
    if (!drag.current || drag.current.pointerId !== e.pointerId || !chosen) return
    const { start, area, handle } = drag.current
    if (area.id !== chosen.id) return
    const p = position(e), move = delta(start,p), points = area.points
    if (!drag.current.moved && distance(start,p) < 3*px) return
    drag.current.moved = true
    const withinRoom = (candidate: Point[]) => fitsFloor(candidate,walls,protrusions)
    if (handle === 'rotate') {
      const c = centre(points)
      const angle = Math.atan2(p.y-c.y,p.x-c.x)-Math.atan2(start.y-c.y,start.x-c.x)
      const rotated = rotateArea(points,angle,area.snap)
      if (withinRoom(rotated)) change({ points: rotated })
      return
    }
    const radius = area.snap ? 11*px : 0
    let next: Point[]
    if (handle === 'move') next = translateArea(points,move,targets(),radius)
    else {
      const original = points[handle], n = points.length
      const neighbours = area.shape === 'polygon' ? [points[(handle+n-1)%n],points[(handle+1)%n]] : []
      const q = snapPoint({ x: original.x+move.x, y: original.y+move.y },targets(),radius,neighbours)
      if (mode === 'lengths') {
        const bent = flexVertex(points,handle,q)
        if (bent && valid(bent)) change({points:bent})
        return
      }
      next = area.shape === 'rectangle' ? dragCorner(points,handle,q) : points.map((p,i) => i === handle ? q : p)
    }
    change({ points: constrainDrag(chosen.points,next,handle === 'move' ? withinRoom : valid) })
  }
  function release(e: PointerEvent) {
    if (e.pointerId !== drag.current?.pointerId) return
    if (e.type==='pointerup' && drag.current.cycle && !drag.current.moved) {
      const next=nextLayer(e.clientX,e.clientY,selected)
      if (next && next!==selected) select(next)
    }
    drag.current = null
  }
  function events(px: number) {
    return { onPointerMove: (e: PointerEvent<SVGElement>) => move(e,px), onLostPointerCapture: release,
      onPointerUp: release, onPointerCancel: release }
  }
  function editVertex(target: VertexSelection) {
    if (!polygon || drag.current) return
    const points = polygon.points.slice()
    const i = target.index
    let reference = polygon.reference ?? 0
    if (target.kind === 'edge') {
      if (points.length >= maximum) return
      points.splice(i+1,0,target.point)
      if (reference > i) reference++
    } else {
      if (points.length <= 3) return
      points.splice(i,1)
      if (reference === i) reference = 0
      else if (reference > i) reference--
    }
    if (change({ points, reference, fixedLengths: undefined, fixedAngles: undefined })) {
      setSelection(target.kind === 'edge' ? { kind: 'vertex', index: i+1 } : null)
    } else setSelection(target)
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

  function layer(px: number, kitchenDrawings: ReactNode) {
    return <>
      {areas.map(area => <polygon key={area.id} data-area={area.id} role="button" aria-label={area.name} tabIndex={0}
      className="area-hit" points={coords(area.points)} fill={area.color} fillOpacity="0" stroke={preview && selected === area.id ? blue : area.color}
      strokeWidth={px*2} strokeLinejoin="round" onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(area.id) }
      }} onPointerDown={e => preview ? select(area.id) : begin(e,area,'move')} {...events(px)}/>)}
      {kitchenDrawings}
      {showLabels && areas.filter(a=>a!==chosen).map(area =>
        <Badge key={area.id} area={area} px={px} rotationDeg={rotationDeg}/>)}
    </>
  }
  function overlay(px: number) {
    return <>
      <g pointerEvents="none">{areas.map(a=><polygon key={a.id} points={coords(a.points)}
        fill={a.color} fillOpacity={kitchens.has(a.id) ? 0 : .27} stroke={hits.has(a.id)?'#bf172d':a.color}
        strokeWidth={px} strokeLinejoin="round"/>)}</g>
      {drawing && sketch(px,draft)}
      {chosen && <g {...events(px)} onKeyDown={e => {
        if (e.key === 'Escape') pick(null)
      }}>
        <polygon className="area-hit" data-area-move={chosen.id} points={coords(chosen.points)}
          stroke={blue} strokeWidth={px*2.5} strokeLinejoin="round" fill={chosen.color} fillOpacity=".13"
          onPointerDown={e => begin(e,chosen,'move')}/>
        {showLabels && <Badge area={chosen} px={px} rotationDeg={rotationDeg}/>}
        <g data-area-rotation={chosen.id}><Rotation points={chosen.points} px={px} down={e => begin(e,chosen,'rotate')}/></g>
        {chosen.points.map((a,i) => {
          const b = chosen.points[(i+1)%chosen.points.length]
          const canInsert = polygon && polygon.points.length < maximum
          const picked = selection?.kind === 'edge' && selection.index === i
          const label = wallId(i)+(canInsert && distance(a,b)>px*54 ? ' +' : '')
          return <g key={i}>
            {canInsert && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-area-edge={i} stroke="transparent" strokeWidth={px*20}
              role="button" aria-label={wallId(i)+' él'} aria-pressed={picked} tabIndex={0} cursor="pointer"
              onPointerDown={e => begin(e,chosen,'move',i)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  pick({ kind: 'edge', index: i, point: centre([a,b]) })
                }
              }}/>}
            {!picked && (chosen.points.length <= 8 || distance(a,b) > px*35) && <g data-area-label={i} pointerEvents="none"
              transform={at(centre([a,b]),px)+' rotate('+(-rotationDeg)+')'}>
              <rect x={label.length>1 ? -15 : -10} y="-10" width={label.length>1 ? 30 : 20} height="20" rx="7"
                fill="white" stroke={blue} strokeWidth="1.5"/>
              <text y="4" fontSize="12" fontWeight="800" textAnchor="middle" fill={blue}>{label}</text>
            </g>}
          </g>
        })}
        {selection?.kind === 'edge' && <g pointerEvents="none" transform={at(selection.point,px)+' rotate('+(-rotationDeg)+')'}>
          <circle r="11" fill={blue} stroke="white" strokeWidth="2"/>
          <Plus x="-8" y="-8" size={16} color="white"/>
        </g>}
        {flexible && chosen.points.map((p,i) => <g key={i} data-area-vertex={i} transform={at(p,px)}
          role={polygon ? 'button' : undefined} aria-label={polygon ? (i+1)+'. csúcs' : undefined}
          aria-pressed={polygon && selection?.kind === 'vertex' && selection.index === i} tabIndex={polygon ? 0 : undefined}
          onKeyDown={e => {
            if (!polygon) return
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              pick({ kind: 'vertex', index: i })
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat) {
              e.preventDefault()
              editVertex({ kind: 'vertex', index: i })
            }
          }} className="area-handle" onPointerDown={e => begin(e,chosen,i)}>
          <circle r="16" fill="transparent"/>
          <circle r="7" stroke={blue} fill="white" strokeWidth="2.5"/>
        </g>)}
        {selection?.kind === 'vertex' && chosen.points[selection.index] &&
          <circle transform={at(chosen.points[selection.index],px)} pointerEvents="none" r="9" stroke="white" fill={blue} strokeWidth="2.5"/>}
      </g>}
    </>
  }

  const panel = <>
    {measuring && <Suspense fallback={<p role="status">Betöltés…</p>}><AreaDimensions area={chosen} walls={walls} protrusions={protrusions} rotationDeg={rotationDeg}
      apply={applyDimensions} cancel={() => setMeasuring(false)}/></Suspense>}
    {error && !drawing && !(polygon && selection) && <p className="area-alert" role="alert">{error}</p>}
    {drawing ? <section>
      <h3>Sokszög · {draft.points.length} csúcs</h3>
      <span>Érintsd meg a csúcsok helyét az alaprajzon. A lezáráshoz érintsd meg az első csúcsot vagy a Befejezés gombot.</span>
    </section> : chosen ? <AreaInspector key={chosen.id} area={chosen} change={change}
      kitchen={kitchens.get(chosen.id)} red={hits.has(chosen.id)}
      resize={resize} measure={() => { pick(null); setMeasuring(true) }}
      rotate={() => change({ points: rotateArea(chosen.points,Math.PI/2) })}
      remove={() => { update(areas.filter(a => a !== chosen)); select(null) }} done={() => select(null)}/> :
      <AreaList areas={areas} preview={preview} choose={select} rectangle={rectangle}
        measure={() => setMeasuring(true)}
        polygon={() => { select(null); setDraft({ room:project.room, points: [], snap: true }) }}/>}
  </>
  const toolbar = drawing ? <div className="tool-group area-tools">
    {error && <p className="area-alert" role="alert">{error}</p>}
    <button className="icon" title="Illesztés" aria-label="Illesztés" aria-pressed={draft.snap}
      onClick={() => setDraft({ ...draft, snap: !draft.snap })}><Magnet/></button>
    <button className="icon" title="Visszavonás" aria-label="Visszavonás" disabled={!draft.points.length}
      onClick={() => { setDraft({ ...draft, points: draft.points.slice(0,-1) }); setError(''); setCursor(null) }}><Undo2/></button>
    <button onClick={() => setDraft(null)}><X/>Mégse</button>
    <button className="primary" disabled={draft.points.length < 3} onClick={finish}><Check/>Befejezés</button>
  </div> : polygon && selection && <div key={selection.kind} className="tool-group area-tools" role="group" aria-label="Csúcs szerkesztése"
    onKeyDown={e => { if (e.key === 'Escape') pick(null) }}>
    {error && <p className="area-alert" role="alert">{error}</p>}
    {selection.kind === 'edge' ? <>
      <span>{wallId(selection.index)} él</span>
      <button className="primary" onClick={() => editVertex(selection)}><Plus/>Csúcs hozzáadása</button>
    </> : <>
      <select aria-label="Kijelölt csúcs" value={selection.index}
        onChange={e => pick({ kind: 'vertex', index: Number(e.target.value) })}>
        {polygon.points.map((_,i) => <option key={i} value={i}>{i+1}. csúcs</option>)}
      </select>
      <button className="delete-vertex" disabled={polygon.points.length <= 3} onClick={() => editVertex(selection)}>
        <Trash2/>Csúcs törlése
      </button>
    </>}
    <button className="icon" aria-label="Mégse" title="Mégse" onClick={() => pick(null)}><X/></button>
  </div>
  return { panel, layer, overlay, toolbar, editing: !!chosen, drawing }
}
