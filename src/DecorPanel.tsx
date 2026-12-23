import { useState } from 'react'
import { AirVent, Armchair, BookOpen, Columns3, DoorClosed, ChevronDown, Copy, Crosshair, Heater, LampDesk, Layers, Lightbulb, Link2, Magnet, Plus, RotateCw, Speaker, Sprout, Table2, Trash2, Tv, Unlink, Wallpaper } from 'lucide-react'
import { placeWallFixture } from './geometry'
import { isWallFixture } from './wallFixtures'
import { radiatorCentre, radiatorLengths, radiatorHeights, RADIATOR_FLOOR, RADIATOR_DEPTH, RADIATOR_GAP } from './radiators'
import { wardrobeFor } from './wardrobes'
import { cm, ft } from './catalog'
import { Choices, titleOf } from './Inspector'
import { Measure } from './OpeningInspector'
import { openingTitle } from './openings'
import { decorName, isAvailable, names, remount, supportFits, contactPatch, tvSize, type PlacedDecor } from './decor'
import { isSmallSpeaker, standHeights } from './speakerStands'
import { lampFor } from './lamps'
import { normalise } from './planGeometry'
import { collection, products, selectable, stockLabel, type Collection } from './products'
import type { Decor, DecorKind, Item, Project, StorageItem, Wall } from './types'
import './DecorPanel.css'

type Add = (kind:DecorKind,target?:Item|'stand')=>void
const surfaceName=(o:Item)=>o.wallId+' fal · '+titleOf(o)+' · '+cm(o.offsetMm)+' cm'
const smallSpeakers=['s801','s81'] as const

function RoomContents({project,select,hits}:{project:Project;select:(id:string)=>void;hits:Set<string>}) {
  const {room,objects,decor=[],wardrobes=[]}=project
  const [expanded,expand]=useState(false)
  const count=objects.length+decor.length+wardrobes.length+(project.couch.removed?0:1)+(room.openings?.length??0)+(room.protrusions?.length??0)+(room.areas?.length??0)
  const rows=expanded?[
    ...objects.map(o=>[o.id,o.kind==='stand'?'TV-állványok':o.kind==='straight'?'Egyenes gardróbok':
      o.kind==='cabinet'?'Komódok és könyvespolcok':'BESTÅ',surfaceName(o)]),
    ...wardrobes.map(o=>[o.id,'Sarokszekrények',wardrobeFor(o.model)!.nameHu+' · '+o.wallId+' fal eleje']),
    ...decor.map(o=>[o.id,o.kind==='radiator'?'Fűtés':o.kind==='ac'?'Klíma':o.kind==='plant'?'Műnövények':o.kind==='lamp'?'Világítás':o.kind==='tv'||o.kind.startsWith('s')?'Házimozi':o.kind==='table'||o.kind==='chair'?'Étkező':'Textíliák',
      decorName(o)+(o.wallId?' · '+o.wallId+' fal':'')]),
    ...(!project.couch.removed?[['couch','Ülőbútorok','Apollo L sarokkanapé']]:[]),
    ...room.openings?.map(o=>[o.id,'Nyílászárók',o.wallId+' fal · '+openingTitle(o)])??[],
    ...room.protrusions?.map(o=>[o.id,'Falkiugrások',o.wallId+' fal · '+cm(o.widthMm)+' cm'])??[],
    ...room.areas?.map(o=>[o.id,'Területek',o.name])??[],
  ]:[]
  return <details className="contents" onToggle={e=>expand(e.currentTarget.open)}><summary><Layers/>Szoba tartalma ({count})<ChevronDown/></summary>
    {[...new Set(rows.map(row=>row[1]))].map(group=><div key={group}>
      <h3>{group}</h3>
      {rows.filter(row=>row[1]===group).map(([id,,name],i)=><button key={id} onClick={()=>select(id)} className={hits.has(id)?'conflict':''}>
        {i+1}. {name}{hits.has(id)?' · Ütközés':''}</button>)}
    </div>)}
  </details>
}

