export type Hardware = 'soft' | 'push'
export type FrontType = 'door' | 'glass' | 'drawer' | 'open'
export type Profile = 'flat' | 'recessed' | 'gloss' | 'glass' | 'frosted' | 'ribbed' | 'woven' | 'pleated' | 'diagonal' | 'slotted'
export type Finish = { id: string; nameHu: string; rgb: string; gloss: number; texture?: string }
export type Article = {
  articleNumber: string; nameHu: string; category: string; w: number; h: number; d: number
  finish: string; source?: string; priceHuf: number; priceDate: string; verified: boolean
}
export type Frame = Article & { tvBench: boolean; wallMountable: boolean; includedShelves: number; legCompatible: boolean; requiredShelves?: number }
export type Front = Article & { line: string; builtInHandle?: boolean; hingePacks?: number; types: Exclude<FrontType, 'open'>[] }
export type Leg = Article & { shape: 'round' | 'square' | 'tapered' | 'hairpin' | 'angled' | 'support'; packSize: number }
export type Handle = Article & { shape: 'knob' | 'bar' | 'edge'; packSize: number }
export type Catalog = {
  catalogVersion: string
  finishes: Finish[]
  frontLines: { line: string; profile: Profile }[]
  frames: Frame[]; fronts: Front[]; legs: Leg[]; handles: Handle[]
  topPanels: Article[]; rails: Article[]
  hinges: (Article & { modes: Hardware[] })[]
  runners: (Article & { modes: Hardware[]; frameDepth: number })[]
  drawerBoxes: (Article & { frontHeight: number; frameDepth: number })[]
  shelves: (Article & { frameDepth: number })[]
  rules: {
    railPer600mm: number; hingePacksPerDoor: number; runnerPacksPerDrawer: number
    legsByFrameWidth: Record<string, number>; supportLegsByFrameWidth: Record<string, number>
    minShelfSpacing: number; frontHeights: number[]
  }
}
export type Protrusion = {
  id: string; wallId: string; offsetMm: number; widthMm: number; depthMm: number
}
export type FloorArea = {
  id: string; name: string; color: string; snap: boolean
  shape: 'rectangle' | 'polygon'; points: Point[]
}
export type Room = {
  ceilingHeightMm: number
  walls: { id: string; lengthMm: number }[]
  cornerAnglesDeg: Record<string, number | null>
  openings?: Opening[]
  protrusions?: Protrusion[]
  areas?: FloorArea[]
}
export type Couch = {
  xMm: number; yMm: number; rotationDeg: number
  shape: {
    type: 'L'; side?: 'left' | 'right'
    widthMm: number; depthMm: number; chaiseWidthMm: number; chaiseDepthMm: number
    seatHeightMm: number; backHeightMm: number; armHeightMm: number; armWidthMm: number
    seatDepthMm?: number; legHeightMm?: number; sideBackLengthMm?: number
  }
}
export type Section = { type: FrontType; article: string | null; heightMm: number }
export type Column = { fronts: Section[]; extraShelves: number; shelf: string | null }
type Anchor = { id: string; wallId: string; offsetMm: number; snap: boolean }
export type OpeningFinish = 'white' | 'light-oak' | 'oak' | 'walnut' | 'anthracite' | 'black'
export type Pane = 'fixed' | 'left' | 'right'
type OpeningFrame = Anchor & { widthMm: number; heightMm: number; finish: OpeningFinish }
export type Door = OpeningFrame & {
  kind: 'door'; bottomMm: 0; leaves: 1 | 2; glass: boolean; hinge: 'left' | 'right'; swing: 'in' | 'out'
}
export type RoomWindow = OpeningFrame & { kind: 'window'; bottomMm: number; panes: Pane[] }
export type Opening = Door | RoomWindow
export type Unit = Anchor & {
  kind: 'unit'; mount: 'floor' | 'wall'; bottomMm: number; frame: string; legs: string | null
  handle: string | null; hinge: Hardware; runner: Hardware; columns: Column[]
}
export type Panel = Anchor & { kind: 'topPanel'; article: string }
export type Item = Unit | Panel
export type Project = {
  schemaVersion: 1; catalogVersion: string; room: Room
  display: { wallColor: string; floorColor: string; showDoorSwings?: boolean; showAreas?: boolean }
  couch: Couch; objects: Item[]
}
export type Point = { x: number; y: number }
export type Wall = { id: string; start: Point; end: Point; lengthMm: number; angleDeg: number }
