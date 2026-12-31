import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MAP, mapToWorld } from '../data/campus'
import { gateRoadY, gateStairs as stair, gateRise, westGrades, LIBRARY_TERRACE as top } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import { createTextTexture, mulberry32 } from './textures'
import type { Materials } from './materials'

// Repeatable fieldstone facing and diamond wire. Both patterns use metre-scaled UVs.
function pattern(wire:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')!
  const rand=mulberry32(782)
  if(wire){
    c.lineWidth=4
    c.strokeStyle='#236554'
    for(let i=-512;i<=512;i+=64){
      c.beginPath()
      c.moveTo(i,0); c.lineTo(i+512,512)
      c.moveTo(i,512); c.lineTo(i+512,0)
      c.stroke()
    }
  }else{
    c.fillStyle='#817968'
    c.fillRect(0,0,512,512)
    for(let row=0;row<12;row++){
      const y=row*512/12
      const n=6+Math.floor(rand()*4),w=512/n
      for(let j=0;j<n;j++){
        const x=w*(j+row%2*.5),tone=22+rand()*18
        c.fillStyle='hsl('+(30+rand()*20)+' 9% '+tone+'%)'
        const corners=[[0,10],[12,2],[w-12,1],[w-2,12],[w-3,32],[w-15,42],[13,41],[1,32]]
        for(const p of corners) p[1]+=rand()*6-3
        for(const offset of [0,-512]){
          c.beginPath()
          for(const [u,v] of corners) c.lineTo(x+u+offset,y+v)
          c.closePath();c.fill()
        }
      }
    }
    for(let i=0;i<55000;i++){
      c.fillStyle=rand()<.5?'#0002':'#fff2'
      c.fillRect(rand()*512,rand()*512,1.6,1.6)
    }
  }
  const map=new THREE.CanvasTexture(canvas)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.anisotropy=8
  map.colorSpace=THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({map,transparent:wire,depthWrite:!wire,bumpMap:wire?null:map,bumpScale:.055,side:THREE.DoubleSide})
}