export function OnSurface({item,add,plants}:{item:Item;add:Add;plants:()=>void}) {
  return <section className="furnish">
    <h3>Elhelyezés a tetején</h3>
    <div className="furnish-grid">
      <button onClick={()=>add('tv',item)}><Tv/>OLED TV</button>
      <button onClick={()=>add('lamp',item)}><LampDesk/>Asztali lámpa</button>
      <button className="plant-choice" onClick={plants}><Sprout/>Műnövény</button>
      {smallSpeakers.map(k=><button key={k} onClick={()=>add(k,item)}><Speaker/>{names[k]}</button>)}
    </div>
  </section>
}

export function Furnish({project,item,preview,select,add,shop,hits,openWardrobes,openStorage}:{
  openWardrobes:()=>void;openStorage:(kind:StorageItem['kind'])=>void
  project:Project;item?:Item;preview:boolean;select:(id:string)=>void;add:Add;shop:(kind:Collection)=>void;hits:Set<string>
}) {
  const [group,toggle]=useState<'audio'|'dining'>()
  const [speakerTarget,setSpeakerTarget]=useState<'top'|'stand'>('top')
  const onStand=!project.objects.length||speakerTarget==='stand'
  return <section className="furnish">
    {!preview&&<>
      <h3>Berendezés</h3>
      <div className="furnish-grid">
        <button onClick={()=>add('tv',item)}><Tv/>OLED TV</button>
        <button aria-expanded={group==='audio'} onClick={()=>toggle(group==='audio'?undefined:'audio')}><Speaker/>Hangtechnika</button>
        <button aria-expanded={group==='dining'} onClick={()=>toggle(group==='dining'?undefined:'dining')}><Table2/>Étkező</button>
        <button disabled={!products.some(p=>collection(p)==='rug'&&selectable(p))} onClick={()=>shop('rug')}><Wallpaper/>Szőnyegek</button>
        <button disabled={!products.some(p=>collection(p)==='beanbag'&&selectable(p))} onClick={()=>shop('beanbag')}><Armchair/>Babzsákok</button>
        <button onClick={()=>add('lamp',item)}><Lightbulb/>Lámpák</button>
        <button onClick={()=>shop('plant')}><Sprout/>Műnövények</button>
        <button onClick={()=>openStorage('stand')}><Tv/>TV-állvány</button>
        <button onClick={()=>openStorage('cabinet')}><BookOpen/>Tárolók</button>
        <button onClick={()=>openStorage('straight')}><Columns3/>Gardrób</button>
        <button onClick={openWardrobes}><DoorClosed/>Sarokszekrény</button>
        <button onClick={()=>add('radiator')}><Heater/>Radiátor</button>
        <button onClick={()=>add('ac')}><AirVent/>Klíma</button>
      </div>
      {group==='audio'&&<>
        {(['s809','s810'] as const).map(kind=><button className="add-object" key={kind}
          onClick={()=>add(kind)}>{names[kind]}<small>Padlóra</small><Plus/></button>)}
        <h3>Kis hangfalak</h3>
        {!!project.objects.length&&<Choices label="Kis hangfalak elhelyezése"
          options={[[ 'top','Bútorra'],['stand','Állványra']]} value={speakerTarget} onChange={setSpeakerTarget}/>}
        {smallSpeakers.map(kind=><button className="add-object" key={kind}
          onClick={()=>add(kind,onStand?'stand':item)}>{names[kind]}<small>{onStand?'Állványra':'Bútorra'}</small><Plus/></button>)}
      </>}
      {group==='dining'&&(['table','chair'] as const).map(kind=><button className="add-object" key={kind}
        onClick={()=>add(kind)}>{names[kind]}<Plus/></button>)}
    </>}
    <RoomContents project={project} select={select} hits={hits}/>
  </section>
}

