import { useState } from 'react'
import { BookOpen, ChevronDown, Columns3, Copy, DoorClosed, Magnet, Minus, Plus, Trash2 } from 'lucide-react'
import {
  catalog, cm, defaultHardware, finish, frameOf, frontOf, frontsFor, ft,
  hardwareModes, legs, runnersFor, shelfRange, shelvesFor, size, stacks, unique,
} from './catalog'
import { changeFrame, fitColumn, itemArticle, makeOpening, open } from './model'
import { OpeningFace } from './OpeningDrawing'
import { openingPresets, openingTitle, type OpeningPreset } from './openings'
import { wardrobeFor } from './wardrobes'
import type { Article, BestaItem, CornerWardrobe, Column, Frame, FrontType, Hardware, Item, Opening, Protrusion, Section, StorageItem, Unit } from './types'

export const titleOf = (item: Item) => 'model' in item ? itemArticle(item).nameHu : item.kind === 'topPanel' ? 'Felső panel' : frameOf(item).tvBench ? 'TV-állvány' : 'BESTÅ váz'
const colourName = (a: Article) => finish(a.finish).nameHu
const description = (a: Article) => a.nameHu + ' · ' + colourName(a)
const stockLabel = (a: Article) => a.available ? '' : ' · nincs készleten'

export function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T, string][]; value: T; onChange: (choice: T) => void
}) {
  return <div className="choices" role="group" aria-label={label}>{options.map(([id,text]) =>
    <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>
  )}</div>
}

function Pick<T extends string>({ label, options, value, onChange }: {
  label: string; options: [T,string][]; value: T; onChange: (choice: T) => void
}) {
  return <label className="field">{label}
    <span><select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select><ChevronDown/></span>
  </label>
}

function PartPick({ label, parts, value, onChange, optional, text = description }: {
  label: string; parts: Article[]; value: string | null; onChange: (id: string) => void
  optional?: boolean; text?: (part: Article) => string
}) {
  const options = parts.map((p): [string,string] => [p.articleNumber, text(p) + stockLabel(p)])
  if (optional) options.unshift(['','Nincs'])
  return <Pick label={label} options={options} value={value ?? ''} onChange={onChange}/>
}

function Thumbnail({ part }: { part: Article }) {
  const panel = part.category === 'topPanels'
  const scale = Math.min(87/part.w, 67/part.h)
  const w = part.w*scale, h = Math.max(4,part.h*scale), z = part.d * scale * .53
  const get = (x: number,y: number,depth = 0) => [x-depth, y+x*.13+depth*.55].join(',')
  const colour = finish(part.finish).rgb
  return <svg viewBox="-70 -54 140 108" aria-hidden="true">
    <g transform={`translate(${(z-w)/2} ${-(h+w*.13+z*.55)/2})`} stroke="#302a251f" strokeWidth=".8" fill={colour} strokeLinejoin="round">
      <path d={`M${get(0,0)} L${get(w,0)} ${get(w,0,z)} ${get(0,0,z)} Z`}/>
      <path d={`M${get(0,0)} L${get(0,0,z)} ${get(0,h,z)} ${get(0,h)} Z`} style={{filter:'brightness(.83)'}}/>
      <g transform={`translate(${-z} ${z*.55}) skewY(7.4)`}>
        <rect width={w} height={h}/>
        {!panel && Array.from({length:part.w/600},(_,i) =>
          <g key={i} transform={'translate(' + 600*scale*i + ',0)'}>
            <rect x="2" y="2" width={600*scale-4} height={h-4} fill="#37291925"/>
            <path d={`M2 2H${600*scale-2}v${h-4}l${-z*.6},${-z*.28}V${2+z*.28}H2Z`} fill="#26211f29"/>
          </g>)}
      </g>
    </g>
  </svg>
}

const openingSize = (o: Opening) => cm(o.widthMm) + ' × ' + cm(o.heightMm) + ' cm'

