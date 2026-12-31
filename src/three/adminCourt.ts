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
  // 西侧草坪一次抬高，只有东侧步道随坡上升。
  slab(m.concrete,164,179,645,730,(_,y)=>westRoadY(y))
  slab(m.concrete,105,150,730,874,()=>high)
  slab(m.concrete,179,217,645,685,(_,y)=>westRoadY(y))
  slab(m.concrete,179,180,685,730,(_,y)=>westRoadY(y))
  slab(m.stone,105,164,645,730,()=>high-.08)
  slab(m.grass,105,164,645,743,()=>high+.045,high-.09)
  slab(m.grass,105,164,743,874,()=>high+.035,high)
  for(const [a,b] of [[505,645],[645,730],[730,874]]){
    slab(m.pavers,164.5,178.5,a,b,(_,y)=>westRoadY(y)+.055,westRoadY(a)-.015)
    const h=a===505?top:high
    slab(m.tile,105,106,a,b,()=>h+1.34,h-.1)
    rail(point(106,a,h),point(106,b,h))
    for(const x of [164.25,178.75]) slab(m.stone,x-.22,x+.22,a,b,(_,y)=>westRoadY(y)+.09,westRoadY(a))
  }
  slab(m.pavers,148,164.5,859,874,()=>high+.055,high)
  for(const x of [183,203]){
    slab(m.grass,x-2,x+2,505,645,()=>top+.12,top)
    slab(m.hedge,x-1.7,x+1.7,505,645,()=>top+.48,top)
  }
  const iron=new THREE.MeshStandardMaterial({color:0x283031,roughness:.54})
  slab(m.stone,105,164,644.8,645.25,()=>high,top)
  slab(m.stone,163.7,164,645,730,()=>high,top)
  for(const [x,y,u,v] of [[106,645,164,645],[164,645,164,724]]){
    rail(point(x,y,high),point(u,v,high))
    for(let i=0;i<=95;i++){
      const p=point(x+(u-x)*i/95,y+(v-y)*i/95,high)
      rod(iron,p,p.clone().addScaledVector(up,1.04),.027)
    }
  }
  colliders.push(new THREE.Box3(point(105,644.8,top),point(164,645.25,high)))
  colliders.push(new THREE.Box3(point(163.7,645,top),point(164,724,high)))
  for(const y of [645.5,729]){
    const h=westRoadY(y)+.066
    slab(iron,164.6,178.4,y-.28,y+.28,()=>h,h-.04)
    for(let x=164.7;x<178.4;x+=.24)
      rod(steel,point(x,y-.26,h+.009),point(x,y+.26,h+.009),.025)
  }
  const paint=new THREE.MeshStandardMaterial({color:0xeae9d3})
  const green=new THREE.MeshStandardMaterial({color:0x288e76,roughness:.94})
  const navy=new THREE.MeshStandardMaterial({color:0x234c98})
  // 横纵两个朝向共用米制双打边线、单打边线、发球区和球网。
  function badminton(cx:number,cy:number,h:number,across:boolean){
    const at=(x:number,y:number,z=0)=>point(cx+(across?y:x)/unit,cy+(across?x:y)/unit,h+z)
    const line=(x:number,y:number,u:number,v:number)=>rod(paint,at(x,y,.008),at(u,v,.008),.04)
    for(const s of [-1,1]){
      for(const x of [3.05,2.59]) line(s*x,-6.7,s*x,6.7)
      for(const y of [6.7,5.94,1.98]) line(-3.05,s*y,3.05,s*y)
      line(0,s*1.98,0,s*6.7)
      const foot=at(s*3.32,0)
      rod(navy,foot,foot.clone().addScaledVector(up,.15),.46)
      rod(steel,at(s*3.12,0),at(s*3.12,0,1.55),.047)
    }
    for(let i=0;i<=10;i++) rod(i===10?paint:iron,at(-3.12,0,.79+i*.076),at(3.12,0,.79+i*.076),i===10?.036:.008)
    for(let i=-40;i<=40;i++) rod(iron,at(i*.077,0,.79),at(i*.077,0,1.55),.008)
    colliders.push(new THREE.Box3(at(-3.45,0),at(3.45,0,1.56)).expandByScalar(.05))
  }
  slab(green,108,163,599,644,()=>top+.045,top)
  for(const x of [122,149]) badminton(x,621.5,top+.045,false)
  slab(green,107,164,743,805,()=>high+.075,high+.03)
  for(const y of [759,789]) badminton(135.5,y,high+.075,true)
  for(const [x,y,h] of [[108,534,top],[108,579,top],[162,598,top],[107,754,high],[107,792,high],[163,750,high],[163,798,high]]){
    rod(steel,point(x,y,h),point(x,y,h+7),.106)
    for(const s of [-1,1]){
      rod(iron,point(x,y,h+6.89),point(x,y+s,h+6.89),.09)
      rod(paint,point(x,y+s,h+6.8),point(x,y+s,h+6.92),.34)
    }
  }

  // 草覆圆池、跨池管道、检修口及附属水房。
  const grassCap=m.grass.clone()
  grassCap.color.setHex(0xa1e78f)
  function cylinder(mat:THREE.Material,x:number,y:number,r:number,z:number,t:number){
    const g=new THREE.CylinderGeometry(r,r,t,64)
    const p=point(x,y,high+z+t/2)
    if(mat===grassCap){
      const uv=g.attributes.uv,pos=g.attributes.position
      for(let i=0;i<uv.count;i++) uv.setXY(i,pos.getX(i)/2,pos.getZ(i)/2)
    }
    if(!slabs.has(mat)) slabs.set(mat,[])
    slabs.get(mat)!.push(g.translate(p.x,p.y,p.z))
  }
  const tankX=142,tankY=682,radius=6.45
  cylinder(m.stone,tankX,tankY,radius,0,.51)
  cylinder(grassCap,tankX,tankY,radius-.065,.51,.075)
  for(let i=-9;i<=9;i++){
    const dx=Math.sqrt(radius**2-(i*.68)**2)/unit
    colliders.push(new THREE.Box3(point(tankX-dx,tankY+i*2-1,high),point(tankX+dx,tankY+i*2+1,high+.59)))
  }
  for(const y of [666,698]){
    cylinder(iron,142,y,.53,.58,.12)
    cylinder(m.stone,142,y,.46,.7,.035)
  }
  rod(steel,point(138,662,high+.75),point(138,707,high+.75),.105)
  for(const y of [662,669,681,693,702]) rod(iron,point(138,y,high),point(138,y,high+.75),.072)
  function pumpRoom(x:number,y:number,w:number,d:number,h:number){
    slab(m.tile,x,x+w,y,y+d,()=>high+h,high)
    slab(m.stone,x-.45,x+w+.45,y-.45,y+d+.45,()=>high+h+.17,high+h)
    slab(iron,x-.2,x+w+.2,y-.2,y+d+.2,()=>high+h+.2,high+h+.17)
    for(let i=3;i<d-2;i+=6){
      slab(iron,x+w,x+w+.15,y+i-1.7,y+i+1.7,()=>high+2.45,high+1.1)
      for(let j=0;j<6;j++) rod(steel,point(x+w+.18,y+i-1.7,high+1.16+j*.23),point(x+w+.18,y+i+1.7,high+1.16+j*.23),.032)
    }
    slab(navy,x+w/2-1.6,x+w/2+1.6,y+d,y+d+.13,()=>high+2.36,high)
    colliders.push(new THREE.Box3(point(x,y,high),point(x+w,y+d,high+h)))
  }
  slab(m.concrete,107,122,660,727,()=>high+.066,high)
  slab(m.pavers,119,122,727,743,()=>high+.066,high)
  slab(m.pavers,147,164,712,715,()=>high+.066,high)
  pumpRoom(108,666,11,53,3.56)
  pumpRoom(132,704,16,10,3.05)
  // 小型圆筒水塔，环箍和外露下水管。
  for(const x of [125,129]) for(const y of [708,712])
    rod(steel,point(x,y,high),point(x,y,high+2.34),.18)
  cylinder(m.stone,127,710,1.48,2.25,.18)
  cylinder(steel,127,710,1.32,2.43,2.12)
  for(const z of [2.46,3.14,3.82,4.5]) cylinder(iron,127,710,1.35,z,.055)
  cylinder(m.tile,127,710,1.39,4.55,.12)
  cylinder(iron,127,710,.34,4.67,.13)
  rod(steel,point(127,714,high),point(127,714,high+4.54),.125)
  colliders.push(new THREE.Box3(point(123,706,high),point(131,714,high+4.8)))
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
    [174,108,440,108],[174,108,174,142],[180,505,217,505],
    [440,108,440,470],[383,470,440,470],[383,470,383,505],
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
