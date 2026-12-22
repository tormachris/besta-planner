import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Plus, Trash2, X } from 'lucide-react'
import { cm, ft } from './catalog'
import { curtainFor, fabrics, type Fabric } from './curtainCatalog'
import { curtainDrop, fabricPacks, layerNames, layers, newCurtains, railLengths, railSpan } from './curtains'
import { Choices } from './Inspector'
import { Measure } from './OpeningInspector'
import { stockLabel } from './products'
import type { CurtainLayer, Curtains, Room, RoomWindow } from './types'
import './Shop.css'
import './CurtainPanel.css'

function FabricPicker({layer,w,drop,current,pick,close}:{
  layer:CurtainLayer; w:number; drop:number; current?:string; pick:(sku:string)=>void; close:()=>void
}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [store,setStore]=useState('')
  useLayoutEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    return ()=>modal.close()
  },[])
  const options=fabrics.filter(p=>p.layer===layer && p.h>=drop && (!store || p.store===store))
  return <dialog ref={dialog} className="shop curtain-shop" onCancel={close} aria-labelledby="fabric-title">
    <div className="shop-controls">
      <div className="row">
        <h2 id="fabric-title">{layerNames[layer]} függönyök</h2>
        <button className="icon" aria-label="Katalógus bezárása" onClick={close}><X/></button>
      </div>
      <Choices label="Áruház" options={[['','Mind'],['IKEA','IKEA'],['XXXLutz','XXXLutz'],['Mömax','Mömax']]}
        value={store} onChange={setStore}/>
      <small>Csak a legalább {cm(drop)} cm hosszú függönyök láthatók. Két oldalra, legalább másfélszeres ráncolással számolunk.</small>
    </div>
    {options.length===0 ? <p>Ebben a méretben nincs találat. Válassz másik áruházat vagy rövidebb függönyhosszt.</p> :
    <div className="products" key={store}>
      {options.map(p=>{
        const count=fabricPacks(w,p)
        const selected=p.articleNumber===current
        return <article key={p.articleNumber} data-sku={p.articleNumber}>
          <div className="swatch fabric" style={{backgroundColor:p.rgb}}><small>{p.store} · {p.opacity}</small></div>
          <h3>{p.nameHu}</h3>
          <small>{p.colorName} · {p.material}</small>
          <small>{count} × {ft(p.priceHuf)} · {hem(p,drop)}</small>
          <div className="row"><a href={p.source} target="_blank" rel="noopener noreferrer">{p.articleNumber}</a>
            <small className={'stock-state'+(p.available?' confirmed':'')}>{stockLabel(p)}</small></div>
          <div className="row">
            <b>{ft(count*p.priceHuf)}</b>
            <button className={selected?'secondary':'primary'} onClick={()=>pick(p.articleNumber)}>
              {selected ? <><Check/> Kiválasztva</> : 'Kiválasztás'}
            </button>
          </div>
        </article>
      })}
    </div>}
  </dialog>
}

function hem(p:Fabric,drop:number) {
  return p.h===drop ? 'Méretre illik' : p.h>drop ? cm(p.h-drop)+' cm rövidítés' : cm(drop-p.h)+' cm hiányzik'
}

function RailProfile() {
  return <svg className="rail-profile" viewBox="0 0 120 48" aria-hidden="true">
    <path d="M8 16L32 5H112L88 16Z" fill="#fff" stroke="#8696ac"/>
    <path d="M88 16L112 5V23L88 34Z" fill="#cbd3df" stroke="#8696ac"/>
    <path d="M8 16H88V34H72V22H64V34H32V22H24V34H8Z" fill="#fff" stroke="#738397"/>
    <path d="M28 25V41M68 25V41" stroke="#536987" strokeWidth="2"/>
    <path d="M22 41H34M62 41H74" stroke="#536987" strokeWidth="3" strokeLinecap="round"/>
  </svg>
}

