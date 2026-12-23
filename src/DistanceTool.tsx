import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Magnet, RotateCcw, X } from 'lucide-react'
import { cm } from './catalog'
import type { PlacedDecor } from './decor'
import type { CameraControls } from './Room3D'
import { measureDistance, planEdges, snapToEdges, wallEdges, type RulerPoint } from './ruler'
import type { Project, Wall } from './types'
import './DistanceTool.css'

const drawings = {
  plan: '[data-plan-world]',
  wall: '[data-elevation-world]',
  placement: '[data-walk-placement] [data-walk-world]',
}
type Props = {
  mode: keyof typeof drawings | 'scene'
  camera: RefObject<CameraControls | null>
  project: Project
  walls: Wall[]
  wall: Wall
  placed: PlacedDecor[]
  lighting: boolean
  close: () => void
}

export default function DistanceTool({mode,camera,project,walls,wall,placed,lighting,close}:Props) {
  const overlay = useRef<SVGSVGElement>(null)
  const [points,setPoints] = useState<RulerPoint[]>([])
  const [miss,setMiss] = useState(false)
  const [snap,setSnap] = useState(true)
  const paths = useMemo(() => {
    if (mode === 'scene' || !snap) return []
    return mode === 'wall' ? wallEdges(project,walls,wall,placed) : planEdges(project,walls,placed,lighting)
  }, [mode,snap,project,walls,wall,placed,lighting])

  useLayoutEffect(() => {
    const stage = overlay.current!.parentElement!
    const flat = mode === 'plan' || mode === 'placement'
    let start: PointerEvent | undefined
    function down(e:PointerEvent) {
      const target = e.target as Element
      if (!target.closest('svg.drawing,[data-walk-placement],.scene-host canvas')) return
      start = e.isPrimary && e.button === 0 ? e : undefined
      if (flat) {
        stage.setPointerCapture(e.pointerId)
        e.stopPropagation()
      }
    }
    function move(e:PointerEvent) {
      if (start && start.pointerId === e.pointerId && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY) >= 4) start = undefined
    }
    function pick(x:number,y:number) {
      if (mode === 'scene') {
        const rect = stage.querySelector('canvas')?.getBoundingClientRect()
        if (rect) return camera.current?.ruler()?.pick((x-rect.left)/rect.width,(y-rect.top)/rect.height)
        return
      }
      const matrix = stage.querySelector<SVGGElement>(drawings[mode])?.getScreenCTM()
      if (!matrix) return
      const local = new DOMPoint(x,y).matrixTransform(matrix.inverse())
      const point = snapToEdges(local,paths,9/Math.hypot(matrix.a,matrix.b))
      return {x:point.x,y:point.y,z:0}
    }
    function up(e:PointerEvent) {
      move(e)
      if (!start || e.pointerId !== start.pointerId) return
      start = undefined
      if (e.type !== 'pointerup') return
      const point = pick(e.clientX,e.clientY)
      setMiss(!point)
      if (point) setPoints(old => old.length === 1 ? [old[0],point] : [point])
    }
    function click(e:MouseEvent) {
      if ((e.target as Element).closest('svg.drawing,[data-walk-placement]')) e.stopPropagation()
    }
    const controller = new AbortController()
    const options = {capture:true,signal:controller.signal}
    stage.addEventListener('pointerdown',down,options)
    stage.addEventListener('pointermove',move,options)
    stage.addEventListener('pointercancel',up,options)
    stage.addEventListener('pointerup',up,options)
    stage.addEventListener('click',click,options)
    window.addEventListener('keydown',e => { if (e.key === 'Escape') close() },options)
    return () => controller.abort()
  }, [camera,close,mode,paths])

  // Follow the camera without picking surfaces again or re-rendering the editor.
  useLayoutEffect(() => {
    if (!points.length) return
    const svg = overlay.current!
    const stage = svg.parentElement!
    const world = mode === 'scene' ? null : stage.querySelector<SVGGElement>(drawings[mode])
    const canvas = mode === 'scene' ? stage.querySelector('canvas') : null
    const ruler = canvas ? camera.current?.ruler() : undefined
    const pins = svg.querySelectorAll<SVGGElement>('.ruler-mark')
    const line = svg.querySelector('path')!
    function draw() {
      const origin = svg.getBoundingClientRect()
      const matrix = world?.getScreenCTM()
      const rect = canvas?.getBoundingClientRect()
      const positions = points.map((point,i) => {
        const projected = ruler?.project(point)
        const pos = matrix ? new DOMPoint(point.x,point.y).matrixTransform(matrix) :
          projected && rect && {x:rect.left+projected.x*rect.width,y:rect.top+projected.y*rect.height}
        pins[i].style.display = pos ? '' : 'none'
        if (!pos) return
        const coords = (pos.x-origin.left)+','+(pos.y-origin.top)
        pins[i].setAttribute('transform','translate('+coords+')')
        return coords
      })
      const [a,b] = positions
      line.setAttribute('d',a && b ? 'M'+a+'L'+b : '')
    }
    draw()
    if (ruler) ruler.redraw = draw
    const resize = new ResizeObserver(draw)
    resize.observe(stage)
    const pan = new MutationObserver(draw)
    if (world) {
      pan.observe(world,{attributeFilter:['transform']})
      pan.observe(world.ownerSVGElement!,{attributeFilter:['viewBox']})
    }
    return () => {
      line.setAttribute('d','')
      resize.disconnect()
      pan.disconnect()
      if (ruler) ruler.redraw = undefined
    }
  }, [points,camera,mode])

  const complete = points.length === 2
  return <>
    <svg ref={overlay} className="ruler-overlay" aria-hidden="true">
      <defs><path id="measurement-line" fill="none"/></defs>
      <use href="#measurement-line" stroke="white" strokeWidth="5"/>
      <use href="#measurement-line" stroke="currentColor" strokeWidth="2"/>
      {points.map((_,i) => <g key={i} className="ruler-mark">
        <circle r="6" fill="currentColor" stroke="white" strokeWidth="2"/>
        <circle r="1.5" fill="white"/>
      </g>)}
    </svg>
    <div className="ruler-tools tool-group" role="group" aria-label="Mérőeszköz">
      {mode !== 'scene' && <button className="icon" title="Illesztés élekhez" aria-label="Illesztés élekhez"
        aria-pressed={snap} onClick={() => setSnap(!snap)}><Magnet/></button>}
      <output role="status" aria-label="Távolság" className={complete && !miss ? 'distance' : ''}>
        {miss ? 'Koppints egy felületre' : complete ? cm(measureDistance(points[0],points[1]))+' cm' :
          points.length ? 'Jelöld ki a végpontot' : 'Jelöld ki a kezdőpontot'}
      </output>
      <button className="icon" aria-label="Új mérés" title="Új mérés" disabled={!points.length && !miss}
        onClick={() => {setPoints([]); setMiss(false)}}><RotateCcw/></button>
      <button className="icon" aria-label="Mérés bezárása" title="Mérés bezárása" onClick={close}><X/></button>
    </div>
  </>
}
