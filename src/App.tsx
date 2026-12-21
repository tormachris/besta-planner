import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Box, ChevronDown, ChevronLeft, ClipboardList, Download, FilePlus2, FolderOpen, Hand,
  LayoutPanelTop, Maximize, Minus, Move, Orbit, PanelRightClose, PanelRightOpen, Pencil,
  Plus, Scan, Upload } from 'lucide-react'
import { bill } from './bom'
import { cm } from './catalog'
import { exportFile, parseProject, restore, save } from './files'
import { collisions, solveRoom } from './geometry'
import { defaultRoom, dimensions, makeOpening, makePanel, makeUnit, newId, newProject, openingPlacement, placement, sampleProject } from './model'
import { openingTitle, type OpeningPreset } from './openings'
import { resizeFeatures, usableFloorArea } from './floorGeometry'
import { useAreaEditor } from './AreaEditor'
import { PreviewBanner, ShareButton, useSharedProject } from './Share'
import { Elevation } from './Elevation'
import { CatalogPanel, Inspector, titleOf, type Group } from './Inspector'
import { OpeningInspector } from './OpeningInspector'
import MaterialsList from './MaterialsList'
import { DisplayPanel, PlanPanel, ProtrusionInspector, Walls } from './Panels'
import { Plan } from './Plan'
import RoomSetup from './RoomSetup'
import type { Article, Frame, Item, Opening, Project, Protrusion } from './types'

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
  const shared = useSharedProject()
  const unsaved = useRef<Project | null>(null)
  if (shared.loading) return <div className="shared-status" role="status">Terv betöltése…</div>
  if (shared.invalid) return <div className="shared-status">
    <h2>Ez a hivatkozás hibás vagy hiányos.</h2>
    <button className="primary" onClick={shared.close}>Vissza a saját tervemhez</button>
  </div>
  return <Planner key={shared.project ? 'shared' : 'local'} snapshot={shared.project} leave={shared.close}
    restoreLocal={() => unsaved.current ?? restore()} persist={p => { unsaved.current = save(p) ? null : p }}/>
}

