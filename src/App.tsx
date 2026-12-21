import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Box, ChevronDown, ChevronLeft, ClipboardList, Download, FilePlus2, FolderOpen, Hand,
  LayoutPanelTop, Maximize, Minus, Move, Orbit, PanelRightClose, PanelRightOpen, Pencil,
  Plus, Scan, Upload } from 'lucide-react'
import { bill } from './bom'
import { cm } from './catalog'
import { exportFile, parseProject, restore, save } from './files'
import { collisions, solveRoom } from './geometry'
import { defaultRoom, dimensions, makePanel, makeUnit, newId, newProject, placement, sampleProject } from './model'
import { Elevation } from './Elevation'
import { CatalogPanel, Inspector, titleOf } from './Inspector'
import MaterialsList from './MaterialsList'
import { DisplayPanel, PlanPanel, Walls } from './Panels'
import { Plan } from './Plan'
import RoomSetup from './RoomSetup'
import type { Article, Frame, Item, Project } from './types'

const Room3D = lazy(() => import('./Room3D'))
const tabs = [
  { id: 'plan', name: 'Alaprajz', Icon: Scan },
  { id: 'wall', name: 'Falnézet', Icon: LayoutPanelTop },
  { id: '3d', name: '3D', Icon: Box },
] as const
type View = typeof tabs[number]['id']
type Page = 'main' | 'new' | 'edit' | 'list'
const narrow = () => window.matchMedia('(max-width: 760px)').matches

function FileMenu({ project, load, create }: { project: Project; load: (p: Project) => void; create: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const hide = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setVisible(false) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setVisible(false) }
    window.addEventListener('pointerdown', hide)
    window.addEventListener('keydown', escape)
    return () => { window.removeEventListener('pointerdown', hide); window.removeEventListener('keydown', escape) }
  }, [])
  return <div className="file-menu" ref={menu}>
    <button className="menu-toggle" aria-label="Projekt" aria-expanded={visible} onClick={() => setVisible(!visible)}>
      <FolderOpen/><span>Projekt</span><ChevronDown size={16}/>
    </button>
    {visible && <div className="menu-options" onClick={() => setVisible(false)}>
      <button onClick={create}><FilePlus2/>Új projekt</button>
      <button onClick={() => file.current?.click()}><Upload/>Projekt megnyitása</button>
      <button onClick={() => exportFile('besta-terv.json','application/json', JSON.stringify(project,null,2))}><Download/>Projekt mentése</button>
    </div>}
    <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => {
      const current = e.target.files?.[0]
      e.target.value = ''
      if (!current) return
      const next = parseProject(await current.text())
      if (next) load(next)
    }}/>
  </div>
}

