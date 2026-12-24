import { loadPax, pax } from './pax'
import { straightFor } from './straightWardrobes'
import { validCurtains } from './curtains'
import { cabinetFor } from './tvStands'
import { isWallFixture } from './wallFixtures'
import { radiatorLengths, radiatorHeights, RADIATOR_FLOOR } from './radiators'
import { wardrobeFor } from './wardrobes'
import { catalog, frameOf, frontsFor, legs, runnersFor, shelfRange, shelvesFor, stacks } from './catalog'
import { solveRoom } from './geometry'
import { names } from './decor'
import { isSmallSpeaker, standHeights } from './speakerStands'
import { collection, productFor } from './products'
import { usablePolygon } from './floorGeometry'
import { lampFor } from './lamps'
import { openingFinishes } from './openings'
import type { Article, FloorArea, Item, Opening, Project, Wall } from './types'

const key = 'besta-planner:project'
const mm = Number.isSafeInteger
const has = (parts: Article[], id: string) => parts.some(part => part.articleNumber === id)

function validItem(item: Item): boolean {
  if (typeof item.id !== 'string' || !item.id || item.id === 'couch' || !mm(item.offsetMm) || typeof item.snap !== 'boolean') return false
  if (item.kind === 'straight') {
    const model=straightFor(item.model)
    if (!model) return false
    if (item.fittings===undefined && item.showInterior===undefined) return true
    return !!pax?.validFittings(model,item)
  }
  if ('fittings' in item || 'showInterior' in item) return false
  if (item.kind === 'stand' || item.kind === 'cabinet') return !!cabinetFor(item)
  if ('model' in item) return false
  if (item.kind === 'topPanel') return has(catalog.topPanels, item.article)
  if (item.kind !== 'unit') return false
  const frame = frameOf(item)
  if (!frame || !mm(item.bottomMm) || item.bottomMm < 0 ||
    !(item.mount === 'floor' || (frame.wallMountable && item.mount === 'wall')) ||
    (item.legs !== null && !(item.mount === 'floor' && frame.legCompatible && has(legs, item.legs))) ||
    (item.handle !== null && !has(catalog.handles, item.handle)) ||
    !catalog.hinges.some(h => h.modes.includes(item.hinge)) || !['soft', 'push'].includes(item.runner) ||
    !Array.isArray(item.columns) || item.columns.length !== frame.w / 600) return false
  const options = stacks(frame)
  return item.columns.every(col => {
    if (!Array.isArray(col.fronts) || !options.some(heights => heights.length === col.fronts.length &&
      heights.every((h,i) => h === col.fronts[i].heightMm))) return false
    const { min, max } = shelfRange(frame, col)
    if (!mm(col.extraShelves) || col.extraShelves < min || col.extraShelves > max ||
        (col.shelf === null ? col.extraShelves > 0 : !has(shelvesFor(frame), col.shelf))) return false
    return col.fronts.every(s => s.type === 'open' ? s.article === null :
      ['door', 'glass', 'drawer'].includes(s.type) &&
      (s.type !== 'drawer' || runnersFor(frame).some(r => r.modes.includes(item.runner))) &&
      has(frontsFor(frame, s.heightMm, s.type), s.article!))
  })
}

function validOpening(o: Opening): boolean {
  if (o && 'curtains' in o && o.curtains!==undefined && (o.kind!=='window' || !validCurtains(o.curtains))) return false
  if (typeof o.id !== 'string' || !o.id || o.id === 'couch' || !mm(o.offsetMm) || typeof o.snap !== 'boolean' ||
      typeof o.finish !== 'string' || !Object.hasOwn(openingFinishes,o.finish) ||
      ![o.widthMm,o.heightMm].every(d => mm(d) && d > 0) || !mm(o.bottomMm) || o.bottomMm < 0) return false
  if (o.kind === 'door') return o.bottomMm === 0 && (o.leaves === 1 || o.leaves === 2) &&
    typeof o.glass === 'boolean' && (o.hinge === 'left' || o.hinge === 'right') && (o.swing === 'in' || o.swing === 'out')
  return o.kind === 'window' && Array.isArray(o.panes) && o.panes.length >= 1 && o.panes.length <= 3 &&
    o.panes.every(pane => ['fixed', 'left', 'right'].includes(pane))
}

