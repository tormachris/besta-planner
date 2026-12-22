import { memo, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { article, catalog, cm, finish, frameOf, frontOf, profile } from './catalog'
import { dimensions, shelfHeights } from './model'
import { snapItem } from './geometry'
import { openingTitle, snapOpening } from './openings'
import { OpeningFace, OpeningMaterials } from './OpeningDrawing'
import { KitchenElevation } from './KitchenPlan'
import type { Kitchens } from './kitchenLayouts'
import { placedWardrobes, wardrobeSpans, type Wardrobe } from './wardrobes'
import { decorName, direction, dragDecor, type PlacedDecor, rotatePoint } from './decor'
import { DecorFace } from './DecorDrawing'
import type { Decor, Item, Opening, Point, Project, Protrusion, Section, Unit, Wall } from './types'

function Face({ section, unit, column }: { section: Section; unit: Unit; column: number }) {
  const part = frontOf(section)
  if (!part) return null
  const style = profile(part.line)
  const colour = finish(part.finish)
  const h = section.heightMm
  const pull = !part.builtInHandle && catalog.handles.find(a => a.articleNumber === unit.handle)
  const middle = section.type === 'drawer'
  const pattern = style === 'gloss' ? 'shine' : style === 'ribbed' || style === 'pleated' ? 'slats'
    : style === 'diagonal' || colour.texture === 'wood' ? 'grain' : null
  return <g stroke="#29271f77" strokeWidth="4">
    {section.type === 'glass' ? <>
      <rect x="28" y="28" width="544" height={h-56} stroke={colour.rgb} strokeWidth="49"
        fill={style === 'frosted' ? '#e5f4f6c2' : '#aed6e233'}/>
      <rect x="52" y="52" width="496" height={h-104} fill="url(#shine)" />
    </> : <>
      <rect x="3" y="3" width="594" height={h-6} fill={colour.rgb} />
      {pattern && <rect x="4" y="4" width="592" height={h-8} fill={'url(#' + pattern + ')'} stroke="none"/>}
      {style === 'recessed' && <rect x="59" y="59" width="482" height={h-118} fill="#00000008" strokeWidth="8"/>}
      {style === 'slotted' && <path d="M 28,46 h544" strokeWidth="22" />}
    </>}
    {middle && <path d="M 4,5 H596" strokeWidth="9" stroke="#26252488"/>}
    {pull && <g transform={'translate(' + (middle ? 300 : column % 2 ? 34 + pull.w/2 : 566 - pull.w/2) + ',52)'} fill={finish(pull.finish).rgb}>
      {pull.shape === 'knob' ? <circle r={pull.w/2}/> : <rect x={-pull.w/2} y={pull.shape === 'edge' ? -50 : -pull.h/2} width={pull.w} height={pull.h} rx="3"/>}
    </g>}
  </g>
}

export const Cabinet = memo(function Cabinet({ unit }: { unit: Unit }) {
  const { w, h, finish: frameFinish } = frameOf(unit)
  const colour = finish(frameFinish).rgb
  const leg = catalog.legs.find(a => a.articleNumber === unit.legs)
  const supports = leg ? catalog.rules.supportLegsByFrameWidth[w] : 0
  return <>
    {leg && [55, w-55].map(x => <path key={x} transform={'translate(' + x + ',' + h + ')'}
      d={`M${-leg.w/2},0 h${leg.w} L${leg.w*(leg.shape === 'tapered' ? .26 : .5)},${leg.h} H${-leg.w/2} Z`}
      fill={finish(leg.finish).rgb} stroke="#0005" strokeWidth="4"/>)}
    {leg && Array.from({ length: supports }, (_, i) =>
      <rect key={i} x={(i+1)*w/(supports+1)-15} y={h} width="30" height={leg.h} fill="#a2a3a3"/>)}
    <rect width={w} height={h} fill={colour} stroke="#1114" strokeWidth="6"/>
    {unit.columns.map((col,i) => {
      let top = h
      return <g key={i} transform={'translate(' + i*600 + ',0)'}>
        <rect x="17" y="17" width="566" height={h-34} fill="url(#inside)" stroke="#1112" strokeWidth="4"/>
        {shelfHeights(unit, col).map(y => <rect key={y} x="16" y={h-y-8} width="568" height="16"
          fill={col.shelf ? finish(article(col.shelf).finish).rgb : colour} stroke="#0003" strokeWidth="4"/>)}
        {col.fronts.map((s, j) => {
          top -= s.heightMm
          return <g key={j} transform={'translate(0,' + top + ')'}><Face section={s} unit={unit} column={i}/></g>
        })}
      </g>
    })}
  </>
})

const WardrobeFace = memo(function WardrobeFace({ model, left, red, selected }: {
  model:Wardrobe; left:boolean; red:boolean; selected:boolean
}) {
  const { h, style, rgb, frontColor } = model
  const span = left ? model.leftMm : model.rightMm
  const side = left ? model.rightDepth : model.leftDepth
  const w = Math.min(495,span-side-6), x = span-w-3
  const height = h-66, middle = height/2
  // The return projects as a full-height side panel next to the door.
  return <g transform={left ? `translate(${span} 0) scale(-1 1)` : undefined} stroke="#29271f77" strokeWidth="5">
    <rect width={span} height={h} fill={rgb}/>
    <rect y={h-64} width={span} height="64" fill="#362d222b"/>
    <rect width={side} height={h} fill="#362d221c"/>
    <g transform={`translate(${x} 2)`}>
      <rect width={w} height={height} fill={frontColor}/>
      {style === 'panel' ? <>
        {[92,middle+95].map(y => <rect key={y} x="80" y={y} width={w-160} height={middle-187}
          fill="#00000008" strokeWidth="7" stroke="#847f7655"/>)}
        {!left && <circle cx="40" cy={middle} r="15" fill="#353431"/>}
      </> : style === 'mirror' ? <>
        <rect width={w} height={height} fill="url(#shine)"/>
        <rect x="18" y={middle} width="20" height={middle} fill="#abb1b6"/>
      </> : <rect x="32" y={middle-27} width="14" height="54" rx="4" fill="#78472c"/>}
    </g>
    {style !== 'panel' && <rect width={style === 'mirror' ? side : span} height={h} fill="url(#wardrobe-grain)" stroke="none"/>}
    <rect width={span} height={h} fill={red ? '#fa2032af' : 'transparent'}
      stroke={red ? '#de1721' : selected ? '#315ce8' : 'none'} strokeWidth="3" vectorEffect="non-scaling-stroke"/>
  </g>
})

function Materials() {
  return <defs>
    <OpeningMaterials/>
    <linearGradient id="inside" x2="0" y2="100%"><stop stopOpacity=".32"/><stop offset="1" stopOpacity=".12"/></linearGradient>
    <linearGradient id="shine" x2="100%" y2="70%">
      <stop stopColor="white" stopOpacity=".4"/><stop offset=".37" stopColor="white" stopOpacity=".06"/>
      <stop offset=".38" stopColor="white" stopOpacity=".32"/><stop offset=".5" stopColor="white" stopOpacity=".06"/>
      <stop offset="1" stopColor="white" stopOpacity=".22"/>
    </linearGradient>
    <pattern id="slats" width="20" height="50" patternUnits="userSpaceOnUse">
      <path d="M4 0v50" stroke="#0003" strokeWidth="5"/><path d="M9 0v50" stroke="#fff5" strokeWidth="4"/>
    </pattern>
    <pattern id="grain" width="72" height="720" patternUnits="userSpaceOnUse" patternTransform="rotate(44)">
      <path d="M4 0 Q28 188 4 720 M15 0V720 M42 0 Q61 500 42 720" stroke="#692e0b26" strokeWidth="5" fill="none"/>
      <path d="M32 0 V720" stroke="#fff3" strokeWidth="8"/>
    </pattern>
    <pattern id="wardrobe-grain" href="#grain" patternTransform="rotate(0)"/>
  </defs>
}

type Camera = { x: number; y: number; zoom: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const midpoint = (a: Point, b: Point) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2 })
const limit = (k: number) => Math.min(7, Math.max(.45, k))
const origin = { zoom: 1, x: 0, y: 0 }

