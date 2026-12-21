import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, LockKeyhole, LockKeyholeOpen, Minus, Plus, X } from 'lucide-react'
import { measurements, solveOutline, type Measurement } from './areaMeasurements'
import { cm } from './catalog'
import { areaM2, fitArea } from './floorGeometry'
import { wallId } from './geometry'
import type { FloorArea, Point, Protrusion, Wall } from './types'
import './AreaDimensions.css'

export type Dimensions = Pick<FloorArea,'points'|'reference'|'fixedLengths'|'fixedAngles'>
type Props = {
  area?: FloorArea; walls: Wall[]; protrusions: Protrusion[]; rotationDeg: number
  cancel: () => void; apply: (shape: Dimensions) => void
}

const newRows = (n: number) => Array.from({length:n},() => ({
  length:1000, angle:180-360/n, fixedLength:true, fixedAngle:false,
}))
const degrees = (a: number) => a.toLocaleString('hu-HU',{ maximumFractionDigits:2 })
const format = (n: number, precision: number) => String(Math.round(n*precision)/precision).replace('.',',')
const cornerName = (i: number, count: number) => wallId(i)+'/'+wallId((i+1)%count)
const measure = (a: number, kind: 'length' | 'angle') =>
  kind === 'length' ? format(a/10,10) : format(a,100)

function angleArc(p: Point, q: Point, r: Point, winding: number) {
  const a = Math.hypot(p.x-q.x,p.y-q.y), b = Math.hypot(r.x-q.x,r.y-q.y)
  const radius = Math.min(16,a/3,b/3)
  const start = [q.x+(p.x-q.x)*radius/a,q.y+(p.y-q.y)*radius/a]
  const end = [q.x+(r.x-q.x)*radius/b,q.y+(r.y-q.y)*radius/b]
  const cross = (q.x-p.x)*(r.y-q.y) - (q.y-p.y)*(r.x-q.x)
  const reflex = cross*winding < 0
  return `M${start} A${radius} ${radius} 0 ${Number(reflex)} ${Number(winding<0)} ${end}`
}

function Preview({ points, active, reference, color, rotationDeg }: {
  points: Point[]; active: number; reference: number; color: string; rotationDeg: number
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [size,setSize] = useState({width:400,height:320})
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect))
    observer.observe(panel.current!)
    return () => observer.disconnect()
  },[])
  if (!points.length) return <div ref={panel} className="dimension-preview"/>
  const angle = rotationDeg*Math.PI/180
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const outline = points.map(p => ({x: p.x*cos-p.y*sin,y: p.y*cos+p.x*sin}))
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y)
  const left = Math.min(...xs), top = Math.min(...ys)
  const width = Math.max(...xs)-left, height = Math.max(...ys)-top
  const w = Math.max(100,size.width), h = Math.max(100,size.height)
  const scale = Math.min((w-94)/width,(h-90)/height)
  const vertices = outline.map(p => ({
    x:(p.x-left)*scale+(w-width*scale)/2,
    y:(p.y-top)*scale+(h-height*scale)/2,
  }))
  const area = vertices.reduce((sum,p,i) => {
    const b = vertices[(i+1)%vertices.length]
    return sum+p.x*b.y-p.y*b.x
  },0)
  return <div ref={panel} className="dimension-preview dots">
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="A terület előnézete">
      <polygon points={vertices.map(p => p.x+','+p.y).join(' ')} fill={color} fillOpacity=".25" stroke={color} strokeWidth="2"/>
      {vertices.map((p,i) => {
        const q = vertices[(i+1)%vertices.length], highlighted = i === active
        const dx = q.x-p.x, dy = q.y-p.y
        const length = Math.hypot(dx,dy)
        const offset = Math.sign(area)*22/length
        return <g key={i}>
          {highlighted && <g stroke="#315ce8" fill="none">
            <line x1={p.x} x2={q.x} y1={p.y} y2={q.y} strokeWidth="5"/>
            <path d={angleArc(p,q,vertices[(i+2)%vertices.length],area)} strokeWidth="2"/>
          </g>}
          <circle cx={p.x} cy={p.y} r={i === reference ? 7 : 4} stroke={i === reference ? '#315ce8' : color}
            strokeWidth="2" fill={i === reference ? '#315ce8' : 'white'}/>
          {(highlighted || vertices.length < 12 || length >= 35) &&
            <g transform={`translate(${(p.x+q.x)/2+dy*offset} ${(p.y+q.y)/2-dx*offset})`}>
              <rect x="-15" y="-13" width="30" height="26" rx="8" fill={highlighted ? '#315ce8' : 'white'}/>
              <text data-preview-edge={wallId(i)} data-highlighted={highlighted} textAnchor="middle" y="5"
                fontSize="13" fontWeight="800" fill={highlighted ? 'white' : '#273346'}>{wallId(i)}</text>
            </g>}
        </g>
      })}
    </svg>
  </div>
}