function OpeningCards({ add }: { add: (preset: OpeningPreset) => void }) {
  return <div className="cards opening-cards">
    {(Object.keys(openingPresets) as OpeningPreset[]).map(preset => {
      const { nameHu } = openingPresets[preset]
      const opening = makeOpening(preset, 'A', 0, preset)
      const { widthMm: w, heightMm: h } = opening
      const scale = Math.min(87/w, 76/h)
      return <button key={preset} data-preset={preset} aria-label={nameHu} onClick={() => add(preset)}>
        <div className="thumbnail">
          <svg aria-hidden="true" viewBox="-70 -54 140 108">
            <g transform={`skewY(5) scale(${scale}) translate(${-w/2} ${-h/2})`}>
              <path d={`M0 0l100 -70h${w}v${h}l-100 70V0Z`} fill="#c6ced8"/>
              <OpeningFace opening={opening}/>
            </g>
          </svg>
          <Plus size={16}/>
        </div>
        <b>{nameHu}</b>
        <span>{openingSize(opening)}</span>
      </button>
    })}
  </div>
}

export type Group = 'frames' | 'tv' | 'panels' | 'openings' | 'protrusions'
export function CatalogPanel({ add, items, select, wardrobes, openWardrobes, openStorage, openings, addOpening, protrusions, addProtrusion,
  preview, selectedGroup: group, onGroup }: {
  add: (part: Article) => void; items: Item[]; select: (id: string) => void
  wardrobes: CornerWardrobe[]; openWardrobes: () => void; openStorage: (kind:StorageItem['kind']) => void
  preview: boolean; protrusions: Protrusion[]; addProtrusion: () => void
  openings: Opening[]; addOpening: (preset: OpeningPreset) => void; selectedGroup: Group; onGroup: (group: Group) => void
}) {
  const [colour, setColour] = useState('white')
  const frames = catalog.frames.filter(f => f.tvBench === (group === 'tv'))
  const colours = unique(frames.map(f => f.finish))
  const current = colours.includes(colour) ? colour : colours[0]
  const parts = group === 'panels' ? catalog.topPanels : frames.filter(f => f.finish === current)
  return <>
    {!preview && <section className="catalog-items">
      <Choices<Group> label="Termékcsoport" options={[['frames','Vázak'],['tv','TV-állvány'],['panels','Panelek'],
        ['openings','Nyílászárók'],['protrusions','Falkiugrások']]} value={group} onChange={onGroup}/>
      {group === 'frames' && <>
        <button className="secondary" onClick={()=>openStorage('straight')}><Columns3/>Egyenes gardrób</button>
        <button className="secondary" onClick={openWardrobes}><DoorClosed/>Sarokszekrény</button>
        <button className="secondary" onClick={()=>openStorage('cabinet')}><BookOpen/>Tárolók</button>
      </>}
      {group === 'tv' && <>
        <button className="secondary" onClick={()=>openStorage('stand')}><Plus/>Kész TV-állványok</button>
        <h3>BESTÅ TV-állványok</h3>
      </>}
      {(group === 'frames' || group === 'tv') && <div className="frame-colours">
        {colours.map(id => <button key={id} title={finish(id).nameHu} aria-pressed={id === current}
          style={{ background:finish(id).rgb }} onClick={() => setColour(id)}/>)}
        <span>{finish(current).nameHu}</span>
      </div>}
      {group === 'protrusions' ? <button className="add-protrusion" onClick={addProtrusion} aria-label="Falkiugrás hozzáadása">
        <svg width="66" height="72" viewBox="0 0 66 72" aria-hidden="true">
          <path fill="#d8dee8" d="M4 13 62 4v53L4 66Z"/>
          <path fill="#a8b5c8" d="M18 11 42 7 52 13 28 17Z"/>
          <path fill="#95a2b6" d="M18 11 28 17v52L18 64Z"/>
          <path fill="#f3efe6" stroke="#a3aabc" d="M28 17 52 13v52L28 69Z"/>
        </svg>
        <span>Falkiugrás<small>60 × 30 cm · teljes magasság</small></span><Plus/>
      </button> : group === 'openings' ? <OpeningCards add={addOpening}/> : <div className="cards">
        {parts.map(a => <button key={a.articleNumber} onClick={() => add(a)} aria-label={description(a) + stockLabel(a)}>
          <div className="thumbnail"><Thumbnail part={a}/><Plus size={16}/></div>
          {group === 'panels' && <small>{a.nameHu.includes('TV-hez') ? 'TV-hez · ' : ''}{colourName(a)}</small>}
          <span>{group === 'panels' ? cm(a.w) + ' × ' + cm(a.d) + ' cm' : size(a)}</span><b>{ft(a.priceHuf)}</b>
          {!a.available && <small className="conflict">Nincs készleten</small>}
        </button>)}
      </div>}
    </section>}
    {(!!items.length || !!openings.length || !!protrusions.length || !!wardrobes.length) ? <section>
      <h3>A falon</h3>
      {wardrobes.map(o => <button className="wall-row" key={o.id} onClick={() => select(o.id)}>
        {wardrobeFor(o.model)!.nameHu}<span>Sarokszekrény</span>
      </button>)}
      {protrusions.map(p => <button className="wall-row opening-row" key={p.id} onClick={() => select(p.id)}>
        Falkiugrás<span>{cm(p.widthMm)} × {cm(p.depthMm)} cm<br/>Bal széltől {cm(p.offsetMm)} cm</span>
      </button>)}
      {openings.map(o => <button className="wall-row opening-row" key={o.id} onClick={() => select(o.id)}>
        {openingTitle(o)}<span>{openingSize(o)}<br/>Bal széltől {cm(o.offsetMm)} cm</span>
      </button>)}
      {items.map(o => <button className="wall-row" key={o.id} onClick={() => select(o.id)}>{titleOf(o)}
        <span>{size(itemArticle(o))}</span></button>)}
    </section> : preview && <section><span>Ez a fal üres.</span></section>}
  </>
}

