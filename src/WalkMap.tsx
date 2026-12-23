import { Map, Maximize2, Minimize2, Minus, UserRound } from 'lucide-react'
import { memo, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { degrees, heading, rotatedBounds } from './planGeometry'
import { kitchenFor } from './kitchen'
import { outline } from './decor'
import { radius } from './walkGeometry'
import { facing, invalidPosition, startPose, type WalkSpace } from './walkMotion'
import type { Point, Room, WalkBridge, WalkPose, Wall } from './types'

type MapProps = {
  walls: Wall[]; room: Room; space: WalkSpace; rotationDeg: number
  centre: Point; eyeMm: number; showAreas: boolean
  place: (pose: WalkPose) => void; notice: (message: string) => void
  bridge?: WalkBridge
}
const coords = (points: Point[]) => points.map(p => p.x+','+p.y).join(' ')

const Floor = memo(function Floor({ walls, room, space, showAreas, scale }: Pick<MapProps,'walls'|'room'|'space'|'showAreas'> & {scale: number}) {
  const starts = walls.map(w => w.start)
  return <>
    <polygon points={coords(starts)} fill="#fcfcfb" stroke="#455369" strokeWidth={scale*2} strokeLinejoin="round"/>
    {space.rugs.map(p=><polygon key={p.item.id} points={coords(outline(p))} fill={p.product?.rgb}/>)}
    {showAreas && room.areas?.map(a => !kitchenFor(a,room,walls) && <polygon key={a.id} points={coords(a.points)} fill={a.color} opacity=".35"/>)}
    {room.openings?.map(o => {
      const wall = walls.find(w => w.id === o.wallId)!
      return <g key={o.id} transform={`translate(${wall.start.x} ${wall.start.y}) rotate(${degrees(heading(wall))})`}>
        <rect x={o.offsetMm} y={-scale} width={o.widthMm} height={scale*2} fill={o.kind === 'door' ? '#fff' : '#89cbea'}/>
        <line x1={o.offsetMm} x2={o.offsetMm+o.widthMm} stroke={o.kind === 'door' ? '#a68862' : '#447ca6'} strokeWidth={scale*.6}/>
      </g>
    })}
    {space.bumps.map((points,i) => <polygon key={i} points={coords(points)} fill="#8794a7" stroke="#455369" strokeWidth={scale}/>)}
    {space.couch.map((points,i) => <polygon key={i} points={coords(points)} fill="#a3b8b2" stroke="#647f7a" strokeWidth={scale*.6}/>)}
    {space.furniture.map(({ corners,overhead },i) => <polygon key={i} points={coords(corners)}
      fill={overhead ? 'none' : '#cdd5e2'} stroke="#6e8098" strokeWidth={scale*.6} strokeDasharray={overhead ? scale*2 : undefined}/>)}
  </>
})

type Marker = { size: number; rotationDeg: number; aspect: number; source: WalkPose | WalkBridge; valid?: boolean }
function Person({ source, size, rotationDeg, aspect, valid = true }: Marker) {
  const colour = valid ? '#315ce8' : '#d0273b'
  const marker = useRef<SVGGElement>(null)
  const direction = useRef<SVGGElement>(null)
  const cone = useRef<SVGPathElement>(null)
  // Keep the marker in sync with the camera without a React render per movement sample.
  useLayoutEffect(() => {
    let prev: WalkPose | undefined
    function sync() {
      const pose = 'getPose' in source ? source.getPose() : source
      if (pose.x !== prev?.x || pose.y !== prev?.y) {
        marker.current!.setAttribute('transform',`translate(${pose.x} ${pose.y}) scale(${size})`)
      }
      if (pose.yawDeg !== prev?.yawDeg) direction.current!.setAttribute('transform',`rotate(${pose.yawDeg})`)
      if (pose.fovDeg !== prev?.fovDeg) {
        const half = Math.atan(aspect*Math.tan(pose.fovDeg*Math.PI/360))
        const x = 4*Math.cos(half), y = 4*Math.sin(half)
        cone.current!.setAttribute('d',`M0 0 L${x} -${y} A4 4 0 0 1 ${x} ${y} Z`)
      }
      prev = pose
    }
    sync()
    if ('subscribe' in source) return source.subscribe(sync)
  },[source,size,aspect])
  return <g data-walk-person="" ref={marker} pointerEvents="none">
    <g ref={direction}>
      <path ref={cone} fill={colour} fillOpacity=".22"/>
      <path d="M1 -.45 L1.8 0 L1 .45 Z" fill={colour}/>
    </g>
    <circle r="1" fill={colour} stroke="white" strokeWidth=".15"/>
    <g transform={`rotate(${-rotationDeg})`}><UserRound x="-.62" y="-.62" width="1.24" height="1.24" color="white"/></g>
  </g>
}

function FloorMap({ room, walls, space, rotationDeg, centre, eyeMm, bridge, showAreas, place, notice }: MapProps) {
  const world = useRef<SVGGElement>(null)
  const drag = useRef<{ id: number; start: Point; client: Point } | null>(null)
  const [preview,setPreview] = useState<WalkPose>()
  const [aspect,setAspect] = useState(1)
  useLayoutEffect(() => {
    const stage = world.current!.closest('.stage')!
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (height) setAspect(width/height)
    })
    observer.observe(stage)
    return () => observer.disconnect()
  },[])
  const { left, top, width, height } = rotatedBounds(walls.map(w => w.start),rotationDeg)
  const extent = Math.max(width,height), pad = extent*.06, scale = extent/(bridge ? 80 : 155)
  function point(e: PointerEvent<SVGSVGElement>) {
    const matrix = world.current!.getScreenCTM()!
    const { x, y } = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    return { x, y }
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button || drag.current) return
    notice('')
    bridge?.stop()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id:e.pointerId, start:point(e), client:{ x:e.clientX, y:e.clientY } }
    move(e)
  }
  function move(e: PointerEvent<SVGSVGElement>, final = false) {
    const gesture = drag.current
    if (gesture ? gesture.id !== e.pointerId : bridge) return
    const target = point(e)
    if (bridge) {
      if (space.canStand(target)) bridge.change(target,final)
      else if (final) {
        bridge.stop()
        notice(invalidPosition)
      }
      return
    }
    const pose = startPose(gesture?.start ?? target,eyeMm,centre)
    if (gesture && Math.hypot(e.clientX-gesture.client.x,e.clientY-gesture.client.y) > 5) pose.yawDeg = facing(pose,target)
    setPreview(pose)
    if (final) {
      if (space.canStand(pose)) place(pose)
      else notice(invalidPosition)
    }
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== e.pointerId) return
    if (e.type === 'pointerup') move(e,true)
    else bridge?.stop()
    drag.current = null
    setPreview(undefined)
  }

  return <svg className="walk-floor" data-walk-placement={bridge ? undefined : ''} data-walk-map={bridge ? '' : undefined}
    role="img" aria-label={bridge ? 'A nézőpont helye az alaprajzon' : 'Nézőpont elhelyezése az alaprajzon'}
    viewBox={`${left-pad} ${top-pad} ${width+pad*2} ${height+pad*2}`}
    onPointerDown={down} onPointerMove={e => move(e)} onPointerUp={end} onPointerCancel={end}
    onLostPointerCapture={end} onPointerLeave={() => { if (!drag.current) setPreview(undefined) }}>
    <g ref={world} data-walk-world="" transform={`rotate(${rotationDeg})`}>
      <Floor walls={walls} room={room} space={space} showAreas={showAreas} scale={scale}/>
      {bridge ? <Person source={bridge} size={extent*.045} rotationDeg={rotationDeg} aspect={aspect}/> :
        preview && <Person source={preview} size={radius} rotationDeg={rotationDeg} aspect={aspect} valid={space.canStand(preview)}/>}
    </g>
  </svg>
}

export function WalkMap(props: MapProps) {
  const [mode,setMode] = useState<'small'|'large'|'hidden'>('small')
  if (!props.bridge) return <div className="walk-placement">
    <div><h2>Helyezd el a nézőpontot</h2><p>Koppints egy szabad pontra, vagy húzd a kívánt irányba.</p></div>
    <FloorMap {...props}/>
  </div>
  if (mode === 'hidden') return <button className="icon walk-open-map" title="Térkép megjelenítése"
    aria-label="Térkép megjelenítése" onClick={() => setMode('small')}><Map/></button>
  const large = mode === 'large'
  const title = large ? 'Térkép kicsinyítése' : 'Térkép nagyítása'
  return <div className={'walk-map'+(large ? ' large' : '')}>
    <div className="row">Alaprajz
      <button className="icon" title={title} aria-label={title} onClick={() => setMode(large ? 'small' : 'large')}>
        {large ? <Minimize2/> : <Maximize2/>}
      </button>
      <button className="icon" title="Térkép elrejtése" aria-label="Térkép elrejtése" onClick={() => setMode('hidden')}><Minus/></button>
    </div>
    <FloorMap {...props}/>
  </div>
}
