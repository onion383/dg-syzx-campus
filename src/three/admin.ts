import { loadTextureWithRetry } from './textures'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildings, rectToWorld } from '../data/campus'
import { ADMIN_BASE, ADMIN_FIRST_STOREY as first } from '../data/terrain'
import { createGlazing, finishWall, facadeMaterials } from './facadeMaterials'
import { boxGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { assetUrl, createTextTexture, mulberry32 } from './textures'
import { buildCourt } from './adminCourt'

export function buildAdmin(root:THREE.Group,m:Materials,colliders:THREE.Box3[],manager:THREE.LoadingManager){
  buildCourt(root,m,colliders)
  const def=buildings.find(b=>b.id==='admin')!
  const r=rectToWorld(def.volumes[0].rect)
  const g=new THREE.Group()
  g.name='blender-admin'
  g.position.set(r.cx,ADMIN_BASE,r.cz)
  root.add(g)
  const roof=def.volumes[0].height
  const floor=(roof-first)/4
  const level=(j:number)=>j===0?0:first+(j-1)*floor
  const tile=finishWall(m.tile,floor,false,first)
  tile.color.setHex(0xf6f6f2)
  const probe=loadTextureWithRetry(manager,assetUrl('reflections/admin.webp'),'#3a4a54')
  probe.colorSpace=THREE.SRGBColorSpace
  const glass=createGlazing(probe), {ac}=facadeMaterials()
  const rng=mulberry32(312)
  const spandrel=new THREE.MeshStandardMaterial({color:0x338875,roughness:.34,metalness:.22})
  const walls:THREE.BufferGeometry[]=[],colors:THREE.Color[]=[]
  const batches=new Map<THREE.Material,THREE.Matrix4[]>()
  const depth=r.w, half=r.d/2
  let angle=Math.PI/2
  const origin=new THREE.Vector3(depth/2,0,0)
  const axis=new THREE.Vector3(0,1,0)
  function pt(x:number,y:number,z:number){
    return new THREE.Vector3(x,y,z).applyAxisAngle(axis,angle).add(origin)
  }
  function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
    const matrix=new THREE.Matrix4().makeRotationY(angle).setPosition(pt(x,y,z))
    if(mat===tile) walls.push(boxGeometryWorldUV(w,h,d,1.18).applyMatrix4(matrix))
    else {
      if(!batches.has(mat)) batches.set(mat,[])
      batches.get(mat)!.push(matrix.scale(new THREE.Vector3(w,h,d)))
    }
  }
  function pane(x:number,y:number,z:number,w:number,h:number,n=2,green=false){
    box(m.recess,x,y,z-.05,w+.06,h+.06,.095)
    for(let j=0;j<n;j++){
      box(glass,x-w/2+(j+.5)*w/n,y,z,w/n,h,1)
      colors.push(new THREE.Color(.26+.71*rng(),0,green?2:0))
    }
    for(let j=0;j<=n;j++) box(m.windowFrameLight,x-w/2+j*w/n,y,z+.023,.045,h,.06)
    for(const v of [-h/2,h*.22,h/2]) box(m.windowFrameLight,x,y+v,z+.025,w,.046,.06)
    box(m.slabConcrete,x,y-h/2-.048,z+.015,w+.13,.075,.24)
  }
  function unit(x:number,y:number,z:number){
    box(m.acUnit,x,y,z+.21,.86,.6,.4)
    box(ac,x,y,z+.416,.82,.55,1)
    for(const s of [-1,1]) box(m.steelDark,x+.31*s,y-.325,z+.23,.04,.05,.5)
  }
  function block(a:number,b:number,z0:number,z1:number){
    colliders.push(new THREE.Box3().setFromPoints([pt(a,0,z0),pt(b,roof,z1)]).translate(g.position))
  }
  box(tile,0,roof/2,-depth/2+.65,2*half,roof,depth-3.7)
  block(-half,half,-depth+2.5,-1.18)
  // 东侧，三组通高窗之间退入两个入口。
  for(const [a,b] of [[-12.1,-4.2],[-1.2,7.1],[10.2,half]]){
    const mid=(a+b)/2,w=b-a,margin=a===-1.2?1.42:.8
    const pitch=(w-margin-.45)/4
    box(tile,mid,roof/2,-.84,w,roof,.78)
    block(a,b,-1.2,.84)
    box(tile,mid,1.85,-.28,w,3.7,.38)
    for(let i=0;i<8;i++) pane(a+.67+(w-1.34)*i/7,1.89,-.034,.54,2.8,1)
    box(tile,mid,3.82,-.05,w,.36,.86)
    for(let i=0;i<=4;i++){
      const u=a+margin-.175+i*pitch
      const left=i===0?a:u-.175,right=i===4?b:u+.175
      box(tile,(left+right)/2,(first+roof)/2,-.16,right-left,roof-first-.42,.66)
      if(i===4) continue
      const x=u+pitch/2
      box(m.recess,x,(first+roof)/2,-.39,pitch-.35,roof-first-.6,.14)
      for(let j=1;j<=4;j++){
        pane(x,level(j)+floor/2-.04,-.255,pitch-.39,floor-.64,2,true)
        if(j>1){
          box(spandrel,x,level(j),-.245,pitch-.38,.76,.06)
          box(m.windowFrameLight,x,level(j),-.194,.044,.76,.05)
        }
      }
    }
    box(tile,mid,roof-.27,-.16,w,1.4,.78)
    // 实拍中檐板与女儿墙之间有一排透空格，檐口向两侧伸出。
    for(let k=0;k<=5;k++) box(tile,a+.23+(w-.46)*k/5,roof+.83,-.18,.18,.84,.65)
    box(tile,mid,roof+1.31,-.15,w+.4,.22,1.23)
    box(tile,mid,roof-1.04,.17,w-.36,.25,.38)
    box(tile,mid,first+.13,.21,w-.42,.59,.4)
    box(m.stone,mid,.08,.49,w,.54,1.12)
    box(m.hedge,mid,.55,.48,w-.16,.54,.98)
  }
  for(const [i,ch] of Array.from(def.name).entries()){
    const label=new THREE.Mesh(new THREE.PlaneGeometry(1.21,1.21),
      new THREE.MeshStandardMaterial({map:createTextTexture(ch,{color:'#272122',height:256}),alphaTest:.35}))
    label.position.copy(pt(-.64,first+(2.92-i*.46)*floor,.205))
    label.rotation.y=angle
    label.castShadow=true
    g.add(label)
  }
  for(const x of [-2.7,8.65]){
    for(let i=1;i<=4;i++) pane(x,level(i)+floor/2,-1.14,1.53,1.34)
    pane(x,1.4,-1.13,2.44,2.8)
    for(const s of [-1,1]) box(m.steelLight,x+s*.13,1.14,-1.01,.033,.71,.06)
    box(tile,x,2.97,.03,2.92,.23,2.52)
    box(m.roof,x,3.11,.03,2.76,.06,2.44)
    box(m.stone,x,-.115,.67,2.9,.23,1.58)
    unit(x,3.52,-1.2)
  }
  box(tile,-15.4,roof/2,-.61,6.6,roof,1.2)
  block(-half,-12.1,-1.2,0)
  for(const x of [-16.75,-14.13]) for(let j=0;j<5;j++) pane(x,1.94+level(j),.03,1.6,1.38)
  box(m.roof,0,roof+.015,-depth/2,2*half,.1,depth-.35)
  for(const s of [-1,1]){
    box(tile,0,roof+.29,-depth/2+s*(depth/2-.23),2*half,.63,.26)
    box(tile,s*(half-.13),roof+.29,-depth/2,.26,.63,depth)
    box(tile,s*(half-.16),roof/2,-depth+1.25,.32,roof,2.52)
    block(s*half,s*(half-.32),-depth,-depth+2.5)
  }
  for(const [x,w,d] of [[-15.4,6.6,11],[8.65,3,7.6]]){
    box(tile,x,roof+1.31,-d/2,w,2.62,d)
    box(m.roof,x,roof+2.65,-d/2,w-.28,.09,d-.28)
    for(const s of [-1,1]) box(tile,x+s*(w/2-.08),roof+2.77,-d/2,.16,.36,d)
    for(const u of w>4?[-1.35,1.35]:[0]) pane(x+u,roof+1.19,.04,1.62,.84)
  }
  // 北山墙与楼梯相邻。
  origin.set(0,0,-half)
  angle=Math.PI
  for(let j=0;j<5;j++) pane(1.68,level(j)+1.83,.055,1.1,.98)
  box(tile,-1.24,3.11,.68,3.4,.19,1.37)
  for(const x of [-2,-.78]) unit(x,3.55,.18)
  // 西立面最低一道走廊直接接上坪。
  origin.set(-depth/2,0,0)
  angle=-Math.PI/2
  for(let j=1;j<=5;j++){
    const y=level(j)
    box(tile,0,y-.14,-1.22,half*2,.28,2.55)
    if(j>1) box(tile,0,y+.44,-.06,half*2,j===5?1.16:.9,.23)
    if(j===5) break
    if(j>1) box(m.steelLight,0,y+1.09,-.04,half*2,.044,.046)
    for(let i=0;i<6;i++){
      const x=(i-2.5)*6.1
      box(tile,x-2.99,y+floor-.38,-1.27,.22,.24,2.46)
      pane(x-.68,y+1.77,-2.45,3.56,1.74,4,true)
      box(m.windowFrameLight,x+2.04,y+1.24,-2.46,1.12,2.48,.12)
      box(m.stonePaint,x+2.04,y+1.09,-2.38,.98,2.18,.05)
      box(m.recess,x+2.04,y+2.32,-2.37,.94,.19,.04)
      box(m.steelDark,x+2.39,y+1,-2.32,.12,.042,.05)
      box(m.windowFrameLight,x-2.76,y+(floor-.26)/2,-2.35,.084,floor-.26,.1)
      unit(x-1.77,y+floor-.66,-2.48)
      if((i+j)%3!==0) unit(x-.8,y+floor-.66,-2.48)
      if(j>1) for(let k=0;k<5;k++) box(m.steelLight,x-3+k*1.22,y+.98,-.04,.03,.22,.03)
    }
  }
  const facade=new THREE.Mesh(mergeGeometries(walls),tile)
  facade.castShadow=facade.receiveShadow=true
  g.add(facade)
  for(const [mat,list] of batches){
    const plane=mat===glass||mat===ac
    const mesh=new THREE.InstancedMesh(plane?new THREE.PlaneGeometry():new THREE.BoxGeometry(),mat,list.length)
    list.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    if(mat===glass) colors.forEach((c,i)=>mesh.setColorAt(i,c))
    mesh.castShadow=!plane
    mesh.receiveShadow=true
    g.add(mesh)
  }
}
