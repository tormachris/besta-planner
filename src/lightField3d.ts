import { curtainTransmission } from './curtains'
import * as THREE from 'three'
import { localPoint, placedDecor, rotatePoint } from './decor'
import { bounds } from './floorGeometry'
import { kitchenLightHeight } from './kitchen'
import { kitchensFor } from './kitchenLayouts'
import { centrisSpots, lampFor } from './lamps'
import { lightHeight } from './lighting'
import type { Project, Wall } from './types'

type Source = {
  x:number; y:number; z:number; power:number; kelvin:number
  axis?: [number,number,number]; cone?:number
}

// Scene units are millimetres. Light output is illustrative, with a wider
// beam for shaded bulbs and linear diffusers than for the Centris spots.
export function lightSources(project:Project,walls:Wall[]):Source[] {
  const sources:Source[]=[]
  for(const p of placedDecor(project,walls)) {
    const lamp=lampFor(p.item.lampId)
    if(!lamp || p.item.on===false) continue
    const emit=(x:number,z:number,fraction:number,axis?:Source['axis'],cone=0,height=lightHeight(p.item,p.bottom))=>{
      const pos=localPoint(p,x,z)
      if(axis) {
        const dir=rotatePoint(axis[0],axis[2],p.rotationDeg)
        axis=[dir.x,axis[1],dir.y]
      }
      sources.push({x:pos.x,y:height,z:pos.y,power:lamp.lumens*fraction,kelvin:lamp.kelvin,axis,cone})
    }
    switch(lamp.model) {
      case 'centris':
        emit(-128,0,.53,[0,-1,0])
        for(const s of centrisSpots) emit(s.x,0,.47/3,[s.dx,-1,s.dz],Math.cos(Math.PI/9))
        break
      case 'paranday': emit(0,0,1,[0,-1,0]); break
      case 'sambord': emit(0,130,1,[0,-1,0],.52); break
      case 'ranarp': emit(0,138,1,[0,-1,0],.52); break
      case 'tagarp':
        emit(0,-70,.75,[0,1,0])
        emit(0,140,.25,[0,-1,.4],.5,1010)
        break
      default: emit(0,0,1)
    }
  }
  for(const [id,kitchen] of kitchensFor(project.room,walls)) {
    if(project.room.areas?.find(a=>a.id===id)?.kitchenLight===false)continue
    for(const l of kitchen.lights) sources.push({
      x:l.x,y:kitchenLightHeight,z:l.y,kelvin:3000,power:310,axis:[.1*l.normal.x,-1,.1*l.normal.y],
    })
  }
  for(const o of project.room.openings??[]) {
    if(o.kind==='door'&&!o.glass)continue
    const wall=walls.find(w=>w.id===o.wallId)!
    const dx=(wall.end.x-wall.start.x)/wall.lengthMm,dz=(wall.end.y-wall.start.y)/wall.lengthMm
    const count=Math.max(1,Math.min(12,Math.round(o.widthMm/1000)))
    const power=(project.display.night?14:620)*o.widthMm*o.heightMm/1e6/count*curtainTransmission(o,project.room)
    for(let i=0;i<count;i++) {
      const along=o.offsetMm+o.widthMm*(i+.5)/count
      sources.push({x:wall.start.x+dx*along,y:o.bottomMm+o.heightMm*.5,z:wall.start.y+dz*along,
        power,kelvin:6500,axis:[-dz,-.35,dx]})
    }
  }
  return sources
}

// Two trilinear samples per fragment, independent of the number of lights.
// Store irradiance and mean incident direction in separate RGBA8 volumes.
// Integrate only the cells within range of each emitter when the plan changes.
const width=56,height=18,depth=56
const cells=width*height*depth
function volume() {
  const texture=new THREE.Data3DTexture(new Uint8Array(cells*4),width,height,depth)
  texture.magFilter=texture.minFilter=THREE.LinearFilter
  return texture
}

export class LightField {
  readonly energy=volume()
  readonly direction=volume()
  private readonly origin=new THREE.Vector3()
  private readonly scale=new THREE.Vector3()
  private readonly buffer=new Float32Array(cells*6)
  private readonly bound=new WeakSet<THREE.Material>()
  private key=''

