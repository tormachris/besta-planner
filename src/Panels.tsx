import { ArrowRight, Check, ChevronRight, DoorOpen, LampCeiling, Tags, Pentagon, RotateCw, Sofa } from 'lucide-react'
import { article, cm, size } from './catalog'
import { Choices, InspectorActions, titleOf } from './Inspector'
import { Measure } from './OpeningInspector'
import type { Item, Project, Protrusion, Wall } from './types'

const paints = [
  ['#ffffff','Fehér'],['#f3efe6','Törtfehér'],['#dfd2c2','Homok'],['#d7d9d8','Világosszürke'],['#929799','Kőszürke'],
  ['#b2c2b4','Zsálya'],['#718579','Olíva'],['#b2c6d4','Ködös kék'],['#697e95','Palakék'],['#d9aca0','Terrakotta'],
]
const floors = [
  ['#e2c6a2','Natúr tölgy'],['#ecdcc2','Kőris'],['#c99360','Méztölgy'],
  ['#99735a','Dió'],['#b7a99a','Szürke tölgy'],['#62493a','Sötét dió'],
]

export function Walls({ walls, active, onWall }: { walls: Wall[]; active: string; onWall: (id:string) => void }) {
  return <div className="wall-buttons" role="group" aria-label="Fal kiválasztása">
    {walls.map(w => <button key={w.id} aria-label={w.id + ' fal'} aria-pressed={active === w.id} onClick={() => onWall(w.id)}>{w.id}</button>)}
  </div>
}

export function AreaLabels({display,update}:{display:Project['display'];update:(d:Project['display'])=>void}) {
  return <button className="switch area-labels" role="switch" aria-checked={display.showAreaLabels!==false}
    aria-label="Területfeliratok" title="Területfeliratok az alaprajzon és 3D-ben"
    onClick={()=>update({...display,showAreaLabels:display.showAreaLabels===false})}>
    <Tags/><span><span>Terület</span>feliratok</span><i/>
  </button>
}

export function DisplayPanel({ project, walls, active, onWall, update, preview }: {
  project: Project; walls: Wall[]; active: string; onWall: (id:string) => void; preview: boolean
  update: (display: Project['display']) => void
}) {
  const { wallColor, floorColor } = project.display
  return <>
    <fieldset disabled={preview}><section>
      <div className="row"><h3>Fal színe</h3><span>{paints.find(([hex]) => hex === wallColor)?.[1]}</span></div>
      <div className="paints">
        {paints.map(([color,name]) => <button key={color} title={name} aria-label={name} aria-pressed={wallColor === color}
          style={{ backgroundColor:color }} onClick={() => update({ ...project.display, wallColor: color })}>
          {wallColor === color && <Check/>}
        </button>)}
      </div>
    </section>
    <section>
      <h3>Padló</h3>
      <div className="floors">
        {floors.map(([color,name]) => <button key={color} aria-pressed={floorColor === color}
          onClick={() => update({ ...project.display, floorColor: color })}>
          <div style={{ backgroundColor:color }}>{floorColor === color && <Check/>}</div>{name}
        </button>)}
      </div>
    </section></fieldset>
    <section className="display-views">
      <h3>Nézet falanként</h3>
      <Walls walls={walls} active={active} onWall={onWall}/>
      <button className="switch" role="switch" aria-checked={project.display.showDoorSwings ?? false}
        onClick={() => update({ ...project.display, showDoorSwings: !project.display.showDoorSwings })}>
        <DoorOpen/>Ajtók nyitási íve<i/>
      </button>
      <button className="switch" role="switch" aria-checked={project.display.showAreas ?? true}
        onClick={() => update({ ...project.display, showAreas: !(project.display.showAreas ?? true) })}>
        <Pentagon/>Területek megjelenítése<i/>
      </button>
      <button className="switch" role="switch" aria-checked={!!project.display.showCeilingLights}
        onClick={() => update({ ...project.display, showCeilingLights: !project.display.showCeilingLights })}>
        <LampCeiling/>Mennyezeti lámpák<i/>
      </button>
    </section>
  </>
}

export function ProtrusionInspector({ value, height, change, duplicate, remove }: {
  value: Protrusion; height: number; change: (p: Protrusion) => void; duplicate: () => void; remove: () => void
}) {
  return <>
    <InspectorActions duplicate={duplicate} remove={remove}/>
    <section className="opening-controls">
      <h3>Méretek és helyzet</h3>
      <div className="opening-measures">
        <Measure label="Szélesség" mm={value.widthMm} change={widthMm => change({ ...value, widthMm })}/>
        <Measure label="Mélység" mm={value.depthMm} change={depthMm => change({ ...value, depthMm })}/>
        <Measure label="Bal széltől" mm={value.offsetMm} min={-Infinity} change={offsetMm => change({ ...value, offsetMm })}/>
      </div>
      <span>{value.wallId} fal · Padlótól a mennyezetig ({cm(height)} cm)</span>
    </section>
  </>
}

export function PlanPanel({ project, walls, item, onWall, rotate, selectSofa, setSide, preview, select, toggleSofa }: {
  project: Project; walls: Wall[]; item?: Item; onWall: (id: string) => void
  preview: boolean; select: (id: string) => void; toggleSofa: () => void
  rotate: () => void; selectSofa: () => void; setSide: (side: 'left' | 'right') => void
}) {
  return <>
    {item && <section>
      <h3>{titleOf(item)}</h3>
      <span>{size(article(item.kind === 'unit' ? item.frame : item.article))}</span>
      <button className="primary" onClick={() => onWall(item.wallId)}>{preview ? 'Megtekintés falnézetben' : 'Szerkesztés falnézetben'} <ArrowRight/></button>
    </section>}
    <section><h3>Falak</h3>
      {walls.map(w => <button className="wall-row" key={w.id} onClick={() => onWall(w.id)}>
        <b>{w.id}</b> {cm(w.lengthMm)} cm <ChevronRight/>
      </button>)}
    </section>
    {!!project.room.protrusions?.length && <section>
      <h3>Falkiugrások</h3>
      {project.room.protrusions.map(p => <button className="wall-row" key={p.id} onClick={() => select(p.id)}>
        <b>{p.wallId}</b> {cm(p.widthMm)} × {cm(p.depthMm)} cm <ChevronRight/>
      </button>)}
    </section>}
    {project.couch.removed ? !preview && <section>
      <button className="secondary" onClick={toggleSofa}><Sofa/>Kanapé hozzáadása</button>
    </section> : <fieldset disabled={preview}><section>
      <button className="sofa-button" onClick={selectSofa}><Sofa/>Apollo L sarokkanapé</button>
      <span>Sarokirány szemből nézve</span>
      <Choices<'left' | 'right'> label="Sarokirány" options={[['left','Balos'],['right','Jobbos']]}
        value={project.couch.shape.side ?? 'left'} onChange={setSide}/>
      <button className="secondary" onClick={rotate}><RotateCw/>90° forgatás</button>
      <span>{cm(project.couch.shape.widthMm)} × {cm(project.couch.shape.chaiseDepthMm)} cm</span>
      {!preview && <button className="secondary" onClick={toggleSofa}>Kanapé eltávolítása</button>}
    </section></fieldset>}
  </>
}
