import { lazy, memo, type ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box, ChevronDown, ChevronLeft, ClipboardList, Download, FilePlus2, FolderOpen, Footprints, Hand,
  LayoutPanelTop, Lightbulb, Maximize, Minus, Moon, Sun, Move, Orbit, PanelRightClose, PanelRightOpen, Pencil,
  AirVent, Heater, Plus, Ruler, Scan, Tv, Upload } from 'lucide-react'
import { DecorInspector, Furnish, OnSurface } from './DecorPanel'
import { changeDecor, copyItem, decorName, deleteItem, fourChairs, isAvailable, isCeiling, localPoint, newDecor, onSurface, placedDecor, removeDecor, supports, tvSize } from './decor'
import { isSmallSpeaker, speakerStand, speakerStands } from './speakerStands'
import { kitchensFor } from './kitchenLayouts'
import { resizeCeiling, setPower } from './lighting'
import type { Lamp } from './lamps'
import './Lighting.css'
import { collection, selectable, sku, type Collection } from './products'
import { bill } from './bom'
import { placedWardrobes, wardrobeFor, wardrobeSpans } from './wardrobes'
import { cm, frameOf } from './catalog'
import type { wardrobeRow } from './storagePlacement'
import { exportFile, readProject, restore, save } from './files'
import { loadPax } from './pax'
import { collisions, placeWallFixture, solveRoom } from './geometry'
import { isWallFixture, resizeWallFixtures } from './wallFixtures'
import { defaultRoom, makeOpening, makePanel, makeUnit, newId, newProject, openingPlacement, placement, sampleProject } from './model'
import { openingTitle, type OpeningPreset } from './openings'
import { resizeFeatures, usableFloorArea } from './floorGeometry'
import './RoomSetup.css'
import { useAreaEditor } from './AreaEditor'
import { PreviewBanner, ShareButton, useSharedProject } from './Share'
import { Elevation } from './Elevation'
import { CatalogPanel, Inspector, titleOf, type Group } from './Inspector'
import { OpeningInspector } from './OpeningInspector'
import { AreaLabels, DisplayPanel, PlanPanel, ProtrusionInspector, Walls } from './Panels'
import { Plan } from './Plan'
import { PlanControls } from './PlanControls'
import { alignWall, resolveOrientation } from './planGeometry'
import { useWalk } from './Walk'
import { relocateWalk } from './walkGeometry'
import type { CameraControls } from './Room3D'
import type { Article, CornerWardrobe, Decor, DecorKind, Product, Frame, Item, Opening, PlanOrientation, Project, Protrusion, StorageItem, WalkPose } from './types'

const StoragePanel=lazy(()=>import('./StoragePanel'))
const StraightPicker=lazy(async()=> (await Promise.all([import('./StoragePanel'),loadPax()]))[0])
const WardrobePanel=lazy(async()=> (await Promise.all([import('./WardrobePanel'),loadPax()]))[0])
const RoomSetup=lazy(()=>import('./RoomSetup'))
const MaterialsList=lazy(()=>import('./MaterialsList'))
const LightingPanel=lazy(()=>import('./LightingPanel'))
const Shop = lazy(()=>import('./Shop'))
const noDecor:Decor[]=[]
const DistanceTool = lazy(() => import('./DistanceTool'))
const Room3D = lazy(() => import('./Room3D'))
const tabs = [
  { id: 'plan', name: 'Alaprajz', Icon: Scan },
  { id: 'wall', name: 'Falnézet', Icon: LayoutPanelTop },
  { id: '3d', name: '3D', Icon: Box },
  { id: 'walk', name: 'Bejárás', Icon: Footprints },
] as const
type View = typeof tabs[number]['id']
type Page = 'main' | 'new' | 'edit' | 'list'
const noOpenings: Opening[] = []
const noProtrusions: Protrusion[] = []
const squareMetres = new Intl.NumberFormat('hu-HU',{ maximumFractionDigits:2 })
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
      <button onClick={() => exportFile('szobarista-terv.json','application/json', JSON.stringify(project,null,2))}><Download/>Projekt mentése</button>
    </div>}
    <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => {
      const current = e.target.files?.[0]
      e.target.value = ''
      if (!current) return
      const next = await readProject(await current.text())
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
  return <OpenPlanner key={shared.project ? 'shared' : 'local'} snapshot={shared.project} leave={shared.close}
    restoreLocal={() => unsaved.current ?? restore()} persist={p => { unsaved.current = save(p) ? null : p }}/>
}

