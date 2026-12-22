import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { ft, size } from './catalog'
import { collisions } from './geometry'
import { Choices, InspectorActions } from './Inspector'
import { newId } from './model'
import { Measure } from './OpeningInspector'
import { stockLabel } from './products'
import { standPlacement } from './storagePlacement'
import { TvStandFace } from './TvStandFace'
import { standFor, tvStands, type TvStand } from './tvStands'
import type { Item, Project, Stand, Wall } from './types'
import './Shop.css'
import './TvStandPanel.css'

function Details({model:m}:{model:TvStand}) {
  return <>
    <div className="swatch">
      <svg viewBox={`-16 -16 ${m.w+32} ${m.h+32}`} aria-hidden="true"><TvStandFace model={m}/></svg>
      <small>{m.store}</small>
    </div>
    <div className="row"><h3>{m.nameHu}</h3><b>{ft(m.priceHuf)}</b></div>
    <small>{m.colorName}</small>
    <small>{size(m)}</small>
    <div className="row"><a href={m.source} rel="noopener noreferrer" target="_blank">{m.articleNumber}</a>
      <small>{stockLabel(m)}</small>
    </div>
  </>
}

type Props = {walls:Wall[]; change:(value:Stand)=>void} & (
  {item:Stand; remove:()=>void; duplicate:()=>void; swap:()=>void} |
  {item?:never; project:Project; current?:Item; active:string; close:()=>void}
)

export default function TvStandPanel(props:Props) {
  const {item,walls,change} = props
  const [id] = useState(()=>item ? item.id : props.current?.id ?? newId())
  const [wallId,setWall] = useState(()=>item ? item.wallId : props.current?.wallId ?? props.active)
  const [store,setStore] = useState('all')
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const modal = dialog.current
    modal?.showModal()
    return ()=>modal?.close()
  },[])
  if (item) return <>
    <InspectorActions snap={item.snap} toggleSnap={()=>change({...item,snap:!item.snap})}
      duplicate={props.duplicate} remove={props.remove}/>
    <section className="stand">
      <Details model={standFor(item.model)!}/>
      <Measure label="Bal széltől" min={-Infinity} mm={item.offsetMm} change={offsetMm=>change({...item,offsetMm})}/>
      <button className="secondary" onClick={props.swap}>TV-állvány cseréje</button>
    </section>
  </>
  const {current,project} = props
  const wall = walls.find(w=>w.id===wallId)!
  return <dialog ref={dialog} className="shop stand-shop" aria-labelledby="stands-title" onCancel={props.close}>
    <div className="shop-controls">
      <div className="row"><h2 id="stands-title">{current?'TV-állvány cseréje':'Kész TV-állványok'}</h2>
        <button className="icon" aria-label="Bezárás" onClick={props.close}><X/></button>
      </div>
      <div className="stand-filters">
        <Choices<string> label="Áruház" options={['all','IKEA','XXXLutz','Mömax'].map(s=>[s,s==='all'?'Mind':s])}
          value={store} onChange={setStore}/>
        <label className="field"><span><select aria-label="TV-állvány fala" disabled={!!current}
          value={wallId} onChange={e=>setWall(e.target.value)}>
          {walls.map(w=><option key={w.id} value={w.id}>{w.id} fal</option>)}
        </select><ChevronDown/></span></label>
      </div>
    </div>
    <div className="products">
      {tvStands.filter(m=>store==='all'||m.store===store).map(m=>{
        const next=standPlacement(project,walls,wall,m,id,current)
        const objects=current ? project.objects.map(o=>o===current?next:o) : [...project.objects,next]
        const hits=collisions({...project,objects},walls)
        const conflict=hits.has(id)||project.decor?.some(o=>o.supportId===id && hits.has(o.id))
        return <article className="stand" key={m.articleNumber}>
          <Details model={m}/>
          <div className="row">
            <small className={conflict?'conflict':''}>{conflict?'Ütközés':'Elfér a falon'}</small>
            <button className="primary" aria-label={m.nameHu+(current?' csere':' hozzáadása')}
              onClick={()=>change(next)}>{current?'Csere':<><Plus/>Hozzáadás</>}</button>
          </div>
        </article>
      })}
    </div>
  </dialog>
}