function validArea(area: FloorArea, walls: Wall[]) {
  if ([area.kitchen,area.kitchenLight].some(v=>v!==undefined && typeof v!=='boolean')) return false
  const { points, color, name, shape } = area
  if (typeof name !== 'string' || !name.trim() || name.length > 60 || typeof area.snap !== 'boolean' ||
      typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) ||
      !Array.isArray(points) || points.length > 256 ||
      !points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) ||
      !usablePolygon(points,walls,[])) return false
  if (area.mode !== undefined && !['free','lengths','locked'].includes(area.mode)) return false
  if (area.reference !== undefined && (!mm(area.reference) || area.reference < 0 || area.reference >= points.length)) return false
  for (const mask of [area.fixedLengths,area.fixedAngles]) {
    if (mask !== undefined && (!Array.isArray(mask) || mask.length !== points.length ||
      !mask.every(value => typeof value === 'boolean'))) return false
  }
  if (shape === 'polygon') return true
  if (shape !== 'rectangle' || points.length !== 4) return false
  const [a,b,c,d] = points
  const dot = (b.x-a.x)*(d.x-a.x) + (b.y-a.y)*(d.y-a.y)
  return Math.hypot(a.x+c.x-b.x-d.x,a.y+c.y-b.y-d.y) < 1e-5 &&
    Math.abs(dot) < 1e-6 * Math.hypot(b.x-a.x,b.y-a.y)
}