export default function App() {
  const [project,setProject] = useState(() => restore() ?? sampleProject())
  const [page,setPage] = useState<Page>('main')
  const [view,setView] = useState<View>('3d')
  const [active,setActive] = useState('A')
  const [selected,setSelected] = useState<string | null>(null)
  const [panel,setPanel] = useState(() => !narrow())
  const [webgl,setWebgl] = useState(true)
  const controls = useRef<{ zoomBy: (factor:number) => void; reset: () => void }>(null)
  const walls = useMemo(() => solveRoom(project.room)!, [project.room])
  const wall = walls.find(w => w.id === active) ?? walls[0]
  const wallItems = project.objects.filter(o => o.wallId === wall.id)
  const item = project.objects.find(o => o.id === selected)
  const chosen = view === 'wall' && item
  const lines = useMemo(() => bill(project.objects), [project.objects])
  const hits = useMemo(() => collisions(project,walls), [project,walls])
  const area = walls.reduce((sum,w) => sum + w.start.x*w.end.y - w.start.y*w.end.x,0) / 2e6
  const update = (patch: Partial<Project>) => setProject(old => ({ ...old, ...patch }))
  useEffect(() => save(project), [project])

  const select = (id: string | null) => {
    setSelected(id)
    if (id && id !== 'couch') setPanel(true)
    if (!id && narrow()) setPanel(false)
  }
  function show(next: View, wallId = item?.wallId ?? active) {
    setActive(wallId)
    setView(next)
    if (next === '3d' || item?.wallId !== wallId) setSelected(null)
    if (narrow()) setPanel(false)
  }
  const load = (p: Project) => {
    setProject(p)
    setPage('main')
    setSelected(null)
    setActive('A')
    setView('plan')
    setPanel(!narrow())
  }
  function add(part: Article) {
    const panel = part.category === 'topPanels'
    const x = placement(wallItems,wall,part,panel)
    const next = panel ? makePanel(part,wall.id,x) : makeUnit(part as Frame,wall.id,x)
    update({ objects: [...project.objects,next] })
    select(next.id)
  }
  function change(next: Item) {
    update({ objects: project.objects.map(o => o.id === next.id ? next : o) })
  }
  function duplicate() {
    if (!item) return
    const copy = { ...structuredClone(item), id: newId(), offsetMm: item.offsetMm + dimensions(item,project.objects).w }
    update({ objects: [...project.objects,copy] })
    select(copy.id)
  }
  function remove() {
    update({ objects: project.objects.filter(o => o.id !== selected) })
    select(null)
  }
  function rotate() {
    select('couch')
    update({ couch: { ...project.couch, rotationDeg: (project.couch.rotationDeg + 90) % 360 } })
  }
  const heading = chosen ? titleOf(chosen) : view === '3d' ? 'Megjelenés' : view === 'wall' ? 'Katalógus' : 'Szoba'
  const minWalls = 1 + walls.findLastIndex(w => project.objects.some(o => o.wallId === w.id))
  return <>
    <header>
      <div className="start">
        <div className="brand"><img src="./mark.svg" alt="" width="34" height="36"/><strong>BESTÅ</strong><span>Tervező</span></div>
        {page === 'main' && <FileMenu project={project} load={load} create={() => setPage('new')}/>}
      </div>
      {page === 'main' && <>
        <nav aria-label="Nézetek">{tabs.map(({ id,name,Icon }) =>
          <button key={id} disabled={id === '3d' && !webgl} aria-pressed={id === view}
            onClick={() => show(id)}><Icon/>{name}</button>)}</nav>
        <button className="primary list-button" aria-label="Anyaglista" onClick={() => setPage('list')}>
          <ClipboardList/><span>Anyaglista</span>{!!lines.length && <b>{lines.length}</b>}
        </button>
      </>}
    </header>
    {page === 'list' ? <MaterialsList lines={lines} back={() => setPage('main')}/> :
    page === 'edit' || page === 'new' ?
      <RoomSetup isNew={page === 'new'} initial={page === 'new' ? defaultRoom : project.room} minWalls={page === 'new' ? 3 : minWalls}
        onCancel={() => setPage('main')} onSave={(room,geometry) => load(page === 'new' ? newProject(room,geometry) : { ...project, room })}/> :
    <main className="workspace">
      <div className={'stage ' + (view === '3d' ? 'scene' : 'dots')}>
        {view === 'wall' ? <>
          <div className="wall-toolbar"><Walls walls={walls} active={active} onWall={id => show('wall',id)}/></div>
          <Elevation key={wall.id} project={project} wall={wall} selected={selected} colliding={hits}
            onSelect={select} onChange={change}/>
        </> : <>
          <div className="room-info">
            <button onClick={() => setPage('edit')} aria-label="Szoba szerkesztése">Nappali <Pencil size={16}/></button>
            <span>{area.toLocaleString('hu-HU',{ maximumFractionDigits: 2 })} m² · {cm(project.room.ceilingHeightMm)} cm belmagasság</span>
          </div>
          {view === 'plan' ?
            <Plan project={project} walls={walls} selected={selected} colliding={hits} onSelect={select} onWall={id => show('wall',id)} onMove={couch => update({ couch })}/> :
            <div className="scene-host">
              <Suspense fallback={<div className="loading"><Box/></div>}>
                <Room3D project={project} walls={walls} colliding={hits} activeWall={active} controlsRef={controls}
                  onUnavailable={() => { setWebgl(false); show('plan') }}/>
              </Suspense>
            </div>}
          <div className="bottom-tools">
            {view === '3d' ? <>
              <div className="tool-group">
                <button className="icon" aria-label="Kicsinyítés" onClick={() => controls.current?.zoomBy(.8)}><Minus/></button>
                <button className="icon" aria-label="Nagyítás" onClick={() => controls.current?.zoomBy(1.25)}><Plus/></button>
                <button className="icon" aria-label="Nézet alaphelyzetbe" onClick={() => controls.current?.reset()}><Maximize/></button>
              </div>
              <span className="hint"><Orbit/>Forgatás <Hand/>Mozgatás</span>
            </> : <span className="hint"><Move/>A kanapét húzással mozgathatod.</span>}
          </div>
        </>}
        {!panel && <button className="icon expand" aria-label="Oldalsáv megnyitása" onClick={() => setPanel(true)}><PanelRightOpen/></button>}
      </div>
      {panel && <aside>
        <div className="panel-title">
          {chosen && <button className="icon" aria-label="Katalógus" onClick={() => setSelected(null)}><ChevronLeft/></button>}
          <h2>{heading}</h2>
          <button className="icon" aria-label="Oldalsáv bezárása" onClick={() => setPanel(false)}><PanelRightClose/></button>
        </div>
        <div className="scroll" key={view + (selected ?? '')}>
          {view === '3d' ? <DisplayPanel project={project} walls={walls} active={active}
            onWall={id => { if (id === active) controls.current?.reset(); else setActive(id) }}
            update={display => update({ display })}/> :
          view === 'plan' ? <PlanPanel project={project} walls={walls} item={item} onWall={id => show('wall',id)} rotate={rotate} selectSofa={() => select('couch')} setSide={side => {
            select('couch')
            update({ couch: { ...project.couch, shape: { ...project.couch.shape, side } } })
          }}/> :
          chosen ? <Inspector item={chosen} onChange={change} remove={remove} duplicate={duplicate}/> :
            <CatalogPanel add={add} items={wallItems} select={select}/>}
        </div>
      </aside>}
    </main>}
  </>
}
