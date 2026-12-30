import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MAP,mapToWorld } from '../data/campus'
import { courtGround,courtPads,courtRamps,courtRampY,courtSteps,LIBRARY_TERRACE as top } from '../data/terrain'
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
    const geo=boxGeometryWorldUV(w,top-base,d,2.12)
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
  cover(433,189,413,189,top,top,6)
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
