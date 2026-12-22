import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Plus, SlidersHorizontal, X } from 'lucide-react'
import { cm, ft, unique } from './catalog'
import { Textile } from './DecorDrawing'
import { PlantFace } from './PlantDrawing'
import { collection, patterns, products, selectable, shapes, sku, stockLabel, stores, type Collection } from './products'
import type { Product } from './types'
import './Shop.css'

const fold=(s:string)=>s.toLocaleLowerCase('hu').normalize('NFD').replace(/\p{M}/gu,'')
const byName=new Intl.Collator('hu',{numeric:true})
const dimensions=(p:Product)=>p.plant?cm(p.h)+' cm magas · Ø '+cm(p.potMm)+' cm cserép':cm(p.w)+' × '+cm(p.d)+(p.model?' × '+cm(p.h):'')+' cm'
const label=(p:Product)=>p.color+' · '+dimensions(p)+' · '+p.material
const family=(p:Product)=>p.store+' · '+p.nameHu
const titles={rug:'Szőnyegek',beanbag:'Babzsákok',plant:'Műnövények'}
const filters={color:'Szín',material:'Anyag',shape:'Forma',pattern:'Minta'}
const ranges={priceHuf:'Ár (Ft)',w:'Szélesség (cm)',d:'Hosszúság (cm)',h:'Magasság (cm)'}
const fields=Object.keys(filters) as (keyof typeof filters)[]
const limits={plant:['priceHuf','h','w'],rug:['priceHuf','w','d'],beanbag:['priceHuf','w','d']} as const
const value=(p:Product,k:keyof typeof filters)=>k==='shape'?shapes[p.shape]:k==='pattern'?patterns[p.pattern]:p[k]
const collate=(list:Product[],sort:string)=>{
  const groups=new Map<string,Product[]>()
  for (const p of list.slice().sort((a,b)=>sort==='name'?byName.compare(a.nameHu,b.nameHu):
    sort==='size'?(a.plant?a.h-b.h:a.w*a.d-b.w*b.d):(a.priceHuf-b.priceHuf)*(sort==='price'?1:-1))) {
    const id=p.plant||p.store==='XXXLutz'||p.store==='Mömax'?sku(p):family(p)
    if (!groups.has(id))groups.set(id,[])
    groups.get(id)!.push(p)
  }
  return [...groups]
}

const ProductCard=memo(function ProductCard({variants,choose,current,visible}:{variants:Product[];choose:(p:Product)=>void;current?:string;visible:boolean}) {
  const [picked,setPicked]=useState(current)
  const p=variants.find(o=>sku(o)===picked)??variants[0]
  return <article data-sku={sku(p)}>
    <div className="swatch">
      {visible && (p.plant ? <svg aria-hidden="true" viewBox={`0 0 ${p.w} ${p.h}`}>
        <PlantFace plant={p}/>
      </svg> : <svg aria-hidden="true" viewBox={`0 0 ${p.w} ${p.d}`}>
        {p.model?<g transform={`scale(${p.w/100} ${p.d/100})`}>
          <path d="M7 66Q6 48 30 10Q50 -6 70 10Q94 48 93 66Q89 98 50 98Q11 98 7 66Z" fill={p.rgb}/>
          <path d="M10 72Q13 7 50 7Q87 7 90 72Q76 40 50 40T10 72" fill={p.model==='neo'&&p.color.includes(' / ')?p.accent:'#0002'}/>
          <ellipse cx="50" cy="65" rx="33" ry="19" fill="#0002"/>
        </g>:<Textile product={p} w={p.w} d={p.d}/>}
      </svg>)}
      <small>{p.store}</small>
    </div>
    <div className="row"><h3>{p.nameHu}</h3><b>{ft(p.priceHuf)}</b></div>
    {variants.length>1 ? <label className="field">
      <span><select aria-label={p.nameHu+' változat'} value={sku(p)} onChange={e=>setPicked(e.target.value)}>
        {variants.map(v=><option key={sku(v)} value={sku(v)}>{label(v)}</option>)}
      </select><ChevronDown/></span>
    </label> : <small>{p.color} · {p.material}</small>}
    <small>{dimensions(p)}</small>
    <small className={'stock-state'+(p.available?' confirmed':'')}>{stockLabel(p)}</small>
    <div className="row"><a href={p.source} target="_blank" rel="noopener noreferrer">{p.articleNumber}</a>
      <button className="primary" aria-label={p.nameHu+' · '+dimensions(p)+(current?' kiválasztása':' hozzáadása')} onClick={()=>choose(p)}>
        <Plus/>{current?'Csere':'Hozzáadás'}
      </button>
    </div>
  </article>
})

