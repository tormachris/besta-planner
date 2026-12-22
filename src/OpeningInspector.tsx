import { lazy, Suspense, useState } from 'react'
import { Check } from 'lucide-react'
import { cm } from './catalog'
import { Choices, InspectorActions } from './Inspector'
import { openingFinishes, openingPresets } from './openings'
import type { Door, Opening, OpeningFinish, Pane, Room, RoomWindow } from './types'
import './OpeningInspector.css'

const CurtainPanel=lazy(()=>import('./CurtainPanel'))

export function Measure({ label, mm, min = 1, max = Infinity, change }: {
  label: string; mm: number; min?: number; max?: number; change: (value: number) => void
}) {
  const [draft,setDraft] = useState<string | null>(null)
  function edit(text: string) {
    setDraft(text)
    const decimal = text.trim().replace(',', '.')
    if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(decimal)) return
    const next = Math.round(Number(decimal) * 10)
    if (Number.isSafeInteger(next) && next >= min && next <= max && next !== mm) change(next)
  }
  return <label className="field">{label}
    <span className="rs-measure">
      <input aria-label={label} inputMode="decimal" value={draft ?? String(mm/10).replace('.', ',')}
        onFocus={e => e.currentTarget.select()} onChange={e => edit(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={() => setDraft(null)}/>
      cm
    </span>
  </label>
}

function DoorSize({ door, change }: { door: Door; change: (next: Door) => void }) {
  const single = door.leaves === 1
  const widths = single ? [750,900,1000] : [1500,1800]
  return <>
    <Choices label="Ajtószárnyak" options={[['single','Egyszárnyú'],['double','Kétszárnyú']]}
      value={single ? 'single' : 'double'} onChange={id => {
        const preset = openingPresets[id === 'single' ? 'single-door' : 'double-door']
        const widthMm = widths.includes(door.widthMm) && door.heightMm === preset.heightMm ? preset.widthMm : door.widthMm
        if (single !== (id === 'single')) change({ ...door, leaves: id === 'single' ? 1 : 2, widthMm })
      }}/>
    <div className="door-sizes" role="group" aria-label="Szabványos méretek">
      {widths.map(widthMm => <button key={widthMm} aria-pressed={door.widthMm === widthMm && door.heightMm === 2100}
        onClick={() => change({ ...door, widthMm, heightMm: 2100 })}>{cm(widthMm)} × 210 cm</button>)}
    </div>
  </>
}

function DoorOptions({ door, change }: { door: Door; change: (next: Door) => void }) {
  return <section className="opening-controls">
    <h3>Ajtólap</h3>
    <Choices label="Kivitel" options={[['solid','Tömör'],['glass','Üveges']]} value={door.glass ? 'glass' : 'solid'}
      onChange={id => change({ ...door, glass: id === 'glass' })}/>
    <h3>Nyitásirány</h3>
    {door.leaves === 1 && <Choices<Door['hinge']> label="Pánt oldala" options={[['left','Balos'],['right','Jobbos']]}
      value={door.hinge} onChange={hinge => change({ ...door, hinge })}/>}
    <Choices<Door['swing']> label="Nyitásirány" options={[['in','Befelé'],['out','Kifelé']]}
      value={door.swing} onChange={swing => change({ ...door, swing })}/>
  </section>
}

function WindowOptions({ opening, change }: { opening: RoomWindow; change: (next: RoomWindow) => void }) {
  const { panes } = opening
  return <section className="opening-controls">
    <h3>Szárnyak száma</h3>
    <Choices label="Szárnyak száma" options={[['1','1'],['2','2'],['3','3']]} value={String(panes.length)}
      onChange={n => {
        if (Number(n) === panes.length) return
        const right = panes.length === 1 ? 'right' : panes[panes.length-1]
        change({ ...opening, panes: n === '1' ? [panes[0]] : n === '2' ? [panes[0],right] : [panes[0],'fixed',right] })
      }}/>
    {panes.map((pane,i) => <div key={i} className="field">
      {i+1}. ablakszárny
      <Choices<Pane> label={i+1 + '. ablakszárny'} options={[['fixed','Fix'],['left','Balos'],['right','Jobbos']]}
        value={pane} onChange={next => change({ ...opening, panes: panes.map((p,j) => i === j ? next : p) })}/>
    </div>)}
  </section>
}

export function OpeningInspector({ opening, room, wallLength, onChange, duplicate, remove }: {
  room: Room; wallLength: number
  opening: Opening; onChange: (opening: Opening) => void; duplicate: () => void; remove: () => void
}) {
  const [tab,setTab] = useState<'window'|'curtains'>('window')
  const [edge,setEdge] = useState<'left' | 'right'>('left')
  const fromEdge = (mm: number) => edge === 'left' ? mm : wallLength-opening.widthMm-mm
  return <>
    <InspectorActions snap={opening.snap} toggleSnap={() => onChange({ ...opening, snap: !opening.snap })} duplicate={duplicate} remove={remove}/>
    {opening.kind==='window' && <Choices<'window'|'curtains'> label="Ablak beállításai"
      options={[['window','Ablak'],['curtains','Függönyök']]} value={tab} onChange={setTab}/>}
    {opening.kind==='window' && tab==='curtains' ? <Suspense fallback={<section>Betöltés...</section>}>
      <CurtainPanel room={room} opening={opening} change={onChange}/>
    </Suspense> : <>
      <section className="opening-controls">
        <h3>Méretek és helyzet</h3>
        {opening.kind === 'door' && <DoorSize door={opening} change={onChange}/>}
        <div className="opening-measures">
          <Measure label="Szélesség" mm={opening.widthMm} change={widthMm => onChange({ ...opening, widthMm })}/>
          <Measure label="Magasság" mm={opening.heightMm} change={heightMm => onChange({ ...opening, heightMm })}/>
          {opening.kind === 'window' && <Measure label="Párkánymagasság" mm={opening.bottomMm} min={0}
            change={bottomMm => onChange({ ...opening, bottomMm })}/>}
        </div>
        <Choices<'left' | 'right'> label="Mérés kezdőpontja" options={[['left','Bal szél'],['right','Jobb szél']]}
          value={edge} onChange={setEdge}/>
        <Measure key={edge} label={edge === 'left' ? 'Bal széltől' : 'Jobb széltől'} min={-Infinity}
          mm={fromEdge(opening.offsetMm)} change={mm => {
            const offsetMm = fromEdge(mm)
            if (Number.isSafeInteger(offsetMm)) onChange({ ...opening, offsetMm })
          }}/>
      </section>
      {opening.kind === 'door' ? <DoorOptions door={opening} change={onChange}/> : <WindowOptions opening={opening} change={onChange}/>}
      <section>
        <div className="row"><h3>Szín</h3><span>{openingFinishes[opening.finish].nameHu}</span></div>
        <div className="paints opening-finishes" role="group" aria-label="Szín">
          {(Object.keys(openingFinishes) as OpeningFinish[]).map(id => {
            const { nameHu, rgb } = openingFinishes[id]
            return <button key={id} title={nameHu} aria-label={nameHu} aria-pressed={id === opening.finish}
              style={{ backgroundColor:rgb }} onClick={() => onChange({ ...opening, finish: id })}>
              {id === opening.finish && <Check/>}
            </button>
          })}
        </div>
      </section>
    </>}
  </>
}
