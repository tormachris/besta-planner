import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { cm } from './catalog'
import { cornerKey, solveRoom, wallId } from './geometry'
import { protrusionPoints, resizeProtrusions, usableFloorArea } from './floorGeometry'
import { bounds } from './Plan'
import type { Room, Wall } from './types'
import './RoomSetup.css'

type Props = {
  initial: Room
  isNew: boolean
  minWalls: number
  onSave: (room: Room, walls: Wall[]) => void
  onCancel: () => void
}
type Row = { length: string; angle: string }

const decimal = (n: number) => String(n).replace('.', ',')
const degrees = (n: number) => decimal(Math.round(n * 10) / 10)

function number(value: string) {
  const clean = value.trim().replace(',', '.')
  return /^(?:\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : NaN
}

function measurements(rows: Row[], ceiling: string): Room {
  const room: Room = {
    ceilingHeightMm: Math.round(number(ceiling) * 10),
    walls: rows.map((row, i) => ({ id: wallId(i), lengthMm: Math.round(number(row.length) * 10) })),
    cornerAnglesDeg: {},
  }
  rows.forEach(({ angle }, i) => {
    room.cornerAnglesDeg[cornerKey(room, i)] = angle.trim() ? number(angle) : null
  })
  return room
}

function Preview({ walls, active, initial }: { walls: Wall[] | null; active: string; initial: Room }) {
  const viewport = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 720, height: 580 })
  const [last, setLast] = useState(walls)
  useEffect(() => { if (walls) setLast(walls) }, [walls])
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])

  const shape = walls ?? last
  if (!shape) return <div ref={viewport} className="rs-preview" />
  const { left: x, top: y, width: w, height: h } = bounds(shape)
  const width = Math.max(size.width, 500)
  const height = Math.max(size.height, 400)
  const scale = Math.min((width - 166) / w, (height - 166) / h)
  const protrusions = resizeProtrusions(initial,shape)
  const area = usableFloorArea(shape,protrusions)
  const points = shape.map(({ start: p }) => ({
    x: (width - w * scale) / 2 + (p.x - x) * scale,
    y: (height - h * scale) / 2 + (p.y - y) * scale,
  }))
  const polygon = points.map(p => p.x + ',' + p.y).join(' ')
  const centre = (axis: 'x' | 'y') => points.reduce((sum, p) => sum + p[axis], 0) / points.length
  const cx = centre('x')
  const cy = centre('y')
  const clearance = Math.min(...points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    return ((b.x - a.x) * (cy - a.y) - (b.y - a.y) * (cx - a.x)) / (shape[i].lengthMm * scale)
  }))

  return <div ref={viewport} className="rs-preview">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="A szoba alaprajza" opacity={walls ? 1 : .25}>
      <polygon points={polygon} fill="#fff" stroke="#394a61" strokeWidth="18" strokeLinejoin="round" />
      {points.map((a, i) => {
        const b = points[(i + 1) % points.length]
        return active === shape[i].id &&
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--blue)" strokeWidth="18" />
      })}
      <polygon points={polygon} fill="white" />
      {protrusions.map(p => <polygon key={p.id} fill="#b9c9df" stroke="#394a61" strokeWidth="2"
        points={protrusionPoints(p,shape).map(pt => [
          (width - w * scale) / 2 + (pt.x-x)*scale, (height - h * scale) / 2 + (pt.y-y)*scale,
        ].join(',')).join(' ')}/>)}
      {walls && points.map((a, i) => {
        const { id, lengthMm, angleDeg } = walls[i]
        const next = (i + 1) % walls.length
        const b = points[next]
        const theta = Math.atan2(b.y - a.y, b.x - a.x)
        const tilt = theta * 180 / Math.PI + (Math.cos(theta) < -.01 ? 180 : 0)
        const x = (a.x + b.x) / 2 + Math.sin(theta) * 43
        const y = (a.y + b.y) / 2 - Math.cos(theta) * 43
        const half = angleDeg * Math.PI / 360
        const mid = theta + Math.PI - half
        const radius = Math.min(28, Math.min(lengthMm, walls[next].lengthMm) * scale * .2)
        const at = (angle: number) => [b.x + radius * Math.cos(angle), b.y + radius * Math.sin(angle)].join(' ')
        const angleActive = active === id + '/' + walls[next].id
        return <g key={id}>
          {lengthMm * scale > 70 && <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
            <rect x="-54" y="-18" width="108" height="36" rx="10" stroke={active === id ? 'var(--blue)' : '#dce1ea'} fill="white" />
            <rect x="-49" y="-13" width="26" height="26" rx="6" fill={active === id ? 'var(--blue)' : '#eaf0ff'} />
            <text x="-36" y="5" fill={active === id ? 'white' : 'var(--blue)'} fontWeight="800">{id}</text>
            <text x="15" y="5" fontWeight="700">{cm(lengthMm)} cm</text>
          </g>}
          {radius > 16 && clearance > 75 && angleDeg > 35 && <g>
            <path d={`M ${b.x} ${b.y} L ${at(mid + half)} A ${radius} ${radius} 0 0 0 ${at(mid - half)} Z`}
              fill={angleActive ? '#d6e1ff' : '#f1f5fb'} stroke={angleActive ? 'var(--blue)' : '#b9c9df'} />
            <text x={b.x + 54 * Math.cos(mid)} y={b.y + 54 * Math.sin(mid) + 5}
              fill={angleActive ? 'var(--blue)' : '#627086'} fontWeight="600">{degrees(angleDeg)}°</text>
          </g>}
        </g>
      })}
      {walls && clearance > 95 && <g>
        <text x={cx} y={cy} fontSize="26" fontWeight="800">{area.toLocaleString('hu-HU', { maximumFractionDigits: 2 })} m²</text>
        <text x={cx} y={cy + 23} fill="#627086" fontWeight="600">Alapterület</text>
      </g>}
    </svg>
  </div>
}

