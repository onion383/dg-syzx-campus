import * as THREE from 'three'
import { dormStair, oldDormLayouts } from '../data/oldDorm'
import type { Materials } from './materials'
import { createTextTexture, mulberry32 } from './textures'
import type { facadeMaterials } from './facadeMaterials'
import { boxGeometryWorldUV } from './geometry'

type Add = (geo:THREE.BufferGeometry, mat:THREE.Material, tint:THREE.ColorRepresentation,
  x:number,y:number,z:number,w:number,h:number,d:number,yaw?:number,pitch?:number)=>void

/** Local +Z faces west. The narrow crossbar is set well behind the single-storey gate. */
export function buildOldDorm(model:THREE.Group,id:string,m:Materials,
  mats:ReturnType<typeof facadeMaterials> & {glass:THREE.Material},
  colliders:THREE.Box3[],add:Add,fabrics:THREE.BufferGeometry[],cloth:THREE.Material){
  const {def,left,core,right,storey:floor,floors}=oldDormLayouts.find(b=>b.def.id===id)!
  const H=def.volumes[0].height
  const X=0, side=1
  const center=core.cx-X, gap=core.w, depth=left.d/2, middle=core.d/2
  const rand=mulberry32(7013+Number(id.at(-1)))
  const cube=new THREE.BoxGeometry(), plane=new THREE.PlaneGeometry()
  const pipe=new THREE.CylinderGeometry(.5,.5,1,10)
  const wall=m.stonePaint.clone()
  wall.color.setHex(0xffffff)
  wall.bumpScale=.022
  wall.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 oldWall;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      oldWall=(instanceMatrix*vec4(position,1.)).xyz;
      vec2 uvStone=vec2(oldWall.x+oldWall.z,oldWall.y)*.38;
      vMapUv=uvStone;
      vBumpMapUv=uvStone;
    `)
    shader.fragmentShader='varying vec3 oldWall;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.96,.95,.92),.83);
      #include <color_fragment>
      float u=oldWall.x+oldWall.z, y=oldWall.y;
      float rain=.5+.24*sin(u*16.+.32*sin(y))+.18*sin(u*5.2)+.08*sin(u*59.);
      float shade=.99-.045*rain-.025*sin(u*.64+y*.24);
      shade-=.24*exp(-max(0.,y)*1.3)+(.04+.2*rain)*exp(-abs(y-25.6)*1.15);
      diffuseColor.rgb*=shade;
    `)
  }
  const ivory=0xfff3db, trim=0xfff9eb, steel=0x545a58, dark=0x283035
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,mat:THREE.Material=mats.concrete)=>
    add(cube,mat,c,x,y,z,w,h,d)
  function obstacle(x:number,z:number,w:number,d:number){
    solid(x,z,w,d,0,2.7)
  }
  function label(text:string,x:number,y:number,z:number,w:number,h:number,color:string,bg?:string){
    const map=createTextTexture(text,{height:128,color,background:bg,padding:16})
    const mat=new THREE.MeshStandardMaterial({map,alphaTest:.35,roughness:.61})
    add(plane,mat,0xffffff,x,y,z,w,h,1,side===1?0:Math.PI)
  }
  // Service windows on the courtyard faces and the recessed stairwell wall.
  function windowAt(x:number,y:number,z:number,w:number,h:number,s:number,across:boolean){
    const yaw=across?(s>0?0:Math.PI):s*Math.PI/2
    function panel(off:number,shift:number,dy:number,width:number,height:number,color:number){
      add(cube,mats.metal,color,x+(across?shift:s*off),y+dy,z+(across?s*off:shift),width,height,.055,yaw)
    }
    panel(.027,0,0,w+.16,h+.16,0x837e72)
    add(cube,mats.glass,new THREE.Color(.1+.6*rand(),0,0),x+(across?0:s*.068),y,z+(across?s*.068:0),w,h,.036,yaw)
    panel(.12,0,0,.045,h,steel)
    panel(.12,0,.19*h,w,.034,steel)
    panel(.108,0,-h/2-.045,w+.21,.085,trim)
    if(!across) add(plane,mats.bars,0xffffff,x+s*.15,y,z,w,h,1,yaw)
  }

  const half=gap/2
  const {landing,foot,steps}=dormStair
  const run=foot-landing, rise=floor/2
  const solid=(x:number,z:number,w:number,d:number,lo=0,hi=H)=>{
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x-w/2,lo,z-d/2),
      new THREE.Vector3(x+w/2,hi,z+d/2)).applyMatrix4(model.matrixWorld))
  }
  // Two doorways on the ground floor. Above them the stairwell walls are
  // continuous, with a single centred window at each half-landing.
  for(const s of [-1,1]){
    const front=s===side, z=s*(middle-.115)
    const extent=foot+.2
    box(center,H/2,z,2*extent,H,.23,ivory,wall)
    solid(center,z,2*extent,.23)
    for(const a of [-1,1]){
      const end=extent+2.02
      const start=front?end:extent
      box(center+a*(start+half)/2,H/2,z,half-start,H,.23,ivory,wall)
      solid(center+a*(start+half)/2,z,half-start,.23)
      if(front){
        const dx=center+a*(extent+1.01)
        box(dx,(H+2.51)/2,z,2.02,H-2.51,.23,ivory,wall)
        solid(dx,z,2.02,.23,2.51)
        for(const j of [-1,1]) box(dx+j*.97,1.25,z,.085,2.5,.34,steel)
        box(dx,2.48,z,2.02,.09,.34,steel)
      }
      for(let k=front?1:0;k<floors;k++)
        windowAt(center+a*(half-.72),k*floor+1.68,s*middle,.87,1.58,s,true)
    }
    for(let k=1;k<floors;k++) {
      windowAt(center,k*floor-.18,s*middle,1.78,1.03,s,true)
      const wz=s*(middle-.29), wy=k*floor-.18
      box(center,wy,wz,1.89,1.14,.045,steel)
      for(const j of [-1,1]){
        box(center+j*.45,wy,wz-s*.05,.85,1.02,.04,0xb6ceda)
        box(center+j*.45,wy+.22,wz-s*.08,.85,.045,.035,steel)
      }
      box(center,wy-.59,wz-s*.05,2,.09,.29,trim)
    }
    box(center+1.15,H/2,s*(middle+.08),.15,H,.14,trim)
  }

  // Raised white roof spine and the short machine rooms on the two wings.
  const roofMat=m.stone.clone()
  roofMat.color.setHex(0x685f60)
  add(boxGeometryWorldUV(gap,.2,core.d,4),roofMat,0xffffff,center,H+1.32,0,1,1,1)
  for(const a of [-1,1]){
    box(center+a*(half-.12),H+.87,0,.24,1.8,core.d,trim,wall)
    box(center,H+.79,a*(middle-.12),gap,1.62,.24,ivory,wall)
    box(center,H+1.79,a*(middle-.12),gap*.63,.45,.24,trim,wall)
    const hut=center+a*(half+4.3)
    box(hut,H+1.06,0,6.25,1.98,3.72,trim,wall)
    box(hut,H+2.1,0,6.44,.16,3.88,0x544e48)
    for(const b of [-1,1]) box(hut,H+.58,b*1.872,5.7,.44,.038,dark)
  }

  // Both wings climb to one shared half landing. The return flights split
  // left/right and end at the two full-floor corridor platforms.
  const lane=middle-.46
  const rail=new THREE.CylinderGeometry(.031,.031,Math.hypot(run,rise),10)
  const diagonal=[-1,1].map(a=>rail.clone().rotateZ(-a*Math.atan2(run,rise)))
  const underside=[-1,1].map(a=>new THREE.BoxGeometry(Math.hypot(run,rise),.21,lane)
    .rotateZ(a*Math.atan2(rise,run)))
  box(center,H-.12,0,gap,.22,core.d,ivory)
  for(let k=0;k<floors;k++){
    const y=k*floor
    const sign=createTextTexture(String(k+1)+' F',{height:96,color:'#f4edd7',background:'#336e75'})
    const storeyPlate=new THREE.MeshStandardMaterial({map:sign})
    for(const a of [-1,1]){
      const x=center+a*(foot+half)/2
      box(x,y-.062,0,half-foot,.17,core.d,0xc6bcae)
      box(x,y+floor-.2,0,1.05,.045,.2,0xfff5dc,m.lampGlow)
      if(k===0 || k===floors-1){
        const endZ=(k===0?-side:side)*lane/2
        box(center+a*foot,y+1.01,endZ,.065,.055,lane,steel,mats.metal)
        for(let j=-6;j<=6;j++) box(center+a*foot,y+.5,endZ+j*lane/13,.032,1,.032,steel,mats.metal)
      }
      add(plane,storeyPlate,0xffffff,x,y+1.64,-side*(middle-.25),.62,.43,1,side>0?0:Math.PI)
    }
    if(k===floors-1) break
    box(center,y+rise-.07,0,landing*2,.18,core.d-.44,0xc4b6a3)
    box(center,y+rise+(k===floors-2?floor+rise-.27:floor-.19),0,1.2,.055,.18,0xfff2da,m.lampGlow)
    for(const a of [-1,1]){
      const mid=center+a*(foot+landing)/2
      solid(mid,0,run,.095,y,y+floor)
      for(const direction of [-1,1]){
        const z=side*direction*(middle/2-.06)
        add(underside[a*direction===1?0:1],mats.concrete,0xd6cbb9,mid,y+rise-direction*rise/2-.191,z,1,1,1)
        for(let i=0;i<steps;i++){
          const u=landing+(i+.5)*run/steps
          const h=y+rise+(direction===1?-i:i+1)*rise/steps
          box(center+a*u,h-.094,z,run/steps+.005,.188,lane,0x958573)
          box(center+a*u,h-.024,z,run/steps+.022,.06,lane+.012,0xd3c6ae)
        }
        const rz=side*direction*.20
        for(const h of [.52,.96])
          add(diagonal[a*direction===1?0:1],mats.metal,steel,mid,y+rise-direction*rise/2+h,rz,1,1,1)
        for(let i=0;i<=steps;i++){
          const t=i/steps
          add(pipe,mats.metal,steel,center+a*(landing+t*run),y+rise-direction*t*rise+.48,rz,.033,.96,.033)
        }
      }
    }
  }

  const palette=[0xe8e8e2,0x293347,0x78869c,0xc4d5e0,0xeeeade,0x475c78,0x313134,0x75a9ae,0x9e7e76]
  for(const wing of [left,right]){
    const s=wing===left?-1:1
    const outside=wing.cx-X+s*wing.w/2, inside=wing.cx-X-s*wing.w/2
    const back=outside-s*2.18
    // 端部再退半米，保证中间四格净进深约 1.85 米。
    const balconyDepth=1.85
    const bays=6, bay=wing.d/bays
    // The first bay at each end steps back from the four middle balconies.
    box(wing.cx-X-s*.22,H/2,0,wing.w-3.92,H,wing.d,ivory,wall)
    box(wing.cx-X+s*.8,1.6,0,wing.w-1.92,3.2,wing.d-.12,0x97634c,wall)
    box(wing.cx-X+s*.8,.24,0,wing.w-1.8,.48,wing.d,0x50443d)
    solid(wing.cx-X+s*.87,0,wing.w-1.74,wing.d)
    box(inside+s*.87,.006,0,1.74,.05,wing.d,0xc7bfae)
    for(let k=1;k<floors;k++){
      box(inside+s*.87,k*floor-.07,0,1.74,.18,core.d,0xbfb6a4)
    }
    add(boxGeometryWorldUV(wing.w-.72,.16,wing.d,3.4),roofMat,0xffffff,wing.cx-X-s*.36,H+.08,0,1,1,1)
    for(let i=-2;i<=2;i++)
      box(wing.cx-X-s*.36,H+.17,i*bay,wing.w-.72,.03,.047,0x958e81)
    for(const end of [-1,1]){
      // Solid gables and inward-rising parapet visible from the playing field.
      const z=end*depth
      box(wing.cx-X-s*.36,H/2,z,wing.w-.72,H,.23,ivory,wall)
      for(let k=1;k<floors;k++)
        box(wing.cx-X-s*.36,k*floor,z+end*.122,wing.w-.72,.041,.024,0xc2b8a4)
      const cap=new THREE.Shape()
      const high=inside,low=outside-s*.72
      cap.moveTo(low,H); cap.lineTo(high,H); cap.lineTo(high,H+2.12); cap.lineTo(low,H+.38); cap.closePath()
      add(new THREE.ExtrudeGeometry(cap,{depth:.28,bevelEnabled:false}),wall,ivory,0,0,z-.14,1,1,1)
      box(inside,H+.36,end*(depth+middle)/2,.24,.84,depth-middle,ivory,wall)
      box(inside,H/2,z-end*.27,.42,H,.58,trim,wall)
      // Two tall grilled openings per level look onto the open light well.
      const span=depth-middle
      solid(inside+s*.87,end*(middle+span*.8),1.74,span*.4)
      solid(inside,end*(middle+span*.3),.23,span*.6)
      box(inside,1.6,end*(middle+.30*span),.18,3.2,span*.6,ivory,wall)
      box(inside+s*.88,H/2,end*(middle+span*.8),1.76,H,span*.4,ivory,wall)
      for(let k=1;k<floors;k++){
        const y=k*floor
        windowAt(inside,y+1.69,end*(middle+.76*span),1.24,1.07,-s,false)
        box(inside+s*.89,y,end*(middle+.30*span),1.78,.22,span*.60,ivory,wall)
        box(inside,y+.36,end*(middle+.30*span),.19,.98,span*.60,ivory,wall)
        for(let j=0;j<2;j++){
          const fz=end*(middle+span*(.15+.30*j))
          add(plane,mats.bars,0xffffff,inside-s*.03,y+1.84,fz,span*.30,2.12,1,-s*Math.PI/2)
          box(inside+s*1.72,y+1.49,fz,.12,2.96,span*.3,0x58544e)
          box(inside+s*1.63,y+1.39,fz,.08,2.4,1.08,0x433f3a)
        }
      }
      for(const t of [0,.3,.60]) box(inside+s*.06,H/2,end*(middle+span*t),.32,H,.33,trim,wall)
    }
    for(let i=0;i<bays;i++){
      const z=-depth+(i+.5)*bay
      const recessed=i===0||i===bays-1
      const edge=back+s*(balconyDepth-(recessed?.52:0))
      const ledge=Math.abs(edge-back)
      const groundFace=outside-s*.16
      box(groundFace,1.68,z,.24,1.82,1.67,trim)
      box(groundFace+s*.15,1.68,z,.09,1.55,1.41,0x327268)
      for(let n=-3;n<=3;n++) box(groundFace+s*.22,1.68,z+n*.19,.034,1.57,.028,steel,mats.metal)
      box(groundFace+s*.24,1.89,z,.04,.035,1.43,steel)
      box((edge+back)/2,H+.33,z,ledge,.66,bay,ivory,wall)
      for(let k=1;k<floors;k++){
        const y=k*floor
        box((edge+back)/2,y,z,ledge,.22,bay,0xded5c5)
        box(edge,y+.25,z,.18,k===1?.67:1.18,bay,ivory,wall)
        box(edge,y+(k===1?.59:.86),z,.24,.054,bay,trim)
        box(back+s*.04,y+1.52,z,.1,2.96,bay,0x665f55)
        for(let j=-1;j<=1;j++){
          box(back+s*.125,y+1.47,z+j*1.19,.06,2.47,1.13,rand()>.4?0x303c41:0x414951,mats.metal)
        }
        // Sliding window mullions behind the laundry lines.
        for(const u of [-1.77,-.59,.59,1.77])
          box(back+s*.18,y+1.47,z+u,.068,2.52,.052,0x949591,mats.metal)
        box(back+s*.18,y+2.23,z,.064,.052,3.59,steel,mats.metal)
        const railX=edge-s*.14
        box(railX,y+1.10,z,.048,.052,bay,steel,mats.metal)
        box(railX,y+.88,z,.039,.033,bay,steel,mats.metal)
        for(let j=-2;j<=2;j++) box(railX,y+.84,z+j*bay/5,.031,.54,.036,steel,mats.metal)
        const line=edge-s*.47
        box(line,y+2.57,z,.035,.033,bay-.2,0xaca99f,mats.metal)
        for(let j=-4;j<=4;j++){
          if(rand()<.23) continue
          const len=.53+rand()*.67
          add(fabrics[Number(rand()<.61)],cloth,palette[Math.floor(rand()*palette.length)],
            line+rand()*.09,y+2.55-len/2,z+j*bay*.093,.34+.19*rand(),len,1,s*1.57+rand()*.53-.26)
        }
      }
    }
    for(let i=1;i<bays;i++){
      const z=-depth+bay*i
      box(outside-s*1.09,H/2+.32,z,2.36,H+.64,.39,trim,wall)
      if(i===1||i===5){
        add(pipe,mats.concrete,0xb5b2a6,outside-s*.01,H/2,z+.26,.107,H,.107)
      }
    }
  }

  // Entrance canopy with chamfered returns, confined to the ground floor.
  const gate=depth-1.35, face=depth+.63
  const mouth=2.48, clear=1.1
  const inset=depth-4.2
  const canopy=new THREE.Shape()
  const outline=[[-half,depth+1.04],[half,depth+1.04],[half,inset-1.35],[half-1.8,inset],[-half+1.8,inset],[-half,inset-1.35]]
  for(const [i,[x,z]] of outline.entries()){
    if(i===0) canopy.moveTo(x,-side*z)
    else canopy.lineTo(x,-side*z)
  }
  canopy.closePath()
  const slab=new THREE.ExtrudeGeometry(canopy,{depth:.28,bevelEnabled:false}).rotateX(-Math.PI/2)
  add(slab,mats.concrete,0xada89e,center,3.02,0,1,1,1)
  box(center,3.17,side*(depth+1.05),gap,.43,.17,0xd8ceba)
  box(center,3.42,side*(depth+1.05),gap,.082,.22,0x787876)
  for(const x of [-1.46,1.46]){
    box(x,2.99,gate+.82,.68,.045,.22,0xfff4cc,m.lampGlow)
    add(pipe,mats.concrete,0xffffff,x,2.95,gate+.82,.26,.05,.26)
  }
  const concrete=m.slabConcrete.clone()
  concrete.roughness=.48
  add(boxGeometryWorldUV(gap, .05, face-inset+.6,2.2),concrete,0x93897f,
      center,.047,(face+inset)/2+.15,1,1,1)
  for(const s of [-1,1]){
    const apron=s===side?2.2:.9
    const paved=new THREE.Mesh(boxGeometryWorldUV(gap,.04,depth-middle+apron,2.6),m.pavers)
    paved.position.set(center,.023,s*((depth+middle+apron)/2))
    paved.receiveShadow=true
    model.add(paved)
    // Arcade canopy around the three inner edges of the courtyard.
    box(center,.045,s*(middle+1),gap,.06,2,0x787e80)
    for(const a of [-1,1]){
      const dx=center+a*(half-.93)
      const end=s===side?inset:depth
      box(dx,2.86,s*(middle+end)/2,1.86,.119,end-middle,0x287596,mats.metal)
      for(let z=middle+.3;z<end;z+=1.1) box(dx,2.945,s*z,1.89,.056,.053,0x92b6c2)
    }
    box(center,2.86,s*(middle+.94),gap-3.72,.119,1.88,0x287596,mats.metal)
    for(let x=-half+2;x<half-1.8;x+=1.08)
      box(center+x,2.947,s*(middle+.94),.052,.06,1.9,0x97b2bf)
  }
  const blue=0x54bad4
  const bluePaint=new THREE.MeshStandardMaterial({roughness:.39,metalness:.14})
  const entryLight=new THREE.PointLight(0xfff1d7,7,4.5,1.7)
  entryLight.position.set(0,2.83,gate+1.06)
  if(id==='dorm1') model.add(entryLight)
  function grille(x:number,y:number,w:number,h:number,d=.062,offset=0){
    box(center+x,y,side*(gate+offset),w,h,d,blue,bluePaint)
  }
  for(const a of [-1,1]){
    const width=half-mouth
    const x=center+a*(mouth+width/2)
    const roomDepth=face-inset
    const roomZ=(face+inset)/2
    // Recessed iron gate between the two projecting window bays.
    obstacle(x,roomZ,width,roomDepth)
    box(x,.4,roomZ,width,.8,roomDepth,0x715040)
    box(x,2.85,roomZ,width,.34,roomDepth,ivory,wall)
    box(x,1.72,inset+.12,width,2.06,.24,0xcac4b6)
    box(a*(half-.11),1.7,roomZ,.22,2.22,roomDepth,ivory,wall)
    box(x,1.16,face-.59,width-.2,.09,.97,0x816753)
    box(x,1.12,face-.55,width-.6,.035,.12,steel)
    // Front and return windows meet at a white aluminium corner post.
    for(const turn of [false,true]){
      const len=turn?face-gate:width
      const mx=turn?a*mouth:x, mz=turn?(gate+face)/2:face
      const yaw=turn?-a*Math.PI/2:0
      const panes=turn?2:3
      const frame=(u:number,y:number,w:number,h:number,offset:number,tint:number)=>{
        add(cube,mats.metal,tint,mx+(turn?-a*offset:u),y,mz+(turn?u:offset),w,h,.055,yaw)
      }
      for(const y of [.82,2.04,2.68]) frame(0,y,len,.059,.07,0xe8e8e4)
      for(let i=0;i<=panes;i++) frame(len*(i/panes-.5),1.75,.062,1.91,.07,0xe8e8e4)
      for(let i=0;i<panes;i++){
        const u=len*((i+.5)/panes-.5)
        const open=a>0 && turn && i===1
        if(!open) add(cube,mats.glass,new THREE.Color(.54,0,0),mx+(turn?0:u),1.75,
          mz+(turn?u:0),len/panes-.04,1.81,.04,yaw)
        else frame(u,2.35,len/panes-.05,.58,0,0x83949a)
      }
      for(let j=-7;j<=7;j++) frame(j*len/16,1.74,.018,1.8,.036,0x959893)
      frame(0,.81,len+.14,.068,.13,trim)
    }
    // 窗台转角、金属收口和右侧外开的值班窗。
    box(a*mouth,1.74,face,.115,1.91,.115,trim)
    box(x,.75,face+.01,width+.08,.075,.29,0xd7cbbc)
    box(a*mouth,.75,roomZ,.28,.075,roomDepth,0xd7cbbc)
    if(a>0){
      const hinge=face-.04
      const yaw=-.77
      const cx=mouth-.36, cz=hinge-.35
      for(const y of [.9,2]) add(cube,mats.metal,trim,cx,y,cz,.99,.046,.047,yaw)
      for(const b of [-1,0,1])
        box(cx+b*.34,1.45,cz+b*.331,.038,1.13,.04,0xdededd,mats.metal)
      box(cx-.30,1.41,cz-.33,.026,.19,.085,steel,mats.metal)
    }
    box(a*mouth,1.73,gate,.14,2.59,.14,ivory)
    const leaf=mouth-clear, dx=a*(mouth+clear)/2
    obstacle(center+dx,gate,leaf,.11)
    for(const y of [.10,.94,1.37,2.48]) grille(dx,y,leaf,.052)
    for(let j=-4;j<=4;j++){
      grille(dx+j*leaf/8,1.29,j%4===0?.054:.021,2.41)
      if(j%2===0){
        for(const y of [.38,1.15,1.69,2.27]) grille(dx+j*leaf/8,y,.125,.02)
        for(const b of [-1,1]) grille(dx+j*leaf/8+b*.062,1.98,.015,.59)
      }
    }
    box(a*(clear+.096),1.37,gate+.09,.14,.24,.072,0xd6bf92)
    box(a*(clear+.096),1.39,gate+.131,.10,.096,.016,0x554e41)
    for(let j=-2;j<=2;j++) for(const k of [-1,1]){
      grille(dx+j*.255,1.15+k*.084,.116,.017)
      grille(dx+j*.255+k*.058,1.15,.017,.175)
    }
  }
  for(const y of [2.5,2.98]) grille(0,y,2*mouth,.055)
  for(let j=-9;j<=9;j++){
    const x=j*mouth/9.5
    grille(x,2.76,.022,.44)
    for(const a of [-1,1]){
      grille(x+a*.072,2.76,.021,.236)
      grille(x,2.76+a*.118,.16,.021)
    }
  }
  const boardX=1.83
  box(boardX,1.84,gate+.13,1.06,.76,.055,0xe2dfd1)
  box(boardX,1.84,gate+.17,1.02,.72,.042,0x222628)
  label('宿舍卫生内务检查结果',boardX,2.08,gate+.20,.94,.117,'#fcfaf0')
  for(const a of [-1,1]){
    box(boardX+a*.235,1.76,gate+.21,.34,.33,.016,0xeee9dd)
    for(let n=0;n<7;n++) box(boardX+a*.235,1.65+n*.034,gate+.222,.28,.008,.012,0xaca9a4)
    label(a<0?'上午':'下午',boardX+a*.235,1.978,gate+.222,.17,.075,'#ffffff')
  }
  box(1.99,.57,gate+.43,.88,1.105,.072,trim)
  box(1.99,.57,gate+.48,.83,1.05,.035,0x20292b)
  const lines=['高考加油！','祝各位考生','逢考必过  遇题无阻','马到成功  旗开得胜','金榜题名']
  lines.forEach((line,i)=>label(line,1.99,.96-i*.179,gate+.508,i===4?.57:i<2?.49:.76,.148,'#fff8ed'))
  obstacle(1.99,gate+.44,.88,.14)
  for(let j=-1;j<=1;j++){
    const x=center+1.42*j,z=side*(middle+1.22)
    add(pipe,mats.concrete,0x634931,x,.25,z,.51,.43,.51)
    for(let i=0;i<13;i++)
      add(plane,m.leafA,0x94ae65,x+.18*Math.cos(i*2.4),.72+rand()*.16,z+.18*Math.sin(i*2.4),.59,.87,1,i*2.4,-.48)
    box(x,1.89,side*(middle+.21),1.01,1.37,.08,0xb9d3db)
    box(x,2.42,side*(middle+.27),.95,.21,.044,0x296489)
    for(let i=0;i<7;i++) box(x,1.44+.113*i,side*(middle+.27),.74,.022,.045,0x778d94)
  }
  const drain=side*(depth+1.22)
  box(center,.055,drain,gap,.036,.32,dark)
  for(let i=-half;i<half;i+=.09) box(center+i,.078,drain,.041,.018,.307,0x888987,mats.metal)
  label(def.name,center,3.17,side*(depth+1.147),2.38,.327,'#503527')

  // Blue barrel-vault rain walk on the long elevations.
  const roof=new THREE.CylinderGeometry(1.75,1.75,1,18,1,true,-.79,1.58)
  roof.rotateX(-Math.PI/2)
  const poly=new THREE.MeshStandardMaterial({color:0x247d92,roughness:.31,metalness:.18,side:THREE.DoubleSide})
  for(const wing of [left,right]){
    const a=wing===left?-1:1
    const x=wing.cx-X+a*(wing.w/2+1.7)
    add(roof,poly,0xffffff,x,1.63,0,1,1,wing.d+1)
    const shrub=new THREE.IcosahedronGeometry(1,1)
    const px=x+a*2.17
    for(const end of [-1,1]){
      const length=depth-3.3
      const z=end*(length/2+1.55)
      box(px,.11,z,1.44,.24,length,0x79746b)
      box(px,.42,z,1.24,.55,length-.15,0xe1eab8,m.hedge)
      obstacle(px,z,1.44,length)
      for(let i=0;i<length*2;i++){
        add(shrub,m.hedge,0xdfe7a8,px+rand()*.44-.22,.61,end*(1.75+i*.49),.62,.27+rand()*.15,.51)
      }
    }
    box(x,.02,0,2.56,.065,wing.d+1,0xb4b2a8)
    for(const b of [-1,1]){
      box(x+b*1.22,2.86,0,.074,.118,wing.d+1,steel,mats.metal)
      for(let i=-4;i<=4;i++){
        const z=wing.d*i/8
        box(x+b*1.22,1.44,z,.076,2.86,.076,steel,mats.metal)
        obstacle(x+b*1.22,z,.08,.08)
        if(b===1) add(roof,mats.metal,0x819899,x,1.63,z,1.007,1.007,.063)
      }
    }
  }
}
