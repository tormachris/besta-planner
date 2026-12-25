import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { cm, ft } from './catalog'
import { collisions } from './geometry'
import { newId } from './model'
import { stockLabel, stores } from './products'
import { cornerUnits, corners, fitCorner, longWardrobes, preferredCorner, wardrobeFor, wardrobes, type Corner, type Wardrobe } from './wardrobes'
import { NoResults, useCatalogSearch } from './CatalogSearch'
import { pax } from './pax'
import { WardrobePreview } from './WardrobeDrawing'
import { wardrobeRow } from './storagePlacement'
import { Choices } from './Inspector'
import type { CornerWardrobe, Project, Wall } from './types'
import './Shop.css'
import './WardrobePanel.css'

const words=(m:Wardrobe)=>[m.nameHu,m.colorName,cm(m.leftMm),cm(m.rightMm),cm(m.h),
  m.framePair ? [m.framePair.insert.articleNumber,m.framePair.insert.size,m.framePair.insert.nameHu,
    'sarokgardrób sarokváz sarok szekrény váz'].join(' ') : m.id].join(' ')
const style=(m:Wardrobe)=>m.framePair?'frame':m.style==='open'?'open':'hinged'

function FrameChoice({model,corner,change}:{model:Wardrobe;corner:Corner;change:(model:Wardrobe)=>void}) {
  const {insertLeft,insert,base}=model.framePair!
  const variants=pax!.cornerFrames.get(insert.articleNumber)!
  const options=variants.filter(v=>v.framePair.insertLeft===insertLeft)
  const mirror=variants.find(({framePair:p})=>p.insertLeft!==insertLeft && p.base.articleNumber===base.articleNumber)!
  return <div className="frame-choice">
    <label className="field">Csatlakozó PAX váz<span>
      <select value={model.id} onChange={e=>change(wardrobeFor(e.target.value)!)}>
        {options.map(v=><option key={v.id} value={v.id}>
          {v.framePair.base.size.split('x').slice(0,2).join(' × ')} cm
        </option>)}
      </select><ChevronDown/>
    </span></label>
    <label className="field">A sarokelem fala<span>
      <select value={insertLeft?'left':'right'} onChange={()=>change(mirror)}>
        <option value="left">{corner.left.id} fal</option>
        <option value="right">{corner.right.id} fal</option>
      </select><ChevronDown/>
    </span></label>
  </div>
}

function CornerChoice({options,corner,change}:{
  options: Corner[]; corner: Corner; change: (id:string)=>void
}) {
  return <label className="field">Sarok
    <span><select aria-label="Sarok" value={corner.right.id} onChange={e=>change(e.target.value)}>
      {options.map(({left,right})=><option key={right.id} value={right.id}>
        {left.id} és {right.id} fal · {(+left.angleDeg.toFixed(2)).toLocaleString('hu-HU')}°
      </option>)}
    </select><ChevronDown/></span>
  </label>
}

function Components({model}:{model:Wardrobe}) {
  const parts = [...new Set(model.parts)]
  return <div className="wardrobe-parts">
    {parts.map(p=><div key={p.articleNumber} className="row">
      <a href={p.source} target="_blank" rel="noopener noreferrer">
        {model.parts.length>1 && model.parts.filter(o=>o===p).length+' × '}{p.articleNumber}
      </a>
      <small>{model.framePair?(p===model.framePair.insert?'Sarokelem':'Gardróbváz')+' · '+ft(p.priceHuf):stockLabel(p)}</small>
    </div>)}
  </div>
}

function Details({model:m, corner:c, red, height}:{
  model:Wardrobe; corner:Corner; red:boolean; height:number
}) {
  const {square,inset,fits} = fitCorner(c,m)
  const gap = Math.min(c.leftDoor-m.leftMm,c.rightDoor-m.rightMm-inset)
  const issue = !square ? 'Derékszögű sarok szükséges' : !fits ? 'Túl rövid a fal' :
    height<m.minCeilingMm ? 'Kevés a belmagasság' : gap<0 ? 'Ajtót takar' : red ? 'Ütközés a sarokban' : ''
  return <>
    <div className="swatch"><WardrobePreview model={m}/><small>{[...new Set(m.parts.map(p=>p.store))].join(' + ')}</small></div>
    <div className="row"><h3>{m.nameHu}</h3><b>{ft(m.priceHuf)}</b></div>
    <small>{m.colorName}{m.framePair?` · ${m.framePair.insert.size} · 4 polccal`:
      m.parts.length>1 && ` · ${m.parts.length} részes összeállítás`}</small>
    <dl>
      {[[c.left.id+' fal',m.leftMm],[c.right.id+' fal',m.rightMm],['Magasság',m.h]].map(([label,n])=>
        <div key={label}><dt>{label}</dt><dd>{cm(+n)} cm</dd></div>)}
    </dl>
    <div>
      <div className={'fit-status'+(issue?' conflict':'')} role="status">
        {issue?<><TriangleAlert/>{issue}</>:<><Check/>Elfér a sarokban</>}
      </div>
      {fits && Number.isFinite(gap) && gap>=0 && <small>Az ajtóig {cm(gap)} cm marad</small>}
    </div>
    <Components model={m}/>
  </>
}

type Props = {
  project: Project; walls: Wall[]; change: (value:CornerWardrobe,row?:ReturnType<typeof wardrobeRow>)=>void
} & ({ item:CornerWardrobe; red:boolean; remove:()=>void } | { item?:never; active?:string; insert?:string; close:()=>void })