// Validate the whole replacement before allowing it to overwrite the autosave.
export function parseProject(text: string): Project | null {
  try {
    const p: Project = JSON.parse(text)
    const walls = solveRoom(p.room)
    if (p.schemaVersion !== 1 || typeof p.catalogVersion !== 'string' || !walls ||
        !Array.isArray(p.objects) ||
        !p.objects.every(o => p.room.walls.some(w => w.id === o.wallId) && validItem(o))) return null
    const { openings = [], protrusions = [], areas = [] } = p.room
    if (!Array.isArray(openings) || !openings.every(o => p.room.walls.some(w => w.id === o.wallId) && validOpening(o)) ||
        !Array.isArray(protrusions) || !protrusions.every(o => walls.some(w => w.id === o.wallId) && mm(o.offsetMm) &&
          [o.widthMm,o.depthMm].every(d => mm(d) && d > 0)) ||
        !Array.isArray(areas) || !areas.every(a => validArea(a,walls)) ||
        (p.display.showAreas !== undefined && typeof p.display.showAreas !== 'boolean') ||
        (p.display.showDoorSwings !== undefined && typeof p.display.showDoorSwings !== 'boolean')) return null
    if ([p.display.showAreaLabels,p.display.night,p.display.showCeilingLights].some(v=>v!==undefined&&typeof v!=='boolean')) return null
    const { wardrobes = [] } = p
    if (!Array.isArray(wardrobes) || !wardrobes.every(o =>
      wardrobeFor(o.model) && walls.some(w => w.id === o.wallId))) return null
    const decor=p.decor??[]
    if (p.decor===null || !Array.isArray(decor) || !decor.every(o=>{
      if (typeof o.kind!=='string' || !Object.hasOwn(names,o.kind) ||
          ![o.x,o.y,o.rotationDeg].every(x=>Number.isFinite(x)&&Math.abs(x)<Number.MAX_SAFE_INTEGER) ||
          [o.extended,o.linked,o.snap].some(v=>v!==undefined&&typeof v!=='boolean')) return false
      if (o.kind==='tv' && (!Number.isFinite(o.inches)||o.inches!<1||o.inches!>1000)) return false
      if (o.kind==='radiator' && (!o.wallId || o.y<RADIATOR_FLOOR ||
          !radiatorLengths.includes(o.lengthMm!) || !radiatorHeights.includes(o.heightMm!))) return false
      if (o.kind==='ac' && (!o.wallId || o.lengthMm!==undefined || o.heightMm!==undefined)) return false
      if (o.wallId!==undefined && ((o.kind!=='tv' && !isWallFixture(o.kind)) ||
          o.supportId!==undefined||o.rotationDeg!==0||o.y<0||!walls.some(w=>w.id===o.wallId))) return false
      if (o.standHeightMm!==undefined) {
        if (!isSmallSpeaker(o.kind) || o.supportId!==undefined || !standHeights.includes(o.standHeightMm)) return false
      } else if (isSmallSpeaker(o.kind) && !o.supportId) return false
      const lamp = lampFor(o.lampId)
      if (o.kind==='lamp' ? !lamp || (o.on!==undefined && typeof o.on!=='boolean') : o.lampId!==undefined || o.on!==undefined) return false
      if (o.supportId!==undefined && (!(isSmallSpeaker(o.kind)||o.kind==='tv'||o.kind==='plant'||lamp?.mount==='table') || !p.objects.some(i=>i.id===o.supportId))) return false
      if (o.tableId!==undefined && (o.kind!=='chair'||!decor.some(t=>t.id===o.tableId&&t.kind==='table'))) return false
      if (o.kind==='rug'||o.kind==='beanbag'||o.kind==='plant') {
        const product=productFor(o.sku)
        return !!product && collection(product)===o.kind
      }
      return o.sku===undefined
    })) return null
    const ids = [...p.objects,...openings,...protrusions,...areas,...decor,...wardrobes].map(o => o.id)
    if (ids.some(id => typeof id !== 'string' || !id || id === 'couch') || new Set(ids).size !== ids.length) return null
    const { plan, walk } = p
    if (plan !== undefined && (!Number.isFinite(plan.rotationDeg) || plan.rotationDeg < 0 || plan.rotationDeg >= 360 ||
      (plan.wallId !== undefined && !walls.some(w => w.id === plan.wallId)) ||
      (plan.flipped !== undefined && typeof plan.flipped !== 'boolean'))) return null
    if (walk !== undefined && (![walk.x,walk.y,walk.yawDeg,walk.pitchDeg,walk.fovDeg].every(Number.isFinite) ||
      !mm(walk.eyeMm) || walk.eyeMm < 100 || walk.yawDeg < 0 || walk.yawDeg >= 360 || Math.abs(walk.pitchDeg) > 89 ||
      walk.fovDeg < 30 || walk.fovDeg > 100)) return null
    if (p.couch.removed !== undefined && typeof p.couch.removed !== 'boolean') return null
    const { xMm, yMm, rotationDeg, shape: s } = p.couch
    if (!mm(xMm) || !mm(yMm) || !Number.isFinite(rotationDeg) || s.type !== 'L' ||
      ![s.widthMm, s.depthMm, s.chaiseWidthMm, s.chaiseDepthMm, s.seatHeightMm, s.backHeightMm, s.armHeightMm, s.armWidthMm]
        .every(v => mm(v) && v > 0) || s.chaiseDepthMm <= s.depthMm || s.chaiseWidthMm <= s.armWidthMm || s.chaiseWidthMm >= s.widthMm - s.armWidthMm ||
      s.armWidthMm * 2 >= s.widthMm || s.armWidthMm >= s.depthMm ||
      s.seatHeightMm > Math.min(s.backHeightMm, s.armHeightMm)) return null
    if (s.side !== undefined && s.side !== 'left' && s.side !== 'right') return null
    if (s.legHeightMm !== undefined && (!mm(s.legHeightMm) || s.legHeightMm < 0 || s.legHeightMm >= s.seatHeightMm)) return null
    if (s.seatDepthMm !== undefined || s.sideBackLengthMm !== undefined) {
      if (!s.seatDepthMm || !s.sideBackLengthMm || !mm(s.seatDepthMm) || !mm(s.sideBackLengthMm) ||
        s.seatDepthMm <= 0 || s.seatDepthMm >= s.depthMm || s.depthMm - s.seatDepthMm >= s.chaiseWidthMm ||
        s.sideBackLengthMm < s.depthMm || s.sideBackLengthMm > s.chaiseDepthMm) return null
    }
    if (![p.display.wallColor, p.display.floorColor].every(hex => typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex))) return null
    return { ...p, catalogVersion: catalog.catalogVersion }
  } catch {
    return null
  }
}

// Keep existing plans synchronous. The first plan with a new PAX article
// waits for the local catalogue before it can replace the current project.
export function readProject(text:string) {
  const project=parseProject(text)
  if (project || pax || !text.includes('"model"')) return project
  return loadPax().then(()=>parseProject(text))
}

export function restore() {
  try { return readProject(localStorage.getItem(key) ?? '') } catch { return null }
}
export function save(p: Project) {
  try {
    localStorage.setItem(key, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

export async function exportFile(name: string, type: string, contents: string) {
  const file = new File([contents], name, { type })
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(file)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export async function copyNumber(number: string) {
  try {
    await navigator.clipboard.writeText(number)
  } catch {
    const field = document.createElement('input')
    field.value = number
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.append(field)
    field.select()
    document.execCommand('copy')
    field.remove()
  }
}