// Layer fine aggregate over broad variations in the concrete finish.
function driveway(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')!,rand=mulberry32(315)
  c.fillStyle='#a49f94'
  c.fillRect(0,0,512,512)
  for(const size of [64,16,4,1]){
    const n=512/size
    const noise=document.createElement('canvas')
    noise.width=noise.height=n
    const ctx=noise.getContext('2d')!
    // 直接写像素比逐像素 fillRect 快两个数量级，随机数序列和像素结果完全一致。
    const pixels=ctx.createImageData(n,n)
    const data=pixels.data
    for(let p=0;p<data.length;p+=4){
      const v=Math.floor(rand()*255)
      data[p]=v;data[p+1]=v;data[p+2]=v;data[p+3]=255
    }
    ctx.putImageData(pixels,0,0)
    c.globalAlpha=size===1?.18:.09
    c.drawImage(noise,0,0,512,512)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=8
  return new THREE.MeshStandardMaterial({map,roughness:.91,bumpMap:map,bumpScale:.012})
}
export function buildNorthwestGate(root:THREE.Group,m:Materials,colliders:THREE.Box3[],cx:number,cy:number){
  const group=new THREE.Group(),p=mapToWorld(cx,cy),unit=MAP.metersPerPixel
  group.name='西北门与球场西坡'
  group.position.set(p.x,0,p.z)
  root.add(group)
  const X=(x:number)=>(x-cx)*unit,Z=(y:number)=>(y-cy)*unit
  const batches=new Map<THREE.Material,THREE.BufferGeometry[]>()
  const metal=(color:number,metalness=.35,roughness=.46)=>new THREE.MeshStandardMaterial({color,metalness,roughness})
  const silver=metal(0xbec5c3,.72,.29),bronze=metal(0x96774c,.56),black=metal(0x252a29)
  const green=metal(0x216857),white=metal(0xf3efe3),yellow=m.yellowPaint
  const rim=metal(0x55584e),road=driveway(),rock=pattern(false),net=pattern(true)
  const glass=new THREE.MeshStandardMaterial({color:0x299aa9,transparent:true,opacity:.57,roughness:.16,depthWrite:false})
  function put(mat:THREE.Material,g:THREE.BufferGeometry){
    if(!batches.has(mat)) batches.set(mat,[])
    batches.get(mat)!.push(g)
  }
  function box(mat:THREE.Material,x:number,h:number,z:number,w:number,t:number,d:number,angle=0){
    const geo=boxGeometryWorldUV(w,t,d,mat===m.tile?1.18:mat===road?4.6:mat===rock?4.2:2)
    put(mat,geo.rotateY(angle).translate(x,h,z))
  }
  function block(x:number,z:number,w:number,d:number){
    colliders.push(new THREE.Box3(new THREE.Vector3(x-w/2,0,z-d/2),new THREE.Vector3(x+w/2,top+3,z+d/2)).translate(group.position))
  }
  function label(text:string,x:number,h:number,z:number,w:number,t:number,bg:string,color='#ffffff'){
    const map=createTextTexture(text,{background:bg,color,height:128,padding:10})
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,t),new THREE.MeshBasicMaterial({map}))
    mesh.rotation.y=Math.PI
    mesh.position.set(x,h,z)
    group.add(mesh)
  }

  // Apron, retaining walls and the uninterrupted walk from the low gate to the courts.
  const toe=Z(142),edge=X(140),back=X(174)

  box(road,-.34,-.035,(toe-10)/2,12.92,.14,toe+10)
  box(road,(edge+back)/2,-.035,toe/2,back-edge,.14,toe)
  for(let z=-8;z<toe;z+=3.2) box(rim,-.34,.036,z,12.92,.004,.014)
  for(const x of [-3.68,2.66]) box(rim,x,.036,(toe-10)/2,.014,.004,toe+10)
  for(let i=0;i<14;i++) box(black,-.36+i*.037,.044,-.29,.019,.014,.41)
  // 所有挡球网都以球场坪面为基准，横杆、网片和立柱共用标高。
  const fenceHeight=3.8
  function fence(x:number,z:number,len:number,angle:number){
    const n=Math.ceil(len/3)
    for(const h of [.08,(fenceHeight+.08)/2,fenceHeight])
      box(green,x,top+h,z,len,.05,.05,angle)
    const panel=new THREE.PlaneGeometry(len,fenceHeight)
    const uv=panel.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*len,uv.getY(i)*fenceHeight)
    put(net,panel.rotateY(angle).translate(x,top+fenceHeight/2,z))
    for(let i=0;i<=n;i++){
      const t=len*(i/n-.5),u=x+t*Math.cos(angle),v=z-t*Math.sin(angle)
      box(green,u,top+fenceHeight/2,v,.084,fenceHeight,.084)
      box(silver,u,top+.065,v,.2,.13,.2)
    }
  }
  function faceWall(x:number,z:number,len:number,angle:number,withFence=true){
    box(rock,x,(top-.63)/2,z,len,top-.63,.22,angle)
    box(m.tile,x,top-.27,z,len,.72,.24,angle)
    if(withFence) fence(x,z,len,angle)
    block(x,z,angle?.24:len,angle?len:.24)
  }
  const westEnd=X(stair.west),eastEnd=X(stair.east)
  faceWall((edge+westEnd)/2,toe-.08,westEnd-edge,0)
  faceWall((eastEnd+back)/2,toe-.08,back-eastEnd,0)
  box(rock,(westEnd+eastEnd)/2,(top-.12)/2,toe-.08,eastEnd-westEnd,top-.12,.22)
  box(silver,(westEnd+eastEnd)/2,top-.06,toe-.08,eastEnd-westEnd,.12,.23)
  // 挡墙继续沿坡收尾，围网只沿斜线转向球场。
  const bend=451
  faceWall(edge-.08,(toe+Z(bend))/2,Z(bend)-toe,Math.PI/2)
  faceWall(edge-.08,(Z(bend)+Z(472))/2,Z(472)-Z(bend),Math.PI/2,false)
  box(rock,back-.09,top/2,(toe+Z(108))/2,.21,top,toe-Z(108))
  // 坡顶斜网与球场端网分离，斜段碰撞随网线分段，留出两侧绕行空间。
  function ballStop(ax:number,ay:number,bx:number,by:number){
    const dx=X(bx)-X(ax),dz=Z(by)-Z(ay),length=Math.hypot(dx,dz)
    const x=(X(ax)+X(bx))/2,z=(Z(ay)+Z(by))/2,angle=Math.atan2(-dz,dx)
    fence(x,z,length,angle)
    const steps=dx && dz?Math.ceil(length/.32):1
    for(let i=0;i<steps;i++){
      const t=(i+.5)/steps
      block(X(ax)+dx*t,Z(ay)+dz*t,Math.abs(dx)/steps+.08,Math.abs(dz)/steps+.08)
    }
  }
  ballStop(140-.08/unit,bend,159,473)
  ballStop(107,505,162,505)
  ballStop(107,505,107,644)
  ballStop(107,644,162,644)
  const left=X(115),west=X(103)
  for(let i=1;i<westGrades.length;i++){
    const [a,h]=westGrades[i-1],[b,k]=westGrades[i],z=(Z(a)+Z(b))/2,len=Z(b)-Z(a)
    function strip(mat:THREE.Material,x0:number,x1:number,rise:number,depth:number){
      const g=boxGeometryWorldUV(x1-x0,depth,len,mat===road?4.6:mat===rock?4.2:2.4)
      const pos=g.attributes.position
      for(let j=0;j<pos.count;j++){
        const y=h+(k-h)*(.5+pos.getZ(j)/len)
        pos.setY(j,pos.getY(j)+y+rise-depth/2)
      }
      g.computeVertexNormals()
      put(mat,g.translate((x0+x1)/2,0,z))
    }
    strip(road,west,edge,.035,k+.2)
    strip(yellow,X(121),X(121)+.094,.043,.014)
    if(a<486){
      strip(rock,west,left,.73,.76)
      strip(m.grass,west,left-.16,.75,.03)
      strip(m.stone,left-.16,left,.8,.09)
      block((west+left)/2,z,left-west,len)
      for(let y=a+4;y<b;y+=12){
        const base=gateRoadY(y)
        for(let j=0;j<5;j++) box(j%2?black:yellow,X(121),base+.1+j*.11,Z(y),.095,.11,.095)
        block(X(121),Z(y),.1,.1)
      }
    }
    for(let y=a+3;y<b;y+=9)
      box(m.concrete,(edge+left)/2,gateRoadY(y)+.036,Z(y),edge-left,.006,.021)
  }

  // Looking south into campus, the pedestrian lane is on the viewer's right.
  function rod(mat:THREE.Material,a:number[],b:number[],r:number){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b)
    const axis=end.clone().sub(start),mid=start.lerp(end,.5)
    const g=new THREE.CylinderGeometry(r,r,axis.length(),10)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
    put(mat,g.translate(mid.x,mid.y,mid.z))
  }
  const blue=metal(0x156476),screen=metal(0x10292e)
  const led=new THREE.MeshBasicMaterial({color:0x28ef99})
  for(const x of [-4.5,4.5]){
    box(m.tile,x,1.73,0,.98,3.46,1.12)
    box(m.tile,x,3.38,0,1.16,.25,1.28)
    box(m.stone,x,.15,0,1.02,.3,1.16)
    block(x,0,1,1.12)
    const side=Math.sign(x)
    rod(rim,[x,2.78,-.58],[x-side*.43,2.78,-.91],.044)
    for(const [mat,r,d] of [[bronze,.414,.1],[silver,.387,.135]] as const){
      const g=new THREE.SphereGeometry(1,32,16)
      put(mat,g.scale(r,r,d).rotateY(side*.74).translate(x-side*.47,2.73,-.97))
    }
    label(side>0?'来访车辆请登记':'温馨提示',x,1.36,-.572,.86,.34,side>0?'#214987':'#1384ad')
  }
  box(m.tile,5.89,1.25,0,1.82,2.5,.42)
  block(5.89,0,1.82,.42)
  // Tiled guard room, recessed windows and projecting eaves.
  box(m.tile,-5.54,1.65,2.54,2.4,3.3,5.7)
  box(m.tile,-5.47,3.49,2.5,2.98,.4,6.34)
  block(-5.54,2.54,2.4,5.7)
  for(let i=0;i<5;i++){
    const z=1.06+i*.89
    box(blue,-4.32,1.83,z,.07,1.48,.89)
    box(screen,-4.275,1.83,z,.04,1.38,.83)
    box(silver,-4.24,2.27,z,.05,.038,.89)
    box(m.stone,-4.19,1.07,z,.32,.09,.9)
  }
  label('3',-4.08,2.33,-.575,.22,.27,'#177587')
  for(const x of [-4.21,-1.94]){
    for(const z of [.38,2.88,5.38]) box(blue,x,1.4,z,.083,2.8,.083)
    box(blue,x,2.76,2.88,.09,.12,5.2)
    box(glass,x,1.92,2.88,.025,1.59,5)
  }
  for(let j=0;j<=10;j++) box(silver,-3.07,2.78,.25+j*.52,2.5,.055,.042)
  box(glass,-3.07,2.83,2.85,2.52,.042,5.26)
  box(blue,-3.07,2.774,2.85,.055,.06,5.26)

  // Retracted steel leaf with twin rails, diamonds and pointed finials.
  for(const h of [.18,1.16,1.47,2.74]) box(rim,4,h,2.12,.084,.08,4.26)
  for(let i=0;i<=24;i++){
    const z=i*.176
    box(silver,4,1.45,z,.038,2.62,.038)
    put(rim,new THREE.ConeGeometry(.028,.23,6).translate(4,2.89,z))
    if(i%2===0 && i<24) for(const h of [1.17,1.46]){
      rod(rim,[4,1.315,z],[4,h,z+.176],.02)
      rod(rim,[4,h,z+.176],[4,1.315,z+.352],.02)
    }
  }
  block(4,2.12,.1,4.26)
  function island(x:number,w:number){
    box(yellow,x,.11,1.98,w,.16,2.64)
    for(let i=0;i<5;i++) box(black,x,.111,.8+i*.56,w+.01,.162,.23)
    for(let i=0;i<5;i+=2) box(black,x+w*(i-2)/5,.11,.65,w/5,.16,.024)
    block(x,1.98,w,2.64)
  }
  island(-1.81,.95); island(3.45,.67); island(-3.89,.31)
  for(const x of [-3.89,-2.13]){
    box(silver,x,.756,1.91,.235,1.15,2.43)
    box(screen,x,1.34,1.91,.24,.07,2.42)
    box(led,x,1.37,.76,.14,.035,.14)
    label('请刷卡',x,1.1,.687,.182,.26,'#d4ca26','#353627')
    box(black,x,1.51,1.35,.16,.27,.12)
    box(led,x,1.61,1.28,.12,.012,.01)
    const s=x<-3?1:-1
    for(const h of [.79,1.1]) rod(silver,[x,h,1.55],[x,h,2.35],.022)
    rod(silver,[x,.79,2.35],[x,1.1,2.35],.022)
    box(glass,x,.945,1.95,.022,.28,.77)
    box(silver,x+s*.127,.59,2,.03,.16,2)
  }
  // Straight flights and level landings share the same longitudinal profile as courtGround.
  const steel=metal(0x48545b,.53),deck=metal(0x929da0,.44)
  const width=eastEnd-westEnd,center=(westEnd+eastEnd)/2
  function rails(a:number,b:number,h:number,k:number){
    const n=Math.ceil((b-a)/1.05)
    for(const x of [westEnd+.05,eastEnd-.05]){
      for(let i=0;i<=n;i++){
        const t=i/n,z=a+(b-a)*t,y=h+(k-h)*t
        rod(steel,[x,y-.1,z],[x,y+1.1,z],.027)
      }
      for(const offset of [.32,.66,1.1])
        rod(offset===1.1?silver:steel,[x,h+offset,a],[x,k+offset,b],offset===1.1?.036:.019)
      block(x,(a+b)/2,.06,b-a)
    }
  }
  function landing(a:number,b:number,height:number){
    rails(a,b,height,height)
    box(deck,center,height-.038,(a+b)/2,width,.076,b-a)
    for(const z of [a,b]){
      box(steel,center,height-.13,z,width,.19,.1)
      for(const x of [westEnd,eastEnd]){
        box(steel,x,height/2,z,.11,height,.11)
        box(silver,x,.07,z,.24,.075,.24)
      }
    }
    for(const x of [westEnd,eastEnd]){
      box(steel,x,height-.14,(a+b)/2,.1,.19,b-a)
      for(const z of [a,b]) rod(steel,[x,.18,z],[x,height-.2,a+b-z],.037)
    }
  }
  const [lower,upper]=stair.flights
  landing(Z(lower.end),Z(upper.start),upper.base)
  landing(Z(upper.end),Z(stair.south),top)
  block(back-.09,(toe+Z(108))/2,.21,toe-Z(108))
  for(const {start,end,base} of stair.flights){
    const a=Z(start),b=Z(end),run=(b-a)/stair.count,rise=gateRise*stair.count
    rails(a,b,base,base+rise)
    for(const x of [westEnd+.05,eastEnd-.05]){
      const beam=boxGeometryWorldUV(.085,.19,Math.hypot(b-a,rise))
      put(steel,beam.rotateX(-Math.atan2(rise,b-a)).translate(x,base+rise/2-.09,(a+b)/2))
    }
    for(let i=0;i<stair.count;i++){
      const z=a+(i+.5)*run,y=base+gateRise*(i+1)
      box(deck,center,y-.031,z,width-.08,.062,run)
      box(steel,center,y+.002,z-run/2+.018,width-.1,.006,.036)
      if(i===0 || i===stair.count-1)
        box(yellow,center,y+.003,z,width-.1,.008,.047)
    }
  }
  // Parking terminal, paired cameras and striped articulated barrier.
  box(bronze,3.56,1,1.35,.48,1.64,.46)
  box(screen,3.56,1,1.109,.33,.86,.022)
  label('请停车',3.56,1.69,1.109,.45,.195,'#391917','#ff4636')
  box(bronze,-1.61,.868,1.94,.42,1.35,.46)
  box(black,-1.61,1.56,1.94,.4,.05,.45)
  for(const x of [-1.52,3.21]){
    rod(silver,[x,.19,1],[x,2.07,1],.038)
    box(rim,x,.21,1,.18,.04,.18)
    box(white,x,1.48,.94,.165,.127,.34)
    box(screen,x,1.48,.765,.135,.103,.025)
    rod(black,[x,1.48,.735],[x,1.48,.76],.039)
    box(rim,x,2.045,1,.22,.156,.14)
    box(white,x,2.13,1,.25,.024,.16)
  }
  const span=4.46
  for(let i=0;i<16;i++){
    const x=-1.43+span*(i+.5)/16
    for(const h of [.49,1.23]) box(i%2?white:bronze,x,h,1.94,span/16,h>1?.134:.067,.085)
    box(silver,x,.86,1.94,.044,.72,.046)
    box(bronze,x,.76,1.94,.046,.27,.05)
    rod(rim,[x,1.23,1.89],[x,1.23,1.92],.017)
  }
  box(black,.8,.442,1.94,span,.028,.07)
  block(.8,1.94,span,.1)
  box(yellow,-.34,.039,6.95,.095,.007,12.6)
  for(const x of [.12,1.95]){
    box(rim,x,.048,-.16,.62,.026,.62)
    rod(silver,[x,.06,-.16],[x,.068,-.16],.255)
    rod(rim,[x,.068,-.16],[x,.072,-.16],.174)
  }
  box(yellow,1,.041,1,.145,.009,1.2)
  for(const s of [-1,1]) box(yellow,1+s*.139,.042,1.42,.13,.01,.64,-s*.49)

  // Pressed stainless water tank and utility enclosure under the court.
  const tank=metal(0xa4aba9,.48,.32)
  const tankZ=Z(123)
  box(rim,9.35,.26,tankZ,5,.45,3.05)
  block(9.35,tankZ,5,3.05)
  for(let i=0;i<5;i++) for(let j=0;j<3;j++){
    const x=7.35+i,h=.97+j*.99,z=tankZ-1+j
    box(tank,x,h,tankZ,.984,.974,2.98)
    put(silver,new THREE.SphereGeometry(.418,20,12).scale(1,1,.46).translate(x,h,tankZ-1.49))
    box(silver,x,3.46,z,.984,.05,.98)
    for(const y of [.97,1.96,2.95]) if(!i){
      box(tank,6.84,y,z,.04,.97,.977)
      put(silver,new THREE.SphereGeometry(.418,20,12).scale(.46,1,1).translate(6.83,y,z))
    }
  }
  box(m.stone,5.59,1.23,tankZ+.23,1.83,2.4,2.63)
  block(5.59,tankZ+.23,1.83,2.63)
  for(const x of [4.7,5.59,6.48]) box(silver,x,1.26,tankZ-1.12,.06,2.48,.07)
  for(const h of [.12,.84,1.56,2.38]) box(silver,5.59,h,tankZ-1.12,1.84,.05,.07)
  rod(silver,[6.58,0,12.59],[6.58,5.65,12.59],.048)
  box(rim,6.58,5.67,12.37,.2,.07,.54)

  for(const [material,geometries] of batches){
    const mesh=new THREE.Mesh(mergeGeometries(geometries),material)
    mesh.castShadow=material!==glass && material!==net
    mesh.receiveShadow=true
    group.add(mesh)
    for(const g of geometries) g.dispose()
  }
}