// Keep short adjustments free of the starting edge. Longer drags retain the
// usual 12 px reach, independently on each axis.
const snapRange = (delta: number, mmPerPixel: number) =>
  Math.min(12 * mmPerPixel, Math.max(3 * mmPerPixel, Math.abs(delta) / 2))

type Props = {
  kitchens:Kitchens; placed:PlacedDecor[]; project: Project; wall: Wall; walls:Wall[]; onDecor:(d:Decor)=>void; colliding: Set<string>; selected: string | null
  onSelect: (id: string | null, gesture?: 'drag') => void; onChange: (item: Item) => void
  onOpeningChange: (opening: Opening) => void; onProtrusionChange: (p: Protrusion) => void; preview: boolean
}

export function Elevation({ kitchens, placed, project, wall, walls, onDecor, colliding, selected, onSelect, onChange, onOpeningChange, onProtrusionChange, preview }: Props) {
  const [camera, setCamera] = useState<Camera>(origin)
  const pointers = useRef(new Map<number, Point>()).current
  const w = wall.lengthMm, h = project.room.ceilingHeightMm
  const openings = project.room.openings ?? []
  const wardrobes = useMemo(() => placedWardrobes(project,walls)
    .filter(p => p.left.id === wall.id || p.right.id === wall.id),[project.wardrobes,walls,wall.id])
  const protrusions = (project.room.protrusions ?? []).map(p => ({ ...p, kind: 'protrusion' as const }))
  const items = [...protrusions, ...openings, ...project.objects].filter(o => o.wallId === wall.id).sort((a,b) =>
    Number(a.id === selected) - Number(b.id === selected) ||
    Number(a.kind === 'topPanel') - Number(b.kind === 'topPanel'))
  const mounted = placed.filter(({item})=>item.wallId===wall.id ||
    (item.supportId && items.some(o=>o.id===item.supportId)))
  const drag = useRef<{ decor?:Decor; item?: typeof items[number]; wardrobe?:string; start: Point; camera: Camera; distance?: number; moved?: boolean } | null>(null)
  const point = (e: PointerEvent<SVGSVGElement>, matrix = e.currentTarget.getScreenCTM()!) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
    const [a,b] = pointers.values()
    if (b) {
      drag.current = { camera, start: midpoint(a,b), distance: distance(a,b) }
      return
    }
    const target = (e.target as Element).closest<SVGGElement>('[data-item], [data-opening], [data-protrusion], [data-decor], [data-wardrobe]')
    const id = target?.dataset.item ?? target?.dataset.opening ?? target?.dataset.protrusion
    drag.current = { decor:mounted.find(p=>p.item.id===target?.dataset.decor)?.item, item: items.find(o => o.id === id),
      wardrobe:target?.dataset.wardrobe, start: a, camera }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || !pointers.has(e.pointerId)) return
    const matrix = e.currentTarget.getScreenCTM()!
    const p = point(e, matrix)
    pointers.set(e.pointerId, p)
    const [a,b] = pointers.values()
    if (b && d.distance) {
      const centre = midpoint(a,b)
      const zoom = limit(d.camera.zoom * distance(a,b) / d.distance)
      setCamera({ zoom, x: centre.x - (d.start.x-d.camera.x)*zoom/d.camera.zoom,
        y: centre.y - (d.start.y-d.camera.y)*zoom/d.camera.zoom })
      return
    }
    const mm = 1 / (matrix.a * camera.zoom)
    if (!d.moved) {
      if (distance(p, d.start) * matrix.a < 3) return
      d.moved = true
      // Bring the moving item to the front without resizing the wall.
      const target = d.decor ?? d.item
      if (!preview && target) onSelect(target.id, 'drag')
    }
    const dx = (p.x-d.start.x) / camera.zoom, dy = (p.y-d.start.y) / camera.zoom
    if (d.decor && !preview) {
      const delta = rotatePoint(dx,0,direction(wall))
      const next = dragDecor(d.decor,project,walls,delta.x,delta.y,mm*12)
      next.y = d.decor.wallId ? Math.max(0,Math.round(d.decor.y-dy)) : d.decor.y
      onDecor(next)
      return
    }
    if (!d.item || preview) {
      setCamera({ ...camera, x: d.camera.x + dx*camera.zoom, y: d.camera.y + dy*camera.zoom })
      return
    }
    const item = { ...d.item, offsetMm: Math.round(d.item.offsetMm + dx) }
    if (item.kind === 'window' || (item.kind === 'unit' && item.mount === 'wall')) {
      item.bottomMm = Math.max(0, Math.round(item.bottomMm - dy))
    }
    if (item.kind === 'window' || item.kind === 'door') onOpeningChange(snapOpening(item, openings, mm * 12))
    else if (item.kind === 'protrusion') {
      const { id, wallId, offsetMm, widthMm, depthMm } = item
      onProtrusionChange({ id, wallId, offsetMm, widthMm, depthMm })
    } else onChange(snapItem(item, project.objects, snapRange(dx, mm), snapRange(dy, mm), wardrobeSpans(wardrobes,wall.id)))
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (d && !d.distance && !d.moved && e.type === 'pointerup') {
      const matrix = e.currentTarget.getScreenCTM()!
      if (distance(point(e, matrix), d.start) * matrix.a < 6) onSelect(d.decor?.id ?? d.item?.id ?? d.wardrobe ?? null)
    }
    pointers.delete(e.pointerId)
    drag.current = null
  }
  function zoomBy(factor: number) {
    const zoom = limit(camera.zoom * factor)
    setCamera({ zoom, x: w/2 - (w/2-camera.x)*zoom/camera.zoom, y: h/2 - (h/2-camera.y)*zoom/camera.zoom })
  }
  return <>
    <svg className="elevation drawing" role="group" aria-label={wall.id + ' fal'}
      viewBox={[-w*.06, -h*.1, w*1.12, h*1.24].join(' ')}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onWheel={e => zoomBy(Math.exp(-e.deltaY*.0015))}>
      <Materials/>
      <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.zoom})`}>
        <rect width={w} height={h} fill={project.display.wallColor} stroke="#8e938f" strokeWidth="6"/>
        <rect width={w} y={h} height="65" fill={project.display.floorColor} stroke="#9e8d75" strokeWidth="5"/>
        <g transform={`translate(0 ${h})`} pointerEvents="none">
          {[...kitchens].map(([id,kitchen]) =>
            <KitchenElevation key={id} kitchen={kitchen} wall={wall} red={colliding.has(id)}/>)}
        </g>
        {wardrobes.map(p => {
          const left = p.left.id === wall.id
          const x = left ? w-p.model.leftMm : p.inset
          const id = p.item.id
          return <g key={id} data-wardrobe={id} transform={`translate(${x} ${h-p.model.h})`}
            role="button" aria-label={p.model.nameHu} tabIndex={0} cursor="pointer"
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(id) } }}>
            <WardrobeFace model={p.model} left={left} red={colliding.has(id)} selected={id === selected}/>
          </g>
        })}
        {items.map(item => {
          const opening = item.kind === 'door' || item.kind === 'window'
          const bump = item.kind === 'protrusion'
          const box = opening ? { w: item.widthMm, h: item.heightMm, bottom: item.bottomMm, legs: 0 }
            : bump ? { w: item.widthMm, h, bottom: 0, legs: 0 } : dimensions(item, project.objects)
          const red = colliding.has(item.id)
          const panel = item.kind === 'topPanel'
          return <g key={item.id} transform={`translate(${item.offsetMm} ${h-box.h-box.bottom})`}
            data-item={opening || bump ? undefined : item.id} data-opening={opening ? item.id : undefined}
            data-protrusion={bump ? item.id : undefined} role="button" tabIndex={0} cursor={preview ? 'pointer' : 'grab'}
            aria-label={bump ? `Falkiugrás, ${cm(item.widthMm)} × ${cm(item.depthMm)} cm` :
              opening ? `${openingTitle(item)}, ${cm(box.w)} × ${cm(box.h)} cm` : article(panel ? item.article : item.frame).nameHu}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(item.id) } }}>
            {bump ? <>
              <rect x={Math.min(100,item.depthMm/5)} width={box.w} height={h} fill="#19273925"/>
              <rect width={box.w} height={h} fill={project.display.wallColor} stroke="#7d8794" strokeWidth="8"/>
              <path d={`M12 0V${h}`} stroke="white" opacity=".7" strokeWidth="14"/>
              {box.w >= 240 && <text x={box.w/2} y={h/2} fontSize={Math.min(78,box.w/6)} fontWeight="700"
                textAnchor="middle" fill="#435268">{cm(item.depthMm)} cm</text>}
            </> : opening ? <OpeningFace opening={item}/>
              : panel ? <rect width={box.w} height={box.h} fill={finish(article(item.article).finish).rgb} stroke="#413122" strokeWidth="3"/>
              : <Cabinet unit={item}/>}
            <rect width={box.w} height={box.h+box.legs} fill={red ? '#fa2032af' : 'transparent'}
              stroke={red ? '#de1721' : selected === item.id ? '#315ce8' : 'transparent'} strokeWidth={red || selected === item.id ? 3 : 0} vectorEffect="non-scaling-stroke"/>
            {panel && <line x2={box.w} y1={box.h/2} y2={box.h/2} stroke="transparent"
              strokeWidth="22" vectorEffect="non-scaling-stroke"/>}
          </g>
        })}
        {mounted.map(p=>{
          const x = rotatePoint(p.x-wall.start.x,p.y-wall.start.y,-direction(wall)).x
          const red = colliding.has(p.item.id)
          const angle = p.item.rotationDeg*Math.PI/180
          const a = Math.abs(Math.cos(angle))*p.w, b = Math.abs(Math.sin(angle))*p.d
          const projected = p.product?.plant ? Math.hypot(a,b) : a+b
          return <g key={p.item.id} data-decor={p.item.id} transform={`translate(${x-projected/2} ${h-p.bottom-p.h}) scale(${projected/p.w} 1)`}
            role="button" aria-label={decorName(p.item)} cursor={preview?'pointer':'grab'} tabIndex={0}
            onKeyDown={e=>{ if(e.key===' '||e.key==='Enter'){ e.preventDefault();onSelect(p.item.id) } }}>
            <DecorFace p={p}/>
            <rect width={p.w} height={p.h} fill={red?'#fa2032af':'transparent'} strokeWidth={3}
              stroke={red?'#de1721':selected===p.item.id?'#315ce8':'transparent'} vectorEffect="non-scaling-stroke"/>
          </g>
        })}
      </g>
    </svg>
    <div className="bottom-tools">
      <div className="tool-group">
        <button className="icon" aria-label="Kicsinyítés" onClick={() => zoomBy(.8)}><Minus/></button>
        <span>{Math.round(camera.zoom*100)}%</span>
        <button className="icon" aria-label="Nagyítás" onClick={() => zoomBy(1.25)}><Plus/></button>
        <button className="icon" aria-label="Nézet alaphelyzetbe" onClick={() => setCamera(origin)}><Maximize/></button>
      </div>
      <span className="hint">{wall.id} fal · {cm(w)} × {cm(h)} cm</span>
    </div>
  </>
}
