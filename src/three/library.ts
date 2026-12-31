import { loadTextureWithRetry } from './textures'
import * as THREE from 'three'
import { galleryBuilder } from './gallery'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildings, rectToWorld } from '../data/campus'
import { LIBRARY_ENTRY, LIBRARY_TERRACE } from '../data/terrain'
import { createGlazing, finishWall } from './facadeMaterials'
import { boxGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { assetUrl, createTextTexture, mulberry32 } from './textures'

// 东立面整幅玻璃后的幕帘跨越小窗格，首层透出暗室和沿进深排列的灯管。
function libraryCurtainWall(probe:THREE.Texture) {
  const mat=new THREE.MeshStandardMaterial({map:probe,roughness:.26,metalness:.09})
  mat.customProgramCacheKey=()=> 'library-east'
  mat.onBeforeCompile=shader=>{
    const vars='varying vec3 eyeRay, pane; varying vec2 paneUv, facade;\n'
    shader.vertexShader=vars+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 local=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 v=cameraPosition-(modelMatrix*vec4(local,1.)).xyz;
      eyeRay=vec3(-v.z,v.y,v.x);
      pane=instanceColor;
      paneUv=position.xy+.5;
      facade=vec2(-local.z,local.y);
    `)
    shader.fragmentShader=vars+shader.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
      vec2 ray=eyeRay.xy/max(.08,abs(eyeRay.z));
      float seed=pane.r;
      vec2 uv=paneUv;
      vec2 border=min(uv,1.-uv);
      float seal=smoothstep(.005,.024,min(border.x,border.y*4.));
      float row=fract(uv.y*pane.b);
      float dirt=.87+.13*smoothstep(.0,.16,min(row,1.-row));
      vec2 mirror=.5+vec2(-.30,.30)*(facade/30.-vec2(0.,.167)-ray);
      mirror+=.003*vec2(seed-.5,sin(uv.x*3.14)*cos(row*3.14));
      float cutoff=1.-smoothstep(.41,.5,max(abs(mirror.x-.5),abs(mirror.y-.5)));
      vec3 env=texture2D(map,.5+.5*clamp(mirror,.015,.985)).rgb;
      env=mix(vec3(.17,.21,.24),env,cutoff);
      float fresnel=pow(1.-abs(normalize(eyeRay).z),3.);
      vec3 behind=vec3(.019,.027,.031)*(.58+seed*.45);
      if(pane.g>.5){
        vec2 p=facade-.24*ray;
        float phase=p.x*39.+sin(p.x*3.)+seed*1.8+.1*sin(p.y*1.7);
        float folds=.71+.19*sin(phase)+.1*sin(2.*phase+.6);
        float gap=abs(facade.x)<3.5 ? abs(p.x)-.28 : abs(uv.x-.51-.16*ray.x)-max(0.,seed-.69)*.7;
        float cloth=smoothstep(-.01,.015,gap+.008*sin(p.y*3.));
        behind=mix(behind,mix(vec3(.18,.18,.175),vec3(.37,.344,.31),seed)*folds,cloth);
        behind*=.67+.33*smoothstep(0.,.17,border.y);
      }else{
        float depth=(4.36-facade.y)/max(.04,-ray.y);
        if(ray.y<-.04 && depth>.2 && depth<12.){
          vec2 light=abs(fract(vec2((facade.x-depth*ray.x)/2.65,depth/2.8))-.5);
          float lamp=(1.-smoothstep(.18,.21,light.x))*(1.-smoothstep(.021,.064,light.y));
          totalEmissiveRadiance+=vec3(.62,.59,.42)*lamp*seal;
        }
      }
      diffuseColor.rgb=behind*seal*dirt;
      totalEmissiveRadiance+=env*(.048+.34*fresnel)*seal*dirt;
    `)
  }
  return mat
}

