import { useState } from 'react'
import { Check, ChevronRight, Magnet, Pentagon, RectangleHorizontal, RotateCw, Ruler, Trash2 } from 'lucide-react'
import { areaLabelText, distance } from './areaTransforms'
import { Choices } from './Inspector'
import { Measure } from './OpeningInspector'
import type { FloorArea } from './types'
import './AreaPanel.css'

export const palette = [
  ['Türkiz','#168779'], ['Kék','#4079cb'], ['Lila','#9061c4'], ['Korall','#d86655'], ['Okker','#c88520'],
]

export function AreaList({ areas, preview, choose, rectangle, polygon, measure }: {
  areas: FloorArea[]; preview: boolean; choose: (id: string) => void; rectangle: () => void; polygon: () => void
  measure: () => void
}) {
  if (preview && !areas.length) return null
  return <section className="area-list">
    <h3>Területek</h3>
    {!preview && <div className="area-pair">
      <button className="secondary" onClick={rectangle}><RectangleHorizontal/>Téglalap</button>
      <button className="secondary" onClick={polygon}><Pentagon/>Sokszög</button>
    </div>}
    {!preview && <button className="secondary" onClick={measure}><Ruler/>Méretek megadása</button>}
    {areas.map(area => <button key={area.id} className="row" onClick={() => choose(area.id)}>
      <i style={{ backgroundColor: area.color }}/><b>{area.name}</b>
      <span>{areaLabelText(area).size}</span><ChevronRight/>
    </button>)}
  </section>
}

export function AreaInspector({ area, corner, change, resize, rotate, deleteCorner, remove, done, measure }: {
  area: FloorArea; corner: number | null; change: (patch: Partial<FloorArea>) => void
  resize: (width: number, depth: number) => void; rotate: () => void
  deleteCorner: () => void; remove: () => void; done: () => void; measure: () => void
}) {
  const [a,b,,d] = area.points
  const [name,setName] = useState<string | null>(null)
  const mode = area.mode ?? 'free'
  return <section className="area-controls">
    <div className="row"><h3>{area.shape === 'polygon' ? 'Sokszög' : 'Téglalap'}</h3><span>{areaLabelText(area).size}</span></div>
    <label className="field">Név
      <span className="rs-measure">
        <input value={name ?? area.name} maxLength={60} onFocus={e => e.currentTarget.select()}
          onChange={e => {
            setName(e.target.value)
            if (e.target.value.trim()) change({ name: e.target.value.trim() })
          }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={() => setName(null)}/>
      </span>
    </label>
    <Choices<NonNullable<FloorArea['mode']>> label="Szerkesztési mód"
      options={[[ 'free','Szabad' ],['lengths','Fix élhossz'],['locked','Rögzített']]} value={mode}
      onChange={next => { if (next !== mode) change({ mode:next, fixedLengths:undefined, fixedAngles:undefined }) }}/>
    {area.shape === 'rectangle' && <div className="area-pair">
      <Measure label="Szélesség" mm={Math.round(distance(a,b))} change={w => resize(w,distance(a,d))}/>
      <Measure label="Mélység" mm={Math.round(distance(a,d))} change={h => resize(distance(a,b),h)}/>
    </div>}
    <button className="secondary" onClick={measure}><Ruler/>Élek és szögek</button>
    {mode === 'free' && area.shape === 'polygon' && <>
      <span>A csúcsokat húzással mozgathatod. Új csúcshoz érints meg egy élt.</span>
      <button className="secondary" disabled={corner === null || area.points.length <= 3} onClick={deleteCorner}>
        <Trash2/>Csúcs törlése
      </button>
    </>}
    {mode !== 'free' && <span>{mode === 'lengths' && area.shape === 'polygon' && area.points.length>3 ?
      'A csúcsok mozgatásakor az élek hossza változatlan marad.' :
      'Az alakzatot egyben mozgathatod és forgathatod. A méreteket számokkal adhatod meg.'}</span>}
    <div className="row"><h3>Szín</h3>
      <label className="area-custom">Egyéni szín
        <input type="color" value={area.color} onChange={e => change({ color: e.target.value })}/>
      </label>
    </div>
    <div className="paints">
      {palette.map(([title,color]) => {
        const picked = color === area.color.toLowerCase()
        return <button key={title} aria-label={title} aria-pressed={picked} title={title}
          style={{ backgroundColor: color }} onClick={() => change({ color })}>
          {picked && <Check/>}
        </button>
      })}
    </div>
    <button role="switch" aria-checked={area.snap} className="switch" onClick={() => change({ snap: !area.snap })}>
      <Magnet/>Illesztés<i/>
    </button>
    <div className="area-pair">
      <button className="secondary" onClick={rotate}><RotateCw/>90° forgatás</button>
      <button className="secondary" onClick={remove}><Trash2/>Törlés</button>
    </div>
    <button className="primary" onClick={done}><Check/>Kész</button>
  </section>
}
