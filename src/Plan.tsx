import { straightModel } from './straightWardrobes'
import { CurtainPlan } from './CurtainDrawing'
import { cabinetFor } from './tvStands'
import { memo, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cm, finish } from './catalog'
import { itemArticle } from './model'
import { couchFootprints } from './geometry'
import { useDragFrame } from './useDragFrame'
import { protrusionPoints } from './floorGeometry'
import { degrees as deg, heading as angle, movableItem, planItems, planObstacles, rotatedBounds, slideAssembly, slideOpening } from './planGeometry'
import { openingFinishes, openingLayout, openingTitle } from './openings'
import { dragDecor, isCeiling, outline, type PlacedDecor } from './decor'
import { nextLayer, planLayers } from './planSelection'
import { DecorPlan, LampBeams } from './DecorDrawing'
import { KitchenPlan } from './KitchenPlan'
import type { Kitchens } from './kitchenLayouts'
import { placedWardrobes, wardrobeSpans } from './wardrobes'
import type { Decor, Couch, Item, Opening, Point, Project, Protrusion, Wall } from './types'

const narrow = () => window.matchMedia('(max-width: 760px)').matches
const coords = (pts: Point[]) => pts.map(p => p.x + ',' + p.y).join(' ')
const angleLabel = new Intl.NumberFormat('hu-HU',{ maximumFractionDigits:1 })

export function bounds(walls: Wall[]) {
  const x = walls.map(w => w.start.x), y = walls.map(w => w.start.y)
  const left = Math.min(...x), top = Math.min(...y)
  return { left, top, width: Math.max(...x) - left, height: Math.max(...y) - top }
}

function PlanOpening({ opening, room, wall, px, red, select, start }: {
  opening: Opening; room: Project['room']; wall: Wall; px: number; red: boolean; select: () => void; start: (e: PointerEvent) => void
}) {
  const { widthMm: w } = opening
  const { panes } = openingLayout(opening)
  const ink = red ? '#bf172d' : '#37566b'
  const glass = red ? '#ff8791' : '#b5e3f7'
  const radius = w / panes.length
  return <g transform={`translate(${wall.start.x} ${wall.start.y}) rotate(${deg(angle(wall))}) translate(${opening.offsetMm} 0)`}
    cursor="grab" onPointerDown={start} onClick={e => { if (!e.detail) select() }}>
    {opening.kind === 'door' && panes.map(hinge =>
      <g key={hinge} transform={`translate(${hinge === 'right' ? w : 0} 0) scale(${hinge === 'right' ? -1 : 1} ${opening.swing === 'in' ? 1 : -1})`}>
        <path data-door-swing={opening.id} d={`M${radius} 0 A${radius} ${radius} 0 0 1 0 ${radius}`}
          stroke={ink} strokeWidth={px*1.35} strokeDasharray={`${4*px} ${2*px}`} fill="none"/>
        <rect width={px*4} height={radius} fill={opening.glass ? glass : openingFinishes[opening.finish].rgb}
          stroke={ink} strokeWidth={px*1.5}/>
      </g>)}
    <g data-opening={opening.id} role="button" aria-label={`${openingTitle(opening)}, ${wall.id} fal`} tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select() } }}>
      <rect y={-13*px} width={w} height={29*px} fill="transparent"/>
      {opening.kind === 'window' ? <>
        {opening.curtains && <g transform={`translate(${-opening.offsetMm} 0)`}>
          <CurtainPlan opening={opening} room={room} red={red} px={px}/>
        </g>}
        <rect width={w} height={8.5*px} y={-8.5*px} fill={glass} stroke={ink} strokeWidth={px*1.5}/>
        <path d={`M0 ${-4.25*px}H${w}`} stroke={ink} strokeWidth={px}/>
        {panes.slice(1).map((_,i) => <path key={i} d={`M${(i+1)*radius} 0v${-8.5*px}`} stroke={ink} strokeWidth={px*3}/>)}
      </> : <>
        <rect width={w} y={-9*px} height={9*px} fill={red ? '#fb4853' : '#fcfcfb'}/>
        <path d={`M0 0v${-9*px} M${w} 0v${-9*px}`} stroke={ink} strokeWidth={px*3}/>
      </>}
    </g>
  </g>
}