type PlannerProps = { snapshot:Project | null; leave:()=>void; persist:(project:Project)=>void }

function OpenPlanner(props:PlannerProps & {restoreLocal:typeof restore}) {
  const [initial,setInitial]=useState(()=>props.snapshot ?? props.restoreLocal())
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    if (initial instanceof Promise) initial.then(setInitial,()=>setFailed(true))
  },[initial])
  if (failed) return <div className="shared-status" role="alert">A gardróbkatalógus nem töltődött be.
    <button className="primary" onClick={()=>location.reload()}>Újratöltés</button>
  </div>
  if (initial instanceof Promise) return <div className="shared-status" role="status">Terv betöltése…</div>
  return <Planner {...props} existing={initial}/>
}

// Keep the drawing and collision feedback live. The catalogue and inspector
// catch up at release, without rebuilding their controls on each pointer move.
const Sidebar=memo(function Sidebar({children}:{held:boolean; children:ReactNode}) {
  return <aside>{children}</aside>
},(before,after)=>before.held && after.held)

function Planner({snapshot,existing,leave,persist}:PlannerProps & {existing:Project|null}) {
  const preview = !!snapshot
  const [project,setProject] = useState(() => existing ?? sampleProject())
  const [page,setPage] = useState<Page>('main')
  const [view,setView] = useState<View>('3d')
  const [active,setActive] = useState(snapshot?.wardrobes?.[0]?.wallId ?? 'A')
  const [selected,setSelected] = useState<string | null>(null)
  const [group,setGroup] = useState<Group>('frames')
  const [shop,setShop]=useState<Collection>()
  const [storagePicker,setStoragePicker]=useState<{kind:StorageItem['kind']; current?:Item}>()
  const [choosingWardrobe,setChoosingWardrobe]=useState<boolean|string>(false)
  const [lighting,setLighting]=useState(false)
  const [lampSupport,setLampSupport]=useState<string>()
  const [panel,setPanel] = useState(() => !narrow())
  const [webgl,setWebgl] = useState(true)
  const [aligning,setAligning] = useState(false)
  const [held,setHeld] = useState(false)
  const heldPointer=useRef<number|null>(null)
  const controls = useRef<CameraControls>(null)
  const [measuring,setMeasuring] = useState(false)
  const closeRuler = useCallback(() => setMeasuring(false),[])
  const { room, objects, couch } = project
  const walls = useMemo(() => solveRoom(room)!, [room.walls,room.cornerAnglesDeg,room.ceilingHeightMm])
  const orientation = useMemo(() => resolveOrientation(project.plan,walls),[project.plan,walls])
  const rotationDeg = orientation?.rotationDeg ?? 0
  const wall = walls.find(w => w.id === active) ?? walls[0]
  const wallItems = useMemo(() => objects.filter(o => o.wallId === wall.id),[objects,wall])
  const openings = room.openings ?? noOpenings
  const wallOpenings = openings.filter(o => o.wallId === wall.id)
  const protrusions = room.protrusions ?? noProtrusions
  const protrusion = protrusions.find(o => o.id === selected)
  const item = project.objects.find(o => o.id === selected)
  const wardrobe = project.wardrobes?.find(o => o.id === selected)
  const nextWall = walls[(walls.indexOf(wall)+1)%walls.length]
  const onWall = (o: CornerWardrobe) => o.wallId === wall.id || o.wallId === nextWall.id
  const opening = openings.find(o => o.id === selected)
  const decor=project.decor??noDecor
  const decoration=decor.find(o=>o.id===selected)
  const mountedWall=decoration?.wallId??objects.find(o=>o.id===decoration?.supportId)?.wallId
  const storage = item && 'model' in item ? item : undefined
  const chosen = view === 'wall' && (item?.kind==='unit' || item?.kind==='topPanel') && item
  const saved = useRef(existing)
  const purchases = held && saved.current ? saved.current : project
  const lines = useMemo(() => bill(purchases.objects,purchases.decor,purchases.wardrobes,purchases.room),
    [purchases.objects,purchases.decor,purchases.wardrobes,purchases.room])
  const placed = useMemo(()=>placedDecor(project,walls),[objects,decor,walls,room.ceilingHeightMm])
  const kitchens = useMemo(()=>kitchensFor(purchases.room,walls),[purchases.room,walls])
  const hits = useMemo(() => collisions(project,walls,placed,kitchens), [objects,project.wardrobes,placed,couch,openings,protrusions,walls,kitchens])
  const area = useMemo(() => usableFloorArea(walls,protrusions), [walls,protrusions])
  const update = (patch: Partial<Project>) => {
    if (!preview) setProject(old => ({ ...old, ...patch }))
  }
  const saveWalk = useCallback((walk: WalkPose | undefined) => setProject(p => ({ ...p, walk })),[])
  const walk = useWalk({ project, walls, rotationDeg, controls, active: page === 'main' && view === 'walk', save:saveWalk })
  const sceneVisible = view === '3d' || (view === 'walk' && !!walk.bridge)
  function changePlan(plan: PlanOrientation) {
    setProject(p => ({ ...p, plan }))
    setAligning(false)
  }
  useEffect(() => {
    if (!aligning) return
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setAligning(false) }
    window.addEventListener('keydown',escape)
    return () => window.removeEventListener('keydown',escape)
  }, [aligning])
  // Keep the drag responsive. Check the observer position and write the final project once on release.
  const pending = useRef(project)
  useEffect(() => {
    const release = (e:Event) => {
      if ('pointerId' in e && e.pointerId!==heldPointer.current) return
      if (e.type==='lostpointercapture' && e.target instanceof Element && !e.target.matches('.drawing,.plan-dial')) return
      heldPointer.current=null
      setHeld(false)
    }
    const flush = () => {
      if (!preview && pending.current !== saved.current) persist(pending.current)
    }
    // Let the drawing apply the final pointer position before persistence resumes.
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
    window.addEventListener('lostpointercapture',release)
    window.addEventListener('blur',release)
    window.addEventListener('pagehide',flush)
    return () => {
      window.removeEventListener('pointerup',release)
      window.removeEventListener('pointercancel',release)
      window.removeEventListener('lostpointercapture',release)
      window.removeEventListener('blur',release)
      window.removeEventListener('pagehide',flush)
    }
  },[preview,persist])
  useLayoutEffect(() => {
    pending.current = project
    if (held || preview || saved.current === project) return
    if (project.walk && (saved.current?.room !== room || saved.current.objects !== objects || saved.current.couch !== couch || saved.current.decor !== project.decor || saved.current.wardrobes !== project.wardrobes)) {
      const pose = relocateWalk(project,walls)
      if (pose !== project.walk) {
        saveWalk(pose)
        return
      }
    }
    persist(project)
    saved.current = project
  }, [held,project,preview,walls,persist,saveWalk])

  const select = (id: string | null, gesture?: 'drag') => {
    setAligning(false)
    if (view==='plan' && decor.some(o=>o.id===id && isCeiling(o))) setLighting(true)
    setSelected(id)
    if (openings.some(o => o.id === id)) setGroup('openings')
    if (protrusions.some(o => o.id === id)) setGroup('protrusions')
    if (id && id !== 'couch' && gesture !== 'drag') setPanel(true)
    if (!id && narrow()) setPanel(false)
  }
  const editor = useAreaEditor({
    project, walls, kitchens, hits, selected, select, preview, rotationDeg, active: page === 'main' && view === 'plan',
    update: areas => update({ room: { ...project.room, areas } }),
  })
  const wardrobeWall = wardrobe && (onWall(wardrobe) ? wall.id : wardrobe.wallId)
  const selectedWall = wardrobeWall ?? mountedWall ?? item?.wallId ?? opening?.wallId ?? protrusion?.wallId
  function show(next: View, wallId = selectedWall ?? active) {
    closeRuler()
    if (view === 'walk' && next !== 'walk') walk.bridge?.stop()
    setLighting(false)
    setLampSupport(undefined)
    setActive(wallId)
    setView(next)
    setAligning(false)
    if (lighting || next === '3d' || next === 'walk' || selectedWall !== wallId) setSelected(null)
    if (narrow()) setPanel(false)
  }
  const load = (p: Project) => {
    closeRuler()
    setProject(p)
    setLighting(false)
    setLampSupport(undefined)
    setShop(undefined)
    setAligning(false)
    setPage('main')
    setSelected(null)
    setGroup('frames')
    setActive(p.wardrobes?.[0]?.wallId ?? 'A')
    setView('plan')
    setPanel(!narrow())
  }
  function setStorage(next:StorageItem) {
    if (!storagePicker?.current) update({objects:[...objects,next]})
    else change(next)
    setStoragePicker(undefined)
    setActive(next.wallId)
    setGroup(next.kind==='stand'?'tv':'frames')
    select(next.id)
  }
  function setWardrobe(value: CornerWardrobe, row?:ReturnType<typeof wardrobeRow>) {
    const list = (project.wardrobes ?? []).filter(o=>o!==row?.previous)
    update({objects:row?.objects ?? objects,wardrobes: wardrobe ? list.map(o => o.id === value.id ? value : o) : [...list,value]})
    if (!onWall(value)) setActive(value.wallId)
    setChoosingWardrobe(false)
    select(value.id)
  }
  const fixedSpans = () => wardrobeSpans(placedWardrobes(project,walls),wall.id)
  function add(part: Article) {
    const panel = part.category === 'topPanels'
    const x = placement(wallItems,wall,part,panel,fixedSpans())
    const next = panel ? makePanel(part,wall.id,x) : makeUnit(part as Frame,wall.id,x)
    const combined=[...objects,next]
    const bases=supports(next,combined)
    const extras=bases.length?decor.map(o=>{
      const base=bases.find(b=>b.id===o.supportId)
      if(!base)return o
      return onSurface(o,base,combined)
    }):project.decor
    update({objects:combined,decor:extras})
    select(next.id)
  }
  function change(next: Item) {
    update({objects:objects.map(o => o.id === next.id ? next : o)})
  }
  const support=objects.find(o=>o.id===lampSupport)
  function openLights(base?:Item) {
    if (view==='wall') setView('plan')
    setLampSupport(base?.id)
    setLighting(true)
    setAligning(false)
    setSelected(null)
    setPanel(true)
    walk.bridge?.stop()
  }
  function closeLights() {
    setLighting(false)
    setSelected(null)
    setLampSupport(undefined)
  }
  function addLight(lamp:Lamp) {
    if(preview || !lamp.available)return
    const light={...newDecor('lamp',walls),lampId:lamp.articleNumber,on:true}
    const next=lamp.mount==='table' && support ? onSurface({...light,x:0,y:-lamp.baseZ},support,objects) : light
    update({decor:[...decor,next]})
    select(next.id)
  }
  function addDecor(kind:DecorKind,target?:Item|'stand',product?:Product) {
    if(preview || (product && !selectable(product)))return
    if(kind==='lamp')return openLights(target==='stand'?undefined:target)
    let next=newDecor(kind,walls,product,room.ceilingHeightMm)
    const support=target??(isSmallSpeaker(kind)?objects.find(o=>o.kind==='topPanel')??objects[0]:undefined)
    if(isWallFixture(kind)) next=placeWallFixture(next,project,wall,walls)
    else if(support==='stand') {
      if(!isSmallSpeaker(kind))return
      next.standHeightMm=speakerStands[kind].defaultHeight
      if(view==='wall')setView('plan')
    }
    else if(support) {
      Object.assign(next,onSurface({...next,x:0,y:0},support,objects))
    } else if(isSmallSpeaker(kind)) return
    else if(kind==='tv'&&view==='wall') {
      Object.assign(next,{wallId:wall.id,x:wall.lengthMm/2,y:1100-tvSize(55,true).h/2})
    }
    update({decor:[...decor,next]})
    select(next.id)
  }
  function changeDecoration(next:Decor) {
    update({decor:changeDecor(decor,next)})
    if (view==='plan' && isWallFixture(next.kind) && next.wallId && next.wallId!==active) setActive(next.wallId)
    if(view==='wall') {
      const wallId=next.wallId??objects.find(o=>o.id===next.supportId)?.wallId
      if(wallId)setActive(wallId)
      else setView('plan')
    }
  }
  function chooseProduct(p:Product) {
    if(!shop||shop!==collection(p)||!selectable(p))return
    if(decoration?.kind===shop)changeDecoration({...decoration,sku:sku(p)})
    else addDecor(shop,shop==='plant'?item:undefined,p)
    setShop(undefined)
  }
  function arrange() {
    if(decoration?.kind!=='table')return
    const group=decor.filter(o=>o.tableId===decoration.id)
    const seats=fourChairs(decoration)
    update({decor:[...decor.filter(o=>o.tableId!==decoration.id).map(o=>o===decoration?{...o,linked:true}:o),
      ...seats.map((s,i)=>group[i]?{...s,id:group[i].id}:s)]})
  }
  function updateOpenings(next: Opening[]) {
    update({ room: { ...project.room, openings: next } })
  }
  function addOpening(preset: OpeningPreset) {
    const next = makeOpening(preset, wall.id, 0)
    next.offsetMm = openingPlacement(next, wall, wallOpenings, wallItems, fixedSpans())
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
    if(decoration) {
      if(!isAvailable(decoration))return
      const id=newId(), dy=decoration.wallId||decoration.supportId?0:200
      const stand=speakerStand(decoration)
      const copy=isWallFixture(decoration.kind)
        ? placeWallFixture({...decoration,id},project,walls.find(w=>w.id===decoration.wallId)!,walls)
        : stand ? {...decoration,id,...localPoint(decoration,stand.base.w+50,0)}
        : {...decoration,id,tableId:undefined,x:decoration.x+200,y:decoration.y+dy}
      const extra=decor.filter(o=>o.tableId===decoration.id).map(o=>({...o,id:newId(),tableId:id,x:o.x+200,y:o.y+dy}))
      update({decor:[...decor,copy,...extra]})
      select(copy.id)
      return
    }
    if (!item) return
    const copy=copyItem(project,item)
    update({objects:copy.objects,decor:copy.decor})
    select(copy.id)
  }
  function remove() {
    if (protrusion) updateProtrusions(protrusions.filter(o => o.id !== selected))
    else if (opening) updateOpenings(openings.filter(o => o.id !== selected))
    else if(wardrobe)update({wardrobes:project.wardrobes?.filter(o => o !== wardrobe)})
    else if(decoration)update({decor:removeDecor(decor,decoration.id)})
    else if(item)update(deleteItem(project,item.id))
    select(null)
  }
  function rotate() {
    select('couch')
    update({ couch: { ...project.couch, rotationDeg: (project.couch.rotationDeg + 90) % 360 } })
  }
  const heading = lighting && !decoration ? 'Világítás' : view === 'walk' ? 'Bejárás' : view === '3d' ? 'Megjelenés' : storage ? titleOf(storage) : wardrobe ? wardrobeFor(wardrobe.model)!.nameHu : decoration ? decorName(decoration) : protrusion ? 'Falkiugrás' :
    editor.editing || editor.drawing ? 'Terület' : view === 'plan' ? 'Szoba' :
    opening ? openingTitle(opening) : chosen ? titleOf(chosen) : preview ? wall.id + ' fal' : 'Katalógus'
  const occupied = new Set([...project.objects,...openings,...protrusions].map(o => o.wallId))
  for(const d of decor)if(d.wallId)occupied.add(d.wallId)
  for(const o of project.wardrobes ?? []) occupied.add(o.wallId)
  const Picker=storagePicker?.kind==='straight'?StraightPicker:StoragePanel
  const minWalls = 1 + walls.findLastIndex(w => occupied.has(w.id))
  return <>
    <header onPointerDownCapture={() => walk.bridge?.stop()} onFocusCapture={() => walk.bridge?.stop()}>
      <div className="start">
        <div className="brand"><img src="./mark.svg" alt="" width="34" height="36"/><strong>Szobarista</strong></div>
        {page === 'main' && !preview && <FileMenu project={project} load={load} create={() => setPage('new')}/>}
      </div>
      {page === 'main' && <>
        <nav aria-label="Nézetek">{tabs.map(({ id,name,Icon }) =>
          <button key={id} disabled={(id === '3d' || id === 'walk') && !webgl} aria-pressed={id === view}
            onClick={() => show(id)}><Icon/>{name}</button>)}</nav>
        <div className="header-actions">
          <button className="secondary ruler-toggle" aria-label="Távolságmérés" title="Távolságmérés" aria-pressed={measuring}
            onClick={() => {
              if (narrow()) setPanel(false)
              setAligning(false)
              setMeasuring(!measuring)
            }}><Ruler/><span>Mérés</span></button>
          <ShareButton project={snapshot ?? project}/>
          <button className="primary list-button" aria-label="Anyaglista" onClick={() => setPage('list')}>
            <ClipboardList/><span>Anyaglista</span>{!!lines.length && <b>{lines.length}</b>}
          </button>
        </div>
      </>}
    </header>
    {storagePicker && <Suspense fallback={<div className="shop-loading" role="status">Katalógus betöltése…</div>}>
      <Picker project={project} walls={walls} active={wall.id} {...storagePicker}
        openCorner={sku=>{setStoragePicker(undefined);setChoosingWardrobe(sku)}}
        change={setStorage} close={()=>setStoragePicker(undefined)}/>
    </Suspense>}
    {choosingWardrobe && <Suspense fallback={<div className="shop-loading" role="status">Katalógus betöltése…</div>}>
      <WardrobePanel project={project} walls={walls} active={view==='wall'?wall.id:undefined}
        insert={typeof choosingWardrobe==='string'?choosingWardrobe:undefined}
        change={setWardrobe} close={()=>setChoosingWardrobe(false)}/>
    </Suspense>}
    {shop&&<Suspense fallback={<div className="shop-loading" role="status">Katalógus betöltése…</div>}>
      <Shop kind={shop} onCabinet={shop==='plant' && !!item} choose={chooseProduct} close={()=>setShop(undefined)} current={decoration?.sku}/>
    </Suspense>}
    {snapshot && <PreviewBanner leave={leave} adopt={() => { persist(snapshot); leave() }}/>}
    <Suspense fallback={<div className="loading" role="status">Betöltés…</div>}>
    {page === 'list' ? <MaterialsList lines={lines} back={() => setPage('main')}/> :
    page === 'edit' || page === 'new' ?
      <RoomSetup isNew={page === 'new'} initial={page === 'new' ? defaultRoom : project.room} minWalls={page === 'new' ? 3 : minWalls}
        onCancel={() => setPage('main')} onSave={(next,geometry) => {
          if (page==='new') return load(newProject(next,geometry))
          const resized=resizeFeatures(room,next,geometry)
          const lights=resizeCeiling(project.decor,walls,geometry)
          load({...project,room:resized,plan:resolveOrientation(project.plan,geometry),
            decor:resizeWallFixtures(lights,room,resized,geometry)})
        }}/> :
    <main className="workspace">
      <div className={'stage ' + (sceneVisible ? project.display.night ? 'scene night' : 'scene' : 'dots') + (view === 'walk' ? ' walk' : '') + (measuring ? ' measuring' : '')}
        onPointerDownCapture={e => {
          if (!measuring && e.isPrimary && e.button===0 && (e.target as Element).closest('.drawing,.plan-dial')) {
            heldPointer.current=e.pointerId
            setHeld(true)
          }
        }}>
        <div className="scene-host" hidden={!sceneVisible}>
          <Suspense fallback={<div className="loading"><Box/></div>}>
            <Room3D project={project} walls={walls} colliding={hits} activeWall={active} controlsRef={controls}
              visible={sceneVisible} walk={view === 'walk' ? walk.bridge : undefined}
              onUnavailable={() => { setWebgl(false); show('plan') }}/>
          </Suspense>
        </div>
        {view === 'walk' ? <>
          {walk.stage}
          <div className="bottom-tools">{walk.toolbar}</div>
        </> : view === 'wall' ? <>
          <div className="wall-toolbar"><Walls walls={walls} active={active} onWall={id => show('wall',id)}/></div>
          <Elevation measuring={measuring} kitchens={kitchens} placed={placed} key={wall.id} project={project} wall={wall} walls={walls} onDecor={changeDecoration} selected={selected} colliding={hits}
            onSelect={select} onChange={change} onOpeningChange={changeOpening} preview={preview} onProtrusionChange={changeProtrusion}/>
        </> : <>
          <div className="room-info">
            {preview ? <h2>Nappali</h2> :
              <button onClick={() => setPage('edit')} aria-label="Szoba szerkesztése">Nappali <Pencil size={16}/></button>}
            <span>{squareMetres.format(area)} m² · {cm(project.room.ceilingHeightMm)} cm belmagasság</span>
          </div>
          {view === 'plan' &&
            <Plan lighting={lighting} kitchens={kitchens} placed={placed} project={project} walls={walls} selected={selected} colliding={hits} onSelect={select} onOpening={inspectOpening}
              preview={preview} layer={editor.layer} overlay={editor.overlay} onProtrusionChange={changeProtrusion}
              rotation={rotationDeg} aligning={aligning} onAlign={w => changePlan(alignWall(w))}
              onDecor={changeDecoration} onSlide={objects => update({objects})} onOpeningMove={changeOpening}
              onWall={id => show('wall',id)} onMove={couch => update({ couch })}/>}
          <div className="bottom-tools">
            {view === '3d' ? <>
              <div className="tool-group">
                <button className="icon" aria-label="Kicsinyítés" onClick={() => controls.current?.zoomBy(.8)}><Minus/></button>
                <button className="icon" aria-label="Nagyítás" onClick={() => controls.current?.zoomBy(1.25)}><Plus/></button>
                <button className="icon" aria-label="Nézet alaphelyzetbe" onClick={() => controls.current?.reset()}><Maximize/></button>
              </div>
              <span className="hint"><Orbit/>Forgatás <Hand/>Mozgatás</span>
            </> : editor.toolbar && !aligning ? editor.toolbar : <>
              <PlanControls angle={rotationDeg} orientation={orientation} walls={walls} change={changePlan}
                aligning={aligning} toggle={() => { if(lighting) closeLights(); setAligning(!aligning) }}/>
              {!preview && !aligning && <span className="hint"><Move/>
                {lighting ? 'A lámpákat húzással mozgathatod.' : editor.editing ? 'A területet húzással mozgathatod.' : protrusion ?
                  'A kék fogantyúval állíthatod a mélységet.' : couch.removed ?
                  'A falra koppintva megnyílik a falnézet.' : 'A kanapét húzással mozgathatod.'}
              </span>}
            </>}
          </div>
        </>}
        <div className="view-options">
          {sceneVisible && <button className="icon expand" aria-label="Éjszakai mód" title={project.display.night?'Nappal':'Éjszaka'}
            aria-pressed={!!project.display.night} onClick={()=>setProject(p=>({...p,display:{...p.display,night:!p.display.night}}))}>
            {project.display.night?<Moon/>:<Sun/>}
          </button>}
          {(sceneVisible || view==='plan') && !editor.drawing && !aligning &&
            <button className="icon expand" aria-label="Világítás" title="Világítás" aria-pressed={lighting}
              onClick={()=>lighting && panel ? closeLights() : openLights()}><Lightbulb/></button>}
          {(view === 'plan' || view === '3d') &&
            <AreaLabels display={project.display} update={display => setProject({ ...project, display })}/>}
          {!panel && <button className="icon expand" aria-label="Oldalsáv megnyitása" onClick={() => setPanel(true)}><PanelRightOpen/></button>}
        </div>
        {measuring && <Suspense fallback={<div className="loading ruler-loading" role="status">Mérőeszköz betöltése…</div>}>
          <DistanceTool key={view+wall.id+sceneVisible} camera={controls} close={closeRuler}
            mode={sceneVisible ? 'scene' : view === 'wall' ? 'wall' : view === 'walk' ? 'placement' : 'plan'}
            project={project} walls={walls} wall={wall} lighting={lighting} placed={placed}/>
        </Suspense>}
      </div>
      {panel && <Sidebar held={held}>
        <div className="panel-title">
          {lighting && !decoration && <button className="icon" aria-label="Vissza" onClick={closeLights}><ChevronLeft/></button>}
          {(decoration || storage || wardrobe || chosen || protrusion || editor.editing || (opening && view === 'wall')) &&
            <button className="icon" aria-label={lighting ? 'Vissza a világításhoz' : view === 'plan' ? 'Szoba' : preview ? 'A falon' : 'Katalógus'}
              onClick={() => setSelected(null)}><ChevronLeft/></button>}
          <h2>{heading}</h2>
          <button className="icon" aria-label="Oldalsáv bezárása" onClick={() => setPanel(false)}><PanelRightClose/></button>
        </div>
        <div className="scroll" key={view + (lighting?'lighting':'') + (selected ?? '')}>
          {lighting && !decoration ? <Suspense fallback={<div className="loading">Betöltés…</div>}>
            <LightingPanel project={project} kitchens={kitchens} support={support} preview={preview} plan={view==='plan'}
              power={(ids,on)=>setProject(p=>setPower(p,ids,on))} edit={select} add={addLight}/>
          </Suspense> : view === 'walk' ? walk.panel : view === '3d' ? <DisplayPanel project={project} walls={walls} active={active} preview={preview}
            onWall={id => { if (id === active) controls.current?.reset(); else setActive(id) }}
            update={display => setProject({ ...project, display })}/> :
          storage ? <fieldset disabled={preview}><Suspense fallback={<div className="loading">Betöltés…</div>}>
            <StoragePanel key={storage.id} item={storage} red={hits.has(storage.id)} change={change} remove={remove}
              duplicate={duplicate} swap={()=>setStoragePicker({kind:storage.kind,current:storage})}/>
            {!preview&&<OnSurface item={storage} add={addDecor} plants={()=>setShop('plant')}/>}
          </Suspense></fieldset> :
          wardrobe ? <fieldset disabled={preview}><Suspense fallback={<div className="loading">Betöltés…</div>}>
            <WardrobePanel project={project} walls={walls} item={wardrobe} red={hits.has(wardrobe.id)}
              change={setWardrobe} remove={remove}/>
          </Suspense></fieldset> :
          decoration ? <fieldset disabled={preview}><DecorInspector key={decoration.id} project={project} walls={walls}
            p={placed.find(p=>p.item.id===decoration.id)!} red={hits.has(decoration.id)}
            change={changeDecoration} duplicate={duplicate} remove={remove} chairs={arrange} shop={setShop}/></fieldset> :
          protrusion ? <fieldset disabled={preview}><ProtrusionInspector value={protrusion} height={project.room.ceilingHeightMm}
            change={changeProtrusion} remove={remove} duplicate={duplicate}/></fieldset> :
          view === 'plan' ? <>
            {!editor.editing&&!editor.drawing&&selected!=='couch'&&<Furnish openStorage={kind=>setStoragePicker({kind})} openWardrobes={()=>setChoosingWardrobe(true)} project={project} item={item} preview={preview}
              hits={hits} select={id=>openings.some(o=>o.id===id)?inspectOpening(id):select(id)} add={addDecor} shop={setShop}/>}
            {editor.panel}
            {!editor.editing && !editor.drawing && <PlanPanel project={project} walls={walls} item={item} preview={preview} select={select}
              toggleSofa={() => {
                if (!couch.removed && selected === 'couch') select(null)
                update({ couch:{ ...couch, removed:!couch.removed } })
              }}
              onWall={id => aligning ? changePlan(alignWall(walls.find(w => w.id === id)!)) : show('wall',id)} rotate={rotate} selectSofa={() => select('couch')} setSide={side => {
                select('couch')
                update({ couch: { ...project.couch, shape: { ...project.couch.shape, side } } })
              }}/>}
          </> : opening || chosen ? <fieldset disabled={preview}>
            {opening ? <OpeningInspector key={opening.id} opening={opening} room={room} wallLength={wall.lengthMm} onChange={changeOpening} remove={remove} duplicate={duplicate}/> :
              chosen && <><Inspector item={chosen} onChange={change} remove={remove} duplicate={duplicate}/>
              {!preview && chosen.kind==='unit' && frameOf(chosen).tvBench && !objects.some(o=>supports(o,objects).includes(chosen)) &&
                <button className="secondary mount-tv" onClick={()=>setStoragePicker({kind:'stand',current:chosen})}>TV-állvány cseréje</button>}
              {!preview&&<OnSurface item={chosen} add={addDecor} plants={()=>setShop('plant')}/>}</>}
          </fieldset> :
            <>{!preview&&<div className="wall-fixtures">
              <button className="secondary" onClick={()=>addDecor('tv')}><Tv/>TV a falra</button>
              <button className="secondary" onClick={()=>addDecor('radiator')}><Heater/>Radiátor</button>
              <button className="secondary" onClick={()=>addDecor('ac')}><AirVent/>Klíma</button>
            </div>}
            <CatalogPanel openStorage={kind=>setStoragePicker({kind})} wardrobes={project.wardrobes?.filter(onWall) ?? []} openWardrobes={()=>setChoosingWardrobe(true)}
              add={add} items={wallItems} select={select} openings={wallOpenings} preview={preview}
              protrusions={protrusions.filter(o => o.wallId === wall.id)} addProtrusion={() => addProtrusion()}
              addOpening={addOpening} selectedGroup={group} onGroup={setGroup}/></>}
        </div>
      </Sidebar>}
    </main>}
    </Suspense>
  </>
}
