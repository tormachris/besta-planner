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
import { straightModel, straightFor, type StraightWardrobeModel } from './straightWardrobes'
import { pax } from './pax'
import { NoResults, useCatalogSearch } from './CatalogSearch'
import { PaxEditor } from './PaxEditor'
import { TvStandFace } from './TvStandFace'
import { cabinetFor, cabinets, tvStands, type TvStand, type StorageCabinet } from './tvStands'
import type { Item, Project, StorageItem, Wall } from './types'
import './Shop.css'
import './StoragePanel.css'

type Model = TvStand | StorageCabinet | StraightWardrobeModel
const types={frame:'PAX vázak',open:'Nyitott gardróbok',hinged:'Nyílóajtós',sliding:'Tolóajtós'}
const style=(m:Model)=>'base' in m ? '' : m.pax?.kind ?? (m.sliding?'sliding':'hinged')
function words(m:Model) {
  const size='size' in m ? m.size : ''
  const description='pax' in m ? m.pax?.description : ''
  const alias=pax?.cornerFrames.has(m.articleNumber)?'sarokszekrényváz sarokgardrób sarokváz':''
  return [m.nameHu,m.articleNumber,m.colorName,size,description,alias,cm(m.w),cm(m.h),cm(m.d)].join(' ')
}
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
    <small>{'pax' in m && m.pax && m.pax.description+' · '}{m.colorName}</small>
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
  active:string; close:()=>void; change:Change; openCorner:(sku:string)=>void
}
type Selection = {item:StorageItem; red:boolean; change:Change; remove:()=>void; duplicate:()=>void; swap:()=>void}

function StoragePicker({project,walls,current,kind,active,change,close,openCorner}:Picker) {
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
  const catalog=kind==='stand'?tvStands:kind==='cabinet'?cabinets:pax!.allStraight
  const shops=stores.filter(s=>catalog.some(m=>m.store===s))
  const models=useMemo<Model[]>(()=>store==='all'?catalog:catalog.filter(m=>m.store===store),[store,catalog])
  const search=useCatalogSearch(models,words,style,types)
  const visible=kind==='straight'?search.visible:models
  // Only test the visible page. Finishes with identical envelopes share a fit check.
  const cards=useMemo(()=>{
    const place=straightPlacement(project,walls,wall,id,current)
    const fit=new Map<string,boolean>()
    return visible.map(model=>{
      const next='base' in model && model.category==='tvStands' ?
        standPlacement(project,walls,wall,model,id,current) : place(model)
      const key=[next.offsetMm,model.w,model.h,model.d].join('/')
      let conflict=fit.get(key)
      if (conflict===undefined) {
        const objects=current ? project.objects.map(o=>o.id===id?next:o) : [...project.objects,next]
        const hits=collisions({...project,objects},walls)
        conflict=hits.has(id)||!!project.decor?.some(o=>o.supportId===id && hits.has(o.id))
        fit.set(key,conflict)
      }
      return {model,next,conflict}
    })
  },[project,walls,current,wall,id,visible])
  return <dialog ref={dialog} className="shop stand-shop" aria-labelledby="storage-title" onCancel={close}>
    <div className="shop-controls">
      <div className="row"><h2 id="storage-title">{current?label.swap:label.title}</h2>
        <button className="icon" aria-label="Bezárás" onClick={close}><X/></button>
      </div>
      <div className="stand-filters">
        <Choices<string> label="Áruház" options={['all',...shops].map(s=>[s,s==='all'?'Mind':s])}
          value={store} onChange={s=>{setStore(s);search.reset()}}/>
        <label className="field"><span><select aria-label={label.wall} disabled={!!current}
          value={wallId} onChange={e=>setWall(e.target.value)}>
          {walls.map(w=><option key={w.id} value={w.id}>{w.id} fal</option>)}
        </select><ChevronDown/></span></label>
      </div>
      {kind==='straight' && search.controls}
      {current?.kind==='straight' && !!current.fittings?.length &&
        <small>Cserekor az előző váz ajtói és belső elemei is lekerülnek az anyaglistáról.</small>}
    </div>
    <div className="products" key={store+search.key}>
      {!cards.length && <NoResults/>}
      {cards.map(({model:m,next,conflict})=>{
        const title='pax' in m && m.pax ? [m.nameHu,m.colorName,m.articleNumber].join(' · ') :
          cards.some(c=>c.model!==m && c.model.nameHu===m.nameHu) ? m.nameHu+' · '+m.colorName : m.nameHu
        return <article className="stand" key={m.articleNumber} data-sku={m.articleNumber}>
          <Details model={m}/>
          {!current && kind==='straight' && pax!.cornerFrames.has(m.articleNumber) &&
            <button className="secondary" onClick={()=>openCorner(m.articleNumber)}>Sarokba helyezés</button>}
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
      <Details model={item.kind==='straight'?straightModel(item):cabinetFor(item)!}/>
      {props.red && <small className="conflict" role="status">A bútor ütközik vagy kilóg a szobából.</small>}
      <Measure label="Bal széltől" min={-Infinity} mm={item.offsetMm} change={offsetMm=>change({...item,offsetMm})}/>
      {item.kind==='straight' && straightFor(item.model)?.pax?.kind==='frame' && <PaxEditor item={item} change={change}/>}
      <button className="secondary" onClick={swap}>{labels[item.kind].swap}</button>
    </section>
  </>
}