const PlanItem = memo(function PlanItem({ item, points, red, selected, preview }: {
  item:Item; points:string; red:boolean; selected:boolean; preview:boolean
}) {
  const part = itemArticle(item)
  const suspended = item.kind === 'unit' && item.mount === 'wall'
  return <g tabIndex={0} role="button" aria-label={part.nameHu} data-object={item.id}
    style={{ cursor: !preview && item.kind !== 'topPanel' && !suspended ? 'grab' : 'pointer' }}>
    <polygon points={points}
      fill={red ? '#fb4853' : item.kind==='stand' || item.kind==='cabinet' ? cabinetFor(item)!.topColor :
        item.kind==='straight' ? straightModel(item).rgb : finish(part.finish).rgb} fillOpacity={item.kind === 'topPanel' ? .8 : 1}
      stroke={red ? '#c61426' : selected ? '#315ce8' : '#697483'}
      strokeDasharray={suspended ? '6 3' : undefined}
      vectorEffect="non-scaling-stroke" strokeWidth={selected ? 3.5 : 1.5}/>
  </g>
})

const PlanWardrobe = memo(function PlanWardrobe({ wardrobe, red, selected }: {
  wardrobe: ReturnType<typeof placedWardrobes>[number]; red:boolean; selected:boolean
}) {
  const { item, model, outline, bases } = wardrobe
  const ink = red ? '#c61426' : selected ? '#315ce8' : '#697483'
  return <g tabIndex={0} role="button" aria-label={model.nameHu} data-wardrobe={item.id} cursor="pointer">
    <polygon points={coords(outline)} fill={red ? '#fb4853' : model.rgb} stroke={ink}
      strokeWidth={selected ? 3.5 : 1.5} vectorEffect="non-scaling-stroke"/>
    <polyline points={coords([bases[1][0],outline[3]])} stroke="#0004" pointerEvents="none"
      strokeWidth="1" vectorEffect="non-scaling-stroke"/>
    <polyline points={coords(outline.slice(2,5))} fill="none" stroke={ink} pointerEvents="none"
      strokeWidth={selected ? 4 : 3} vectorEffect="non-scaling-stroke"/>
  </g>
})

type Props = {
  lighting: boolean; kitchens: Kitchens
  placed:PlacedDecor[]; project: Project; walls: Wall[]; selected: string | null; colliding: Set<string>
  onSelect: (id: string | null, gesture?: 'drag') => void; onWall: (id: string) => void; onMove: (couch: Couch) => void
  onOpening: (id: string) => void; onProtrusionChange: (p: Protrusion) => void; preview: boolean
  rotation: number; aligning: boolean; onAlign: (wall: Wall) => void
  onDecor: (item:Decor) => void
  onSlide: (objects: Item[]) => void; onOpeningMove: (o: Opening) => void
  layer: (px: number, kitchenDrawings: ReactNode) => ReactNode; overlay: (px: number) => ReactNode
}

