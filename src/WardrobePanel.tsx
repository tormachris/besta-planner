import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { cm, ft } from './catalog'
import { collisions } from './geometry'
import { newId } from './model'
import { stockLabel } from './products'
import { corners, fitCorner, preferredCorner, wardrobeFor, wardrobes, type Corner, type Wardrobe } from './wardrobes'
import type { CornerWardrobe, Project, Wall } from './types'
import './Shop.css'
import './WardrobePanel.css'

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

// A small oblique projection keeps product previews independent of WebGL.
function Illustration({model:m}:{model:Wardrobe}) {
  const {leftMm:l, rightMm:r, leftDepth:d, rightDepth:t, h} = m
  const p = (x:number,z:number,y=0) => (x-z)*.78+','+((x+z)*.27+y)
  const sides = [[0,l,d,l],[d,l,d,t],[d,t,r,t],[r,t,r,0]]
  return <svg viewBox="-950 -40 1900 2970" aria-hidden="true">
    <g stroke="#48413766" strokeWidth="9" strokeLinejoin="round">
      <polygon fill={m.rgb} points={[p(0,0),...sides.map(([x,z])=>p(x,z)),p(r,0)].join(' ')}/>
      {sides.map(([x,z,a,b],i)=>{
        const door = i===1 || i===2
        const w = Math.abs(x-a)+Math.abs(z-b)
        return <g key={i} transform={`matrix(.78 ${i%2?-.27:.27} 0 1 ${(x-z)*.78} ${(x+z)*.27})`}>
          <rect width={w} height={h} fill={m.rgb}/>
          {door && <>
            <rect width={w} height={h-65} fill={m.frontColor}/>
            {m.style==='mirror' && <path d={`M18 380L${w-18} 110v150L18 530zm0 190L${w-18} 300v36L18 606Z`} fill="#fff7" stroke="none"/>}
            {m.style==='panel' && [95,h/2+68].map(y=><rect key={y} x={72} y={y} width={w-144} height={h/2-210} fill="#00000008"/>)}
            {(m.style!=='panel'||i===2) && <rect x={i===1?w-60:31} y={h/2-65} width="29"
              height={m.style==='mirror'?h/2-30:m.style==='panel'?34:90} rx="10" fill={m.style==='mirror'?'#899096':'#654e39'}/>}
          </>}
          <rect width={w} height={h} fill={i%2?'#00000012':'#00000004'}/>
        </g>
      })}
    </g>
  </svg>
}

function Details({model:m, corner:c, red, height}:{
  model:Wardrobe; corner:Corner; red:boolean; height:number
}) {
  const {square,inset,fits} = fitCorner(c,m)
  const gap = Math.min(c.leftDoor-m.leftMm,c.rightDoor-m.rightMm-inset)
  const issue = !square ? 'Derékszögű sarok szükséges' : !fits ? 'Túl rövid a fal' :
    height<m.minCeilingMm ? 'Kevés a belmagasság' : gap<0 ? 'Ajtót takar' : red ? 'Ütközés a sarokban' : ''
  return <>
    <div className="swatch"><Illustration model={m}/><small>{m.store}</small></div>
    <div className="row"><h3>{m.nameHu}</h3><b>{ft(m.priceHuf)}</b></div>
    <small>{m.colorName}</small>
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
    <div className="row"><a href={m.source} target="_blank" rel="noopener noreferrer">{m.articleNumber}</a><small>{stockLabel(m)}</small></div>
  </>
}

type Props = {
  project: Project; walls: Wall[]; change: (value:CornerWardrobe)=>void
} & ({ item:CornerWardrobe; red:boolean; remove:()=>void } | { item?:never; active?:string; close:()=>void })

export default function WardrobePanel(props:Props) {
  const {project,walls,change,item} = props
  const options = corners(walls,project.room.openings)
  const [wall,setWall] = useState(()=>item ? item.wallId : preferredCorner(options,props.active).right.id)
  const [id] = useState(()=>item?.id ?? newId())
  const corner = options.find(c=>c.right.id===(item?.wallId ?? wall))!
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const modal = dialog.current
    modal?.showModal()
    return ()=>modal?.close()
  },[])
  const height = project.room.ceilingHeightMm
  if (item) {
    const m = wardrobeFor(item.model)!
    return <>
      <section className="actions"><button className="secondary" onClick={props.remove}><Trash2/>Törlés</button></section>
      <section className="wardrobe">
        <CornerChoice options={options} corner={corner} change={wallId=>change({...item,wallId})}/>
        <label className="field">Modell<span><select aria-label="Modell" value={m.articleNumber} onChange={e=>change({...item,model:e.target.value})}>
          {wardrobes.map(o=><option key={o.articleNumber} value={o.articleNumber}>{o.nameHu}</option>)}
        </select><ChevronDown/></span></label>
        <Details corner={corner} model={m} red={props.red} height={height}/>
        <span>Mélység az ajtókkal együtt<br/>{corner.left.id} fal · {cm(m.leftDepth)} cm / {corner.right.id} fal · {cm(m.rightDepth)} cm</span>
        {m.minCeilingMm>m.h && <span>Az összeszereléshez legalább {cm(m.minCeilingMm)} cm belmagasság szükséges. A fogantyú külön kapható.</span>}
        {m.note && <span>{m.note}</span>}
      </section>
    </>
  }

  return <dialog ref={dialog} className="shop wardrobe-shop" aria-labelledby="wardrobe-title" onCancel={props.close}>
    <div className="shop-controls">
      <div className="row"><h2 id="wardrobe-title">Sarokszekrények</h2>
        <button className="icon" aria-label="Bezárás" onClick={props.close}><X/></button>
      </div>
      <CornerChoice options={options} corner={corner} change={setWall}/>
    </div>
    <div className="products">
      {wardrobes.map(model=>{
        const next = {id,wallId:wall,model:model.articleNumber}
        const red = collisions({...project,wardrobes:[...(project.wardrobes ?? []),next]},walls).has(next.id)
        return <article className="wardrobe" key={model.articleNumber}>
          <Details model={model} corner={corner} red={red} height={height}/>
          <button className="primary" aria-label={model.nameHu+' hozzáadása'} onClick={()=>change(next)}><Plus/>Hozzáadás</button>
        </article>
      })}
    </div>
  </dialog>
}
