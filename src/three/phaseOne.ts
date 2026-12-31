import * as THREE from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {boxGeometryWorldUV} from './geometry'
import type {Materials} from './materials'
import type {facadeMaterials} from './facadeMaterials'
import {createTextTexture,mulberry32} from './textures'

type Add=(geo:THREE.BufferGeometry,mat:THREE.Material,tint:THREE.ColorRepresentation,
  x:number,y:number,z:number,w:number,h:number,d:number,yaw?:number,pitch?:number)=>void

// Local to teach1. Only the four short inward-facing elevations get replacement classroom bays.
const yards=[[-40.12,-21.42],[-16.32,.68]]
export function insideYard(x:number,z:number){
  return z>=-21.425 || x>-17.36 && x<7.16 && yards.some(([n,s])=>z>n+.005 && z<s-.005)
}

export function phaseOne(model:THREE.Group,office:boolean,m:Materials,
  mats:ReturnType<typeof facadeMaterials>&{glass:THREE.Material},add:Add,colliders:THREE.Box3[]){
  const cube=new THREE.BoxGeometry(),pipe=new THREE.CylinderGeometry(.5,.5,1,12)
  const plane=new THREE.PlaneGeometry(), shrub=new THREE.SphereGeometry(.5,12,8)
  const tileParts:THREE.BufferGeometry[]=[],rand=mulberry32(1257)
  const white=0xefece1,steel=0x849092,dark=0x303c3e, pitch=3.75
  function tile(x:number,y:number,z:number,w:number,h:number,d:number,a=0){
    tileParts.push(boxGeometryWorldUV(w,h,d,1.32).rotateY(a).translate(x,y,z))
  }
  function block(x:number,z:number,w:number,d:number){
    colliders.push(new THREE.Box3(new THREE.Vector3(x-w/2,0,z-d/2),
      new THREE.Vector3(x+w/2,2,z+d/2)).translate(model.position))
  }
  // u runs along the wall, v points out from it.
  function face(x:number,z:number,a:number){
    const c=Math.cos(a),s=Math.sin(a)
    return (u:number,y:number,v:number,w:number,h:number,d:number,color?:number|THREE.Color,
      mat:THREE.Material=mats.metal,geo:THREE.BufferGeometry=cube)=>{
      const X=x+u*c+v*s,Z=z-u*s+v*c
      if(color===undefined) tile(X,y,Z,w,h,d,a)
      else add(geo,mat,color,X,y,Z,w,h,d,a)
    }
  }
  function windowBay(f:ReturnType<typeof face>,u:number,y:number,width:number,h:number,v=0){
    f(u,y,v,width+.13,h+.12,.09,dark)
    f(u,y,v+.054,width,h,1,new THREE.Color(.18+rand()*.53,rand()>.64?1:0,0),mats.glass,plane)
    for(const k of [-1,0,1]) f(u+k*width/2,y,v+.075,.046,h,.056,dark)
    for(const k of [-.5,.19,.5]) f(u,y+k*h,v+.075,width,.048,.056,dark)
    f(u,y-h/2-.055,v,width+.19,.08,.29,0xbebfb9,mats.concrete)
  }
  if(office){
    // The west wing faces the small sports courts. Six square bays flank a glazed half drum.
        // The two open bays pass all the way through the office wing at every level.
    const ends=[[-30.6,-20.4],[-15.3,15.3],[20.4,37.4]]
    for(const [a,b] of ends){
      tile(1.45,11.25,(a+b)/2,8.66,22.5,b-a)
      block(1.45,(a+b)/2,8.66,b-a)
    }
    tile(-4.33,11.25,0,2.9,22.5,30.58)
    tile(0,23.19,0,6.7,1.38,38)
    const walk=new THREE.Mesh(boxGeometryWorldUV(5.1,.08,19.04,2.2),m.pavers)
    walk.position.set(-14.28,.012,27.88)
    walk.receiveShadow=true
    model.add(walk)
    for(const s of [-1,1]){
      const end=s<0?30.6:37.4
      tile(-4.33,11.25,s*(end+25.4)/2,2.9,22.5,end-25.4)
      add(cube,mats.concrete,0xe1dfd5,-14.28+s*2.6,.083,27.88,.13,.17,19.04)
      for(let k=3;k<15;k++) add(shrub,m.hedge,0xa9c590,-7.95,.53,s*(k*1.04+.6),1.25,1.19,1.22)
    }
    const west=face(-5.78,0,-Math.PI/2)
    for(const side of [-1,1]){
      for(let k=0;k<=3;k++) west(side*(2.45+4.28*k),11.48,.91,.35,22.96,1.82)
      const end=side<0?30.6:37.4
      west(side*(end+25.4)/2,11.6,.55,end-25.4,23.2,1.1)
      block(-5,side*(end+25.4)/2,4.2,end-25.4)
      block(-6.5,side*20.45,.45,.42)
      west(side*20.45,11.25,.8,.42,22.5,1.98)
      west(side*(end+25.4)/2,23.8,-2.8,end-25.4,1.55,7.3)
      for(let j=0;j<6;j++){
        const y=j*pitch
        west(side*8.87,y+3.63,1.54,13,.46,.55)
        west(side*20.32,y+3.58,-.54,10.23,.35,4.82)
        west(side*20.32,y+3.97,1.71,10.23,.88,.17)
        for(let k=0;k<3;k++){
          const u=side*(4.59+4.28*k)
          windowBay(west,u,y+1.96,1.98,1.78)
          if(j){
            west(u+.55,y+.79,.31,.94,.58,.55,0xdcdad0,mats.concrete)
            west(u+.55,y+.79,.596,.9,.54,1,0xffffff,mats.ac,plane)
          }
        }
        west(side*17.85,y+3.6,-5.8,5.1,.3,11.7)
        west(side*17.85,y+3.31,-4.8,1.22,.07,.18,0xfff9e7,m.lampGlow)
        for(const u of [22.9]) windowBay(west,side*u,y+1.64,2.2,2.16,-2.88)
        for(const u of [26.8,end-1.38]) windowBay(west,side*u,y+1.94,1.61,1.38,1.13)
      }
    }
    const count=12,r=2.47,arc=Math.PI/count,chord=2*r*Math.tan(arc/2)
    for(let i=0;i<count;i++){
      const a=-Math.PI+(i+.5)*arc
      const panel=face(-5.78+r*Math.sin(a),r*Math.cos(a),a)
      for(let j=0;j<6;j++){
        const y=j*pitch
        panel(0,y+1.38,0,chord+.01,2.76,1,new THREE.Color(.39,0,0),mats.glass,plane)
        panel(-chord/2,y+1.38,0,.046,2.78,.08,dark)
        for(const h of [.91,1.83]) panel(0,y+h,.02,chord,.038,.056,dark)
        panel(0,y+3.25,0,chord+.07,1.07,.27)
      }
    }
    add(pipe,mats.concrete,white,-5.78,22.54,0,5.02,.35,5.02)
    block(-5.1,0,5.3,30.6)
    block(-7.79,0,1.33,4.2)

  }else{
    // Remove the old guardrails and projecting window frames inside the two courtyards.
    model.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return
      const g=o.geometry,p=g.attributes.position,idx=g.index,keep:number[]=[]
      for(let i=0;i<(idx?.count??p.count);i+=3){
        const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2
        if(Math.max(p.getZ(a),p.getZ(b),p.getZ(c)) < -21.425 && !insideYard((p.getX(a)+p.getX(b)+p.getX(c))/3,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3)) keep.push(a,b,c)
      }
      g.setIndex(keep)
    })
    // South wing and the spine between courts. A clear 4.42 m aisle continues the new bridge.
    function wing(x0:number,x1:number,z0:number,z1:number){
      const w=x1-x0,d=z1-z0
      tile((x0+x1)/2,11.25,(z0+z1)/2,w,22.5,d)
      block((x0+x1)/2,(z0+z1)/2,w,d)
    }
    const aisle=-12.92
    // 两个天井共用一座横桥。首层南北贯通，东西向接科学楼短梯。
    const paving=new THREE.Mesh(boxGeometryWorldUV(22.78,.04,5.1,1.7),m.pavers)
    paving.position.set(-5.95,.008,-18.87)
    paving.receiveShadow=true
    model.add(paving)
    for(let j=1;j<=6;j++){
      const h=j*pitch
      tile(-5.1,h-.16,-18.87,24.48,.32,5.1)
      add(cube,mats.metal,0xa4382d,-5.1,h-.49,-20.86,24.48,.095,.095)
      for(const x of [-16,-12,-8,-4,0,4])
        add(cube,m.lampGlow,white,x,h-.37,-18.87,.62,.075,.62)
      for(const x of [-17.1,-10.3,.1,6.89])
        tile(x,h-.38,-18.87,.44,.44,5.1)
    }
    for(const x of [-17.1,-10.3,.1,6.89]) for(const z of [-21.19,-16.55]){
      tile(x,11.25,z,.44,22.5,.44)
      block(x,z,.44,.44)
    }
    wing(aisle,7.14,.68,17.68)
    wing(-28.9,-17.34,17.68,27.88)
    for(let j=0;j<6;j++) windowBay(face(-28.9,22.78,-Math.PI/2),0,j*pitch+1.75,1.63,1.57)
    wing(aisle,22.1,17.68,25.48)
    for(const [a,b] of [[.68,27.88]]){
      for(let j=1;j<=6;j++){
        tile(-15.13,j*pitch-.17,(a+b)/2,4.42,.34,b-a)
        for(const x of [-17.22,-13.04]){
          tile(x,j*pitch+.27,(a+b)/2,.22,1.2,b-a)
          add(cube,mats.metal,steel,x,j*pitch+1,(a+b)/2,.06,.06,b-a)
        }
        add(cube,m.lampGlow,white,-15.1,j*pitch-.39,(a+b)/2,.19,.07,1.25)
      }
      if(a>0) for(const z of [1,9,17]){
        tile(-17.12,11.25,z,.44,22.5,.44)
        block(-17.12,z,.44,.44)
      }
    }
    const front=face(0,25.48,0)
    for(let j=0;j<6;j++){
      const y=j*pitch
      for(const [i,x] of [-8.54,.21,8.96,17.71].entries()){
        for(const k of [-1,1]) windowBay(front,x+k*1.32,y+1.77,2.27,1.94)
        front(x-3.27,y+1.36,.07,1.02,2.72,.14,0x427562)
        front(x-3.27,y+2.49,.16,.94,.41,.04,dark)
        front(x-2.91,y+1.06,.18,.06,.22,.04,steel)
        if(j===0){
          front(x-4,y+11.25,2.1,.3,22.5,.37)
          block(x-4,27.58,.3,.37)
        }
        if(i===0) windowBay(face(-23,27.88,0),0,y+1.81,3.2,1.76)
      }
      front(4.59,y+3.57,1.2,35.02,.36,2.4)
      front(4.59,y+4.03,2.29,35.02,1.26,.22)
      front(4.59,y+4.97,2.29,35.02,.066,.07,steel)
      for(let i=0;i<=25;i++) front(-12.9+i*1.39,y+4.8,2.29,.04,.3,.04,steel)
    }
    const lettering=createTextTexture('教　学　1　号　楼',{height:256,padding:9,color:'#ffda81',fontFamily:'KaiTi, STKaiti, Microsoft YaHei'})
    lettering.anisotropy=8
    const gold=new THREE.MeshStandardMaterial({map:lettering,alphaTest:.38,emissive:0x795017,roughness:.39})
    for(const [north,south] of yards){
      const cx=-5.1,cz=(north+south)/2,half=(south-north)/2
      // 相邻一侧直接以桥面作回廊，避免桥两旁再叠一条走道。
      const dx=9.89,cut=3.44
      const lo=-half+(north===-16.32?0:2.35),hi=half-(south===-21.42?0:2.35)
      const rim=[[-dx+cut,lo],[dx-cut,lo],[dx,lo+cut],[dx,hi-cut],[dx-cut,hi],[-dx+cut,hi],[-dx,hi-cut],[-dx,lo+cut]]
      const slab=new THREE.Shape([[-12.24,-half],[12.24,-half],[12.24,half],[-12.24,half]].map(([x,z])=>new THREE.Vector2(x,-z)))
      // Leave a narrow edge beneath the parapet so the hole stays inside the slab.
      slab.holes.push(new THREE.Path(rim.map(([x,z])=>new THREE.Vector2(x,THREE.MathUtils.clamp(-z,-half+.04,half-.04)))))
      const deck=new THREE.ExtrudeGeometry(slab,{depth:.24,bevelEnabled:false}).rotateX(-Math.PI/2)
      for(let level=1;level<=6;level++){
        const y=level*pitch
        add(deck,mats.concrete,level===6?0x888988:white,cx,y-.24,cz,1,1,1)
        for(const [i,[x,z]] of rim.entries()){
          const [u,v]=rim[(i+1)%8],len=Math.hypot(u-x,v-z),angle=Math.atan2(z-v,u-x)
          const edge=face(cx+(x+u)/2,cz+(z+v)/2,angle)
          const bridge=(i===0 && north===-16.32)||(i===4 && south===-21.42)
          if(bridge && level<6){
            edge(0,y-.04,0,len+.09,.69,.22)
            for(const h of [.4,1.17]) edge(0,y+h,0,len,.061,.061,dark)
            const count=Math.ceil(len/.145)
            for(let k=0;k<=count;k++) edge(len*(k/count-.5),y+.75,0,.03,.9,.03,dark)
            continue
          }
          edge(0,y+.25,0,len+.09,1.36,.2)
          if(level===6) continue
          edge(0,y+1.205,0,len+.04,.066,.078,steel)
          const n=Math.ceil(len/1.32)
          for(let k=0;k<n;k++) edge(len*(k/n-.5),y+1.06,0,.045,.31,.05,steel)
          if(level>=2){
            edge(0,y+1.105,0,len+.02,.032,.035,steel)
            const slots=Math.ceil(len/.159)
            for(let k=0;k<slots;k++) edge(len*(k/slots-.5),y+1.01,0,.024,.17,.028,steel)
          }
          if(level===4 && i===4) edge(0,y+.25,.12,7.35,1.14,1,0xffffff,gold,plane)
        }
      }
      for(const side of [-1,1]){
        for(const axis of [0,1]){
          // Only the transverse wings are classrooms. Along the office wall leave
          // the two through bays open, aligned with the outside portals at y=766/874.
          const cross=side<0 ? north : south
          if(!axis && (cross===-21.42 || cross===-16.32)) continue
          const start=axis ? (side<0 && north < -30 ? north+5.1 : north) : (cross===-40.12?-17.34:aisle)
          const end=axis ? (side<0 && north > -30 ? south-5.1 : south) : 7.14
          const mid=(start+end)/2,span=end-start
          const f=axis?face(cx+side*12.24,mid,-side*Math.PI/2):face(mid,cross,side<0?0:Math.PI)
          const bays=axis?2:3,bay=span/bays
          f(0,11.23,.14,span,22.46,.28)
          if(axis) block(cx+side*12.1,mid,.28,span)
          else block(mid,cross-side*.14,span,.28)
          f(-span/2+.69,11.22,.4,.115,22.44,.115,0x932e25,mats.metal,pipe)
          if(axis){
            for(let j=0;j<6;j++){
              const y=j*pitch
              for(const offset of [-.32,0,.32]) windowBay(f,offset*span,y+1.86,span*.19,1.63,.3)
              f(-.16*span,y+1.25,.32,.94,2.5,.09,0x64594a)
              f(-.16*span+.34,y+1,.39,.05,.18,.06,steel)
              f(.18*span,y+1.62,.31,.48,.62,.05,0x325b72)
            }
            continue
          }
          for(let j=0;j<6;j++){
            const y=j*pitch
            f(0,y+3.26,.48,span,.092,.092,0xa4382d)
            for(let k=0;k<bays;k++){
              const center=bay*(k+.5-bays/2)
              for(const s of [-1,1]){
                const u=center+s*bay*.381
                f(u,y+1.4,.292,1.07,2.8,.065,0x30483c)
                f(u,y+1.105,.34,.974,2.21,.06,rand()>.5?0x559780:0x689d86,mats.concrete)
                f(u+.36,y+1.04,.4,.065,.19,.074,steel)
                for(let t=-3;t<=3;t++) f(u+t*.125,y+2.505,.35,.022,.55,.027,steel)
                windowBay(f,center+s*bay*.14,y+1.75,bay*.23,2.04,.29)
                f(center+s*bay*.25,y+3.395,1.3,.17,.26,2.12,white,mats.concrete)
              }
              f(center,y+3.48,1.43,1.12,.068,.19,0xfff8db,mats.concrete)
            }
          }
        }
        const x=cx+side*4.42,d=half*2-8
        block(x,cz,5.8,d)
        add(cube,mats.concrete,0xb6b1a1,x,.135,cz,5.8,.27,d)
        add(cube,m.hedge,0xadc298,x,.39,cz,5.56,.39,d-.25)
        for(let k=0;k<100;k++){
          const u=(rand()-.5)*4.95,v=(rand()-.5)*(d-.85)
          add(shrub,m.hedge,rand()<.35?0xcadc84:0x96b475,x+u,.56+rand()*.15,cz+v,.85+rand()*.56,.41+rand()*.52,1.25)
        }
      }
    }
  }
  const skin=new THREE.Mesh(mergeGeometries(tileParts),m.tile)
  skin.castShadow=skin.receiveShadow=true
  model.add(skin)
}