  update(project:Project,walls:Wall[]) {
    const sources=lightSources(project,walls)
    const box=bounds(walls.map(w=>w.start))
    const h=project.room.ceilingHeightMm
    const key=JSON.stringify([box,h,sources])
    if(key===this.key)return
    this.key=key
    const sx=box.width/(width-1),sy=h/(height-1),sz=box.height/(depth-1)
    this.origin.set(box.left-sx/2,-sy/2,box.top-sz/2)
    this.scale.set(1/(width*sx),1/(height*sy),1/(depth*sz))
    const sum=this.buffer.fill(0)
    for(const s of sources) {
      const [ax,ay,az]=s.axis??[0,0,0]
      const axisLength=s.axis ? Math.hypot(ax,ay,az) : 1
      const cone=s.cone??0
      const strength=s.power*(cone>.9 ? .021 : .0028)
      const reach=Math.min(8,1.3+2.6*Math.sqrt(strength))
      const invRadius2=1/(reach*reach)
      const r=reach*1000,x0=s.x-box.left,z0=s.z-box.top
      const xmin=Math.max(0,Math.ceil((x0-r)/sx)),xmax=Math.min(width-1,Math.floor((x0+r)/sx))
      const zmin=Math.max(0,Math.ceil((z0-r)/sz)),zmax=Math.min(depth-1,Math.floor((z0+r)/sz))
      const [red,green,blue]=s.kelvin>5000?[.78,.9,1]:s.kelvin<2500?[1,.38,.1]:s.kelvin<3000?[1,.68,.39]:[1,.76,.53]
      for(let z=zmin;z<=zmax;z++)for(let y=0;y<height;y++) {
        const dy=(y*sy-s.y)/1000,dz=(z*sz-z0)/1000
        for(let x=xmin;x<=xmax;x++) {
          const dx=(x*sx-x0)/1000
          const d2=dx*dx+dy*dy+dz*dz
          const fade=1-d2*invRadius2
          if(fade<=0)continue
          const inv=1/Math.sqrt(d2+1e-6)
          const cosine=(dx*ax+dy*ay+dz*az)*inv/axisLength
          const t=Math.max(0,Math.min(1,(cosine-cone)/(1-cone)))
          const beam=s.axis ? (cone>.9 ? t*t*(3-2*t) : .09+.91*t) : 1
          const energy=strength*fade*fade*beam/(.48+d2)
          const i=6*(x+width*(y+height*z))
          sum[i]+=energy*red
          sum[i+1]+=energy*green
          sum[i+2]+=energy*blue
          sum[i+3]-=energy*dx*inv
          sum[i+4]-=energy*dy*inv
          sum[i+5]-=energy*dz*inv
        }
      }
    }
    const rgb=this.energy.image.data!,dir=this.direction.image.data!
    for(let n=0;n<cells;n++) {
      const i=n*6,k=n*4
      const weight=127/Math.max(.001,sum[i],sum[i+2])
      for(let c=0;c<3;c++) {
        rgb[k+c]=Math.min(255,Math.round(85*Math.sqrt(sum[i+c])))
        dir[k+c]=128+Math.max(-127,Math.min(127,Math.round(sum[i+3+c]*weight)))
      }
    }
    this.energy.needsUpdate=this.direction.needsUpdate=true
  }

  bind(material:THREE.Material) {
    if(!(material instanceof THREE.MeshStandardMaterial)||this.bound.has(material))return
    this.bound.add(material)
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{
        roomLight:{value:this.energy},roomDirection:{value:this.direction},
        fieldOrigin:{value:this.origin},fieldScale:{value:this.scale},
      })
      shader.vertexShader='varying vec3 vFieldPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vFieldPosition = (modelMatrix * vec4(transformed, 1.)).xyz;
      `)
      shader.fragmentShader=`
        uniform highp sampler3D roomLight;
        uniform highp sampler3D roomDirection;
        uniform vec3 fieldOrigin, fieldScale;
        varying vec3 vFieldPosition;
      `+shader.fragmentShader.replace('#include <lights_fragment_maps>',`
        #include <lights_fragment_maps>
        vec3 uvw = (vFieldPosition - fieldOrigin) * fieldScale;
        vec3 energy = texture(roomLight, uvw).rgb * 3.;
        vec3 incident = (texture(roomDirection, uvw).rgb * 255. - 128.) / 127.;
        vec3 faceNormal = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
        irradiance += energy * energy * (.24 + .76 * clamp(dot(faceNormal,incident), 0., 1.));
      `)
    }
    material.customProgramCacheKey=()=> 'roomLight'
  }

  dispose() {
    this.energy.dispose()
    this.direction.dispose()
  }
}
