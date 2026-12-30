import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MAP,mapToWorld } from '../data/campus'
import { westRoadY,courtGround,courtPads,courtRamps,courtRampY,courtSteps,LIBRARY_TERRACE as top } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import { galleryBuilder } from './gallery'
import type { Materials } from './materials'

export function buildCourt(root:THREE.Group,m:Materials,colliders:THREE.Box3[]){
  const group=new THREE.Group()
  group.name='行政楼北坡与图书馆前坪'
  root.add(group)
  const unit=MAP.metersPerPixel,up=new THREE.Vector3(0,1,0)
  const slabs=new Map<THREE.Material,THREE.BufferGeometry[]>()
  const steel=new THREE.MeshStandardMaterial({color:0xc6cfcc,metalness:.34,roughness:.36})
  const bars=new Map<THREE.Material,THREE.Matrix4[]>()
  const joints=new THREE.MeshStandardMaterial({color:0x956e65})
  function point(x:number,y:number,h:number){
    const p=mapToWorld(x,y)
    return new THREE.Vector3(p.x,h,p.z)
  }
  function rod(mat:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,t:number){
    const dir=b.clone().sub(a)
    const q=new THREE.Quaternion().setFromUnitVectors(up,dir.clone().normalize())
    if(!bars.has(mat)) bars.set(mat,[])
    bars.get(mat)!.push(new THREE.Matrix4().compose(a.clone().lerp(b,.5),q,new THREE.Vector3(t,dir.length(),t)))
  }
  function rail(a:THREE.Vector3,b:THREE.Vector3){
    const n=Math.ceil(a.distanceTo(b)/1.65)
    for(let i=0;i<=n;i++){
      const p=a.clone().lerp(b,i/n)
      rod(steel,p,p.clone().addScaledVector(up,1.04),.055)
    }
    for(const h of [.48,.76,1.04]) rod(steel,a.clone().addScaledVector(up,h),b.clone().addScaledVector(up,h),h===1.04?.075:.036)
    colliders.push(new THREE.Box3().setFromPoints([a,b]).expandByScalar(.05).expandByVector(new THREE.Vector3(0,1,0)))
  }
  function slab(mat:THREE.Material,x0:number,x1:number,y0:number,y1:number,
    height:(x:number,y:number)=>number,base=-.09){
    const w=(x1-x0)*unit,d=(y1-y0)*unit
    const thickness=Math.max(height(x0,y0),height(x1,y1))-base
    const geo=boxGeometryWorldUV(w,thickness,d,2.12)
    const pos=geo.getAttribute('position')
    const p=point(x0,y0,0)
    for(let i=0;i<pos.count;i++){
      const dx=pos.getX(i)+w/2,dz=pos.getZ(i)+d/2
      pos.setXYZ(i,p.x+dx,pos.getY(i)>0?height(x0+dx/unit,y0+dz/unit):base,p.z+dz)
    }
    geo.computeVertexNormals()
    if(!slabs.has(mat)) slabs.set(mat,[])
    slabs.get(mat)!.push(geo)
  }
  const paving=m.tile.clone()
  paving.color.setHex(0xcac9c4)
  paving.roughness=.79
  for(const [a,b,c,d] of courtPads) slab(c<505?m.concrete:paving,a,b,c,d,()=>top)
  // 西侧球场与教学区之间的林荫坡道。铺装、压顶、排水沟共用路面标高。
  const high=westRoadY(730)
  slab(m.concrete,105,179,645,730,(_,y)=>westRoadY(y))
  slab(m.concrete,105,150,730,874,()=>high)
  slab(m.concrete,179,217,645,685,(_,y)=>westRoadY(y))
  slab(m.concrete,179,180,685,730,(_,y)=>westRoadY(y))
  slab(m.pavers,147.5,162.5,645,730,(_,y)=>westRoadY(y)+.05)
  for(const [a,b] of [[505,645],[645,730],[730,874]]){
    slab(m.tile,105,106,a,b,(_,y)=>westRoadY(y)+1.34)
    rail(point(106,a,westRoadY(a)),point(106,b,westRoadY(b)))
    for(const x of a===505?[168,203]:a===645?[142,168]:[109]){
      slab(m.grass,x-2,x+2,a,b,(_,y)=>westRoadY(y)+.12)
      slab(m.hedge,x-1.7,x+1.7,a,b,(_,y)=>westRoadY(y)+.57)
      slab(m.tile,x+2,x+2.75,a,b,(_,y)=>westRoadY(y)+.36)
    }
  }
  for(const x of [147.2,162.8]){
    slab(m.tile,x-.35,x+.35,645,730,(_,y)=>westRoadY(y)+.19)
    slab(m.stone,x-.43,x+.43,645,730,(_,y)=>westRoadY(y)+.23)
  }
  for(let y=646;y<729;y+=.45)
    rod(steel,point(161.6,y,westRoadY(y)+.065),point(162.4,y,westRoadY(y)+.065),.043)
  const paint=new THREE.MeshStandardMaterial({color:0xeae9d3})
  const green=new THREE.MeshStandardMaterial({color:0x387c60,roughness:.94})
  slab(green,114,145,766,868,()=>high+.03,high)
  for(const cy of [792,842]){
    const line=(x:number,y:number,u:number,v:number)=>
      rod(paint,point(x,y,high+.04),point(u,v,high+.04),.044)
    for(const s of [-1,1]){
      for(const x of [129.5+s*9,129.5+s*7.65]) line(x,cy-19.7,x,cy+19.7)
      for(const y of [cy+s*19.7,cy+s*17.45,cy+s*5.82]) line(120.5,y,138.5,y)
      line(129.5,cy+s*5.82,129.5,cy+s*19.7)
      const x=129.5+s*9.1
      rod(steel,point(x,cy,high),point(x,cy,high+1.58),.068)
    }
    for(let i=0;i<12;i++)
      rod(i===11?paint:steel,point(120.4,cy,high+.92+i*.06),point(138.6,cy,high+.92+i*.06),.021)
    colliders.push(new THREE.Box3(point(120.4,cy-.12,high),point(138.6,cy+.12,high+1.6)))
  }
  // 临体育馆的高台边缘。从球场向东依次是树带、廊下铺装、栏杆和挡墙。
  slab(m.grass,416,426.5,202,451,()=>top+.055,top)
  slab(paving,426.5,439.95,185,470,()=>top+.025,top)
  slab(m.stone,439.97,440.35,108,470,()=>top-.19,-.03)
  slab(m.tile,439.65,440.5,108,470,()=>top+.15,top-.21)
  slab(m.stone,383,440.35,470,470.28,()=>top-.19,-.03)
  slab(m.tile,383,440.5,469.82,470.4,()=>top+.15,top-.21)
  for(const y of [232,296,360,424]) slab(paving,416,426.5,y-3,y+3,()=>top+.06,top)
  for(let y=109;y<470;y+=1.1) rod(steel,point(440,y,top+.14),point(440,y,top+1.03),.026)

  // 绿底运动器材区，三组共用立柱的高低单杠和一列横梯。
  const rubber=new THREE.MeshStandardMaterial({color:0x318f80,roughness:.94})
  const blue=new THREE.MeshStandardMaterial({color:0x17499c,roughness:.46})
  const cream=new THREE.MeshStandardMaterial({color:0xe4d79d,roughness:.44})
  slab(m.courtSurround,165,344,446,476,()=>top+.024,top)
  for(const x of [167,226,285]) slab(rubber,x,x+57,448,474,()=>top+.036,top+.024)
  for(const x of [185,238,291,331]){
    const p=point(x,460,top+.06)
    const bed=new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.18,.14,24),m.grass)
    bed.position.copy(p)
    const curb=new THREE.Mesh(new THREE.TorusGeometry(1.14,.085,8,32),m.slabConcrete)
    curb.rotation.x=Math.PI/2
    curb.position.copy(p).y+=.095
    group.add(bed,curb)
  }
  function post(x:number,y:number,h:number){
    const a=point(x,y,top+.036),b=point(x,y,top+h)
    rod(blue,a,b,.089)
    rod(cream,b,b.clone().addScaledVector(up,.069),.099)
    colliders.push(new THREE.Box3().setFromPoints([a,b]).expandByScalar(.053))
  }
  for(const x of [195,249,301]){
    for(const y of [454,467]) for(let j=0;j<5;j++){
      if(x===249 && y===454 && j>0) continue
      const u=x+j*5.2,h=2.48-j*.17
      post(u,y,h)
      if(j) rod(cream,point(u-5.2,y,top+h-.08),point(u,y,top+h-.08),.054)
    }
    for(let j=0;j<6;j++) rod(blue,point(x,454,top+.38+j*.34),point(x,457,top+.38+j*.34),.05)
    post(x,457,2.48)
    if(x===249){
      for(const y of [454,457]) rod(blue,point(x,y,top+2.36),point(x+20.8,y,top+2.36),.077)
      for(let j=1;j<=20;j++) rod(cream,point(x+j,454,top+2.36),point(x+j,457,top+2.36),.04)
      for(const y of [454,457]) post(x+20.8,y,2.44)
    }
  }
  for(let x=344;x<386;x+=10) rod(joints,point(x,540,top-.014),point(x,650,top-.014),.041)
  for(let y=540;y<=650;y+=10) rod(joints,point(337,y,top-.014),point(386,y,top-.014),.041)
  for(const r of courtRamps){
    const {x0,x1,y0,y1}=r
    slab(r.axis==='x'?m.asphalt:m.concrete,x0,x1,y0,y1,(x,y)=>courtRampY(x,y,r))
    if(r.axis==='x'){
      rail(point(x0,y0,top),point(x1,y0,0))
      rail(point(x0,y1,top),point(x1,y1,0))
    }else for(const x of [x0,x1]) rail(point(x,y0,top),point(x,y1,0))
  }
  for(const [x0,y0,x1,y1] of [
    [140,108,440,108],[140,108,140,505],[140,505,217,505],
    [440,108,440,470],[383,470,440,470],[383,470,383,505],
    [640,237,790,237],[640,237,640,376],[790,237,790,376],[640,376,644,376],[665,376,790,376],
    [217,505,217,670],[217,670,360,670],[360,670,360,650],[360,650,386,650]]){
    rail(point(x0,y0,top),point(x1,y1,top))
  }
  // 以同一组踏面数据驱动台阶、分段扶手和花池。
  for(const {x0,x1,height} of courtSteps){
    for(const [a,b] of [[505,516],[530,538]]){
      slab(m.concrete,x0,x1,a,b,()=>height)
      rod(m.stone,point(x1-.12,a,height),point(x1-.12,b,height),.024)
    }
    slab(m.tile,x0,x1,538,540,()=>height+.46)
    slab(m.hedge,x0,x1,538.15,539.9,()=>height+.67,height+.42)
  }
  for(let i=0;i<3;i++){
    const x=419-i*13
    for(const y of [505.35,515.6,530.45]){
      rail(point(x,y,top*i/3),point(x-10,y,top*(i+1)/3))
      if(i<2) rail(point(x-10,y,top*(i+1)/3),point(x-13,y,top*(i+1)/3))
    }
  }
  const vault=galleryBuilder(group,steel,rod)
  const galleryY=510.5
  function cover(x0:number,y0:number,x1:number,y1:number,h0:number,h1:number,bays:number){
    const start=point(x0,y0,h0),end=point(x1,y1,h1)
    const side=end.clone().sub(start).cross(up).normalize()
    const length=Math.hypot(x0-x1,y0-y1)*unit
    const at=(t:number,v:number,h:number)=>start.clone().lerp(end,t/length).addScaledVector(side,v).addScaledVector(up,h)
    vault((t,v,h)=>at(t,v,h+2.92),length,3.62,bays)
    for(let i=0;i<=bays;i+=2) for(const s of [-1,1]){
      const p=at(i*length/bays,1.77*s,0)
      if(y0===galleryY && y1===galleryY && Math.abs(p.x-point(s<0?354.5:335,0,0).x)<1.8) continue
      const q=p.clone().addScaledVector(up,2.96)
      if(y0===galleryY && y1===galleryY) p.y=courtGround(x0+(x1-x0)*i/bays,galleryY)
      rod(steel,p,q,.11)
      rod(m.stone,p,p.clone().addScaledVector(up,.18),.2)
      colliders.push(new THREE.Box3().setFromPoints([p,q]).expandByScalar(.065))
    }
  }
  // 蓝顶仅沿体育馆侧的梯道，坡顶在平地转入图书馆北廊。
  cover(329.5,galleryY,383,galleryY,top,top,14)
  cover(383,galleryY,419,galleryY,top,0,10)
  cover(419,galleryY,445,galleryY,0,0,6)
  cover(445,galleryY,445,471,0,0,10)
  cover(334.74,515.8,334.74,526.92,top,top,4)
  cover(354.5,505,354.5,470,top,top,10)
  cover(349.2,464.5,433,464.5,top,top,22)
  cover(433,464.5,433,189,top,top,68)
  cover(433,189,400,189,top,top,8)
  for(const [mat,list] of slabs){
    const mesh=new THREE.Mesh(mergeGeometries(list),mat)
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
  for(const [mat,list] of bars){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),mat,list.length)
    list.forEach((v,i)=>mesh.setMatrixAt(i,v))
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
}
