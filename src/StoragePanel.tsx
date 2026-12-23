import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { cm, ft } from './catalog'
import { collisions } from './geometry'
import { Choices, InspectorActions } from './Inspector'
import { newId } from './model'
import { Measure } from './OpeningInspector'
import { stockLabel, stores } from './products'
import { standPlacement, straightPlacement } from './storagePlacement'
import { StraightWardrobeFace } from './StraightWardrobeFace'
import { straightFor, straightWardrobes, type StraightWardrobeModel } from './straightWardrobes'
import { TvStandFace } from './TvStandFace'
import { cabinetFor, cabinets, tvStands, type CabinetModel } from './tvStands'
import type { Item, Project, StorageItem, Wall } from './types'
import './Shop.css'
import './StoragePanel.css'

type Model = CabinetModel | StraightWardrobeModel
const labels = {
  stand:{title:'Kész TV-állványok',swap:'TV-állvány cseréje',wall:'TV-állvány fala'},
  cabinet:{title:'Komódok és könyvespolcok',swap:'Tároló cseréje',wall:'Tároló fala'},
  straight:{title:'Egyenes gardróbok',swap:'Gardrób cseréje',wall:'Gardrób fala'},
}

const Details=memo(function Details({model:m}:{model:Model}) {
  return <>
    <div className={'swatch'+(m.category==='tvStands'?'':' tall-storage')}>
      <svg viewBox={`-16 -16 ${m.w+32} ${m.h+32}`} aria-hidden="true">
        {'base' in m ? <TvStandFace model={m}/> : <StraightWardrobeFace model={m}/>}
      </svg>
      <small>{m.store}</small>
    </div>
    <div className="row"><h3>{m.nameHu}</h3><b>{ft(m.priceHuf)}</b></div>
    <small>{m.colorName}</small>
    <small>{[m.w,m.h,m.d].map(cm).join(' × ')} cm · Sz × Ma × Mé</small>
    <div className="row"><a href={m.source} rel="noopener noreferrer" target="_blank">{m.articleNumber}</a>
      <small>{stockLabel(m)}</small>
    </div>
    <small className="storage-note">{m.note}</small>
  </>
})

type Change = (value:StorageItem)=>void
type Picker = {
  item?:never; project:Project; walls:Wall[]; kind:StorageItem['kind']; current?:Item
  active:string; close:()=>void; change:Change
}
type Selection = {item:StorageItem; red:boolean; change:Change; remove:()=>void; duplicate:()=>void; swap:()=>void}

function StoragePicker({project,walls,current,kind,active,change,close}:Picker) {
  const [id] = useState(()=>current?.id ?? newId())
  const [wallId,setWall] = useState(current?.wallId ?? active)
  const [store,setStore] = useState('all')
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const modal = dialog.current!
    modal.showModal()
    return ()=>modal.close()
  },[])
  const label=labels[kind]
  const wall = walls.find(w=>w.id===wallId)!
  // Filter the prepared previews by shop without repeating any collision work.
  const cards=useMemo(()=>{
    const preview=(model:Model,next:StorageItem)=>{
      const objects=current ? project.objects.map(o=>o.id===id?next:o) : [...project.objects,next]
      const hits=collisions({...project,objects},walls)
      const conflict=hits.has(id)||project.decor?.some(o=>o.supportId===id && hits.has(o.id))
      return {model,next,conflict}
    }
    if (kind==='stand') return tvStands.map(m=>preview(m,standPlacement(project,walls,wall,m,id,current)))
    const place=straightPlacement(project,walls,wall,id,current)
    const models=kind==='cabinet' ? cabinets : straightWardrobes
    return models.map(m=>preview(m,place(m)))
  },[project,walls,current,kind,wall,id])
  const shops=stores.filter(s=>cards.some(c=>c.model.store===s))
  return <dialog ref={dialog} className="shop stand-shop" aria-labelledby="storage-title" onCancel={close}>
    <div className="shop-controls">
      <div className="row"><h2 id="storage-title">{current?label.swap:label.title}</h2>
        <button className="icon" aria-label="Bezárás" onClick={close}><X/></button>
      </div>
      <div className="stand-filters">
        <Choices<string> label="Áruház" options={['all',...shops].map(s=>[s,s==='all'?'Mind':s])}
          value={store} onChange={setStore}/>
        <label className="field"><span><select aria-label={label.wall} disabled={!!current}
          value={wallId} onChange={e=>setWall(e.target.value)}>
          {walls.map(w=><option key={w.id} value={w.id}>{w.id} fal</option>)}
        </select><ChevronDown/></span></label>
      </div>
    </div>
    <div className="products" key={store}>
      {cards.filter(c=>store==='all'||c.model.store===store).map(({model:m,next,conflict})=>{
        const title=cards.some(c=>c.model!==m && c.model.nameHu===m.nameHu) ? m.nameHu+' · '+m.colorName : m.nameHu
        return <article className="stand" key={m.articleNumber} data-sku={m.articleNumber}>
          <Details model={m}/>
          <div className="row">
            <small className={conflict?'conflict':''}>{conflict?'Ütközés':'Elfér a falon'}</small>
            <button className="primary" aria-label={title+(current?' csere':' hozzáadása')}
              onClick={()=>change(next)}>{current?'Csere':<><Plus/>Hozzáadás</>}</button>
          </div>
        </article>
      })}
    </div>
  </dialog>
}

export default function StoragePanel(props:Picker|Selection) {
  if (!props.item) return <StoragePicker {...props}/>
  const {item,change,duplicate,remove,swap}=props
  return <>
    <InspectorActions snap={item.snap} toggleSnap={()=>change({...item,snap:!item.snap})} duplicate={duplicate} remove={remove}/>
    <section className="stand">
      <Details model={item.kind==='straight'?straightFor(item.model)!:cabinetFor(item)!}/>
      {props.red && <small className="conflict" role="status">A bútor ütközik vagy kilóg a szobából.</small>}
      <Measure label="Bal széltől" min={-Infinity} mm={item.offsetMm} change={offsetMm=>change({...item,offsetMm})}/>
      <button className="secondary" onClick={swap}>{labels[item.kind].swap}</button>
    </section>
  </>
}
