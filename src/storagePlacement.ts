import { wallPlacement } from './geometry'
import type { StraightWardrobeModel } from './straightWardrobes'
import { frameOf } from './catalog'
import { dimensions, placement } from './model'
import type { Cabinet, Item, Project, Stand, StraightWardrobe, Unit, Wall } from './types'
import type { StorageCabinet, TvStand } from './tvStands'
import { fitCorner, placedWardrobes, wardrobeFor, wardrobeSpans, type Corner } from './wardrobes'

// Only offer to replace a continuous run of tall BESTÅ columns, including
// their matching upper units. Leave the TV bench and separate furniture alone.
export function wardrobeRow(project: Project, corner: Corner) {
  const {objects} = project
  const existing = project.wardrobes?.find(o=>o.wallId===corner.right.id)
  const base = existing && wardrobeFor(existing.model)
  if (base?.doors) return
  const units = objects.filter((o):o is Unit => o.wallId === corner.right.id &&
    o.kind === 'unit' && !frameOf(o).tvBench)
  const floor = units.filter(o=>o.mount==='floor').sort((a,b)=>a.offsetMm-b.offsetMm)
  const ids = new Set<string>()
  let end = base ? base.rightMm + fitCorner(corner,base).inset : 0
  for (const o of floor) {
    const {w,h,bottom} = dimensions(o,objects)
    if (Math.abs(o.offsetMm-end)>2 || h<1280) break
    ids.add(o.id)
    let top = bottom+h
    for (const upper of units.filter(u=>u.mount==='wall' && u.offsetMm===o.offsetMm && frameOf(u).w===w)
      .sort((a,b)=>a.bottomMm-b.bottomMm)) {
      if (upper.bottomMm!==top) break
      ids.add(upper.id)
      top+=frameOf(upper).h
    }
    end = o.offsetMm+w
  }
  if (!ids.size || project.decor?.some(o=>o.supportId && ids.has(o.supportId))) return
  if (objects.some(o=>o.kind==='topPanel' && o.wallId===corner.right.id &&
    o.offsetMm<end && o.offsetMm+dimensions(o,objects).w>0)) return
  return {count:ids.size, previous:existing, objects:objects.filter(o=>!ids.has(o.id))}
}

export function straightPlacement(project:Project,walls:Wall[],wall:Wall,id:string,current?:Item) {
  const middle=current && current.offsetMm+Math.floor(dimensions(current,project.objects).w/2)
  const place=current ? undefined : wallPlacement(project,wall,walls)
  return (model:StraightWardrobeModel|StorageCabinet):StraightWardrobe|Cabinet => {
    const offsetMm=middle===undefined ? Math.round(place!(model)-model.w/2) : middle-Math.floor(model.w/2)
    const kind = model.category==='cabinets' ? 'cabinet' : 'straight'
    return {kind,id,wallId:wall.id,model:model.articleNumber,offsetMm,snap:current?.snap ?? true}
  }
}

export function standPlacement(project:Project,walls:Wall[],wall:Wall,model:TvStand,id:string,current?:Item):Stand {
  const tv = project.decor?.find(o=>o.kind==='tv' && o.wallId===wall.id)
  // Use the same whole-millimetre anchor on every swap, even for an odd number of millimetres.
  const center = current ? current.offsetMm+Math.floor(dimensions(current,project.objects).w/2) : tv?.x
  const offsetMm = center===undefined
    ? placement(project.objects,wall,model,false,wardrobeSpans(placedWardrobes(project,walls),wall.id))
    : current ? center-Math.floor(model.w/2) : Math.round(center-model.w/2)
  return {kind:'stand',id,wallId:wall.id,model:model.articleNumber,offsetMm,snap:current?.snap ?? true}
}