export default function WardrobePanel(props:Props) {
  const {project,walls,change,item} = props
  const options = corners(walls,project.room.openings)
  const [wall,setWall] = useState(()=>item ? item.wallId : preferredCorner(options,props.active).right.id)
  const insert=!item?props.insert:undefined
  const [group,setGroup] = useState<'long'|'corner'>(insert?'corner':'long')
  const [selectedFrames,setSelectedFrames]=useState<Record<string,Wardrobe>>({})
  const [store,setStore] = useState('')
  const [replace,setReplace] = useState(false)
  const [id] = useState(()=>item?.id ?? newId())
  const corner = options.find(c=>c.right.id===(item?.wallId ?? wall))!
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const modal = dialog.current
    modal?.showModal()
    return ()=>modal?.close()
  },[])
  const height = project.room.ceilingHeightMm
  const row = !item && group==='long' ? wardrobeRow(project,corner) : undefined
  const replacing = replace ? row : undefined
  const models=useMemo(()=>group==='long'?longWardrobes:[...cornerUnits,...pax!.frameOptions,...pax!.allCorners],[group])
  const filtered=useMemo(()=>models.filter(m=>!store||m.parts.some(p=>p.store===store)),[models,store])
  const search=useCatalogSearch(filtered,words,style,{frame:'PAX sarokszekrényvázak',open:'Nyitott',hinged:'Ajtós'},insert)
  if (item) {
    const m = wardrobeFor(item.model)!
    return <>
      <section className="actions"><button className="secondary" onClick={props.remove}><Trash2/>Törlés</button></section>
      <section className="wardrobe">
        <CornerChoice options={options} corner={corner} change={wallId=>change({...item,wallId})}/>
        <label className="field">Modell<span><select aria-label="Modell" value={m.id} onChange={e=>change({...item,model:e.target.value})}>
          {[...wardrobes,...pax!.frameOptions,...pax!.allCorners].map(option=>{
            const o=option.framePair && option.framePair.insert.articleNumber===m.framePair?.insert.articleNumber?m:option
            return <option key={o.id} value={o.id}>
              {o.nameHu} · {o.colorName} · {o.framePair?o.framePair.insert.size+' · '+o.framePair.insert.articleNumber:
                [cm(o.leftMm),cm(o.rightMm),cm(o.h)].join(' × ')+' cm · '+o.id}
            </option>
          })}
        </select><ChevronDown/></span></label>
        {m.framePair && <FrameChoice model={m} corner={corner} change={v=>change({...item,model:v.id})}/>}
        <Details corner={corner} model={m} red={props.red} height={height}/>
        <span>{m.framePair?'Vázmélység':'Mélység az ajtókkal együtt'}<br/>{corner.left.id} fal · {cm(m.leftDepth)} cm / {corner.right.id} fal · {cm(m.rightDepth)} cm</span>
        {m.minCeilingMm>m.h && <span>Az összeszereléshez legalább {cm(m.minCeilingMm)} cm belmagasság szükséges. {m.framePair?'Az ajtók és a sarokpántok külön kaphatók.':'A fogantyú külön kapható.'}</span>}
        {m.note && <span>{m.note}</span>}
      </section>
    </>
  }

  const shops=stores.filter(s=>models.some(m=>m.parts.some(p=>p.store===s)))
  return <dialog ref={dialog} className="shop wardrobe-shop" aria-labelledby="wardrobe-title" onCancel={props.close}>
    <div className="shop-controls">
      <div className="row"><h2 id="wardrobe-title">Sarokszekrények</h2>
        <button className="icon" aria-label="Bezárás" onClick={props.close}><X/></button>
      </div>
      <div className="wardrobe-options">
        <CornerChoice options={options} corner={corner} change={wallId=>{setWall(wallId);setReplace(false)}}/>
        <Choices<'long'|'corner'> label="Kialakítás" options={[['long','L alakú szekrénysor'],['corner','Sarokelemek']]}
          value={group} onChange={v=>{setGroup(v);setStore('');setReplace(false);search.reset()}}/>
      </div>
      <div className="choices shop-stores" role="group" aria-label="Áruház">
        {['',...shops].map(s=><button key={s} aria-pressed={s===store} onClick={()=>{setStore(s);search.reset()}}>{s||'Mind'}</button>)}
      </div>
      {group==='corner' && search.controls}
      {row && <label className="wardrobe-replace">
        <input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>
        {corner.right.id} fal · {row.count} BESTÅ elem{row.previous?' és a sarokelem':''} cseréje
      </label>}
    </div>
    <div className="products" key={store+group+search.key}>
      {!search.visible.length && <NoResults/>}
      {search.visible.map(option=>{
        const model=selectedFrames[option.id]??option
        const next = {id,wallId:wall,model:model.id}
        const others = (project.wardrobes ?? []).filter(o=>o!==replacing?.previous)
        const red = collisions({...project,objects:replacing?.objects ?? project.objects,wardrobes:[...others,next]},walls).has(id)
        const sku=model.framePair?.insert.articleNumber??model.id
        const title=wardrobes.includes(model)?model.nameHu:model.nameHu+' · '+sku
        return <article className="wardrobe" data-sku={sku} key={option.id}>
          <Details model={model} corner={corner} red={red} height={height}/>
          {model.framePair && <FrameChoice model={model} corner={corner}
            change={v=>setSelectedFrames(prev=>({...prev,[option.id]:v}))}/>}
          <button className="primary" aria-label={title+(replacing?' csere':' hozzáadása')}
            onClick={()=>change(next,replacing)}>{replacing?'Szekrénysor cseréje':<><Plus/>Hozzáadás</>}</button>
        </article>
      })}
    </div>
  </dialog>
}