export default function Shop({kind,choose,close,current,onCabinet}:{
  kind:Collection;onCabinet:boolean;choose:(p:Product)=>void;close:()=>void;current?:string
}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const grid=useRef<HTMLDivElement>(null)
  const [filtersOpen,toggle]=useState(false)
  const [query,apply]=useState<Record<string,string>>({})
  const [sort,order]=useState('name')
  const [visible,show]=useState<Set<string>>(new Set())
  const stock=useMemo(()=>products.filter(p=>collection(p)===kind&&selectable(p)),[kind])
  const shops=useMemo(()=>stores.filter(store=>stock.some(p=>p.store===store)),[stock])
  const choices=useMemo(()=>fields.map(k=>[k,unique(stock.map(p=>value(p,k))).sort(byName.compare)] as const)
    .filter(([,values])=>values.length>1),[stock])
  const rows=useMemo(()=>{
    const words=fold(query.search??'').trim().split(/\s+/)
    return collate(stock.filter(p=>(!query.store||p.store===query.store) &&
      fields.every(k=>!query[k]||query[k]===value(p,k))&&limits[kind].every(k=>{
      const n=k==='priceHuf'?p[k]:p[k]/10
      return (!query[k]||n>=Number(query[k]))&&(!query[k+'Max']||n<=Number(query[k+'Max']))
    })&&words.every(word=>fold(family(p)+' '+p.articleNumber+' '+label(p)).includes(word))),sort)
  },[stock,query,sort,kind])
  useLayoutEffect(()=>{
    const modal=dialog.current!
    modal.showModal()
    return ()=>modal.close()
  },[])
  useLayoutEffect(()=>{
    const root=grid.current!
    root.scrollTop=0
    const observer=new IntersectionObserver(entries=>{
      show(prev=>{
        const next=new Set(prev)
        for(const entry of entries){
          const key=(entry.target as HTMLElement).dataset.family!
          if(entry.isIntersecting)next.add(key)
          else next.delete(key)
        }
        return next
      })
    },{root,rootMargin:'320px'})
    for(const card of root.children)observer.observe(card)
    return ()=>observer.disconnect()
  },[rows])
  function field(key:string) {
    return {value:query[key]??'',onChange:(e:{target:{value:string}})=>apply({...query,[key]:e.target.value})}
  }
  return <dialog ref={dialog} className="shop" onCancel={close} aria-labelledby="shop-title">
    <div className="shop-controls">
      <div className="row">
        <h2 id="shop-title">{titles[kind]}</h2>
        <small aria-live="polite">{rows.reduce((n,[,v])=>n+v.length,0)} változat</small>
        <button className="icon" aria-label="Katalógus bezárása" onClick={close}><X/></button>
      </div>
      {shops.length>1 && <div className="choices shop-stores" role="group" aria-label="Áruház">
        {['',...shops].map(store=><button key={store} aria-pressed={(query.store??'')===store}
          onClick={()=>apply({...query,store})}>{store||'Összes'}</button>)}
      </div>}
      <div className="shop-search">
        <input type="search" aria-label="Keresés" placeholder="Név, szín vagy cikkszám" {...field('search')}/>
        <select aria-label="Rendezés" value={sort} onChange={e=>order(e.target.value)}>
          <option value="name">Név szerint</option><option value="price">Ár szerint ↑</option><option value="desc">Ár szerint ↓</option>
          <option value="size">{kind==='plant'?'Magasság szerint ↑':'Méret szerint ↑'}</option>
        </select>
        <button className="secondary" aria-expanded={filtersOpen} onClick={()=>toggle(!filtersOpen)}><SlidersHorizontal/>Szűrők</button>
      </div>
      {filtersOpen&&<div className="shop-filters">
        {choices.map(([k,all])=><select key={k} aria-label={filters[k]} {...field(k)}>
          <option value="">{filters[k]}</option>
          {all.map(v=><option key={v}>{v}</option>)}
        </select>)}
        {limits[kind].map(k=><div key={k}>
          {ranges[k]}
          <div className="row"><input type="number" min="0" placeholder="Min." aria-label={ranges[k]+' minimum'} {...field(k)}/>
          <input type="number" min="0" placeholder="Max." aria-label={ranges[k]+' maximum'} {...field(k+'Max')}/></div>
        </div>)}
        <button onClick={()=>apply({})}>Szűrők törlése</button>
      </div>}
      <small>{onCabinet && <strong>A kiválasztott BESTÅ bútorra kerül. </strong>}
        {kind==='plant'?'A lomb és a cserép mérete közelítő.':'A minták tájékoztató jellegűek.'}
        {!!rows.length && ' Árak · '+unique(rows.flatMap(([,variants])=>variants.map(p=>p.priceDate))).join(', ')}</small>
    </div>
    {!rows.length&&<p>Nincs találat. <button onClick={()=>apply({})}>Szűrők törlése</button></p>}
    <div ref={grid} className="products">
      {rows.map(([id,variants])=><div key={id} data-family={id}>
        <ProductCard variants={variants} visible={visible.has(id)} choose={choose} current={current}/>
      </div>)}
    </div>
  </dialog>
}