function NumberInput({label,unit,value,change,min=-Infinity,max=Infinity}:{
  label:string;unit:string;value:number;change:(n:number)=>void;min?:number;max?:number
}) {
  const [draft,setDraft]=useState<string>()
  return <label className="field">{label}
    <span className="rs-measure">
      <input aria-label={label} inputMode="decimal" value={draft??String(+value.toFixed(2)).replace('.',',')}
        onFocus={e=>e.currentTarget.select()} onBlur={()=>setDraft(undefined)}
        onKeyDown={e=>{ if(e.key==='Enter') e.currentTarget.blur() }}
        onChange={e=>{
          const text=e.target.value
          setDraft(text)
          const n=Number(text.replace(',','.'))
          if(text.trim()&&Number.isFinite(n)&&Math.abs(n)<Number.MAX_SAFE_INTEGER/10&&n>=min&&n<=max)change(n)
        }}/>{unit}
    </span>
  </label>
}

function RadiatorControls({item,project,walls,wall,change}:{
  item:Decor;project:Project;walls:Wall[];wall:Wall;change:(o:Decor)=>void
}) {
  const sizes=(label:string,options:number[],value:number,update:(mm:number)=>void)=>
    <label className="field">{label}
      <span><select aria-label={label} value={value} onChange={e=>update(Number(e.target.value))}>
        {options.map(mm=><option key={mm} value={mm}>{cm(mm)} cm</option>)}
      </select><ChevronDown/></span>
    </label>
  const windows=(project.room.openings??[]).filter(o=>o.kind==='window' && o.wallId===wall.id &&
    o.bottomMm>=RADIATOR_FLOOR+item.heightMm!)
  const nearest=windows.map(o=>({x:o.offsetMm+o.widthMm/2,y:o.bottomMm-item.heightMm!}))
    .sort((a,b)=>Math.abs(a.x-item.x)-Math.abs(b.x-item.x))[0]
  return <>
    <div className="fixture-details"><Heater/><div><b>Melegvizes lapradiátor · C22</b>
      <small>Purmo Compact · Fehér (RAL 9016)</small>
      <small>Faltól a külső síkig {cm(RADIATOR_DEPTH+RADIATOR_GAP)} cm</small>
    </div></div>
    <div className="opening-measures">
      {sizes('Hossz',radiatorLengths,item.lengthMm!,lengthMm=>
        change({...item,lengthMm,x:radiatorCentre(item.x,lengthMm,wall,walls)}))}
      {sizes('Magasság',radiatorHeights,item.heightMm!,heightMm=>change({...item,heightMm}))}
    </div>
    {nearest!==undefined && <button className="secondary" onClick={()=>
      change({...item,x:radiatorCentre(nearest.x,item.lengthMm!,wall,walls),y:Math.min(item.y,nearest.y)})}>
      <Crosshair/>{windows.length===1?'Ablak alá igazítás':'A legközelebbi ablak alá'}
    </button>}
  </>
}