const names: Record<FrontType,string> = { open: 'Nyitott', door: 'Ajtó', drawer: 'Fiók', glass: 'Üvegajtó' }

function SectionEditor({ frame, section, update }: { frame: Frame; section: Section; update: (section: Section) => void }) {
  const { heightMm, type } = section
  const parts = (kind: FrontType) => frontsFor(frame, heightMm, kind)
  const types = (Object.keys(names) as FrontType[]).filter(t => t === 'open' || parts(t).length)
  const front = frontOf(section)
  return <div className="front">
    <Pick<FrontType> label={cm(heightMm) + ' cm'} options={types.map(t => [t,names[t]])} value={type} onChange={next => {
      const options = parts(next)
      const match = options.find(p => p.articleNumber === section.article) ??
        options.find(p => p.finish === frame.finish) ?? options[0]
      update({ heightMm, type: next, article: match?.articleNumber ?? null })
    }}/>
    {front && <>
      <Pick label="Előlapcsalád" options={unique(parts(type).map(f => f.line)).map(line => [line,line])} value={front.line}
        onChange={line => {
          const options = parts(type).filter(p => p.line === line)
          const next = options.find(p => p.finish === front.finish) ?? options[0]
          update({ ...section, article: next.articleNumber })
        }}/>
      <PartPick label="Szín" parts={parts(type).filter(p => p.line === front.line)} text={colourName}
        value={section.article} onChange={article => update({ ...section, article })}/>
    </>}
  </div>
}

function ColumnEditor({ frame, col, update }: { frame: Frame; col: Column; update: (column: Column) => void }) {
  const { min, max } = shelfRange(frame, col)
  const shelfChoices = shelvesFor(frame)
  const arrangements = stacks(frame)
  const current = col.fronts.map(f => f.heightMm).join(',')
  const patch = (change: Partial<Column>) => update(fitColumn(frame, { ...col, ...change }))
  return <>
    {arrangements.length > 1 && <Pick label="Felosztás alulról felfelé" value={current}
      options={arrangements.map(a => [a.join(','), a.map(cm).join(' + ') + ' cm'])}
      onChange={v => patch({ fronts: v.split(',').map(h => open(+h)) })}/>}
    {col.fronts.map((s,i) => <SectionEditor key={i} section={s} frame={frame} update={next =>
      patch({ fronts: col.fronts.map((old,j) => i===j ? next : old) })}/>)}
    {max > 0 && <>
      <div className="row">Polcok
        <div className="counter">
          <button className="icon" aria-label="Polc elvétele" disabled={col.extraShelves <= min} onClick={() => patch({ extraShelves: col.extraShelves-1 })}><Minus/></button>
          {col.extraShelves + frame.includedShelves}
          <button className="icon" aria-label="Polc hozzáadása" disabled={col.extraShelves >= max}
            onClick={() => patch({ extraShelves: col.extraShelves+1 })}><Plus/></button>
        </div>
      </div>
      {!!col.extraShelves && <PartPick label="Polc színe" parts={shelfChoices} text={colourName} value={col.shelf} onChange={shelf => patch({ shelf })}/>}
    </>}
  </>
}

