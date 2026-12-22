import * as THREE from 'three'
import { collisionRed, type Materials } from './materials3d'
import type { Plant } from './types'

const { PI, cos, sin } = Math
const turn = PI * (3 - Math.sqrt(5))
const point = (angle:number, r:number, y:number) => new THREE.Vector3(cos(angle)*r,y,sin(angle)*r)

// All the blades, branches and stems share a single indexed mesh. Vertex
// colours keep the veins, leaf edges and shading independent of texture size.
class Foliage {
  private positions:number[] = []
  private colors:number[] = []
  private indices:number[] = []
  private green:THREE.Color
  private highlight:THREE.Color
  private bark:THREE.Color
  private seed = 41
  constructor(private plant:Plant, private red:boolean) {
    for (const digit of plant.articleNumber) this.seed = Math.imul(this.seed,31)+digit.charCodeAt(0)
    this.green = new THREE.Color(red ? collisionRed : plant.rgb)
    this.highlight = new THREE.Color(red ? '#ff7b55' : plant.accent)
    this.bark = new THREE.Color(red ? '#951c1a' : '#856348')
  }

  private random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0
    return this.seed/4294967296
  }

  private vertex(p:THREE.Vector3, color:THREE.Color, value=1) {
    this.positions.push(p.x,p.y,p.z)
    this.colors.push(color.r*value,color.g*value,color.b*value)
  }

  private join(stride:number) {
    const n = this.positions.length/3
    for (let i=n-stride+1;i<n;i++) {
      this.indices.push(i-stride-1,i-1,i, i-stride-1,i,i-stride)
    }
  }

  private stem(a:THREE.Vector3, b:THREE.Vector3, width:number, endWidth=width, color=this.green) {
    const axis = b.clone().sub(a).normalize()
    const u = new THREE.Vector3(axis.y,-axis.x,0)
    if (u.lengthSq()<1e-6) u.set(1,0,0)
    u.normalize()
    const v = new THREE.Vector3().crossVectors(axis,u)
    const dir = new THREE.Vector3()
    for (let i=0;i<=5;i++) {
      const t = i*2*PI/5
      dir.copy(u).multiplyScalar(cos(t)).addScaledVector(v,sin(t))
      this.vertex(a.clone().addScaledVector(dir,width),color,.77)
      this.vertex(b.clone().addScaledVector(dir,endWidth),color)
      if (i) this.join(2)
    }
  }

  // The midrib arches up and the blade gradually twists from base to tip.
  // Narrow leaflets use fewer sections than variegated or fleshy blades.
  private leaf(base:THREE.Vector3, angle:number, reach:number, rise:number,
    bow:number, width:number, steps=6) {
    const kind = this.plant.plant
    const stripe = kind==='snake'
    const succulent = kind==='rosette'
    const tint = this.green.clone().lerp(this.highlight,this.random()*.42)
    const edge = stripe ? this.highlight : tint
    const rib = tint.clone().lerp(this.highlight,steps>4 ? .35 : .14)
    const twist = (this.random()-.5)*.8
    const sway = (this.random()-.5)*.36
    const columns = stripe || kind==='broadleaf' ? [-1,-.84,0,.84,1] : [-1,0,1]
    for (let i=0;i<=steps;i++) {
      const t=i/steps
      const length = reach*t*(.7+.3*t)
      const curve = 4*t*(1-t)
      const a=angle+sway*t
      const centre = point(a,length,rise*t+bow*curve).add(base)
      const spread = stripe ? (.72+.28*sin(PI*t))*Math.min(1,(1-t)*5+.025)
        : Math.pow(sin(PI*(.02+.97*t)),succulent ? .51 : .73)*(succulent ? .55+t*.9 : 1)
      const light = (.66+.43*t)*(stripe && i%3===0 ? .7 : 1)
      for (const side of columns) {
        const lateral = width*spread*side
        const fold = width*spread*(twist*side*t+Math.abs(side)*(succulent ? .32 : -.23))
        const p = centre.clone()
        p.x -= lateral*sin(a)
        p.z += lateral*cos(a)
        if (stripe) {
          p.x += cos(a)*fold
          p.z += sin(a)*fold
        } else p.y += fold*.48
        this.vertex(p,!side ? rib : Math.abs(side)===1 ? edge : tint,light*(side<0 ? .87 : 1))
      }
      if (i) this.join(columns.length)
    }
  }

  private fronds(palm:boolean) {
    const count=palm ? 13 : 15
    for (let i=0;i<count;i++) {
      const a=turn*i, t=i/count
      const r=.97-.71*t
      const lift=(palm ? .35 : .085)+t*.8
      const root=point(a,.035,0)
      let previous=root
      for (let j=1;j<=9;j++) {
        const u=j/9
        const mid=point(a,.035+r*u*(.53+.47*u),lift*u+sin(PI*u)*(.28-.11*t))
        this.stem(previous,mid,.014-.009*u,.013-.009*u)
        previous=mid
        if (j<(palm ? 3 : 2)) continue
        const size=.32+.68*sin(u*PI)
        for (const side of [-1,1]) {
          const length=(palm ? .49 : .21)*size*(1-t*.25)
          this.leaf(mid,a+side*(1.55-.88*u),length,(palm ? -.116 : -.032)*size,
            .037*size,(palm ? .056 : .048)*Math.sqrt(size),3)
        }
      }
      this.leaf(previous,a,.12,.02,.02,.036,3)
    }
  }

  private branches(bamboo:boolean) {
    const color=bamboo ? this.green.clone().lerp(this.bark,.58) : this.bark
    for (let trunk=0;trunk<(bamboo ? 5 : 3);trunk++) {
      const h=1-trunk*(bamboo ? .09 : .062)
      const phi=turn*trunk
      const start=point(phi,bamboo ? .14 : .035,0)
      let low=start
      for (let j=1;j<=7;j++) {
        const t=j/7
        const angle=phi+j*turn
        const node=point(phi+.17*sin(5*t),start.length()+t*trunk*.078,h*t)
        const radius=bamboo ? .026 : .051-.028*t
        this.stem(low,node,radius,radius*.92,color)
        if (bamboo) this.stem(node.clone().lerp(low,.06),node,radius*1.17,radius*1.22,this.bark)
        low=node
        if (j<(bamboo ? 2 : 4)) continue
        const reach=(bamboo ? .24 : .47)*(1.65-t)
        const tip=node.clone().add(point(angle,reach,.076))
        this.stem(node,tip,.017,.007,color)
        const leaves=bamboo ? 5 : 12
        for (let k=0;k<leaves;k++) {
          const anchor=tip.clone().lerp(node,k/leaves*.78)
          const yaw=angle+(k%2 ? 1 : -1)*(.35+this.random()*1.28)
          this.leaf(anchor,yaw,(bamboo ? .36 : .32)*(.76+this.random()*.48),
            this.random()*.15-.083,.055,bamboo ? .068 : .125,4)
        }
      }
    }
  }

  private cactus() {
    for (const [a,r,h,w] of [[0,0,1,.43],[.38,.54,.56,.31],[3,.61,.41,.27],[4.62,.49,.35,.29]]) {
      const ribs=12, n=ribs*2
      const centre=point(a,r*.32,0)
      const tip=point(a,r*.86,0)
      const color=this.green.clone().lerp(this.highlight,this.random()*.31)
      const sections=[[0,.61],[.22,.93],[.6,1],[.81,.94],[.92,.78],[.98,.46],[1,.001]]
      for (const [t,radius] of sections) {
        for (let i=0;i<=n;i++) {
          const p=point(2*PI*i/n+.16*t,w*radius*(i%2 ? .82 : 1),t*h)
          p.add(centre).addScaledVector(tip,Math.sin(t*PI/2))
          this.vertex(p,i%2 ? color : this.highlight,(.42+.58*t)*(i%2 ? .7 : 1))
        }
        if (t) this.join(n+1)
      }
    }
  }

  private leaves() {
    const kind=this.plant.plant
    const count=kind==='grass' ? 100 : kind==='rosette' ? 33 : kind==='snake' ? 16 : 17
    for (let i=0;i<count;i++) {
      const t=i/count, a=turn*i+.16*this.random()
      const reach=(1-.9*t)*(.81+.19*this.random())
      const rise=(.37+t*.72)*(.81+this.random()*.19)
      const start=point(a,.13*(1-t),0)
      switch (kind) {
        case 'grass': this.leaf(start,a,reach,rise,.13,.019+this.random()*.021,5); break
        case 'rosette': this.leaf(start,a,reach,.23+.77*t,.088-.13*t,.22-.11*t,6); break
        case 'snake': this.leaf(start,a,reach*.63,.32+t*.58+this.random()*.18,-.045,.14,10); break
        default: {
          const joint=point(a,.36*reach,.55*rise)
          this.stem(start,joint,.021,.015)
          this.leaf(joint,a,.73*reach+.22,rise*.64-.23,.16,.22+this.random()*.12,8)
        }
      }
    }
  }

  geometry() {
    const {w,d,h,plant,potMm,potH}=this.plant
    switch (plant) {
      case 'palm': case 'fern': this.fronds(plant==='palm'); break
      case 'bamboo': case 'tree': this.branches(plant==='bamboo'); break
      case 'cactus': this.cactus(); break
      default: this.leaves()
    }
    // Fit the crown into the same elliptical footprint used by the planner.
    let radius=0, height=0, spanX=0, spanZ=0
    const soil=potH*.956
    for (let i=0;i<this.positions.length;i+=3) {
      spanX=Math.max(spanX,Math.abs(this.positions[i]))
      spanZ=Math.max(spanZ,Math.abs(this.positions[i+2]))
      height=Math.max(height,this.positions[i+1])
    }
    for (let i=0;i<this.positions.length;i+=3) {
      this.positions[i]/=spanX
      this.positions[i+2]/=spanZ
      radius=Math.max(radius,Math.hypot(this.positions[i],this.positions[i+2]))
    }
    for (let i=0;i<this.positions.length;i+=3) {
      const t=this.positions[i+1]/height
      const rootScale=Math.min(1,potMm/Math.max(w,d)*2+Math.max(0,t)*4)
      this.positions[i]*=rootScale*w/(2*radius)
      this.positions[i+1]=soil+this.positions[i+1]*(h-soil)/height
      this.positions[i+2]*=rootScale*d/(2*radius)
    }
    const earth = new THREE.Color(this.red ? '#761c1a' : '#49372c')
    const centre=this.positions.length/3
    this.vertex(new THREE.Vector3(0,soil,0),earth)
    for (let i=0;i<=24;i++) {
      this.vertex(point(PI*i/12,potMm*.485,soil),earth,.63)
      if (i) this.indices.push(centre,centre+i+1,centre+i)
    }
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    return geometry
  }
}

export function makePlant(plant:Plant,palette:Materials,red:boolean) {
  const shape=[[0,0],[.7,0],[.76,.04],[.94,.88],[.99,.9],[1,.98],[.98,1],[.92,1],[.9,.89]]
  const pot=new THREE.LatheGeometry(shape.map(([r,y])=>new THREE.Vector2(
    r*plant.potMm/2,y*plant.potH)),24)
  const base=new THREE.Mesh(pot,palette.solid(red ? collisionRed : plant.potColor,'',.21))
  const foliage=new THREE.Mesh(new Foliage(plant,red).geometry(),
    new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.72}))
  for (const mesh of [base,foliage]) mesh.castShadow=mesh.receiveShadow=true
  return new THREE.Group().add(base,foliage)
}
