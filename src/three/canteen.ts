import { loadTextureWithRetry } from './textures'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildings, mapToWorld, rectToWorld } from '../data/campus'
import { CANTEEN_BASE, CANTEEN_PLATFORM, canteenSideDoor } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { createGlazing, finishWall } from './facadeMaterials'
import { assetUrl, createTextTexture, mulberry32 } from './textures'

// 从广场正视：局部 +X 向南，+Z 向西，门廊柱列为 z=0。
export function buildCanteen(root: THREE.Group, m: Materials, colliders: THREE.Box3[], manager: THREE.LoadingManager) {
  const def = buildings.find(b => b.id === 'canteen1')!
  const [main, stair, shed] = def.volumes.map(v => rectToWorld(v.rect))
  const group = new THREE.Group()
  group.name = 'blender-canteen1'
  group.position.set(main.minX, CANTEEN_BASE, main.cz)
  group.rotation.y = -Math.PI/2
  group.updateMatrixWorld()
  root.add(group)
  const half = main.d/2, depth = main.w, bay = main.d/6
  const rng = mulberry32(625820)
  const tile = finishWall(m.tile,4.73,false)
  // 四面墙、柱和挑檐共用同一种瓷砖。用同一张砖纹模拟漫反射补光。
  tile.color.set(0xfff7e9)
  tile.emissiveMap = tile.map
  tile.emissive.set(0xffecd4)
  tile.emissiveIntensity = .24
  const probe = loadTextureWithRetry(manager, assetUrl('reflections/canteen1.webp'), '#3a4a54')
  probe.colorSpace = THREE.SRGBColorSpace
  const panes: {matrix: THREE.Matrix4, color: THREE.Color}[] = []
  const metal = m.windowFrameLight
  const dark = m.steelDark
  const canopy = new THREE.MeshStandardMaterial({color:0xeee6cf,emissive:0x706340,emissiveIntensity:.57,roughness:.55})
  const light = new THREE.MeshStandardMaterial({color:0xfffae5,emissive:0xfff3d2,emissiveIntensity:.6})
  const batches = new Map<THREE.Material,THREE.BufferGeometry[]>()
  let origin = new THREE.Vector3(), yaw = 0
  function face(x:number,z:number,angle=0) {
    origin = new THREE.Vector3(x,0,z)
    yaw = angle
  }
  const up = new THREE.Vector3(0,1,0)
  function add(mat:THREE.Material,g:THREE.BufferGeometry) {
    g.rotateY(yaw).translate(origin.x,0,origin.z)
    if (!batches.has(mat)) batches.set(mat,[])
    batches.get(mat)!.push(g)
  }
  function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    add(mat,boxGeometryWorldUV(w,h,d,mat===tile ? 1.15 : 2).rotateZ(angle).translate(x,y,z))
  }
  // 反射图按世界方向分四格。把建筑旋转烘入实例矩阵，保留每扇玻璃的独立视差。
  function paneAt(x:number,y:number,z:number,w:number,h:number) {
    const p = new THREE.Vector3(x,y,z).applyAxisAngle(up,yaw).add(origin)
    p.z += depth/2
    p.applyAxisAngle(up,group.rotation.y)
    const matrix = new THREE.Matrix4().makeRotationY(yaw+group.rotation.y)
      .scale(new THREE.Vector3(w,h,1)).setPosition(p)
    panes.push({matrix,color:new THREE.Color(.16+rng()*.52,0,0)})
  }
  function solid(x:number,z:number,w:number,d:number,h:number) {
    const b = new THREE.Box3(new THREE.Vector3(x-w/2,-CANTEEN_BASE,z-d/2),new THREE.Vector3(x+w/2,h,z+d/2))
    colliders.push(b.applyMatrix4(group.matrixWorld))
  }
  function panel(map:THREE.CanvasTexture,x:number,y:number,z:number,w:number,h:number,raised=false) {
    map.anisotropy=8
    const mat = new THREE.MeshStandardMaterial({map,alphaTest:.36,roughness:.45})
    const g = new THREE.PlaneGeometry(w,h).translate(x,y,z).rotateY(yaw).translate(origin.x,0,origin.z)
    const mesh = new THREE.Mesh(g,mat)
    mesh.castShadow = raised
    group.add(mesh)
    if (raised) {
      const shadow = new THREE.Mesh(g,new THREE.MeshStandardMaterial({map,color:0x594730,alphaTest:.4}))
      shadow.position.set(.035,-.038,-z+.012).applyAxisAngle(up,yaw)
      group.add(shadow)
    }
  }

  // 字号和字距按米设置，整行纹理等比映射，保留原字形的宽高比。
  function inscription(text:string,x:number,y:number,size:number,pitch:number,gold=false) {
    const canvas = document.createElement('canvas')
    const scale = 88
    canvas.width = Math.round(text.length*pitch*scale)
    canvas.height = Math.round(size*1.25*scale)
    const ctx = canvas.getContext('2d')!
    ctx.font = 'bold '+Math.round(size*scale)+'px KaiTi, STKaiti, "Microsoft YaHei", sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    const finish = ctx.createLinearGradient(0,0,0,canvas.height)
    finish.addColorStop(0,gold?'#fff1bd':'#554a41')
    finish.addColorStop(.55,gold?'#e6c47c':'#392f2b')
    finish.addColorStop(1,gold?'#b48d4c':'#251f1a')
    ctx.fillStyle=finish
    Array.from(text).forEach((ch,i)=>ctx.fillText(ch,(i+.5)*canvas.width/text.length,canvas.height*.53))
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    panel(map,x,y,.084,canvas.width/scale,canvas.height/scale,true)
  }
  // 上亮窗与下排铝窗分别分格，玻璃退到砖墙内侧。
  function windowBay(x:number,y:number,z:number,w:number,h:number,n=6) {
    box(m.recess,x,y,z-.14,w,h,.09)
    const pane = w/n
    for(let i=0;i<n;i++) {
      const u=x-w/2+(i+.5)*pane
      paneAt(u,y,z-.068,pane-.025,h-.06)
      box(metal,u-pane/2,y,z-.01,.062,h,.115)
    }
    box(metal,x+w/2,y,z-.01,.065,h,.115)
    for(const dy of [-.5,.19,.5]) box(metal,x,y+dy*h,z,w,.072,.105)
    box(m.slabConcrete,x,y-h/2-.05,z,w+.11,.095,.36)
  }
  function upper(length:number,count:number) {
    const span=length/count
    for(const [lo,hi] of [[4.8,6.35],[8.55,11.08],[13.28,15.55]]) {
      box(tile,0,(lo+hi)/2,-.21,length,hi-lo,.42)
    }
    for(const y of [7.45,12.18]) {
      for(let i=0;i<count;i++) {
        const x=-length/2+(i+.5)*span
        windowBay(x,y,0,span-.72,2.2)
        for(const s of [-1,1]) box(tile,x+s*(span/2-.18),y,-.21,.36,2.2,.42)
      }
    }
  }
  // 入口双门退到廊柱之后，留出连续的可步行檐廊。
  const door=mapToWorld(canteenSideDoor.px,canteenSideDoor.py).x-main.minX
  const opening=canteenSideDoor.width, recess=1.12
  solid(-recess/2,-(depth+3.38)/2,main.d-recess,depth-3.38,15.55)
  for(const [a,b] of [[3.38,door-opening/2],[door+opening/2,depth]]) {
    solid(half-recess/2,-(a+b)/2,recess,b-a,15.55)
  }
  box(m.roof,0,14.7,-depth/2,main.d-.76,.32,depth-.76)
  box(m.slabConcrete,0,4.74,-depth/2,main.d,.22,depth)
  upper(main.d,6)
  const lip=1.58
  box(tile,0,4.67,(lip-3.8)/2,main.d,.42,lip+3.8)
  box(m.stone,0,.012,(CANTEEN_PLATFORM-3.8)/2,main.d+.68,.024,CANTEEN_PLATFORM+3.8)
  box(m.slabConcrete,0,-.035,CANTEEN_PLATFORM,main.d+.76,.11,.085)
  for(let i=-3;i<=3;i++) {
    const x=i*(bay-.085)
    // 柱脚向广场外移，剪切截面使上下端分别与平台、梁底齐平。
    const foot=CANTEEN_PLATFORM-.59, head=lip-.38, height=4.48
    const column=boxGeometryWorldUV(.46,height,.66,1.15)
    const pos=column.attributes.position
    for(let j=0;j<pos.count;j++) {
      const y=pos.getY(j)+height/2
      pos.setXYZ(j,x+pos.getX(j),y,pos.getZ(j)+foot+(head-foot)*y/height)
    }
    column.computeVertexNormals()
    add(tile,column)
    solid(x,(foot+head)/2,.46,foot-head+.66,height)
    if(i===3) continue
    const mid=(i+.5)*bay
    add(light,new THREE.CylinderGeometry(.21,.21,.066,20).translate(mid,4.433,-.68))
    for(const offset of [-1,1]) {
      const u=mid+offset*bay/4
      box(tile,u-bay/4+.11,5.32,lip-.16,.22,1,.27)
      for(const y of [4.91,5.68]) box(dark,u,y,lip-.16,bay/2,.048,.06)
      for(let k=-8;k<=8;k++) box(dark,u+k*.175,5.29,lip-.16,.023,.76,.034)
    }
  }
  box(tile,half-.11,5.32,lip-.16,.22,1,.27)
  box(tile,0,5.82,lip-.16,main.d,.17,.31)
  box(canopy,0,4.65,lip+.98,main.d+.4,.055,2)
  for(let i=-18;i<=18;i++) box(metal,i*1.13,4.59,lip+1,.05,.09,2.07)
  for(const z of [lip,lip+1,lip+2]) box(metal,0,4.6,z,main.d+.45,.095,.07)
  // 正面两樘、南侧一樘，共用不锈钢折叠门和菱形上亮格栅。
  const inox = new THREE.MeshStandardMaterial({color:0xd5d4ca,metalness:.68,roughness:.3})
  const satin = new THREE.MeshStandardMaterial({color:0x93928a,metalness:.51,roughness:.42})
  const innerDoor = new THREE.MeshStandardMaterial({color:0x26313a,metalness:.43,roughness:.33})
  const plate=createTextTexture('整洁  卫生  温馨',{color:'#a93426',background:'#a8bc74',height:192,padding:5})
  function steelGate(x:number,z:number,signZ=z+.055) {
    const w=6.32, h=2.7, top=3.64
    box(m.recess,x,top/2,z-.52,w,top,.12)
    // 里侧暗门与居中对接的金属门框。
    for(const side of [-1,1]) {
      box(innerDoor,x+side*1.08,h/2,z-.37,2.16,h,.09)
      for(const dx of [.048,2.16]) box(inox,x+side*dx,h/2,z-.29,.078,h,.1)
      box(inox,x+side*(w/2-.035),top/2,z,.07,top,.14)
      // 收拢的门扇在平面上呈锯齿，交替的折面在斜视时产生不同反光。
      for(let k=0;k<12;k++) {
        const u=x+side*(2.225+.074*k)
        const fold=side*(k%2===0?1:-1)
        add(satin,new THREE.BoxGeometry(.19,h-.06,.023).rotateY(fold*1.17).translate(u,h/2,z-.074))
        if(k%2===0) box(inox,u+side*.036,h/2,z+.018,.027,h-.06,.04)
      }
    }
    for(const y of [.048,h,top]) box(inox,x,y,z,w,.084,.15)
    const step=w/36
    for(let i=0;i<=36;i++) {
      const u=x-w/2+i*step
      for(const y of [2.9,3.44]) box(inox,u,y,z,.032,.36,.048)
      if(i===36) continue
      for(const a of [-1,1]) box(inox,u+step/2,3.17,z+.022,.028,.35,.036,a*Math.atan2(step,.3))
    }
    panel(plate,x,4.045,signZ,2.9,.59)
  }
  for(const s of [-1,1]) {
    const x=s*bay/2
    box(tile,x,4.06,-3.6,bay,.86,.44)
    for(const side of [-1,1]) box(tile,x+side*3.28,2.22,-3.64,.23,4.44,.54)
    steelGate(x,-3.37)
    for(const u of [1.5,2.5]) {
      const trim = u === 2.5 ? .38 : 0
      box(tile,s*(u*bay-trim/2),2.24,-3.66,bay-trim,4.48,.39)
      windowBay(s*u*bay,2.73,-3.25,5.25,2.31,5)
    }
    box(dark,s*13.52,1.66,-.49,12.96,2.13,.18)
    box(m.gateCream,s*13.52,1.66,-.38,12.78,2,.07)
    // 公告栏以版面示意，避免把不可辨认的小字当成学校原文。
    const board = document.createElement('canvas')
    board.width=2048
    board.height=320
    const ctx=board.getContext('2d')!
    ctx.fillStyle='#e6e4d9'
    ctx.fillRect(0,0,2048,320)
    const titles = s<0 ? ['文明用餐','节约粮食','光盘行动','珍惜粮食'] : ['食品安全','营养健康','饮食卫生','健康生活']
    titles.forEach((title,k)=>{
      const left=k*512+5
      ctx.fillStyle=s<0?'#873938':'#33655c'
      ctx.fillRect(left,5,502,55)
      ctx.font='bold 32px Microsoft YaHei'
      ctx.fillStyle='#ffffff'
      ctx.fillText(title,left+185,44)
      for(let row=0;row<9;row++) {
        ctx.fillStyle=row%2?'#ece9dd':'#d2dacb'
        ctx.fillRect(left,66+row*27,502,26)
        ctx.fillStyle='#454747'
        for(let i=0;i<34;i++) {
          const u=left+14+i*14, v=73+row*27
          if(rng()<.12) continue
          ctx.fillRect(u,v+2,10,2)
          ctx.fillRect(u+3,v,2,12)
          ctx.fillRect(u+7,v+4,2,8*rng())
          ctx.fillRect(u,v+8,10,2)
        }
      }
    })
    const paper = new THREE.CanvasTexture(board)
    paper.colorSpace=THREE.SRGBColorSpace
    paper.anisotropy=8
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(12.74,1.98),new THREE.MeshStandardMaterial({map:paper}))
    poster.position.set(s*13.52,1.66,-.326)
    group.add(poster)
    solid(s*13.52,-.49,12.96,.18,2.74)
  }
  inscription('学生食堂',0,9.81,1.88,3.18,true)
  // 南北立面与侧楼梯间。正面朝西，南侧在正视图右手边。
  for (const s of [-1,1]) {
    face(s*half,-depth/2,s*Math.PI/2)
    upper(depth,7)
    if (s < 0) {
      // 面向西门时的左侧墙。标语在六组顶层窗上方，右端留一开间。
      const slogan = '教育要面向现代化面向世界面向未来'
      inscription(slogan,-depth/14,14.41,1.74,(depth*6/7-.8)/slogan.length)
    }
    if (s<0) {
      box(tile,0,2.31,-.48,depth,4.62,.52)
      box(tile,0,4.68,.72,depth,.18,1.84)
    } else {
      for(const [a,b] of [[0,door-opening/2],[door+opening/2,depth]]) {
        box(tile,(a+b-depth)/2,2.31,-.48,b-a,4.62,.52)
      }
    }
    for(let i=-3;i<=3;i++) {
      if(s>0 && (i===-1 || i===-2)) continue
      if(s>0 && i===0) windowBay(.58,2.61,0,4.33,2.16,5)
      else windowBay(i*depth/7,2.61,0,4.85,2.16,5)
    }
  }
  face(0,-depth,Math.PI)
  box(tile,0,7.45,-.37,main.d,14.9,.74)
  for(const y of [2.57,7.22,11.92]) {
    for(let i=-4;i<=4;i++) windowBay(i*4.12,y,.19,2.04,1.82,2)
  }
  for(let i=0;i<4;i++) {
    const x=1.98+i*4.12
    box(m.steelLight,x,7.81,.57,.85,15.62,.77)
    box(m.roof,x,15.84,.23,1.12,.46,1.62)
    for(let j=1;j<8;j++) box(dark,x,2*j,.57,.92,.054,.84)
  }
  // 朝西的楼梯间窗在外角稍向后收，屋面低于四周的女儿墙。
  const sx=stair.cz-main.cz, sz=main.minX-stair.cx
  const front=main.minX-stair.minX, reach=stair.d, turn=2.24, inset=.64
  const weather=m.stone.clone()
  weather.color.set(0x908b81)
  face(sx,sz)
  solid(sx,sz,reach,stair.w,10.8)
  function taper(mat:THREE.Material,y:number,h:number,w:number,d:number,cut:number,start:number) {
    const g=boxGeometryWorldUV(w,h,d,1.15)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++) {
      const u=p.getX(i)+w/2
      if(p.getZ(i)>0) p.setZ(i,d/2-cut*Math.max(0,(u-start)/(w-start)))
    }
    g.computeVertexNormals()
    add(mat,g.translate(0,y,0))
  }
  // 两段实墙形成竖向折面。
  box(tile,-turn/2,5.26,0,reach-turn,10.52,stair.w)
  face(half+reach-turn/2,sz)
  taper(tile,5.26,10.52,turn,stair.w,inset,0)
  face(sx,sz)
  box(weather,0,10.51,-inset/2,reach-.18,.08,stair.w-inset-.18)
  box(tile,-turn/2,10.94,stair.w/2-.1,reach-turn,.92,.2)
  box(tile,0,10.94,-stair.w/2+.1,reach,.92,.2)
  box(tile,reach/2-.09,10.94,-inset/2,.18,.92,stair.w-inset)
  const bevel=Math.atan2(inset,turn), span=Math.hypot(turn,inset)
  face(half+reach-turn/2,front-inset/2,bevel)
  box(tile,0,10.94,-.1,span+.06,.92,.2)
  // 连续灰框玻璃，层间为浅色裙板。
  function stairGlass(width:number) {
    for(const y of [2.44,6.94]) {
      windowBay(0,y,.195,width,3.97,2)
      box(dark,0,y-.68,.21,width,.056,.09)
    }
    box(metal,0,4.69,.13,width,.49,.14)
  }
  stairGlass(span-.08)
  face(half+reach,front-inset-.91,Math.PI/2)
  stairGlass(1.75)

  // 斜边在水平面上从楼梯间斜收至后厨，底下为有柱的开敞侧廊。
  const start=stair.maxX-main.minX, end=shed.minX-main.minX
  const length=end-start, outer=reach-.54, tip=.55
  face(half+outer/2,-(start+end)/2,Math.PI/2)
  taper(m.slabConcrete,4.58,.27,length,outer,outer-tip,0)
  const edge=Math.hypot(length,outer-tip)
  face(half+(outer+tip)/2,-(start+end)/2,Math.PI/2+Math.atan2(outer-tip,length))
  box(tile,0,5.04,0,edge,1.12,.18)
  box(weather,0,5.63,0,edge+.06,.09,.25)
  box(m.steelLight,0,4.28,.11,edge,.105,.11)
  face(half,0,Math.PI/2)
  for(const u of [start+.62,start+8.25,start+12.5]) {
    const offset=outer-(outer-tip)*(u-start)/length-.38
    add(tile,new THREE.CylinderGeometry(.23,.25,4.86,20).translate(u,2.02,offset))
    solid(half+offset,-u,.5,.5,4.5)
  }
  box(light,door,4.39,1.05,1.2,.055,.25)
  box(tile,door,4.06,-.695,opening,.86,1.31)
  box(m.stone,door,.009,-.58,opening,.018,1.2)
  for(const s of [-1,1]) box(tile,door+s*(opening/2-.095),1.82,-.67,.19,3.64,1.27)
  steelGate(door,-recess,.01)

  // 厨房蓝色压型钢板单坡顶，挑出围墙覆盖院子一侧的铁栅门。
  const ax=shed.cz-main.cz, az=main.minX-shed.cx
  solid(ax,az,shed.d,shed.w,4.4)
  face(ax,az)
  box(tile,0,2,0,shed.d,4,shed.w)
  const blue=m.blueRoof.clone()
  blue.color.set(0x599fd6)
  const width=shed.d+1.15, run=shed.w+2.4
  box(blue,.3,4.25,.72,width,.12,run,-.055)
  const ribs=Math.ceil(run/.32)
  for(let i=0;i<=ribs;i++) box(blue,.3,4.34,.72-run/2+i*run/ribs,width,.06,.052,-.055)
  box(m.steelLight,width/2+.3,3.99,.72,.12,.16,run)
  const gate=shed.w/2+.1
  box(m.recess,0,1.89,gate-.06,shed.d-.36,3.78,.1)
  box(m.stone,0,.57,gate,shed.d-.4,1.14,.12)
  for(let i=-27;i<=27;i++) box(m.steelLight,i*.15,2.38,gate,.038,2.72,.062)
  for(const y of [1.1,3.06,3.77]) box(dark,0,y,gate+.01,shed.d-.32,.064,.09)
  for(const s of [-1,1]) box(tile,s*(shed.d/2-.18),1.97,gate,.38,3.94,.42)
  face(ax+shed.d/2,az,Math.PI/2)
  for(let i=-2;i<=2;i++) windowBay(i*3.1,2.36,.2,2.22,1.86,2)
  face(half,0,Math.PI/2)
  box(m.slabConcrete,depth/2,-.35,10.84,depth,.19,.18)
  for(const u of [21.6,24.5,26.6]) {
    add(m.trunk,new THREE.CylinderGeometry(.12,.21,1.72,9).translate(u,.46,9.21))
    add(m.wood,new THREE.CylinderGeometry(.125,.125,.035,9).translate(u,1.33,9.21))
    solid(half+9.21,-u,.4,.4,1.33)
  }
  for(const u of [end-2.5,end-1.53]) {
    add(m.steelLight,new THREE.CylinderGeometry(.38,.38,1.8,18).translate(u,.52,1.21))
    add(m.steelLight,new THREE.CylinderGeometry(.14,.42,.28,18).translate(u,1.55,1.21))
    solid(half+1.21,-u,.76,.76,1.7)
  }

  // 航拍中的折线女儿墙、屋面分缝、设备间和排风管。
  face(0,0)
  box(tile,0,14.98,-depth+.12,main.d,1.32,.24)
  box(tile,0,15.18,-13.32,main.d,.68,.18)
  for(let i=-3;i<=3;i++) box(m.stone,i*5,14.88,-depth/2,.055,.04,depth-.84)
  for(let i=1;i<=6;i++) box(m.stone,0,14.88,-6.52*i,main.d-.84,.04,.052)
  box(tile,-8,16.52,-depth+5.23,7.24,3.46,5.1)
  box(m.roof,-8,18.28,-depth+5.23,7.52,.15,5.4)
  box(m.recess,-9.75,16.05,-depth+7.84,1.35,2.42,.09)
  for(const x of [-15,-1,5,12]) {
    box(m.steelLight,x,15.47,-depth+3.6,1.73,1.24,5.9)
    box(m.roof,x,15.46,-depth+6.59,1.46,.94,.08)
    for (let k=0;k<7;k++) box(m.steelLight,x,15.05+.13*k,-depth+6.66,1.46,.035,.12)
  }
  // 广场两侧树池、砖带与门廊灯。
  for(const s of [-1,1]) {
    const x=s*18.02
    box(m.brick,x,-.374,10.88,17.6,.085,4.8)
    for(const dz of [-2.4,2.4]) box(m.slabConcrete,x,-.335,10.88+dz,17.75,.18,.16)
    for(const dx of [-8.8,8.8]) box(m.slabConcrete,x+dx,-.335,10.88,.16,.18,4.93)
    box(dark,s*9.74,4.04,11.83,.11,8.88,.11)
    box(metal,s*9.74,8.47,11.83,1.29,.14,.39)
    box(light,s*9.74,8.37,11.83,1.19,.055,.32)
    solid(s*9.74,11.83,.16,.16,8.58)
    for(let i=0;i<2;i++) {
      const u=s*(7.51+i*5.93)
      box(m.acUnit,u,5.35,lip-.55,1.04,1.19,.59)
      for(let j=0;j<11;j++) box(dark,u,4.91+j*.083,lip-.246,.85,.032,.02)
    }
  }
  const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(),createGlazing(probe),panes.length)
  windows.position.z = -depth/2
  windows.rotation.y = -group.rotation.y
  windows.name='canteen1-glazing'
  panes.forEach(({matrix,color},i)=>{
    windows.setMatrixAt(i,matrix)
    windows.setColorAt(i,color)
  })
  windows.receiveShadow=true
  group.add(windows)
  for (const [mat,parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    parts.forEach(g => g.dispose())
  }
}