export function Plan({ lighting, kitchens, placed, project, walls, colliding, selected, onSelect, onWall, onMove, onOpening,
  layer, overlay, onProtrusionChange, preview, rotation, aligning, onAlign, onDecor, onSlide, onOpeningMove }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 650 })
  const world = useRef<SVGGElement>(null)
  type Drag = { pointerId:number; start:Point; matrix:DOMMatrix; fit:ReturnType<typeof rotatedBounds>; target:Target }
  type Target = { type:'couch'; rotate:boolean; original:Couch }
    | { type:'decor'; original:Decor; center:Point; rotate:boolean }
    | { type:'bump'; resize:boolean; original:Protrusion }
    | { type:'opening'; original:Opening }
    | { type:'wardrobe'; original:{id:string} }
    | { type:'item'; original:Item; assembly:ReturnType<typeof movableItem> }
  const [drag,setDrag] = useState<Drag | null>(null)
  const last = useRef<Point | null>(null)
  const frame = useDragFrame()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const { couch, objects } = project
  const protrusions = project.room.protrusions ?? []
  const openings = project.room.openings ?? []
  const items = useMemo(() => planItems(objects,walls),[objects,walls])
  const wardrobes = useMemo(() => placedWardrobes(project,walls),[project.wardrobes,walls])
  const visible = useMemo(() => lighting ? placed : placed.filter(p => !isCeiling(p.item)), [lighting,placed])
  const objectAt = (target: EventTarget) => {
    const data = (target as Element).closest<SVGGElement>('[data-object],[data-wardrobe]')?.dataset
    return data?.object ?? data?.wardrobe
  }
  const { points: perimeter, outward } = useMemo(() => planObstacles(project.room,walls),
    [walls,project.room.protrusions,project.room.openings])
  // A fixed transform keeps the pointer anchored while an item crosses a wall.
  const { left, top, width, height } = useMemo(() => drag?.fit ?? rotatedBounds([
    ...perimeter,...couchFootprints(couch).flat(),...items.flatMap(item => item.points), ...visible.flatMap(p => outline(p)),
    ...wardrobes.flatMap(p => p.outline),
  ],rotation), [drag,perimeter,couch,items,visible,wardrobes,rotation])
  const px = Math.max(width / Math.max(100, size.w-154), height / Math.max(100, size.h-128))
  const { shape: s, xMm, yMm, rotationDeg } = couch
  const { widthMm: w, depthMm: d, chaiseWidthMm: cw, chaiseDepthMm: cd, armWidthMm: arm } = s
  const back = s.seatDepthMm ? d - s.seatDepthMm : arm
  const returnLength = s.sideBackLengthMm ?? d
  const red = colliding.has('couch')
  const point = (e: PointerEvent,matrix:DOMMatrix) => new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix)
  function start(e: PointerEvent, target: Target) {
    if (drag || !e.isPrimary || e.button !== 0 || aligning) return
    e.stopPropagation()
    const active = selected && placed.find(p=>p.item.id===selected)
    if (active && target.type!=='opening' && !('rotate' in target && target.rotate) &&
      !(target.type==='bump' && target.resize) && planLayers(e.clientX,e.clientY).includes(selected)) {
      target={type:'decor',original:active.item,center:active,rotate:false}
    }
    ref.current!.setPointerCapture(e.pointerId)
    const matrix = world.current!.getScreenCTM()!.inverse()
    setDrag({ target, start:point(e,matrix), matrix, pointerId:e.pointerId, fit:{left,top,width,height} })
    last.current = null
  }
  function release(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId || (e.type === 'lostpointercapture' && e.target !== e.currentTarget)) return
    setDrag(null)
    if (e.type !== 'pointerup') return frame.cancel()
    move(e)
    frame.flush()
    const { target } = drag
    if (target.type === 'opening') {
      if (!last.current) onOpening(target.original.id)
    } else if (!last.current) {
      onSelect(nextLayer(e.clientX,e.clientY,selected) ?? (target.type === 'couch' ? 'couch' : target.original.id))
    } else if (!narrow() && target.type !== 'item' && target.type !== 'wardrobe') {
      onSelect(target.type === 'couch' ? 'couch' : target.original.id,'drag')
    }
  }
  function move(e: PointerEvent) {
    if (!drag || drag.pointerId !== e.pointerId) return
    const p = point(e,drag.matrix)
    if (last.current?.x === p.x && last.current.y === p.y) return
    if (!last.current && Math.hypot(p.x-drag.start.x,p.y-drag.start.y) < 3*px) return
    last.current = p
    frame.queue(() => reposition(drag,p))
  }
  function reposition({ start:a,target }:Drag,p:Point) {
    const dx = p.x-a.x, dy = p.y-a.y
    if (preview || target.type === 'wardrobe') return
    if (target.type === 'couch') {
      const o = target.original
      if (target.rotate) {
        const diff = deg(Math.atan2(p.y-o.yMm,p.x-o.xMm)-Math.atan2(a.y-o.yMm,a.x-o.xMm))
        onMove({ ...o, rotationDeg:(o.rotationDeg+diff+720)%360 })
      } else onMove({ ...o, xMm:Math.round(o.xMm+dx), yMm:Math.round(o.yMm+dy) })
      return
    }
    if (target.type === 'decor') {
      const { original,center:c } = target
      if (target.rotate) {
        const angle = deg(Math.atan2(p.y-c.y,p.x-c.x)-Math.atan2(a.y-c.y,a.x-c.x))
        onDecor({ ...original, rotationDeg: (original.rotationDeg+angle+720)%360 })
      } else onDecor(dragDecor(original,project,walls,dx,dy,12*px))
      return
    }
    const wall = walls.find(w => w.id === target.original.wallId)!
    const ux = (wall.end.x-wall.start.x)/wall.lengthMm, uy = (wall.end.y-wall.start.y)/wall.lengthMm
    const distance = dx*ux+dy*uy
    if (target.type === 'bump') {
      const o = target.original
      onProtrusionChange(target.resize ?
        { ...o, depthMm:Math.max(1,Math.round(o.depthMm-dx*uy+dy*ux)) } :
        { ...o, offsetMm:Math.round(o.offsetMm+distance) })
    } else if (target.type === 'opening') {
      onOpeningMove(slideOpening(target.original,openings,distance,12*px))
    } else if (target.assembly) {
      onSlide(slideAssembly(target.assembly,objects,distance,px,wardrobeSpans(wardrobes,wall.id)))
    }
  }
  function decoration(p:PlacedDecor) {
    return <DecorPlan key={p.item.id} p={p} red={colliding.has(p.item.id)} selected={p.item.id===selected}
      px={px} preview={preview} start={(e,rotate)=>start(e,{type:'decor',original:p.item,center:p,rotate})}
      select={()=>onSelect(p.item.id)}/>
  }
  const points = coords(walls.map(w => w.start))
  const drawings = [...kitchens].map(([id,kitchen]) =>
    <KitchenPlan key={id} kitchen={kitchen} red={colliding.has(id)} px={px}/>)
  const lamps = lighting ? placed.filter(p => p.item.kind === 'lamp') : []
  const activeLamp = lamps.find(p => p.item.id === selected)
  const viewW = size.w * px, viewH = size.h * px
  return <svg ref={ref} className={'drawing plan'+(aligning ? ' aligning' : '')} role="group" aria-label="Alaprajz"
    viewBox={[left+(width-viewW)/2, top+(height-viewH)/2, viewW, viewH].join(' ')}
    onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onPointerDown={e => { if (e.target === e.currentTarget) onSelect(null) }}>
    <defs>
      <pattern id="wall-hatch" width={px*7} height={px*7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line y2={px*7} stroke="#435268" strokeOpacity=".36" strokeWidth={px*2}/>
      </pattern>
    </defs>
    <g data-plan-world="" ref={world} transform={`rotate(${rotation})`}>
    <polygon points={points} fill="white" stroke="#435268" strokeWidth={px*17} strokeLinejoin="miter"/>
    <polygon points={points} fill="#fcfcfb" onPointerDown={() => onSelect(null)}/>
    {!aligning && !lighting && layer(px,drawings)}
    {walls.map((wall,i) => {
      const a = angle(wall), b = angle(walls[(i+1)%walls.length])
      const end = wall.end, middle = b + wall.angleDeg / 360 * Math.PI
      const marking = wardrobes.some(p => p.left.id === wall.id) ? -35 : 46
      const offset = px*36 + (outward.get(wall.id) ?? 0)
      const x = (wall.start.x+end.x)/2 + Math.sin(a)*offset
      const y = (wall.start.y+end.y)/2 - Math.cos(a)*offset
      const choose = () => aligning ? onAlign(wall) : onWall(wall.id)
      return <g key={wall.id} className="wall-label" role={lighting ? undefined : 'button'} aria-label={wall.id + ' fal'}
        tabIndex={lighting ? undefined : 0} pointerEvents={lighting ? 'none' : undefined}
        onClick={lighting ? undefined : choose}
        onKeyDown={e => { if (!lighting && (e.key === 'Enter' || e.key === ' ')) choose() }}>
        <line x1={wall.start.x} y1={wall.start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth={px*25}/>
        <g transform={`translate(${x},${y}) rotate(${deg(a) + (Math.cos(a+rotation*Math.PI/180)<-.01 ? 180 : 0)}) scale(${px})`}>
          <rect x="-63" y="-22" width="126" height="44" rx="12" fill="transparent"/>
          <rect className="marker" x="-54" y="-15" width="30" height="30" rx="9" fill="#315ce8"/>
          <text x="-39" y="5" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">{wall.id}</text>
          <text x="-15" y="5" fill="#273346" fontSize="14" fontWeight="700">{cm(wall.lengthMm)} cm</text>
        </g>
        <g transform={`translate(${end.x},${end.y}) scale(${px})`}>
          <path d={`M${-17*Math.cos(a)},${-17*Math.sin(a)} A17 17 0 0 0 ${17*Math.cos(b)} ${17*Math.sin(b)}`}
            stroke="#a1acb9" strokeWidth="1.5" fill="none"/>
          <text transform={`translate(${Math.cos(middle)*marking} ${Math.sin(middle)*marking}) rotate(${-rotation})`} y="4" fill="#5a677c" fontSize="12" textAnchor="middle"
            fontWeight="600">{angleLabel.format(wall.angleDeg)}°</text>
        </g>
      </g>
    })}
    <g className="plan-content" pointerEvents={aligning || lighting ? 'none' : undefined}
      style={lighting ? { interactivity:'inert' } : undefined} opacity={lighting ? .2 : undefined}>
    {(lighting || aligning) && drawings}
    {placed.filter(p=>p.item.kind==='rug').map(decoration)}
    {protrusions.map(p => {
      const hit = colliding.has(p.id)
      const points = coords(protrusionPoints(p,walls))
      const stroke = hit ? '#c61426' : p.id === selected ? '#315ce8' : '#435268'
      return <g key={p.id} data-protrusion={p.id} role="button" tabIndex={0} aria-label={`Falkiugrás, ${p.wallId} fal`}
        cursor={preview ? 'pointer' : 'grab'} onPointerDown={e => start(e,{type:'bump',original:p,resize:false})}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onSelect(p.id) }}>
        <polygon points={points} fill={hit ? '#fb4853' : project.display.wallColor}
          stroke={stroke} strokeWidth={px*(selected === p.id ? 4 : 2)}/>
        <polygon points={points} fill="url(#wall-hatch)" pointerEvents="none"/>
      </g>
    })}
    {[...openings].sort((a,b) => a.bottomMm-b.bottomMm || a.heightMm-b.heightMm).map(o => <PlanOpening key={o.id} opening={o} room={project.room} wall={walls.find(w => w.id === o.wallId)!}
      px={px} red={colliding.has(o.id)} start={e => start(e,{type:'opening', original:o})} select={() => onOpening(o.id)}/>)}
    <g onPointerDown={e => {
        const id = objectAt(e.target)
        if (!id) return
        const original = objects.find(o => o.id === id)
        if (original) start(e,{type:'item',original,assembly:movableItem(original,objects)})
        else start(e,{type:'wardrobe',original:{id}})
      }}
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        const id = objectAt(e.target)
        if (id) onSelect(id)
      }}
      onClick={e => { if (!e.detail && objectAt(e.target)) onSelect(objectAt(e.target)!) }}>
      {[
        ...items.map(({item,points,box}) => ({ top:box.bottom+box.h, node:<PlanItem key={item.id} item={item}
          points={coords(points)} red={colliding.has(item.id)} selected={item.id === selected} preview={preview}/> })),
        ...wardrobes.map(p => ({ top:p.model.h, node:<PlanWardrobe key={p.item.id} wardrobe={p}
          red={colliding.has(p.item.id)} selected={p.item.id === selected}/> })),
        ...visible.filter(({item})=>item.kind!=='rug' && (!lighting || item.kind!=='lamp'))
          .map(p=>({top:p.bottom+p.h,node:decoration(p)})),
      ].sort((a,b)=>a.top-b.top).map(layer=>layer.node)}
    </g>
    {!couch.removed && <g transform={`translate(${xMm},${yMm}) rotate(${rotationDeg}) translate(${-w/2},${-cd/2})`}
      role="button" tabIndex={0} aria-label="Kanapé" className="sofa" onPointerDown={e => start(e,{type:'couch',original:couch,rotate:false})}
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
      {!preview && selected === 'couch' && <g transform={`translate(${w/2},${-px*37}) scale(${px})`}
        aria-label="Szabad forgatás" role="button" onPointerDown={e => start(e,{type:'couch',original:couch,rotate:true})}>
        <path d="M0 12V37" stroke="#315ce8" strokeWidth="2"/>
        <circle r="19" fill="white" stroke="#315ce8" strokeWidth="2"/>
        <path d="M7 1A7.5 7.5 0 1 1 5 -5L8 -2M8 -8V-2H2" stroke="#315ce8" strokeWidth="2" fill="none"/>
      </g>}
    </g>}
    {!preview && protrusions.filter(p => p.id === selected).map(p => {
      const [,,a,b] = protrusionPoints(p,walls)
      const rotation = deg(angle(walls.find(w => w.id === p.wallId)!))
      return <g key={p.id} data-depth={p.id} cursor="move" onPointerDown={e => start(e,{type:'bump',original:p,resize:true})}
        transform={`translate(${(a.x+b.x)/2} ${(a.y+b.y)/2}) rotate(${rotation}) scale(${px})`}>
        <circle r="14" fill="white" stroke="#315ce8" strokeWidth="2"/>
        <path d="M0 -8V8 M-4 -4L0 -8L4 -4 M-4 4L0 8L4 4" stroke="#315ce8" strokeWidth="2" fill="none"/>
      </g>
    })}
    </g>
    {!aligning && !lighting && overlay(px)}
    {activeLamp && activeLamp.item.on !== false && <>
      <clipPath id="lamp-floor"><polygon points={points}/></clipPath>
      <g clipPath="url(#lamp-floor)"><LampBeams p={activeLamp} px={px}/></g>
    </>}
    {lamps.map(decoration)}
    </g>
  </svg>
}
