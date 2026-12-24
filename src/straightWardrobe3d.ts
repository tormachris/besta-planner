import * as THREE from 'three'
import { Piece } from './furniture3d'
import { collisionRed, type Materials } from './materials3d'
import { straightWardrobeParts, type StraightWardrobeModel } from './straightWardrobes'

export function makeStraightWardrobe(model:StraightWardrobeModel,palette:Materials,red:boolean) {
  const piece=new Piece()
  const reflections=new Map<string,THREE.MeshStandardMaterial>()
  for(const part of straightWardrobeParts(model)) {
    const {x,z,w,h,d,surface,detail}=part
    const y=model.h-part.y-h
    const dark=surface==='metal'||detail==='back'
    const color=red?(dark?'#84121b':collisionRed):part.color
    if(surface==='shelf') {
      piece.box(palette.glass(false,red),[x,y,z],[w,h,d],1)
      continue
    } else if(!red && (surface==='mirror'||surface==='glass')) {
      let reflective=reflections.get(color)
      if(!reflective) {
        // Share the studio highlight and environment reflections with the other furniture.
        reflective=palette.screen(false).clone()
        reflective.color.set(color)
        reflective.metalness=surface==='mirror'?.7:.06
        reflective.emissiveIntensity=surface==='mirror'?.13:.036
        reflective.envMapIntensity=surface==='mirror'?1.5:.85
        reflections.set(color,reflective)
      }
      piece.box(reflective,[x,y,z],[w,h,d],1)
      continue
    }
    const grain=surface==='wood'||surface==='walnut'
    const texture=grain?'wood':surface==='metal'||surface==='ribbed'?surface:''
    const material=palette.solid(color,texture,surface==='gloss'?.82:.1)
    if(detail==='rod') {
      piece.rod(material,[x,y+h/2,z+d/2],[x+w,y+h/2,z+d/2],h/2,h/2,12)
    } else if(detail==='basket') {
      piece.box(material,[x,y,z],[w,h,d-12])
      for(let j=0;j<6;j++) piece.box(material,[x,y+j*h/6,z+d-12],[w,6,12])
    } else if(surface==='walnut') {
      // Rotate the stock vertical grain with the panel, leaving shared textures unchanged.
      const panel=new THREE.BoxGeometry(h,w,d)
      piece.part(material,panel.rotateZ(Math.PI/2).translate(x+w/2,y+h/2,z+d/2))
    } else if(detail==='pull' && d>10 && h===w) {
      piece.rod(material,[x+w/2,y+h/2,z],[x+w/2,y+h/2,z+d],w/4,w/2,16)
    } else if(detail==='pull' && d>10) {
      const vertical=h>w
      for (const end of [12,(vertical?h:w)-12]) {
        piece.box(material,[x+(vertical?w/2:end)-5,y+(vertical?end:h/2)-5,z],[10,10,d-9])
      }
      piece.box(material,[x,y,z+d-9],[w,h,9],2)
    } else {
      piece.box(material,[x,y,z],[w,h,d],detail==='front'?2:0)
    }
  }
  return piece.assemble()
}
