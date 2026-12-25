import { useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import './CatalogSearch.css'

const normalize = (s:string) => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replaceAll('×','x').replace(/[.,]/g,'').trim()
const perPage=9

export function useCatalogSearch<T>(items:T[], words:(item:T)=>string, kind:(item:T)=>string, types:Record<string,string>, initialQuery='') {
  const [query,setQuery]=useState(initialQuery)
  const [filter,setFilter]=useState('')
  const [index,setIndex]=useState(0)
  const inputs=useMemo(()=>items.map(item=>({item,kind:kind(item),text:normalize(words(item))})),[items,words,kind])
  const matches=useMemo(()=>{
    const terms=normalize(query).split(/\s+/)
    return inputs.filter(x=>(!filter || x.kind===filter) && terms.every(t=>x.text.includes(t)))
  },[inputs,query,filter])
  const pages=Math.max(1,Math.ceil(matches.length/perPage)), page=Math.min(index,pages-1)
  const visible=useMemo(()=>matches.slice(perPage*page,perPage*(page+1)).map(x=>x.item),[matches,page])
  const controls=<div className="catalog-search">
    <label className="catalog-query">
      <Search size={17}/>
      <input type="search" aria-label="Keresés a katalógusban" placeholder="Név, szín, méret vagy cikkszám"
        value={query} onChange={e=>{setQuery(e.target.value); setIndex(0)}}/>
    </label>
    {!!Object.keys(types).length && <label className="field"><span>
      <select aria-label="Kivitel" value={filter} onChange={e=>{setFilter(e.target.value);setIndex(0)}}>
        <option value="">Minden kivitel</option>
        {Object.entries(types).map(([k,label])=><option key={k} value={k}>{label}</option>)}
      </select><ChevronDown/>
    </span></label>}
    <div className="catalog-pages">
      <small aria-live="polite">{matches.length} találat</small>
      <button className="icon" aria-label="Előző oldal" disabled={!page} onClick={()=>setIndex(page-1)}><ChevronLeft/></button>
      <span>{page+1} / {pages}</span>
      <button className="icon" aria-label="Következő oldal" disabled={page===pages-1} onClick={()=>setIndex(page+1)}><ChevronRight/></button>
    </div>
  </div>
  return {visible,controls,reset:()=>{setFilter('');setQuery('');setIndex(0)},key:query+'-'+filter+'-'+page}
}

export function NoResults() {
  return <p className="catalog-empty">Nincs találat. Próbálj másik keresést vagy szűrőt.</p>
}