function UnitEditor({ unit, change }: { unit: Unit; change: (unit: Unit) => void }) {
  const frame = frameOf(unit)
  const frames = catalog.frames.filter(f => f.tvBench === frame.tvBench)
  const [column, setColumn] = useState(0)
  const index = Math.min(column, unit.columns.length - 1)
  const patch = (v: Partial<Unit>) => change({ ...unit, ...v })
  const fronts = unit.columns.flatMap(c => c.fronts)
  const doors = fronts.some(s => s.type === 'door' || s.type === 'glass')
  const drawers = fronts.some(s => s.type === 'drawer')
  const handles = fronts.some(s => frontOf(s) && !frontOf(s)?.builtInHandle)
  const hardwareName = (mode: Hardware) => mode === 'push' ? 'Nyomásra nyíló' : 'Puhán záródó'
  const hardware = (parts: typeof catalog.hinges): [Hardware,string][] => hardwareModes(parts).map(mode =>
    [mode, hardwareName(mode) + stockLabel(parts.find(p => p.modes.includes(mode))!)])
  const editColumn = (next: Column) => patch({
    columns: unit.columns.map((c,i) => i===index ? next : c),
    hinge: doors ? unit.hinge : defaultHardware(catalog.hinges, unit.hinge),
    runner: drawers ? unit.runner : defaultHardware(runnersFor(frame), unit.runner),
  })
  return <>
    <section>
      <Pick label="Méret" value={size(frame)} options={unique(frames.map(size)).map(s => [s,s])} onChange={s => {
        const choices = frames.filter(f => size(f) === s)
        change(changeFrame(unit, choices.find(f => f.finish === frame.finish) ?? choices[0]))
      }}/>
      <PartPick label="Váz színe" value={unit.frame} parts={frames.filter(f => size(f) === size(frame))} text={colourName}
        onChange={id => change(changeFrame(unit, frames.find(f => f.articleNumber === id)!))}/>
      {frame.wallMountable && <Choices<Unit['mount']> label="Elhelyezés"
        options={[['floor','Padlón'],['wall','Falon']]} value={unit.mount}
        onChange={mount => patch({ mount, bottomMm: mount === 'wall' ? 1200 : 0, legs: null })}/>}
      {frame.legCompatible && unit.mount === 'floor' && <PartPick label="Láb" parts={legs} optional value={unit.legs}
        onChange={id => patch({ legs:id || null })}/>}
    </section>
    <section>
      <h3>Előlapok és polcok</h3>
      {unit.columns.length > 1 && <Choices label="Oszlop" options={unit.columns.map((_,i) => [String(i), (i+1) + '. oszlop'])}
        value={String(index)} onChange={i => setColumn(+i)}/>}
      <ColumnEditor frame={frame} col={unit.columns[index]} update={editColumn}/>
    </section>
    {(drawers || doors) && <section>
      <h3>Szerelvények</h3>
      {handles && <PartPick label="Fogantyú" optional value={unit.handle} parts={catalog.handles} onChange={id => patch({ handle:id || null })}/>}
      {doors && <Pick label="Ajtópánt" options={hardware(catalog.hinges)} value={unit.hinge}
        onChange={hinge => patch({ hinge })}/>}
      {drawers && <Pick label="Fióksín" options={hardware(runnersFor(frame))} value={unit.runner}
        onChange={runner => patch({ runner })}/>}
    </section>}
  </>
}

export function InspectorActions({ snap, toggleSnap, duplicate, remove }: {
  snap?: boolean; toggleSnap?: () => void; duplicate: () => void; remove: () => void
}) {
  return <section className="actions">
    <button className="secondary" onClick={duplicate}><Copy/>Másolat</button>
    <button className="secondary" onClick={remove}><Trash2/>Törlés</button>
    {toggleSnap && <button role="switch" aria-checked={snap} className="switch" onClick={toggleSnap}>
      <Magnet/>Illesztés<i/>
    </button>}
  </section>
}

export function Inspector({ item, onChange, duplicate, remove }: {
  item: BestaItem; onChange: (item: Item) => void; duplicate: () => void; remove: () => void
}) {
  return <>
    <InspectorActions snap={item.snap} toggleSnap={() => onChange({ ...item, snap: !item.snap })} duplicate={duplicate} remove={remove}/>
    {item.kind === 'unit' ? <UnitEditor unit={item} change={onChange}/> : <section>
      <PartPick label="Felső panel" parts={catalog.topPanels} value={item.article} onChange={article => onChange({ ...item, article })}/>
    </section>}
  </>
}