export function DecorInspector({p,project,walls,change,duplicate,remove,chairs,shop,red}:{
  p:PlacedDecor;project:Project;walls:Wall[];change:(next:Decor)=>void;duplicate:()=>void;remove:()=>void
  chairs:()=>void;shop:(kind:Collection)=>void;red:boolean
}) {
  const {item:o,product,w,d,h}=p
  const lamp=lampFor(o.lampId)
  const base=contactPatch(o)
  const [right,setRight]=useState(false)
  const [centre,setCentre]=useState(false)
  const patch=(changes:Partial<Decor>)=>change({...o,...changes})
  const wall=walls.find(wall=>wall.id===o.wallId)
  const resizeTV=(inches:number)=>patch({inches,...(wall&&centre?
    {y:Math.max(0,o.y+(h-tvSize(inches,true).h)/2)}:{})})
  const linked=project.decor?.some(c=>c.tableId===o.id)
  return <>
    <section className="actions">
      <button className="secondary" disabled={!isAvailable(o)} onClick={duplicate}><Copy/>Másolat</button>
      <button className="secondary" onClick={remove}><Trash2/>Törlés</button>
    </section>
    <section className="opening-controls">
      {red&&<strong className="conflict" role="status">{!supportFits(o,project.objects)?'Nem fér el a bútor tetején.':'Ütközik vagy túlnyúlik a szobán.'}</strong>}
      {o.kind==='radiator' && wall ? <RadiatorControls item={o} project={project} wall={wall} walls={walls} change={change}/>
        : o.kind==='ac' ? <div className="fixture-details"><AirVent/><div>
          <b>Oldalfali klíma</b>
          <small>Beltéri egység · Matt fehér</small>
          <small>{cm(w)} × {cm(h)} × {cm(d)} cm · Sz × Ma × Mé</small>
        </div></div> : <span>{cm(w)} × {cm(d)} × {cm(h)} cm</span>}
      {wall && isWallFixture(o.kind) && <label className="field">Fal
        <span><select aria-label="Fal" value={wall.id} onChange={e=>
          change(placeWallFixture(o,project,walls.find(w=>w.id===e.target.value)!,walls))}>
          {walls.map(w=><option key={w.id} value={w.id}>{w.id} fal · {cm(w.lengthMm)} cm</option>)}
        </select><ChevronDown/></span>
      </label>}
      {lamp&&<>
        <button className="switch" role="switch" aria-checked={o.on!==false} onClick={()=>patch({on:o.on===false})}>
          <Lightbulb/>Bekapcsolva<i/>
        </button>
        {lamp.mount!=='ceiling'&&<span>IKEA · {lamp.colorName} · {lamp.available?ft(lamp.priceHuf):'Nincs készleten'}</span>}
        {lamp.source && <a href={lamp.source} target="_blank" rel="noopener noreferrer">{lamp.mount==='ceiling'?'Termékoldal':lamp.articleNumber}</a>}
      </>}
      {product&&<>
        <h3>{product.color} · {product.material}</h3>
        <span>{product.store} · {selectable(product) && ft(product.priceHuf)+' · '}{stockLabel(product)}</span>
        {product.plant && <span>Cserépátmérő kb. {cm(product.potMm)} cm</span>}
        <a href={product.source} target="_blank" rel="noopener noreferrer">{product.articleNumber}</a>
        <button className="secondary" onClick={()=>shop(collection(product))}>Termék cseréje</button>
      </>}
      {o.kind==='table'&&<>
        <Choices label="Asztal hossza" options={[[ 'short','90 cm'],['long','130 cm']]} value={o.extended?'long':'short'}
          onChange={n=>patch({extended:n==='long'})}/>
        <button className="secondary" onClick={chairs}><Armchair/>{linked?'Székek újrarendezése':'Négy szék hozzáadása'}</button>
        {linked&&<button className="switch" role="switch" aria-checked={!!o.linked} onClick={()=>patch({linked:!o.linked})}>
          <Link2/>Együtt mozgatás<i/>
        </button>}
      </>}
      {o.tableId&&<button className="secondary" onClick={()=>patch({tableId:undefined})}><Unlink/>Leválasztás az asztalról</button>}
      {o.kind==='tv'&&<>
        <NumberInput label="Képátló" value={o.inches!} unit="″" min={1} max={1000} change={resizeTV}/>
        <div className="door-sizes tv-sizes">
          {[32,43,50,55,65,75,85,98].map(i=><button key={i} aria-pressed={i===o.inches}
            onClick={()=>resizeTV(i)}>{i}″</button>)}
        </div>
      </>}
      {(o.kind==='tv'||isSmallSpeaker(o.kind)||o.kind==='plant'||lamp?.mount==='table')&&<label className="field">Elhelyezés
        <span><select aria-label="Elhelyezés" value={o.wallId?'wall/'+o.wallId:o.supportId?'top/'+o.supportId:o.standHeightMm?'stand':'floor'}
          onChange={e=>{
            const key=e.target.value
            const support=project.objects.find(obj=>'top/'+obj.id===key)
            change(remount(p,walls.find(w=>support?w.id===support.wallId:'wall/'+w.id===key),support,project.objects))
          }}>
          {isSmallSpeaker(o.kind)?<option value="stand">Fekete fémállvány</option>:<option value="floor">Padló</option>}
          {o.kind==='tv'&&walls.map(w=><option key={w.id} value={'wall/'+w.id}>{w.id} fal</option>)}
          {project.objects.map(obj=><option key={obj.id} value={'top/'+obj.id}>{surfaceName(obj)}</option>)}
        </select><ChevronDown/></span>
      </label>}
      {o.standHeightMm!==undefined&&<label className="field">Állvány magassága
        <span><select aria-label="Állvány magassága" value={o.standHeightMm}
          onChange={e=>patch({standHeightMm:Number(e.target.value)})}>
          {standHeights.map(mm=><option key={mm} value={mm}>{cm(mm)} cm</option>)}
        </select><ChevronDown/></span>
      </label>}
      {wall?<>
        <Choices label="Távolság mérése" options={[[ 'left','Balról'],['right','Jobbról']]} value={right?'right':'left'} onChange={v=>setRight(v==='right')}/>
        <Measure label={right?'Jobb széltől':'Bal széltől'} min={-Infinity} mm={(right?wall.lengthMm-o.x:o.x)-w/2}
          change={n=>patch({x:right?wall.lengthMm-n-w/2:n+w/2})}/>
        {o.kind==='radiator'?<>
          <Measure label="Padlótól" mm={o.y} min={RADIATOR_FLOOR} change={y=>patch({y})}/>
          <small>A padlótól legalább {cm(RADIATOR_FLOOR)} cm maradjon.</small>
        </>:o.kind==='ac'?<div className="opening-measures">
          <Measure label="Padlótól" mm={o.y} min={0} change={y=>patch({y})}/>
          <Measure label="Mennyezettől" mm={project.room.ceilingHeightMm-h-o.y} min={0} max={project.room.ceilingHeightMm-h}
            change={gap=>patch({y:project.room.ceilingHeightMm-h-gap})}/>
        </div>:<>
          <Choices label="Magasság mérése" options={[[ 'base','Alsó él'],['mid','Képernyő közepe']]} value={centre?'mid':'base'} onChange={v=>setCentre(v==='mid')}/>
          <Measure label="Padlótól" mm={o.y+(centre?h/2:0)} min={centre?h/2:0} change={n=>patch({y:n-(centre?h/2:0)})}/>
        </>}
      </>:<>
        <span>{o.supportId?'Eltolás a bútor közepétől':'Középpont az A fal kezdetétől'}</span>
        <div className="opening-measures">
          <NumberInput label="X" unit="cm" value={o.x/10} change={n=>patch({x:n*10})}/>
          <NumberInput label="Y" unit="cm" value={o.y/10} change={n=>patch({y:n*10})}/>
        </div>
        {o.supportId&&<>
          <button className="secondary" onClick={()=>patch({x:-base.x,y:-base.y})}><Crosshair/>Középre</button>
          <button className="switch" role="switch" aria-checked={o.snap!==false} onClick={()=>patch({snap:o.snap===false})}>
            <Magnet/>Illesztés<i/>
          </button>
        </>}
        <NumberInput label="Forgatás" value={normalise(o.rotationDeg)} unit="°" change={a=>patch({rotationDeg:normalise(a)})}/>
        <button className="secondary" onClick={()=>patch({rotationDeg:normalise(o.rotationDeg+90)})}><RotateCw/>90° forgatás</button>
      </>}
    </section>
  </>
}
