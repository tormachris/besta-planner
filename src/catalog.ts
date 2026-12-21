import data from './catalog.json'
import type { Article, Catalog, Column, Frame, Front, FrontType, Hardware, Section, Unit } from './types'

export const catalog = data as Catalog
const index = <T extends Article>(items: T[]) => new Map(items.map(item => [item.articleNumber, item]))
const byNumber = index<Article>([
  ...catalog.frames, ...catalog.fronts, ...catalog.shelves, ...catalog.drawerBoxes, ...catalog.runners,
  ...catalog.legs, ...catalog.handles, ...catalog.rails, ...catalog.hinges, ...catalog.topPanels,
])
const frames = index(catalog.frames)
const fronts = index(catalog.fronts)
const finishes = new Map(catalog.finishes.map(f => [f.id, f]))
const profiles = new Map(catalog.frontLines.map(f => [f.line, f.profile]))
export const article = (id: string) => byNumber.get(id)!
export const frameOf = (unit: Unit) => frames.get(unit.frame)!
export const frontOf = (section: Section): Front | null => section.article ? fronts.get(section.article)! : null
export const finish = (id: string) => finishes.get(id)!
export const profile = (line: string) => profiles.get(line) ?? 'flat'
export const legs = catalog.legs.filter(l => l.shape !== 'support')
export const unique = <T,>(values: T[]) => Array.from(new Set(values))
export const shelvesFor = (frame: Frame) => catalog.shelves.filter(s => s.frameDepth === frame.d && (!frame.requiredShelves || s.finish !== 'glass'))
export const boxesFor = (frame: Frame, h: number) => catalog.drawerBoxes.filter(b => b.frameDepth === frame.d && b.frontHeight === h)
export const runnersFor = (frame: Frame) => catalog.runners.filter(r => r.frameDepth === frame.d)

export function frontsFor(frame: Frame, height: number, type?: FrontType) {
  const drawer = boxesFor(frame, height).length > 0 && runnersFor(frame).length > 0
  return catalog.fronts.filter(f => f.h === height && f.types.some(t =>
    (!type || t === type) && (t !== 'drawer' || drawer)))
}

export function stacks(frame: Frame): number[][] {
  const heights = catalog.rules.frontHeights.filter(h => frontsFor(frame, h).length).sort((a,b) => b-a)
  const build = (remaining: number): number[][] => remaining === 0 ? [[]] :
    heights.filter(h => h <= remaining).flatMap(h => build(remaining - h).map(next => [h, ...next]))
  // Keep the joins of split fronts clear of the fixed shelves in tall units.
  return build(frame.h).filter(stack => {
    if (!frame.requiredShelves || stack.length === 1) return true
    let level = 0
    return stack.every(h => (level += h) % 640 === 0 || level % 640 === h)
  }).sort((a, b) => a.length - b.length)
}

export function shelfSpaces(frame: Frame, column: Column) {
  const fixed = Array.from({ length: frame.requiredShelves ?? 0 }, (_, i) => (i + 1) * 640)
  const spaces: { low: number; height: number; capacity: number }[] = []
  let low = 0
  for (const section of column.fronts) {
    const end = low + section.heightMm
    if (section.type !== 'drawer') {
      for (const high of [...fixed.filter(h => h > low && h < end), end]) {
        const height = high - low
        const capacity = Math.max(0, Math.floor(height / catalog.rules.minShelfSpacing) - 1)
        spaces.push({ low, height, capacity })
        low = high
      }
    }
    low = end
  }
  return { fixed, spaces }
}

export function shelfRange(frame: Frame, column: Column) {
  const { fixed, spaces } = shelfSpaces(frame, column)
  const min = Math.max(0, fixed.length - frame.includedShelves)
  const capacity = spaces.reduce((sum, space) => sum + space.capacity, fixed.length)
  const max = shelvesFor(frame).length ? Math.max(min, capacity - frame.includedShelves) : 0
  return { min, max }
}

// Compatibility includes retired parts so old plans can still be opened.
export const inStock = (part: Article | undefined) => part?.available === true

export function defaultShelf(frame: Frame) {
  const choices = shelvesFor(frame).filter(inStock)
  return (choices.find(s => s.finish === frame.finish) ??
    choices.find(s => s.finish !== 'glass') ?? choices[0])?.articleNumber ?? null
}

export const frameInStock = (f: Frame) => inStock(f) &&
  ((f.requiredShelves ?? 0) <= f.includedShelves || shelvesFor(f).some(inStock))
export const supportLeg = () => catalog.legs.find(l => l.shape === 'support')!
export const canAddLegs = (f: Frame) => !catalog.rules.supportLegsByFrameWidth[f.w] || inStock(supportLeg())

export function drawerBox(frame: Frame, height: number) {
  const choices = boxesFor(frame, height)
  return choices.find(b => b.finish === frame.finish) ?? choices[0]
}

export function availableFronts(frame: Frame, height: number, type: FrontType) {
  if (type === 'open') return []
  if (type === 'drawer' ? !inStock(drawerBox(frame, height)) || !runnersFor(frame).some(inStock)
    : !catalog.hinges.some(inStock)) return []
  return frontsFor(frame, height, type).filter(inStock)
}

type HardwarePart = Article & { modes: Hardware[] }
export const hardwareModes = (parts: HardwarePart[]) => unique(parts.filter(inStock).flatMap(p => p.modes))
export const defaultHardware = (parts: HardwarePart[], preferred: Hardware = 'soft') => {
  const modes = hardwareModes(parts)
  return modes.includes(preferred) ? preferred : modes[0] ?? preferred
}

const centimetres = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 })
export const cm = (mm: number) => centimetres.format(mm / 10)
export const size = (a: Article) => [a.w, a.d, a.h].map(cm).join(' × ') + ' cm'
export const ft = (price: number) => String(price).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0Ft'