function Field({ label, kind, value, fixed, invalid, select, update, lock }: {
  label: string; kind: 'length' | 'angle'; value: number; fixed: boolean; invalid: boolean
  select: () => void; update: (value: number) => void; lock?: () => void
}) {
  const [text,setText] = useState<string|null>(null)
  const formatted = Number.isFinite(value) ? measure(value,kind) : ''
  const action = label + (fixed ? ' feloldása' : ' rögzítése')
  return <div className="dimension-field" data-fixed={fixed}>
    <input aria-label={label} aria-invalid={invalid} inputMode="decimal" value={text ?? formatted}
      onFocus={e => { select(); e.target.select() }} onBlur={() => setText(null)}
      onChange={e => {
        const raw = e.target.value
        setText(raw)
        const s = raw.trim().replace(',','.')
        const v = /^(?:\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN
        update(kind === 'length' ? Math.round(v*10) : Math.round(v*100)/100)
      }}/>
    {lock && <button type="button" aria-label={action} title={action} aria-pressed={fixed} onClick={lock}>
      {fixed ? <LockKeyhole size={15}/> : <LockKeyholeOpen size={15}/>}
    </button>}
  </div>
}

export function AreaDimensions({ area, walls, protrusions, apply, cancel, rotationDeg }: Props) {
  const rectangle = area?.shape === 'rectangle'
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows,setRows] = useState<Measurement[]>(() => area ? measurements(area) : newRows(4))
  const n = rows.length
  const [count,setCount] = useState(String(n))
  const [reference,setReference] = useState(area?.reference ?? 0)
  const [active,setActive] = useState(0)
  const [last,setLast] = useState(area?.points ?? [])
  const validCount = Number(count) === n
  const solution = useMemo(() => {
    if (!validCount || rows.some(row => row.length > Number.MAX_SAFE_INTEGER)) return null
    const input = rectangle ? rows.map(row => ({ ...row,fixedLength:true,fixedAngle:true,angle:90 })) : rows
    const raw = solveOutline(input,area?.points,reference)
    if (!raw) return null
    const centre = area ? undefined : walls.reduce((c,w) =>
      ({x:c.x+w.start.x/walls.length,y:c.y+w.start.y/walls.length}),{x:0,y:0})
    const points = fitArea(raw,walls,protrusions,centre)
    if (!points) return null
    const actual = measurements({points:raw})
    const scale = Math.sqrt(areaM2(points)/areaM2(raw))
    return { points, actual, scale }
  },[rows,area,reference,rectangle,walls,protrusions,validCount])
  useEffect(() => { if (solution) setLast(solution.points) },[solution])
  useEffect(() => { dialog.current!.showModal() },[])

  function setSides(value: string) {
    setCount(value)
    const length = Number(value)
    if (Number.isInteger(length) && length>=3 && length<=256 && length!==n) {
      const defaults = newRows(length)
      setRows(defaults.map((row,i) => {
        const old = rows[i]
        if (!old) return row
        return {...old,angle:old.fixedAngle ? old.angle : row.angle}
      }))
      setReference(0)
      setActive(0)
    }
  }
  function change(index: number, patch: Partial<Measurement>) {
    setActive(index)
    setRows(rows.map((row,i) => {
      const current = solution?.actual[i]
      const updated = current ? {
        ...row,
        length: row.fixedLength ? row.length : current.length,
        angle: row.fixedAngle ? row.angle : current.angle,
      } : row
      return i===index || (rectangle && i%2===index%2) ? { ...updated,...patch } : updated
    }))
  }
  function submit() {
    if (solution) apply({
      points:solution.points, reference,
      fixedLengths:rows.map(r => rectangle || r.fixedLength),
      fixedAngles:rows.map(r => rectangle || r.fixedAngle),
    })
  }
  const visible = solution?.points ?? last
  const result = solution?.actual[active]
  return <dialog className="dimensions" ref={dialog} onCancel={cancel} aria-labelledby="dimension-title">
    <div className="dimension-heading row">
      <h2 id="dimension-title">{area ? 'Élek és szögek' : 'Új terület méretek alapján'}</h2>
      <button className="icon" onClick={cancel} aria-label="Bezárás"><X/></button>
    </div>
    <div className="dimension-layout">
      <div className="dimension-view">
        <Preview points={visible} active={active} reference={reference} color={area?.color ?? '#168779'} rotationDeg={rotationDeg}/>
        <div className="dimension-result" role="status">
          {solution && result ? <>
            <b>{wallId(active)} · {cm(result.length*solution.scale)} cm</b>
            <span>{cornerName(active,n)} · {degrees(result.angle)}°</span>
            <strong>{areaM2(visible).toLocaleString('hu-HU',{maximumFractionDigits:2})} m²</strong>
          </> : <span>Utolsó érvényes alakzat</span>}
        </div>
      </div>
      <div className="dimension-panel">
        <div className="dimension-settings">
          {!area && <label>Élek száma
            <span className="dimension-count">
              <button onClick={() => setSides(String(n-1))} disabled={n<=3} aria-label="Él elvétele"><Minus size={16}/></button>
              <input inputMode="numeric" aria-label="Élek száma" value={count} aria-invalid={!validCount}
                onFocus={e => e.target.select()} onChange={e => setSides(e.target.value)}/>
              <button onClick={() => setSides(String(n+1))} disabled={n>=256} aria-label="Él hozzáadása"><Plus size={16}/></button>
            </span>
          </label>}
          <label>Rögzített csúcs
            <select value={reference} onChange={e => { setReference(Number(e.target.value)); setActive(Number(e.target.value)) }}>
              {rows.map((_,i) => <option value={i} key={i}>{cornerName((i+n-1)%n,n)}</option>)}
            </select>
          </label>
        </div>
        <p>{rectangle ? 'A szemközti élek együtt változnak. Minden szög 90°.' :
          'A beírt értékeket rögzítjük. A nyitott lakatú mezőket a tervező kiszámítja.'}</p>
        <div className="dimension-labels"><span>Él</span><span>Hossz (cm)</span><span>Szög (°)</span></div>
        <div className="dimension-rows">
          {rows.map((row,i) => {
            const values = solution?.actual[i] ?? row
            return <div key={i} className="dimension-row" data-selected={active===i}>
              <b>{wallId(i)}</b>
              <Field label={wallId(i)+' él hossza'} kind="length" value={values.length} fixed={rectangle || row.fixedLength}
                invalid={validCount && !solution && (row.fixedLength || !!rectangle)} select={() => setActive(i)}
                update={length => change(i,{length,fixedLength:true})}
                lock={rectangle ? undefined : () => change(i,{fixedLength:!row.fixedLength,length:values.length>0 ? values.length : 1000})}/>
              {rectangle ? <span>90°</span> : <Field label={cornerName(i,n)+' szög'} kind="angle" value={values.angle}
                fixed={row.fixedAngle} invalid={validCount && !solution && row.fixedAngle} select={() => setActive(i)}
                update={angle => change(i,{angle,fixedAngle:true})}
                lock={() => change(i,{fixedAngle:!row.fixedAngle,angle:values.angle>0 && values.angle<360 ? values.angle : 180-360/n})}/>}
            </div>
          })}
        </div>
        {!rectangle && <div className="dimension-presets">
          <span>{cornerName(active,n)} szög</span>
          {[90,270].map(angle => <button key={angle} onClick={() => change(active,{angle,fixedAngle:true})}>{angle}°</button>)}
        </div>}
      </div>
    </div>
    <div className="dimension-actions">
      {!solution ? <p className="area-alert" role="alert">{validCount ?
        'Az alakzat nem fér el vagy nem zárható. Módosítsd a méreteket, vagy oldj fel egy lakatot.' :
        'Az élek száma 3 és 256 között lehet.'}</p> :
        solution.scale < .999999 && <p>Az alakzatot a szobához kicsinyítettük ({degrees(solution.scale*100)}%). Az előnézet a végleges méretet mutatja.</p>}
      <button className="secondary" onClick={cancel}>Mégse</button>
      <button className="primary" onClick={submit} disabled={!solution}><Check/>Alkalmaz</button>
    </div>
  </dialog>
}
