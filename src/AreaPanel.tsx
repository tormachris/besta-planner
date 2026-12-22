import { useState } from 'react'
import { Check, ChevronRight, CookingPot, Lightbulb, Magnet, Pentagon, RectangleHorizontal, RotateCw, Ruler, Trash2 } from 'lucide-react'
import type { Kitchen } from './kitchen'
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

export function AreaInspector({ area, change, resize, rotate, remove, done, measure, kitchen, red }: {
  kitchen?: Kitchen; red: boolean
  area: FloorArea; change: (patch: Partial<FloorArea>) => void
  resize: (width: number, depth: number) => void; rotate: () => void
  remove: () => void; done: () => void; measure: () => void
}) {
  const [a,b,,d] = area.points
  const [name,setName] = useState<string | null>(null)
  const mode = area.mode ?? 'free'
  return <section className="area-controls">
    <div className="row"><h3>{area.shape === 'polygon' ? 'Sokszög' : 'Téglalap'}</h3><span>{areaLabelText(area).size}</span></div>
    <button role="switch" aria-checked={!!area.kitchen} className="switch" onClick={()=>change({kitchen: !area.kitchen})}>
      <CookingPot/>Konyhasarok<i/>
    </button>
    {area.kitchen && (!kitchen ?
      <strong className="area-alert" role="status">Nem fér el a konyhasarok. Növeld a területet, vagy hagyd szabadon a nyílászárókat.</strong> :
      red ? <strong className="area-alert" role="status">A konyhasarok ütközik egy másik elemmel.</strong> :
      <span>{kitchen.layout === 'straight' ? 'Egyenes' : kitchen.layout+' alakú'} konyha · A terület méretéhez igazodik.</span>)}
    {!!kitchen?.lights.length && <button className="switch" role="switch" aria-checked={area.kitchenLight!==false}
      onClick={()=>change({kitchenLight:area.kitchenLight===false})}>
      <Lightbulb/>Pultvilágítás<i/>
    </button>}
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
    {mode === 'free' && area.shape === 'polygon' &&
      <span>A csúcsokat húzással mozgathatod. Törléshez koppints egy csúcsra, új csúcshoz egy élre. A gombokat az alaprajz alatt találod.</span>}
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
      <button className="secondary" onClick={remove}><Trash2/>Terület törlése</button>
    </div>
    <button className="primary" onClick={done}><Check/>Kész</button>
  </section>
}
