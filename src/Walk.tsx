import { Footprints, Hand, MapPin, Maximize, Minus, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { WalkMap } from './WalkMap'
import { headroom, makeWalkSpace, relocateWalk } from './walkGeometry'
import { startPose, walkMotion } from './walkMotion'
import type { Project, WalkBridge, WalkPose, Wall } from './types'
import './Walk.css'

type Options = {
  project: Project; walls: Wall[]; active: boolean; rotationDeg: number
  save: (pose?: WalkPose) => void
  controls: RefObject<{ zoomBy: (factor: number) => void; reset: () => void } | null>
}

const presets: [string,number][] = [['Ülő',1100],['Álló',1600],['Magas',1750]]
const layers = {
  showAreas: 'Területek megjelenítése',
  showSwings: 'Ajtók nyitási íve',
  showCollisions: 'Ütközések megjelenítése',
}

function Height({ eyeMm, limit, change }: { eyeMm: number; limit: number; change: (mm: number) => void }) {
  const format = (mm: number) => String(mm/10).replace('.',',')
  const [text,setText] = useState(format(eyeMm))
  const mm = Math.round(Number(text.replace(',','.'))*10)
  const valid = mm >= 100 && mm <= limit
  return <section className="walk-section">
    <h3>Szemmagasság</h3>
    <label className="rs-measure">
      <input aria-label="Szemmagasság" inputMode="decimal" value={text} aria-invalid={!valid}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setText(format(eyeMm))
        }}
        onBlur={() => {
          setText(format(valid ? mm : eyeMm))
          if (valid && mm !== eyeMm) change(mm)
        }}/>cm
    </label>
    {!valid && limit >= 100 && <span role="alert">Adj meg 10 és {format(limit)} cm közötti értéket.</span>}
    <div className="walk-presets">{presets.map(([label,height]) =>
      <button key={height} aria-pressed={height === eyeMm} disabled={height > limit}
        onClick={() => change(height)}>{label}<small>{height/10} cm</small></button>)}</div>
  </section>
}

const noRoom = 'Ilyen magassággal nincs szabad hely. Csökkentsd a szemmagasságot, vagy módosítsd a berendezést.'

export function useWalk({ project, walls, active, rotationDeg, save, controls }: Options) {
  const { room, walk } = project
  const [height,setHeight] = useState(1850)
  const [choosing,setChoosing] = useState(false)
  const [flags,setFlags] = useState({ showAreas:true, showSwings:false, showCollisions:false })
  const [message,notice] = useState('')
  const commit = useRef(save)
  useLayoutEffect(() => { commit.current = save },[save])
  useEffect(() => {
    if (!active) {
      setChoosing(false)
      notice('')
      setHeight(1850)
    }
  },[active])
  useEffect(() => {
    if (!message) return
    const timeout = setTimeout(() => notice(''),3500)
    return () => clearTimeout(timeout)
  },[message])

  const limit = room.ceilingHeightMm-headroom
  const eyeMm = Math.max(100,Math.min(walk?.eyeMm ?? height,limit))
  const centre = useMemo(() => ({
    x:walls.reduce((sum,w) => sum+w.start.x,0)/walls.length,
    y:walls.reduce((sum,w) => sum+w.start.y,0)/walls.length,
  }),[walls])
  const space = useMemo(() => active ? makeWalkSpace(project,walls,eyeMm) : undefined,
    [active,walls,room,project.objects,project.wardrobes,project.couch,project.decor,eyeMm])
  const free = useMemo(() => space?.nearest(walk ?? centre),[space,walk,centre])
  const pose = useMemo(() => walk && free ?
    (free === walk && eyeMm === walk.eyeMm ? walk : { ...walk, x:free.x, y:free.y, eyeMm }) : undefined,
    [walk,free,eyeMm])
  useEffect(() => {
    if (active && walk !== pose) commit.current(pose)
  },[active,walk,pose])

  // Keep the live session when a gesture updates the saved pose. Loading a
  // different layout or changing eye height invalidates the obstacle cache.
  const placed = !!pose && !choosing
  const motion = useMemo(() => space && placed ? walkMotion(pose!,space,p => commit.current(p),notice) : undefined,
    [space,placed])
  useLayoutEffect(() => {
    if (motion && pose) motion.restore(pose)
  },[motion,pose])
  const previous = useRef({ project, motion })
  useLayoutEffect(() => {
    if (!active && previous.current.project === project) previous.current.motion?.stop()
    previous.current = { project, motion }
  },[active,project,motion])
  useLayoutEffect(() => () => motion?.cancel(),[motion])
  const bridge: WalkBridge | undefined = useMemo(() => motion && { ...motion, ...flags },[motion,flags])

  if (!space) return { bridge:undefined, stage:null, panel:null, toolbar:null }
  function place(next: WalkPose) {
    save(next)
    notice('')
    setChoosing(false)
  }
  function changeHeight(mm: number) {
    setHeight(mm)
    if (!pose) return
    const current = bridge?.getPose() ?? pose
    const next = relocateWalk({ ...project, walk:{ ...current, eyeMm:mm } },walls)
    if (next && (next.x !== current.x || next.y !== current.y)) notice('A nézőpont a legközelebbi szabad helyre került.')
    save(next)
  }

  const stage = <>
    <WalkMap room={room} walls={walls} rotationDeg={rotationDeg} space={space} eyeMm={eyeMm} centre={centre}
      showAreas={flags.showAreas} bridge={bridge} place={place} notice={notice}/>
    {(!free || message) && <div role="status" className="walk-notice">{!free ? noRoom : message}</div>}
  </>
  const panel = <>
    <Height key={eyeMm} eyeMm={eyeMm} limit={limit} change={changeHeight}/>
    <section className="walk-section">
      <h3>Tájékozódás</h3>
      {bridge ? <>
        <span>Húzással nézz körül. Koppints a padlóra, hogy odasétálj. A térképen bárhová átugorhatsz, ahol elférsz.</span>
        <button className="secondary" onClick={() => { bridge.stop(); setChoosing(true) }}><MapPin/>Nézőpont áthelyezése</button>
      </> : <span>Ha csak koppintasz, a szoba közepe felé nézel. Az irányt húzással is megadhatod.</span>}
      <span>A nézőpontnak 40 cm széles helyre és a szemmagasság felett 10 cm szabad térre van szüksége.</span>
    </section>
    <section className="walk-section">
      <h3>Megjelenítés a bejárás során</h3>
      {(Object.keys(layers) as (keyof typeof layers)[]).map(key =>
        <button key={key} className="switch" role="switch" aria-checked={flags[key]}
          onClick={() => setFlags(previous => ({ ...previous,[key]:!previous[key] }))}>{layers[key]}<i/></button>)}
    </section>
  </>
  const toolbar = bridge ? <>
    <div className="tool-group">
      <button className="icon" aria-label="Kicsinyítés" onClick={() => controls.current?.zoomBy(.8)}><Minus/></button>
      <button className="icon" aria-label="Nagyítás" onClick={() => controls.current?.zoomBy(1.25)}><Plus/></button>
      <button className="icon" aria-label="Nézet alaphelyzetbe" onClick={() => controls.current?.reset()}><Maximize/></button>
    </div>
    <span className="hint walk-hint"><Hand/>Körülnézés <Footprints/>Séta</span>
  </> : <div className="walk-actions">
    {!!pose && <button className="secondary" onClick={() => setChoosing(false)}>Mégse</button>}
    {free && <button className="primary" onClick={() => place(startPose(free,eyeMm,centre))}><MapPin/>Kezdés szabad helyről</button>}
  </div>
  return { bridge, stage, panel, toolbar }
}
