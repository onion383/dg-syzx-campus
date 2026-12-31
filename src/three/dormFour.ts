import { loadTextureWithRetry } from './textures'
import * as THREE from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {buildings,rectToWorld} from '../data/campus'
import {LIBRARY_TERRACE} from '../data/terrain'
import {createGlazing,finishWall} from './facadeMaterials'
import {boxGeometryWorldUV} from './geometry'
import {assetUrl,createTextTexture,mulberry32} from './textures'
import type {Materials} from './materials'

// 南侧外廊临球场。局部原点在一层外廊正中，+Z 朝球场。
export function buildDormFour(root:THREE.Group,m:Materials,colliders:THREE.Box3[],manager:THREE.LoadingManager){
  const def=buildings.find(b=>b.id==='dorm4')!,vol=def.volumes[0]
  const r=rectToWorld(vol.rect), w=r.w, d=r.d, h=vol.height, pitch=h/vol.floors
  const g=new THREE.Group()
  g.name='blender-dorm4'
  g.position.set(r.cx,LIBRARY_TERRACE,r.maxZ)
  root.add(g)
  const tile=finishWall(m.tile,pitch,true)
  tile.color.setHex(0xf9faf7)
  const paint=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.68})
  const trim=paint(0xa4bad5),door=paint(0x93b397),rail=paint(0x7d8789),shadow=paint(0x394048)
  const probe=loadTextureWithRetry(manager,assetUrl('reflections/dorm4.webp'),'#3a4a54')
  probe.colorSpace=THREE.SRGBColorSpace
  const glass=createGlazing(probe),rng=mulberry32(421)
  const colors:THREE.Color[]=[], walls:THREE.BufferGeometry[]=[]
  const batches=new Map<THREE.Material,THREE.Matrix4[]>()
  function box(mat:THREE.Material,x:number,y:number,z:number,a:number,b:number,c:number,yaw=0){
    const t=new THREE.Matrix4().makeRotationY(yaw).setPosition(x,y,z)
    if(mat===tile) walls.push(boxGeometryWorldUV(a,b,c,1.2).applyMatrix4(t))
    else {
      if(!batches.has(mat)) batches.set(mat,[])
      batches.get(mat)!.push(t.scale(new THREE.Vector3(a,b,c)))
    }
  }
  function solid(x:number,z:number,a:number,b:number){
    colliders.push(new THREE.Box3(new THREE.Vector3(x-a/2,0,z-b/2),
      new THREE.Vector3(x+a/2,h,z+b/2)).translate(g.position))
  }
  function windowAt(x:number,y:number,z:number,a:number,side:number){
    box(shadow,x,y,z,a+.09,1.72,.08)
    box(glass,x,y,z+side*.055,a,1.62,1,side<0?Math.PI:0)
    colors.push(new THREE.Color(.18+rng()*.8,rng()>.68?1:0,0))
    for(const s of [-1,0,1]) box(m.windowFrameLight,x+s*a/2,y,z+side*.08,.044,1.68,.05)
    for(const dy of [-.82,.43,.82]) box(m.windowFrameLight,x,y+dy,z+side*.08,a,.052,.05)
    box(m.slabConcrete,x,y-.88,z,a+.19,.085,.36)
    if(side>0) for(let i=1;i<8;i++) box(rail,x+a*(i/8-.5),y,z+.14,.016,1.6,.02)
  }
  function textSign(str:string,x:number,y:number,z:number,width:number,height:number,color:string,bg?:string){
    const map=createTextTexture(str,{height:256,padding:10,color,background:bg,fontFamily:'KaiTi, STKaiti, Microsoft YaHei'})
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshStandardMaterial({map,alphaTest:.4,roughness:.42}))
    mesh.position.set(x,y,z)
    g.add(mesh)
  }
  const span=w-10, bay=span/16
  box(tile,0,h/2,-(d+2.95)/2,w,h,d-2.95)
  solid(0,-(d+2.95)/2,w,d-2.95)
  box(m.slabConcrete,0,.024,.72,w,.048,7.5)
  for(let j=0;j<vol.floors;j++){
    const y=j*pitch
    box(tile,0,y+pitch-.135,-1.36,w,.27,3.2)
    box(trim,0,y+pitch-.16,.265,w+.12,.32,.13)
    box(tile,0,y+pitch+.61,.035,w,1.24,.36)
    box(m.slabConcrete,0,y+pitch+1.24,.035,w,.055,.41)
    if(j<4){
      box(rail,0,y+pitch+1.38,.04,w,.038,.043)
      for(let k=0;k<=72;k++) box(rail,w*(k/72-.5),y+pitch+1.31,.04,.032,.16,.03)
    }
    for(let k=0;k<16;k++){
      const x=(k-7.5)*bay
      for(const s of [-1,1]) windowAt(x+s*1.34,y+1.72,-2.925,1.04,1)
      windowAt(x,y+1.72,-d-.025,2.82,-1)
      box(m.windowFrameLight,x,y+1.31,-2.89,1.13,2.62,.16)
      box(door,x,y+1.14,-2.78,.97,2.25,.07)
      box(shadow,x,y+2.43,-2.78,.98,.28,.05)
      box(m.steelDark,x+.37,y+1,-2.7,.13,.04,.055)
      box(m.steelDark,x,y+1.94,-2.73,.23,.094,.02)
      for(let l=0;l<6;l++) box(rail,x,y+.2+l*.045,-2.735,.61,.014,.02)
      if(k%2===0){
        box(tile,x-bay/2,y+pitch-.37,-1.44,.21,.24,2.97)
        box(m.lampGlow,x,y+pitch-.3,-1.32,.85,.045,.16)
      }
    }
  }
  // 两端梯间，圆形百叶、镂空屋架及出挑顶板。
  for(const s of [-1,1]){
    const x=s*(w/2-2.52)
    box(tile,s*(w/2-.14),h/2,-1.48,.28,h,2.95)
    solid(s*(w/2-.14),-1.48,.28,2.95)
    box(tile,x,h+1.79,-3.88,5.04,3.58,7.46)
    for(let j=0;j<5;j++){
      box(tile,x,(j+1)*pitch-.39,-1.47,.21,.24,2.97)
      box(shadow,x,j*pitch+1.6,-2.92,3.56,3.2,.1)
      for(let k=0;k<10;k++) box(m.steelLight,x,j*pitch+.18*k,-2.85,3.5,.04,.03)
    }
    const disk=new THREE.Mesh(new THREE.CircleGeometry(.77,36),shadow)
    const rim=new THREE.Mesh(new THREE.TorusGeometry(.78,.073,8,36),m.steelLight)
    disk.position.set(x,h+2.03,-.12)
    rim.position.copy(disk.position)
    g.add(disk,rim)
    for(let i=-3;i<=3;i++) box(rail,x+i*.19,h+2.03,-.075,.041,2*Math.sqrt(.575-(i*.19)**2),.05)
    for(const a of [-2.31,2.31]) for(const b of [-.42,-7.3]) box(tile,x+a,h+4.17,b,.29,1.32,.29)
    for(let k=0;k<=9;k++) box(m.slabConcrete,x,h+4.83,-k*.88,5.78,.2,.28)
    for(const a of [-2.58,2.58]) box(tile,x+a,h+4.79,-4,.21,.26,8.49)
    box(tile,s*(w/2-.15),h+.5,-d/2,.3,1.05,d)
    box(rail,s*span/2,h/2,-2.55,.105,h,.11)
  }
  box(rail,7.5,h/2+.62,.34,.11,h+1.24,.12)
  for(let j=1;j<=5;j++) box(m.steelLight,7.5,j*pitch+.4,.36,.19,.08,.17)
  box(m.roof,0,h+.02,-d/2,w-.44,.08,d-.6)
  box(tile,0,h+.5,-d+.14,w,1.05,.28)
  for(const x of [-16,0,16]){
    box(m.slabConcrete,x,h+.22,-d*.6,9,.36,4.6)
    for(let i=0;i<5;i++){
      box(m.acUnit,x+(i-2)*1.6,h+1,-d*.6,1.47,1.21,2.6)
      for(let n=0;n<7;n++) box(rail,x+(i-2)*1.6,h+.62+n*.114,-d*.6+1.32,1.22,.048,.035)
    }
  }
  for(const [i,ch] of Array.from(def.signs![0].text).entries())
    textSign(ch,(i-3)*2.12,4*pitch+.63,.27,1.56,1.56,'#907032')
  textSign('为每一个学生的终身发展夯实基础',13,pitch+.54,.48,23,1.36,'#1174ae','#e0efb7')
  // 首层外侧白色弧形矮墙与金属栅栏，中间及两端留通道。
  for(let i=-7;i<=7;i++){
    const x=i*5
    if(i===0) continue
    solid(x,4.05,5,.27)
    for(let k=0;k<24;k++){
      const u=(k+.5)/24, b=.28+.92*(2*u-1)**2
      box(m.slabConcrete,x+5*(u-.5),b/2,4.05,.211,b,.22)
      box(rail,x+5*(u-.5),(b+1.85)/2,4.05,.03,1.85-b,.03)
    }
    box(rail,x,1.85,4.05,5,.052,.045)
    for(const s of [-1,1]){
      box(tile,x+2.5*s,.99,4.05,.3,1.98,.33)
      box(m.stone,x+2.5*s,2,4.05,.39,.12,.39)
    }
  }
  const skin=new THREE.Mesh(mergeGeometries(walls),tile)
  skin.castShadow=skin.receiveShadow=true
  g.add(skin)
  for(const [mat,list] of batches){
    const mesh=new THREE.InstancedMesh(mat===glass?new THREE.PlaneGeometry():new THREE.BoxGeometry(),mat,list.length)
    list.forEach((v,i)=>mesh.setMatrixAt(i,v))
    if(mat===glass) colors.forEach((v,i)=>mesh.setColorAt(i,v))
    mesh.castShadow=mat!==glass
    mesh.receiveShadow=true
    g.add(mesh)
  }
}
