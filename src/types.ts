export type Hardware = 'soft' | 'push'
export type FrontType = 'door' | 'glass' | 'drawer' | 'open'
export type Profile = 'flat' | 'recessed' | 'gloss' | 'glass' | 'frosted' | 'ribbed' | 'woven' | 'pleated' | 'diagonal' | 'slotted'
export type Finish = { id: string; nameHu: string; rgb: string; gloss: number; texture?: string }
export type Article = {
  store?:Store; colorName?:string; stockUnknown?:boolean; listed?:boolean
  articleNumber: string; nameHu: string; category: string; w: number; h: number; d: number
  finish: string; source?: string; priceHuf: number; priceDate: string; verified: boolean; available?: boolean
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
  mode?: 'free' | 'lengths' | 'locked'; reference?: number
  fixedLengths?: boolean[]; fixedAngles?: boolean[]
  kitchen?: boolean; kitchenLight?: boolean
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
  removed?: boolean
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
export type CurtainLayer = 'sheer'|'dark'
export type Curtains = {
  gapMm:number; overhangMm:number; drop:'sill'|'floor'
} & Partial<Record<CurtainLayer,{sku:string; open:boolean}>>
export type RoomWindow = OpeningFrame & { kind: 'window'; bottomMm: number; panes: Pane[]; curtains?:Curtains }
export type Opening = Door | RoomWindow
export type Unit = Anchor & {
  kind: 'unit'; mount: 'floor' | 'wall'; bottomMm: number; frame: string; legs: string | null
  handle: string | null; hinge: Hardware; runner: Hardware; columns: Column[]
}
export type Panel = Anchor & { kind: 'topPanel'; article: string }
export type Stand = Anchor & { kind:'stand'; model:string }
export type BestaItem = Unit | Panel
export type PaxFitting = { sku:string; bay:number; count:number }
export type StraightWardrobe = Anchor & { kind:'straight'; model:string; fittings?:PaxFitting[]; showInterior?:boolean }
export type Cabinet = Anchor & { kind:'cabinet'; model:string }
export type StorageItem = Stand | StraightWardrobe | Cabinet
export type Item = BestaItem | StorageItem
// The wall that starts at the corner anchors both arms of the wardrobe.
export type CornerWardrobe = { id: string; wallId: string; model: string }
export type PlanOrientation = { rotationDeg: number; wallId?: string; flipped?: boolean }
export type WalkPose = Point & { eyeMm: number; yawDeg: number; pitchDeg: number; fovDeg: number }
export type WalkBridge = {
  getPose: () => WalkPose
  subscribe: (fn: () => void) => () => void
  change: (patch: Partial<WalkPose>, final: boolean) => void
  destination: (point: Point) => void
  canStand: (point: Point) => boolean
  stop: () => void
  showAreas: boolean; showSwings: boolean; showCollisions: boolean
}
export type Store = 'IKEA' | 'XXXLutz' | 'Mömax' | 'HuppanjBele' | 'Butor1'
type Merchandise = {
  store:Store; articleNumber:string; nameHu:string; w:number; d:number; h:number
  shape:'rect'|'round'|'oval'; color:string; rgb:string; accent:string
  pattern:'plain'|'geometric'|'traditional'|'abstract'|'striped'|'woven'; material:string
  model?:'medium'|'xl'|'neo'|'hb'|'pillow'
  priceHuf:number; priceDate:string; source:string; available:boolean; stockUnknown?:boolean; listed?:boolean
}
export type Plant = Merchandise & {
  plant:'tree'|'palm'|'grass'|'rosette'|'fern'|'broadleaf'|'cactus'|'bamboo'|'snake'
  potMm:number; potH:number; potColor:string
}
export type TextileProduct = Merchandise & {plant?:never}
export type Product = TextileProduct | Plant
export type DecorKind = 'tv'|'s809'|'s801'|'s81'|'s810'|'table'|'chair'|'rug'|'beanbag'|'plant'|'lamp'|'radiator'|'ac'
// Floor coordinates are absolute. On furniture they are relative to the centre
// of the top surface. Wall items store their centre along the wall and base height.
export type Decor = {
  id:string; kind:DecorKind; x:number; y:number; rotationDeg:number
  wallId?:string; supportId?:string; snap?:boolean; inches?:number
  standHeightMm?: number
  extended?:boolean; tableId?:string; linked?:boolean; sku?:string
  lampId?: string; on?: boolean
  lengthMm?: number; heightMm?: number
}
export type Project = {
  schemaVersion: 1; catalogVersion: string; room: Room
  display: { wallColor: string; floorColor: string; showDoorSwings?: boolean; showAreas?: boolean; showAreaLabels?: boolean
    night?: boolean; showCeilingLights?: boolean }
  couch: Couch; objects: Item[]; decor?: Decor[]; wardrobes?: CornerWardrobe[]
  plan?: PlanOrientation; walk?: WalkPose
}
export type Point = { x: number; y: number }
export type Wall = { id: string; start: Point; end: Point; lengthMm: number; angleDeg: number }