export default function CurtainPanel({opening,room,change}:{
  opening:RoomWindow; room:Room; change:(o:RoomWindow)=>void
}) {
  const [picker,setPicker]=useState<CurtainLayer>()
  const c=opening.curtains
  const set=(curtains?:Curtains)=>change({...opening,curtains})
  const target=c ? opening : {...opening,curtains:newCurtains(opening)}
  const {w}=railSpan(target,room)
  const drop=curtainDrop(target,room)
  const rails=railLengths(w)
  const cost=rails.reduce((total,t)=>total+t.part.priceHuf*t.count,0)
  return <>
    <section className="opening-controls curtain-controls">
      <div className="row">
        <RailProfile/>
        <div><h3>Kétsínes karnis</h3><span>Fehér műanyag · 7,8 × 1,7 cm</span></div>
      </div>
      <div className="rail-price">
        <b>Sín · {cm(w)} cm</b>
        <small>{rails.map(({part,count})=>count+' × '+cm(part.w)+' cm').join(' + ')}</small>
        <b>{ft(cost)}</b>
      </div>
      {!c ? <>
        <span>A mennyezeti sín az ablakot követi. A két függönyt külön húzhatod el.</span>
        <button className="primary" onClick={()=>set(target.curtains)}><Plus/>Karnis hozzáadása</button>
      </> : <>
        <div className="opening-measures">
          <Measure label="Faltól" mm={c.gapMm} min={0} max={1000} change={gapMm=>set({...c,gapMm})}/>
          <Measure label="Túlnyúlás" mm={c.overhangMm} min={0} max={2000} change={overhangMm=>set({...c,overhangMm})}/>
        </div>
        <small>A sín mindkét oldalon legfeljebb ennyivel nyúlik túl az ablakon, ha van elég hely.</small>
        {opening.bottomMm>0 && <Choices<Curtains['drop']> label="Függöny hossza"
          options={[['sill','Párkányig'],['floor','Padlóig']]} value={c.drop} onChange={value=>set({...c,drop:value})}/>}
        <div className="row"><h3>Kész hossz</h3><b>{cm(drop)} cm</b></div>
      </>}
    </section>
    {c && layers.map(layer=>{
      const choice=c[layer]
      const product=choice && curtainFor(choice.sku)
      const title=layerNames[layer]
      const count=product && fabricPacks(w,product)
      return <section className="opening-controls curtain-controls" key={layer}>
        <div className="row">
          <h3>{title}</h3>
          {choice && <button className="icon" aria-label={title+' eltávolítása'} onClick={()=>set({...c,[layer]:undefined})}><Trash2/></button>}
        </div>
        {choice && product && count ? <>
          <button className="fabric-choice" onClick={()=>setPicker(layer)}>
            <i className="fabric" style={{backgroundColor:product.rgb}}/>
            <span>{product.nameHu}<small>{product.colorName} · {product.opacity}</small></span><ChevronRight/>
          </button>
          <div className="row"><span>{count} × {ft(product.priceHuf)}</span><b>{ft(count*product.priceHuf)}</b></div>
          <small className={product.h<drop?'short-fabric':''}>{hem(product,drop)}</small>
          <Choices label={title+' állása'} options={[['open','Elhúzva'],['closed','Behúzva']]}
            value={choice.open?'open':'closed'} onChange={id=>set({...c,[layer]:{...choice,open:id==='open'}})}/>
        </> : <button className="secondary" disabled={!drop} onClick={()=>setPicker(layer)}><Plus/>{title} választása</button>}
      </section>
    })}
    {c && <section className="opening-controls curtain-controls">
      <button className="secondary" onClick={()=>set()}><Trash2/>Karnis és függönyök törlése</button>
    </section>}
    {c && picker && <FabricPicker layer={picker} w={w} drop={drop} current={c[picker]?.sku} close={()=>setPicker(undefined)}
      pick={sku=>{
        set({...c,[picker]:{sku,open:c[picker]?.open??(picker==='dark')}})
        setPicker(undefined)
      }}/>}
  </>
}
