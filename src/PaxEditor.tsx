import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Minus, Plus, SlidersHorizontal, X } from 'lucide-react'
import { cm, ft } from './catalog'
import { NoResults, useCatalogSearch } from './CatalogSearch'
import { pax } from './pax'
import { hinged, sliding, type PaxExtra } from './paxExtra'
import { straightFor, straightModel } from './straightWardrobes'
import { StraightWardrobeFace } from './StraightWardrobeFace'
import type { PaxFitting, StraightWardrobe } from './types'
import './PaxEditor.css'

const kinds:Record<PaxExtra['kind'],string>={
  door:'Ajtók pánttal', front:'Ajtók pánt nélkül', slidingDoor:'Tolóajtópárok', rail:'Tolóajtóvázak',
  panel:'Tolóajtópanelek', interior:'Belső elemek', accessory:'Kiegészítők', handle:'Fogantyúk', lighting:'Világítás',
}
const words=(p:PaxExtra)=>[p.articleNumber,p.nameHu,p.description,p.size,p.colorName].join(' ')
const type=(p:PaxExtra)=>p.kind
const label=(p:PaxExtra)=>[p.nameHu,p.description].join(' · ')
type Props={item:StraightWardrobe;change:(item:StraightWardrobe)=>void}

function updateFittings(item:StraightWardrobe, next:PaxFitting[]) {
  const hasRail=next.some(f=>pax!.extras.get(f.sku)!.kind==='rail')
  const fittings=hasRail ? next : next.filter(f=>pax!.extras.get(f.sku)!.kind!=='panel')
  const hasFront=fittings.some(f=>{ const part=pax!.extras.get(f.sku)!;return sliding(part)||hinged(part) })
  return {...item,fittings,showInterior:hasFront?item.showInterior:undefined}
}

function Fittings({item,change,close}:Props & {close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    return ()=>modal.close()
  },[])
  const [bay,setBay]=useState(0)
  const base=straightFor(item.model)!
  const {resolveFittings,extras,accepts}=pax!
  const fitted=useMemo(()=>resolveFittings(item.fittings),[item.fittings])
  const installed=fitted.filter(f=>f.bay===bay)
  const frame=straightModel(item)
  const eligible=useMemo(()=>{
    // Keep fitted articles visible, even when there is no space for another.
    const rail=fitted.filter(f=>f.part.kind==='rail')
    return [...extras.values()].filter(p=>accepts(base,p.kind==='panel'?rail:[],p,bay))
  },[base,bay,fitted,extras,accepts])
  const search=useCatalogSearch(eligible,words,type,kinds)
  function adjust(p:PaxExtra,delta:number) {
    const current=item.fittings??[]
    const index=current.findIndex(f=>f.bay===bay && f.sku===p.articleNumber)
    const next=[...current]
    if(index<0) next.push({bay,sku:p.articleNumber,count:1})
    else if(next[index].count+delta===0) next.splice(index,1)
    else next[index]={...next[index],count:next[index].count+delta}
    change(updateFittings(item,next))
  }
  const total=fitted.reduce((sum,f)=>sum+f.count*f.part.priceHuf,base.priceHuf)
  return <dialog className="shop pax-shop" ref={dialog} aria-labelledby="pax-title" onCancel={close}>
    <div className="shop-controls">
      <div className="row"><h2 id="pax-title">PAX · Ajtók és belső elemek</h2>
        <button className="primary" onClick={close}>Kész</button>
      </div>
      <div className="pax-fit">
        <svg viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true"><StraightWardrobeFace model={frame}/></svg>
        <div>
          <strong>{base.colorName} · {cm(base.h)} cm</strong>
          <label className="field"><span><select aria-label="Váz kiválasztása" value={bay}
            onChange={e=>{setBay(Number(e.target.value)); search.reset()}}>
            {base.bays.map((b,i)=><option key={i} value={i}>{i+1}. váz · {cm(b.width)} × {cm(base.d)} cm</option>)}
          </select><ChevronDown/></span></label>
        </div>
        <div className="pax-sum"><small>Váz és elemek</small><b>{ft(total)}</b>
          {fitted.some(f=>sliding(f.part)||hinged(f.part)) &&
            <button className="secondary" aria-pressed={!!item.showInterior}
              onClick={()=>change({...item,showInterior:!item.showInterior})}>Belső nézet</button>}
        </div>
      </div>
      {search.controls}
      <small>A váz méretéhez illő elemek.
        {[1500,2000].some(size=>Math.abs(base.w-size)<10) &&
          ' A közös tolóajtót az első váznál választhatod. A panelekhez előbb adj hozzá tolóajtóvázat.'}
      </small>
    </div>
    <div className="products" key={bay+search.key}>
      {!search.visible.length && <NoResults/>}
      {search.visible.map(p=>{
        const count=installed.find(f=>f.part===p)?.count??0
        const fits=count<99 && accepts(base,fitted,p,bay)
        return <article key={p.articleNumber} data-sku={p.articleNumber}>
          <div className="row"><h3>{p.nameHu}</h3><b>{ft(p.priceHuf)}</b></div>
          <span>{p.description}</span>
          <small>{[p.colorName,p.size].filter(Boolean).join(' · ')}</small>
          <div className="row">
            <a href={p.source} target="_blank" rel="noopener noreferrer">{p.articleNumber}</a>
            <div className="pax-count">
              {!!count && <><button className="icon" aria-label={'Elvétel · '+label(p)}
                onClick={()=>adjust(p,-1)}><Minus/></button>{count}</>}
              <button className="primary" aria-label={'Hozzáadás · '+label(p)} disabled={!fits} onClick={()=>adjust(p,1)}>
                <Plus/>{!count && (fits?'Hozzáadás':'Nem fér el')}
              </button>
            </div>
          </div>
        </article>
      })}
    </div>
  </dialog>
}

export function PaxEditor({item,change}:Props) {
  const [open,setOpen]=useState(false)
  const fitted=pax!.resolveFittings(item.fittings)
  const hasDoors=fitted.some(f=>hinged(f.part)||sliding(f.part))
  return <>
    <button className="secondary" onClick={()=>setOpen(true)}><SlidersHorizontal/>Ajtók és belső elemek</button>
    {hasDoors && <button className="secondary" aria-pressed={!!item.showInterior}
      onClick={()=>change({...item,showInterior:!item.showInterior})}>Belső nézet</button>}
    {fitted.map(({part,bay,count})=><div className="pax-entry" key={bay+part.articleNumber}>
      <small>{bay+1}. váz · {count} × {label(part)} · {part.colorName}</small>
      <button className="icon" aria-label={'Eltávolítás · '+label(part)} onClick={()=>{
        change(updateFittings(item,item.fittings!.filter(f=>f.sku!==part.articleNumber || f.bay!==bay)))
      }}><X/></button>
    </div>)}
    {open && <Fittings item={item} change={change} close={()=>setOpen(false)}/>}
  </>
}