function Planner({ snapshot, restoreLocal, leave, persist }: {
  snapshot: Project | null; restoreLocal: () => Project | null; leave: () => void; persist: (project: Project) => void
}) {
  const preview = !!snapshot
  const [existing] = useState(() => snapshot ?? restoreLocal())
  const [project,setProject] = useState(() => existing ?? sampleProject())
  const [page,setPage] = useState<Page>('main')
  const [view,setView] = useState<View>('3d')
  const [active,setActive] = useState('A')
  const [selected,setSelected] = useState<string | null>(null)
  const [group,setGroup] = useState<Group>('frames')
  const [panel,setPanel] = useState(() => !narrow())
  const [webgl,setWebgl] = useState(true)
  const controls = useRef<{ zoomBy: (factor:number) => void; reset: () => void }>(null)
  const walls = useMemo(() => solveRoom(project.room)!, [project.room])
  const wall = walls.find(w => w.id === active) ?? walls[0]
  const wallItems = project.objects.filter(o => o.wallId === wall.id)
  const openings = project.room.openings ?? []
  const wallOpenings = openings.filter(o => o.wallId === wall.id)
  const protrusions = project.room.protrusions ?? []
  const protrusion = protrusions.find(o => o.id === selected)
  const item = project.objects.find(o => o.id === selected)
  const opening = openings.find(o => o.id === selected)
  const chosen = view === 'wall' && item
  const lines = useMemo(() => bill(project.objects), [project.objects])
  const hits = useMemo(() => collisions(project,walls), [project,walls])
  const area = useMemo(() => usableFloorArea(walls,protrusions), [walls,protrusions])
  const update = (patch: Partial<Project>) => {
    if (!preview) setProject(old => ({ ...old, ...patch }))
  }
  useEffect(() => { if (!preview && project !== existing) persist(project) }, [project,preview,existing])

  const select = (id: string | null) => {
    setSelected(id)
    if (openings.some(o => o.id === id)) setGroup('openings')
    if (protrusions.some(o => o.id === id)) setGroup('protrusions')
    if (id && id !== 'couch') setPanel(true)
    if (!id && narrow()) setPanel(false)
  }
  const editor = useAreaEditor({
    project, walls, selected, select, preview, active: page === 'main' && view === 'plan',
    update: areas => update({ room: { ...project.room, areas } }),
  })
  const selectedWall = item?.wallId ?? opening?.wallId ?? protrusion?.wallId
  function show(next: View, wallId = selectedWall ?? active) {
    setActive(wallId)
    setView(next)
    if (next === '3d' || selectedWall !== wallId) setSelected(null)
    if (narrow()) setPanel(false)
  }
  const load = (p: Project) => {
    setProject(p)
    setPage('main')
    setSelected(null)
    setGroup('frames')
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
  function updateOpenings(next: Opening[]) {
    update({ room: { ...project.room, openings: next } })
  }
  function addOpening(preset: OpeningPreset) {
    const next = makeOpening(preset, wall.id, 0)
    next.offsetMm = openingPlacement(next, wall, wallOpenings, wallItems)
    updateOpenings([...openings,next])
    select(next.id)
  }
  function changeOpening(next: Opening) {
    updateOpenings(openings.map(o => o.id === next.id ? next : o))
  }
  function updateProtrusions(next: Protrusion[]) {
    update({ room: { ...project.room, protrusions: next } })
  }
  function addProtrusion(source?: Protrusion) {
    const next = source ? { ...source, id: newId(), offsetMm: source.offsetMm+source.widthMm } :
      { id: newId(), wallId: wall.id, widthMm: 600, depthMm: 300, offsetMm: Math.round((wall.lengthMm-600)/2) }
    updateProtrusions([...protrusions,next])
    setGroup('protrusions')
    select(next.id)
  }
  function changeProtrusion(next: Protrusion) {
    updateProtrusions(protrusions.map(o => o.id === next.id ? next : o))
  }
  function inspectOpening(id: string) {
    const target = openings.find(o => o.id === id)
    if (target) {
      show('wall', target.wallId)
      select(id)
    }
  }
  function duplicate() {
    if (protrusion) return addProtrusion(protrusion)
    if (opening) {
      const copy = { ...structuredClone(opening), id: newId(), offsetMm: opening.offsetMm + opening.widthMm }
      updateOpenings([...openings,copy])
      select(copy.id)
      return
    }
    if (!item) return
    const copy = { ...structuredClone(item), id: newId(), offsetMm: item.offsetMm + dimensions(item,project.objects).w }
    update({ objects: [...project.objects,copy] })
    select(copy.id)
  }
  function remove() {
    if (protrusion) updateProtrusions(protrusions.filter(o => o.id !== selected))
    else if (opening) updateOpenings(openings.filter(o => o.id !== selected))
    else update({ objects: project.objects.filter(o => o.id !== selected) })
    select(null)
  }
  function rotate() {
    select('couch')
    update({ couch: { ...project.couch, rotationDeg: (project.couch.rotationDeg + 90) % 360 } })
  }
  const heading = view === '3d' ? 'Megjelenés' : protrusion ? 'Falkiugrás' :
    editor.editing || editor.drawing ? 'Terület' : view === 'plan' ? 'Szoba' :
    opening ? openingTitle(opening) : chosen ? titleOf(chosen) : preview ? wall.id + ' fal' : 'Katalógus'
  const occupied = new Set([...project.objects,...openings,...protrusions].map(o => o.wallId))
  const minWalls = 1 + walls.findLastIndex(w => occupied.has(w.id))
  return <>
    <header>
      <div className="start">
        <div className="brand"><img src="./mark.svg" alt="" width="34" height="36"/><strong>BESTÅ</strong><span>Tervező</span></div>
        {page === 'main' && !preview && <FileMenu project={project} load={load} create={() => setPage('new')}/>}
      </div>
      {page === 'main' && <>
        <nav aria-label="Nézetek">{tabs.map(({ id,name,Icon }) =>
          <button key={id} disabled={id === '3d' && !webgl} aria-pressed={id === view}
            onClick={() => show(id)}><Icon/>{name}</button>)}</nav>
        <div className="header-actions">
          <ShareButton project={snapshot ?? project}/>
          <button className="primary list-button" aria-label="Anyaglista" onClick={() => setPage('list')}>
            <ClipboardList/><span>Anyaglista</span>{!!lines.length && <b>{lines.length}</b>}
          </button>
        </div>
      </>}
    </header>
    {snapshot && <PreviewBanner leave={leave} adopt={() => { persist(snapshot); leave() }}/>}
    {page === 'list' ? <MaterialsList lines={lines} back={() => setPage('main')}/> :
    page === 'edit' || page === 'new' ?
      <RoomSetup isNew={page === 'new'} initial={page === 'new' ? defaultRoom : project.room} minWalls={page === 'new' ? 3 : minWalls}
        onCancel={() => setPage('main')} onSave={(room,geometry) => load(page === 'new' ? newProject(room,geometry)
          : { ...project, room: resizeFeatures(project.room,room,geometry) })}/> :
    <main className="workspace">
      <div className={'stage ' + (view === '3d' ? 'scene' : 'dots')}>
        {view === 'wall' ? <>
          <div className="wall-toolbar"><Walls walls={walls} active={active} onWall={id => show('wall',id)}/></div>
          <Elevation key={wall.id} project={project} wall={wall} selected={selected} colliding={hits}
            onSelect={select} onChange={change} onOpeningChange={changeOpening} preview={preview} onProtrusionChange={changeProtrusion}/>
        </> : <>
          <div className="room-info">
            {preview ? <h2>Nappali</h2> :
              <button onClick={() => setPage('edit')} aria-label="Szoba szerkesztése">Nappali <Pencil size={16}/></button>}
            <span>{area.toLocaleString('hu-HU',{ maximumFractionDigits: 2 })} m² · {cm(project.room.ceilingHeightMm)} cm belmagasság</span>
          </div>
          {view === 'plan' ?
            <Plan project={project} walls={walls} selected={selected} colliding={hits} onSelect={select} onOpening={inspectOpening}
              preview={preview} layer={editor.layer} overlay={editor.overlay} onProtrusionChange={changeProtrusion}
              onWall={id => show('wall',id)} onMove={couch => update({ couch })}/> :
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
            </> : editor.drawing ? editor.toolbar : !preview && <span className="hint"><Move/>
              {editor.editing ? 'A területet húzással mozgathatod.' : protrusion ?
                'A kék fogantyúval állíthatod a mélységet.' : 'A kanapét húzással mozgathatod.'}
            </span>}
          </div>
        </>}
        {!panel && <button className="icon expand" aria-label="Oldalsáv megnyitása" onClick={() => setPanel(true)}><PanelRightOpen/></button>}
      </div>
      {panel && <aside>
        <div className="panel-title">
          {(chosen || protrusion || editor.editing || (opening && view === 'wall')) &&
            <button className="icon" aria-label={view === 'plan' ? 'Szoba' : preview ? 'A falon' : 'Katalógus'}
              onClick={() => setSelected(null)}><ChevronLeft/></button>}
          <h2>{heading}</h2>
          <button className="icon" aria-label="Oldalsáv bezárása" onClick={() => setPanel(false)}><PanelRightClose/></button>
        </div>
        <div className="scroll" key={view + (selected ?? '')}>
          {view === '3d' ? <DisplayPanel project={project} walls={walls} active={active} preview={preview}
            onWall={id => { if (id === active) controls.current?.reset(); else setActive(id) }}
            update={display => setProject({ ...project, display })}/> :
          protrusion ? <fieldset disabled={preview}><ProtrusionInspector value={protrusion} height={project.room.ceilingHeightMm}
            change={changeProtrusion} remove={remove} duplicate={duplicate}/></fieldset> :
          view === 'plan' ? <>
            {editor.panel}
            {!editor.editing && !editor.drawing && <PlanPanel project={project} walls={walls} item={item} preview={preview} select={select}
              onWall={id => show('wall',id)} rotate={rotate} selectSofa={() => select('couch')} setSide={side => {
                select('couch')
                update({ couch: { ...project.couch, shape: { ...project.couch.shape, side } } })
              }}/>}
          </> : opening || chosen ? <fieldset disabled={preview}>
            {opening ? <OpeningInspector opening={opening} onChange={changeOpening} remove={remove} duplicate={duplicate}/> :
              chosen && <Inspector item={chosen} onChange={change} remove={remove} duplicate={duplicate}/>}
          </fieldset> :
            <CatalogPanel add={add} items={wallItems} select={select} openings={wallOpenings} preview={preview}
              protrusions={protrusions.filter(o => o.wallId === wall.id)} addProtrusion={() => addProtrusion()}
              addOpening={addOpening} selectedGroup={group} onGroup={setGroup}/>}
        </div>
      </aside>}
    </main>}
  </>
}