export default function RoomSetup({ initial, isNew, minWalls, onSave, onCancel }: Props) {
  const [ceiling, setCeiling] = useState(decimal(initial.ceilingHeightMm / 10))
  const [rows, setRows] = useState(() => initial.walls.map(({ lengthMm }, i) => {
    const angle = initial.cornerAnglesDeg[cornerKey(initial, i)]
    return { length: decimal(lengthMm / 10), angle: angle === null ? '' : decimal(angle) }
  }))
  const [active, setActive] = useState('')
  const room = useMemo(() => measurements(rows, ceiling), [rows, ceiling])
  const walls = useMemo(() => solveRoom(room), [room])
  const required = rows.length - 3

  function resize(delta: number) {
    const next = delta < 0 ? rows.slice(0, -1) : [...rows, { length: rows.at(-1)!.length, angle: '' }]
    // Adding or removing the final wall changes both adjacent corners.
    const unchanged = Math.min(rows.length, next.length) - 1
    let known = 0
    setRows(next.map((row, i) => {
      if (i >= unchanged || known >= next.length - 3) return { ...row, angle: '' }
      if (row.angle) known++
      return row
    }))
  }

  function edit(index: number, field: keyof Row, value: string) {
    // With four walls, entering a different corner transfers the single known angle.
    setRows(rows.map((row, i) => {
      if (i === index) return { ...row, [field]: value }
      if (field === 'angle' && value && required === 1) return { ...row, angle: '' }
      return row
    }))
  }

  return <div className="room-setup">
    <Preview walls={walls} active={active} initial={initial} />
    <form className="rs-form" noValidate onSubmit={event => {
      event.preventDefault()
      if (walls) onSave(room, walls)
    }}>
      <div className="rs-body" onBlur={() => setActive('')}>
        <h1>{isNew ? 'Új szoba' : 'Szoba szerkesztése'}</h1>
        <div className="rs-basics">
          <div>
            <span>Falak száma</span>
            <div className="rs-stepper">
              <button type="button" aria-label="Fal elvétele" disabled={rows.length <= Math.max(3, minWalls)}
                onClick={() => resize(-1)}><Minus size={18} /></button>
              <output aria-label="Falak száma">{rows.length}</output>
              <button type="button" aria-label="Fal hozzáadása" onClick={() => resize(1)}><Plus size={18} /></button>
            </div>
          </div>
          <label>
            <span>Belmagasság</span>
            <span className="rs-measure">
              <input aria-label="Belmagasság" inputMode="decimal" value={ceiling}
                onFocus={e => e.currentTarget.select()} onChange={e => setCeiling(e.target.value)} />
              cm
            </span>
          </label>
        </div>
        <h2>Falak és sarkok</h2>
        <p id="rs-instructions">{required === 0 ? 'A belső szögeket a falhosszakból számítjuk ki.'
          : `Adj meg ${required === 1 ? 'egy' : required} belső szöget. A többit kiszámítjuk.`}</p>
        <div className="rs-row rs-head" aria-hidden="true">
          <span>Fal</span><span>Hossz</span><span>Sarok</span><span>Szög</span>
        </div>
        {rows.map((row, i) => {
          const id = room.walls[i].id
          const corner = cornerKey(room, i)
          return <div className="rs-row" key={id}>
            <span className="rs-letter">{id}</span>
            <label className="rs-measure">
              <input aria-label={id + ' fal hossza'} inputMode="decimal" value={row.length}
                onFocus={e => { setActive(id); e.currentTarget.select() }}
                onChange={e => edit(i, 'length', e.target.value)} />
              cm
            </label>
            <span>{corner}</span>
            <label className="rs-measure">
              <input aria-label={corner + ' szöge'} aria-describedby="rs-instructions" inputMode="decimal"
                readOnly={!required} placeholder={walls ? degrees(walls[i].angleDeg) : '–'} value={row.angle}
                onFocus={e => { setActive(corner); e.currentTarget.select() }}
                onChange={e => edit(i, 'angle', e.target.value)} />
              °
            </label>
          </div>
        })}
      </div>
      <div className="rs-actions">
        <button type="button" className="secondary" onClick={onCancel}>Mégse</button>
        <button type="submit" className="primary" disabled={!walls}>
          {isNew ? <>Tervezés indítása <ArrowRight size={18} /></> : <><Check size={18} /> Mentés</>}
        </button>
      </div>
    </form>
  </div>
}