// 东门正对行政楼。在正立面局部坐标中，X 向北、Z 向东。
export function buildLibrary(root: THREE.Group, m: Materials, colliders: THREE.Box3[], manager: THREE.LoadingManager) {
  const def=buildings.find(b=>b.id==='library')!
  const r=rectToWorld(def.volumes[0].rect)
  const {height:base,width,run,steps,landing}=LIBRARY_ENTRY
  const g=new THREE.Group()
  g.name='blender-library'
  g.position.set(r.cx,base+LIBRARY_TERRACE,r.cz)
  root.add(g)
  const tile=finishWall(m.tile,6.15,false)
  tile.color.setHex(0xf6f6f2)
  const band=new THREE.MeshStandardMaterial({color:0x9daec2})
  const alloy=new THREE.MeshStandardMaterial({color:0xbac0bc,roughness:.35,metalness:.35})
  const shade=new THREE.MeshStandardMaterial({color:0x254e60,roughness:.29,metalness:.23})
  const frost=new THREE.MeshStandardMaterial({color:0xb4c2c6,roughness:.42})
  const vault=galleryBuilder(g,alloy,rod)
  const frame=new THREE.MeshStandardMaterial({color:0xd7d5c9,roughness:.37,metalness:.29,emissive:0x191815})
  const cover=new THREE.MeshStandardMaterial({color:0xeee9da,side:THREE.DoubleSide,roughness:.55})
  const probe=loadTextureWithRetry(manager,assetUrl('reflections/library.webp'),'#3a4a54')
  probe.colorSpace=THREE.SRGBColorSpace
  const glass=createGlazing(probe)
  const curtainWall=libraryCurtainWall(probe)
  const eastColors:THREE.Color[]=[]
  const rng=mulberry32(429)
  const walls:THREE.BufferGeometry[]=[]
  const batches=new Map<THREE.Material,THREE.Matrix4[]>()
  const colors:THREE.Color[]=[]
  const half=r.d/2, depth=r.w, roof=def.volumes[0].height
  const axis=new THREE.Vector3(0,1,0)
  let angle=Math.PI/2
  const origin=new THREE.Vector3(depth/2,0,0)
  function pt(x:number,y:number,z:number) {
    return new THREE.Vector3(x,y,z).applyAxisAngle(axis,angle).add(origin)
  }
  function instance(mat:THREE.Material,matrix:THREE.Matrix4) {
    if(!batches.has(mat)) batches.set(mat,[])
    batches.get(mat)!.push(matrix)
  }
  function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const matrix=new THREE.Matrix4().makeRotationY(angle).setPosition(pt(x,y,z))
    if(mat===tile) walls.push(boxGeometryWorldUV(w,h,d,1.18).applyMatrix4(matrix))
    else instance(mat,matrix.scale(new THREE.Vector3(w,h,d)))
  }
  function rod(mat:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,t:number) {
    const dir=b.clone().sub(a)
    const matrix=new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(axis,dir.clone().normalize()))
    instance(mat,matrix.scale(new THREE.Vector3(t,dir.length(),t)).setPosition(a.clone().lerp(b,.5)))
  }
  function glazing(x:number,y:number,z:number,w:number,h:number,cols:number,rows:number,curtains=false) {
    box(m.recess,x,y,z-.045,w,.001+h,.08)
    const east=angle===Math.PI/2 && z===-.43
    for(let j=0;j<cols;j++){
      const u=x-w/2+(j+.5)*w/cols
      box(east?curtainWall:glass,u,y,z,w/cols,h,1)
      if(east){
        eastColors.push(new THREE.Color(.28+.66*rng(),curtains?1:0,rows))
        // 铝合金开启扇的内框和上悬窗横边。
        if(cols===3) for(const k of (curtains?[2,3]:[0,1])){
          const v=y-h/2+(k+.5)*h/rows
          for(const s of [-1,1]){
            box(alloy,u+s*(w/cols/2-.07),v,z+.092,.034,h/rows-.12,.04)
            box(alloy,u,v+s*(h/rows/2-.067),z+.092,w/cols-.11,.034,.04)
          }
          box(m.steelDark,u,v-h/rows/2+.096,z+.123,.13,.029,.036)
        }
      }else colors.push(new THREE.Color(.35+.62*rng(),curtains?1:0,0))
    }
    for(let j=0;j<=cols;j++) box(alloy,x-w/2+j*w/cols,y,z+.045,.058,h+.06,.093)
    for(let j=0;j<=rows;j++) box(alloy,x,y-h/2+j*h/rows,z+.053,w,.055,.107)
  }

  // 东面中央双开间，左右各四组细窗。竖肋伸出女儿墙并带斜切顶。
  const door=def.entrance!.width
  const core=2*half-4.6
  box(tile,0,roof/2,-(depth+7)/2,core,roof,depth-7)
  box(tile,0,(roof+3.84)/2,-3.8,core,roof-3.84,6.4)
  for(const s of [-1,1]){
    box(tile,s*(core+door)/4,1.92,-3.8,(core-door)/2,3.84,6.4)
    box(tile,s*(half-1.15),roof/2,-3.75,2.3,roof,6.3)
    box(tile,s*(half-1.15),roof/2,3.75-depth,2.3,roof,6.3)
  }
  const pitch=(half-.35)/5
  for(const s of [-1,1]){
    for(let j=1;j<=5;j++){
      const x=s*j*pitch
      box(tile,x,roof/2,-.37,.69,roof,1.19)
      const fin=boxGeometryWorldUV(.69,1,3.85,1.18)
      const p=fin.attributes.position
      for(let k=0;k<p.count;k++) if(p.getY(k)>0) p.setY(k,.57+(1.925-p.getZ(k))*.34)
      fin.computeVertexNormals()
      walls.push(fin.rotateY(angle).translate(...pt(x,roof+.5,-1.7).toArray()))
      if(j===5) continue
      const u=x+s*pitch/2,w=pitch-.66
      for(let level=0;level<3;level++){
        const bottom=.84+level*6.1
        glazing(u,bottom+2.94,-.43,w,5.88,3,7,level>0)
        box(frost,u,bottom+5.34,-.414,w,1.06,.02)
        box(alloy,u,bottom-.09,-.36,w,.15,.24)
      }
    }
  }
  glazing(0,12.56,-.43,2*pitch-.66,12.7,6,8,true)
  for(const y of [8,18.15]) box(frost,0,y,-.414,2*pitch-.66,1.5,.018)
  box(tile,0,19.28,-.31,2*half,.58,.59)
  for(const s of [-1,1]) box(tile,s*(half+pitch)/2,.39,-.32,half-pitch,.83,.6)
  // 门头、缩拢的通花金属门、门内灯带。
  box(tile,0,5.03,-.28,2*pitch,2.4,.63)
  box(m.recess,0,1.93,-6.88,door,3.86,.12)
  box(m.stone,0,.014,-3.45,door,.026,6.9)
  box(m.slabConcrete,0,3.18,-3.52,door,.18,6.9)
  const light=new THREE.MeshStandardMaterial({emissive:0xc4d1c7})
  for(const s of [-1,1]){
    box(tile,s*(pitch+door/2)/2,1.92,-.28,pitch-door/2,3.84,.63)
    box(m.steelDark,s*1.77,1.45,-.14,.61,2.9,.25)
    for(let k=0;k<9;k++) box(alloy,s*(1.5+k*.069),1.45,0,.021,2.9,.055)
    for(const y of [.97,1.77,2.84]) box(alloy,s*1.77,y,.02,.63,.094,.07)
    box(m.steelDark,s*3.21,2.45,.13,.14,.46,.16)
    box(cover,s*3.21,2.49,.19,.115,.3,.085)
    for(let j=0;j<4;j++) {
      box(light,s*.95,3.06,-1.6-j*1.58,.98,.058,.115)
      box(m.steelDark,s*2.02,1.54,-1.5-j*1.52,.14,3.08,.095)
      box(band,s*2.02,1.03,-.84-j*1.52,.08,1.97,1.21)
    }
    box(m.doorGlass,s*.74,1.3,-6.75,1.42,2.6,.04)
    box(alloy,s*.08,1.22,-6.68,.034,.62,.045)
    box(m.steelDark,s*2.7,2.02,.09,.91,.57,.055)
    box(frost,s*2.7,2.02,.128,.86,.52,.018)
    for(let k=0;k<4;k++) box(shade,s*2.7,2.16-k*.089,.142,.64,.032,.016)
    // 门旁活动展架，保留色块及金属撑脚，未猜测海报文字。
    const x=s*2.54
    for(const dx of [-.43,.43]) box(alloy,x+dx,.87,.68,.037,1.74,.036)
    box(cover,x,.91,.68,1.05,1.57,.045)
    box(s>0?shade:m.gateRed,x,1.33,.713,.99,.66,.018)
    for(let k=0;k<6;k++) box(band,x,.88-k*.109,.716,.81-k*.04,.043,.02)
  }
  box(m.steelDark,0,3.36,-.09,door,.95,.08)
  for(let k=-21;k<=21;k++) box(alloy,k*.098,3.36,-.03,.024,.96,.04)
  for(const y of [2.91,3.18,3.74]) box(alloy,0,y,.005,door,.046,.08)
  for(const [i,char] of Array.from('图书馆').entries()){
    const map=createTextTexture(char,{height:256,padding:8,color:'#e3b668',fontFamily:'KaiTi, Microsoft YaHei, sans-serif'})
    const label=new THREE.Mesh(new THREE.PlaneGeometry(.8,.8),new THREE.MeshStandardMaterial({map,alphaTest:.42,metalness:.23}))
    label.rotation.y=angle
    label.position.copy(pt((i-1)*1.32,4.57,.12))
    label.castShadow=true
    g.add(label)
  }

  // 正门白色网架，八跨三进。上弦托分块面板，下弦结点由四根斜腹杆连接。
  const enamel=new THREE.MeshStandardMaterial({color:0xe9e6d7,roughness:.51,emissive:0x403d35})
  const fitting=new THREE.MeshStandardMaterial({color:0x817d73,metalness:.43,roughness:.46})
  const pin=new THREE.SphereGeometry(.074,8,6)
  const nodes=new THREE.InstancedMesh(pin,fitting,60)
  let count=0
  function joint(p:THREE.Vector3) {
    nodes.setMatrixAt(count++,new THREE.Matrix4().setPosition(p))
  }
  const dx=1.78,dz=1.58,back=.31
  const top=(i:number,j:number)=>pt((i-4)*dx,6.12-.036*j,j*dz+back)
  const low=(i:number,j:number)=>pt((i-3.5)*dx,5.3-.036*j,(j+.5)*dz+back)
  box(enamel,0,6.17,0,14.24,.06,.62)
  for(let i=0;i<=8;i++) for(let j=0;j<=3;j++) {
    const p=top(i,j)
    joint(p)
    if(i<8) rod(frame,p,top(i+1,j),.09)
    if(j<3) rod(frame,p,top(i,j+1),.087)
    if(i===8 || j===3) continue
    const q=low(i,j)
    joint(q)
    for(const a of [i,i+1]) for(const b of [j,j+1]) rod(frame,q,top(a,b),.049)
    if(i<7) rod(frame,q,low(i+1,j),.063)
    if(j<2) rod(frame,q,low(i,j+1),.06)
    const x=(i-3.5)*dx,z=(j+.5)*dz+back
    box(enamel,x,6.17-j*.036,z,dx-.018,.056,dz-.018)
    for(const k of [-1,0,1]) box(frame,x,6.113-j*.036,z+k*dz/4,dx,.028,.041)
    box(frame,x,6.218-j*.036,z,.039,.047,dz)
  }
  g.add(nodes)
  box(frame,0,6,5.05,14.43,.18,.15)
  for(const s of [-1,1]){
    const x=s*pitch
    box(frame,x,8.13,.25,.32,.49,.12)
    box(fitting,x,8.13,.36,.125,.24,.21)
    rod(frame,pt(x,8.13,.37),top(4+s*2,3),.079)
    rod(frame,pt(x,8.13,.37),top(4+s*2,2),.051)
    for(const j of [1,2]) {
      const u=s*pitch*j
      box(frame,u,5.69,.26,.33,.87,.16)
      rod(frame,pt(u,5.37,.3),low(s<0?4-j:3+j,0),.103)
    }
  }

  // 面向门口左手为架空折廊，右手为沿北翼下降的有顶通道。
  const {galleryEnd:end,southDepth,northDepth}=LIBRARY_ENTRY
  const start=width/2, span=end-start
  const drop=(u:number)=>-base*(u-start)/span
  function barrier(a:THREE.Vector3,b:THREE.Vector3) {
    const n=Math.ceil(a.distanceTo(b)/1.68)
    for(let j=0;j<=n;j++){
      const p=a.clone().lerp(b,j/n)
      rod(m.steelLight,p,p.clone().addScaledVector(axis,1.08),.061)
    }
    for(const h of [.3,.55,.8,1.08]) rod(m.steelLight,a.clone().addScaledVector(axis,h),
      b.clone().addScaledVector(axis,h),h>1?.069:.041)
  }
  function column(x:number,z:number,y:number,from:number) {
    box(alloy,x,(from+y)/2,z,.117,y-from,.117)
    box(fitting,x,from+.07,z,.185,.14,.185)
    const center=pt(x,(from+y)/2,z).add(g.position)
    colliders.push(new THREE.Box3().setFromCenterAndSize(center,new THREE.Vector3(.14,y-from,.14)))
  }

  // 北廊以坡面接地，入口侧空出完整净宽。
  const slope=Math.atan2(base,span)
  const rampLength=Math.hypot(span,base)
  const ramp=new THREE.Mesh(boxGeometryWorldUV(rampLength,.2,northDepth,2.5),m.concrete)
  ramp.rotation.order='YXZ'
  ramp.rotation.y=angle
  ramp.rotation.z=-slope
  ramp.position.copy(pt((start+end)/2,-base/2-.1,northDepth/2))
  ramp.receiveShadow=true
  g.add(ramp)
  for(let i=1;i<36;i++){
    const u=start+span*i/36
    box(m.stone,u,drop(u)+.004,2.29,i%6===0?.035:.014,.009,3.52)
  }
  for(const z of [.52,northDepth-.15]) {
    const p=pt(start,0,z),q=pt(end,-base,z)
    barrier(p,q)
    rod(alloy,p,q,.12)
  }
  vault((u,v,h)=>pt(start+u,2.92+drop(start+u)+h,2.29+v),span,3.62,12)
  for(let i=0;i<=6;i++){
    const u=start+span*i/6
    for(const z of [.52,4.08]) column(u,z,drop(u)+2.94,drop(u))
  }
  // 南廊先从门边向前，再沿平台外侧折向南。
  const southMid=southDepth-1.77
  box(tile,-start-span/2,-.17,southDepth/2,span,.32,southDepth)
  const deck=new THREE.Mesh(boxGeometryWorldUV(span,.022,southDepth,2.5),m.concrete)
  deck.position.copy(pt(-start-span/2,-.011,southDepth/2))
  deck.rotation.y=angle
  deck.receiveShadow=true
  g.add(deck)
  for(let i=1;i<12;i++) box(m.stone,-start-span*i/12,.003,southDepth/2,.012,.006,southDepth)
  for(let i=1;i<7;i++) box(m.stone,-start-span/2,.004,southDepth*i/7,span,.006,.012)
  for(let i=0;i<=5;i++){
    const u=-start-i*span/5
    for(const z of [.63,southDepth-.2]) column(u,z,-.3,-base)
    box(tile,u,-.45,southDepth/2,.22,.23,southDepth)
  }
  const turn=5.13
  vault((u,v,h)=>pt(-start-1.75+v,2.91+h,.28+u),turn-.28,3.36,4)
  vault((u,v,h)=>pt(-start-u,2.91+h,southMid+v),span,3.5,12)
  for(let i=0;i<=6;i++){
    const u=-start-i*span/6
    for(const z of [turn,southDepth-.12]) {
      if(i===1 && z===turn) continue
      column(u,z,2.94,0)
    }
  }
  for(const x of [-start-.1,-start-3.42]) column(x,.49,2.98,0)
  barrier(pt(-start,0,southDepth-.12),pt(-end,0,southDepth-.12))
  barrier(pt(-end,0,southDepth-.12),pt(-end,0,.45))
  barrier(pt(start,0,4.1),pt(start,0,landing))
  for(const s of [-1,1]) {
    const x=s*(start-.16)
    barrier(pt(x,0,landing),pt(x,-base,landing+run))
  }
  for(let i=1;i<=steps;i++) box(m.slabConcrete,0,-base+i*base/steps-.028,
    landing+run*(1-(i-1)/steps),width,.052,.045)

  // 南北端部凸出两组楼梯窗，中间窗墙后退，蓝灰腰线绕过转角。
  for(const side of [-1,1]){
    angle=side>0?Math.PI:0
    origin.set(0,0,-side*half)
    const tower=depth/2-6
    for(const s of [-1,1]){
      const x=s*tower
      box(tile,x,roof/2,-1.18,5.6,roof,2.36)
      glazing(x,9.44,.1,2.12,17.55,2,14)
      for(const y of [5.8,11.9,18]){
        box(band,x,y,.02,5.62,.61,.06)
        for(const k of [-1,1]) box(band,x+k*2.8,y,-1.14,.06,.61,2.34)
      }
      box(tile,x,roof+.82,-.12,5.62,1.65,.24)
      for(const k of [-1,1]) box(tile,x+k*2.7,roof+.82,-1.39,.2,1.65,2.58)
    }
    for(const y of [5.8,11.9,18]){
      box(band,0,y,-2.287,depth-.56,.61,.05)
      for(const s of [-1,1]) box(band,s*(depth/2-1.91),y,.01,2.62,.61,.06)
    }
    for(let i=-1;i<=1;i++) {
      for(let j=0;j<3;j++){
        glazing(i*6.12,3.5+j*6.1,-2.18,5.28,3.55,4,3)
        box(m.slabConcrete,i*6.12,1.67+j*6.1,-2.13,5.5,.12,.37)
      }
      box(tile,i*6.12-2.94,9.7,-2.14,.31,19.4,.36)
    }
  }
  // 西侧球场方向的背墙按航拍可见的重复竖肋推算窗格。
  angle=-Math.PI/2
  origin.set(-depth/2,0,0)
  for(let i=-5;i<=5;i++){
    const x=i*3.32
    box(tile,x,10.4,.32,.37,20.8,.72)
    if(i===5) continue
    for(let j=0;j<3;j++) glazing(x+1.66,3.35+6.1*j,.11,2.9,4.74,3,5)
  }

  // 屋面设备间、条形通风窗和三角分片球顶。
  angle=0
  origin.set(0,0,0)
  const roofSurface=m.concrete.clone()
  roofSurface.color.setHex(0xa49c90)
  const terrace=new THREE.Mesh(boxGeometryWorldUV(depth-.65,.08,2*half-4.6,4.7),roofSurface)
  terrace.position.y=roof+.04
  terrace.receiveShadow=true
  g.add(terrace)
  for(let i=-3;i<=3;i++){
    box(m.stone,i*4.85,roof+.086,0,.028,.012,2*half-4.6)
    box(m.stone,0,roof+.087,i*4.85,depth-1.5,.012,.028)
  }
  for(const s of [-1,1]){
    box(tile,s*(depth/2-.83),roof+.56,0,.26,1.12,2*half-4.6)
    box(tile,0,roof+.56,s*(half-2.45),depth-1.42,1.12,.3)
    for(let i=0;i<4;i++){
      const x=6.25+i*1.45
      box(m.acUnit,x,roof+.53,s*2.1,1.12,.95,.74)
      box(m.steelDark,x,roof+.54,s*2.48,.91,.68,.04)
      for(let j=-3;j<=3;j++) box(alloy,x,roof+.54+j*.09,s*2.51,.9,.026,.03)
    }
  }
  box(tile,0,roof+1.67,0,10.8,3.34,10.8)
  box(m.slabConcrete,0,roof+3.42,0,11.4,.21,11.4)
  for(let j=0;j<4;j++){
    angle=j*Math.PI/2
    glazing(0,roof+2.25,5.5,9.2,1.12,10,1)
  }
  angle=0
  const center=roof+4.02
  const baseRing=new THREE.Mesh(new THREE.CylinderGeometry(4.7,4.7,.5,48),m.steelDark)
  baseRing.position.y=center-.25
  g.add(baseRing)
  const sphere=new THREE.IcosahedronGeometry(4.68,5)
  const points=sphere.attributes.position
  const faces:THREE.Vector3[]=[]
  // 沿赤道裁切三角面，保留与环形基座相交的边。
  for(let i=0;i<points.count;i+=3){
    const tri=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(points,i+k))
    const poly:THREE.Vector3[]=[]
    for(let k=0;k<3;k++){
      const a=tri[k],b=tri[(k+1)%3]
      if(a.y>=0) poly.push(a)
      if(a.y*b.y<0) poly.push(a.clone().lerp(b,a.y/(a.y-b.y)))
    }
    for(let j=2;j<poly.length;j++) faces.push(poly[0],poly[j-1],poly[j])
  }
  sphere.dispose()
  const dome=new THREE.BufferGeometry().setFromPoints(faces)
  dome.computeVertexNormals()
  const vertices=dome.attributes.position
  const shades=[]
  for(let i=0;i<vertices.count;i+=3){
    const v=.76+.24*rng()
    for(let j=0;j<3;j++) shades.push(v,v,v)
  }
  dome.setAttribute('color',new THREE.Float32BufferAttribute(shades,3))
  const shell=new THREE.Mesh(dome,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.57}))
  shell.position.y=center
  shell.castShadow=shell.receiveShadow=true
  const seams=new THREE.LineSegments(new THREE.EdgesGeometry(dome,.1),new THREE.LineBasicMaterial({color:0x505963}))
  shell.add(seams)
  g.add(shell)

  const facade=new THREE.Mesh(mergeGeometries(walls),tile)
  facade.castShadow=facade.receiveShadow=true
  g.add(facade)
  walls.forEach(w=>w.dispose())
  for(const [mat,matrices] of batches){
    const glazing=mat===glass || mat===curtainWall
    const mesh=new THREE.InstancedMesh(glazing?new THREE.PlaneGeometry():new THREE.BoxGeometry(),mat,matrices.length)
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    if(glazing) (mat===glass?colors:eastColors).forEach((color,i)=>mesh.setColorAt(i,color))
    mesh.castShadow=!glazing
    mesh.receiveShadow=true
    g.add(mesh)
  }
  for(const s of [-1,1]){
    colliders.push(new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(r.maxX+landing+run/2,LIBRARY_TERRACE+base/2,r.cz+s*(width/2-.16)),
      new THREE.Vector3(run,base+1,.1)))
  }
}
