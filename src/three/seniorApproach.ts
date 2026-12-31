import * as THREE from 'three'
import { MAP, mapToWorld, rectToWorld } from '../data/campus'
import { seniorBank, SENIOR_DECKS, SENIOR_ENTRY, SENIOR_TREADS, SENIOR_SECTIONS, SENIOR_GARDEN, SENIOR_STAIRS, SENIOR_Y } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { createTextTexture, mulberry32 } from './textures'

// Pale rectangular granite paving, with the same scale and joint positions across deck seams.
function courtyardStone(source: THREE.MeshStandardMaterial) {
  const stone = source.clone()
  stone.color.setHex(0xc7d7ea)
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 pavement;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      pavement=(modelMatrix*vec4(position,1.)).xz;
    `,
      )
    shader.fragmentShader =
      'varying vec2 pavement;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 cell=pavement/vec2(.6,.4);
      float tone=fract(sin(dot(floor(cell),vec2(19.37,71.97)))*3123.8);
      vec2 distanceToEdge=min(fract(cell),1.-fract(cell));
      vec2 joint=smoothstep(vec2(.001),vec2(.009)+fwidth(cell),distanceToEdge);
      float stripe=step(.975,fract((pavement.y+1.2)/6.4));
      diffuseColor.rgb*= (.84+.2*tone)*(.54+.46*joint.x*joint.y)*(1.-stripe*.29);
    `,
      )
  }
  return stone
}

export function buildSeniorApproach(group: THREE.Group, colliders: THREE.Box3[], m: Materials) {
  const stairs = rectToWorld(SENIOR_STAIRS)
  const high = SENIOR_Y
  const rng = mulberry32(162324)
  const paving = courtyardStone(m.stone)

  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    scale = 1,
  ) {
    const mesh = new THREE.Mesh(boxGeometryWorldUV(w, h, d, scale), mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  function block(x: number, z: number, w: number, d: number) {
    colliders.push(
      new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, high/2+1, z), new THREE.Vector3(w, high+2, d)),
    )
  }
  for (const rect of SENIOR_DECKS) {
    const r = rectToWorld(rect)
    box(r.cx, high / 2, r.cz, r.w, high, r.d, m.stone, 2)
    box(r.cx, high + 0.005, r.cz, r.w, 0.01, r.d, paving, 2)
  }
  // The south entrance already has two shallow Blender steps on the landing.
  const risers=Math.round(high/.14)
  for (let i = 0; i < risers; i++) {
    const h = (high * (i + 1)) / risers
    box(stairs.cx, h / 2, stairs.maxZ - ((i + 0.5) * stairs.d) / risers, stairs.w, h, stairs.d / risers, m.stone, 2)
  }


  const unit=MAP.metersPerPixel
  const pos=(x:number,z:number,h:number)=>{
    const p=mapToWorld(x,z)
    return new THREE.Vector3(p.x,h,p.z)
  }
  const garden=new THREE.Group()
  garden.name='高三入口与思远亭'
  group.add(garden)
  const material=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.82})
  const cream=material(0xefe0bd),wood=material(0x5d3023),gold=material(0xcda465)
  const granite=material(0xb4b3ae),edge=material(0x777773)
  const clay=[0xa5432c,0xb34c31,0xbf563b,0xa94232].map(material)
  const parts=new Map<THREE.Material,Map<THREE.BufferGeometry,THREE.Matrix4[]>>()
  const cube=new THREE.BoxGeometry(),tube=new THREE.CylinderGeometry(.5,.5,1,10)
  const leaf=new THREE.SphereGeometry(.5,8,6)
  const up=new THREE.Vector3(0,1,0)
  function add(mat:THREE.Material,p:THREE.Vector3,w:number,h:number,d:number,geo:THREE.BufferGeometry=cube,q=new THREE.Quaternion()){
    if(!parts.has(mat)) parts.set(mat,new Map())
    const batch=parts.get(mat)!
    if(!batch.has(geo)) batch.set(geo,[])
    batch.get(geo)!.push(new THREE.Matrix4().compose(p,q,new THREE.Vector3(w,h,d)))
  }
  function bar(mat:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,d:number,geo:THREE.BufferGeometry=tube){
    const v=b.clone().sub(a)
    add(mat,a.clone().lerp(b,.5),d,v.length(),d,geo,new THREE.Quaternion().setFromUnitVectors(up,v.normalize()))
  }
  // Keep the stair mouth open. Wrap the exposed corner above the two pavilions.
  const stainless=new THREE.MeshStandardMaterial({color:0xd9e0e1,metalness:.78,roughness:.26})
  function terraceRail(x:number,z:number,x1:number,z1:number,sharedStart=false){
    const a=pos(x,z,high+.01),b=pos(x1,z1,high+.01)
    const length=a.distanceTo(b),bays=Math.ceil(length/1.45)
    const at=(t:number,h:number)=>a.clone().lerp(b,t).addScaledVector(up,h)
    for(const [h,d] of [[.13,.036],[.96,.038],[1.14,.064]])
      bar(stainless,at(0,h),at(1,h),d)
    for(let i=sharedStart?1:0;i<=bays;i++){
      const t=i/bays
      add(stainless,at(t,.028),.16,.056,.16,tube)
      add(stainless,at(t,.075),.086,.065,.086,tube)
      bar(stainless,at(t,.05),at(t,1.14),.058)
      add(stainless,at(t,1.14),.067,.067,.067,leaf)
    }
    const divisions=Math.ceil(length/bays/.125)
    for(let i=0;i<bays;i++) for(let j=1;j<divisions;j++){
      const t=(i+j/divisions)/bays
      bar(stainless,at(t,.13),at(t,.96),.019)
    }
    colliders.push(new THREE.Box3().setFromPoints([a,at(1,1.17)]).expandByScalar(.04))
  }
  const eastEdge=SENIOR_ENTRY.x-.42
  const southDeck=SENIOR_DECKS[SENIOR_DECKS.length-1]
  const cornerZ=southDeck.y-.42
  terraceRail(eastEdge,SENIOR_ENTRY.y+SENIOR_ENTRY.h+.25,eastEdge,cornerZ)
  terraceRail(eastEdge,cornerZ,southDeck.x+southDeck.w-.15,cornerZ,true)
  function bed(x:number,z:number,w:number,d:number){
    const p=pos(x+w/2,z+d/2,0)
    const a=seniorBank(x,z),b=seniorBank(x+w,z)
    for(const [mat,offset,thickness] of [[m.stone,-.06,0],[granite,0,.06],[m.grass,.072,.072]] as const){
      const mesh=box(p.x,0,p.z,w*unit,thickness || (a+b)/2,d*unit,mat,2)
      const g=mesh.geometry,v=g.attributes.position
      for(let i=0;i<v.count;i++){
        const h=a+(b-a)*(.5+v.getX(i)/(w*unit))+offset
        v.setY(i,v.getY(i)>0?h:thickness?h-thickness:0)
      }
      g.computeVertexNormals()
    }
    block(p.x,p.z,w*unit,d*unit)
  }
  function hedge(x:number,z:number,w:number,d:number,h:number){
    const p=pos(x+w/2,z+d/2,h)
    add(granite,p,w*unit,.36,d*unit)
    box(p.x,h+.37,p.z,w*unit-.04,.5,d*unit-.04,m.hedge,1.4)
    for(let j=0;j<Math.ceil((w+d)*2);j++)
      add(m.hedge,pos(x+.35+rng()*(w-.7),z+.35+rng()*(d-.7),h+.56),.38,.21+rng()*.15,.4,leaf)
  }
  const {court,path,level,terrace,terraceLevel,side}=SENIOR_GARDEN
  for(const r of [court,path,terrace]){
    const p=rectToWorld(r),floor=r===terrace?terraceLevel:level
    box(p.cx,floor/2,p.cz,p.w,floor,p.d,m.stone,2)
    box(p.cx,floor+.005,p.cz,p.w,.01,p.d,paving,2)
  }
  // Flight edges and planting beds stop at the third landing's garden opening.
  for(const t of SENIOR_TREADS){
    const r=rectToWorld(t),h=t.level
    add(granite,pos(t.x+t.w/2,t.y+t.h/2,h/2),r.w,h,r.d)
    if(!t.landing){
      add(edge,new THREE.Vector3(r.maxX-.012,h-.013,r.cz),.039,.026,r.d)
      for(let j=1;j<4;j++) add(edge,new THREE.Vector3(r.maxX,h-.083,r.minZ+j*r.d/4),.005,.133,.007)
    }else{
      box(r.cx,h+.005,r.cz,r.w,.01,r.d,paving)
      for(const x of [r.minX+.09,r.maxX-.09]) add(edge,new THREE.Vector3(x,h+.012,r.cz),.075,.006,r.d)
    }
  }
  // The long outer wall has a continuous cap, without offsets at the planting bays.
  for(const [x,z,w,d] of [
    [382,1019,56,7],[382,1046,11,6],[397,1046,6,6],
    [382,1052,4,13],[382,1065,21,4],[403,1046,24,23],[427,1046,11,34],
    [384,1069,10,45],[427,1093,11,21],[394,1114,33,4],
  ]) bed(x,z,w,d)
  // Follow the same grade as the stairs. The third landing has an open south edge.
  for(const section of SENIOR_SECTIONS){
    const {x,y,w,h,base,level:upper}=section
    const rise=upper-base
    for(const side of [-1,1]){
      if(side>0 && y+h===path.y && x===path.x) continue
      const boundary=side<0?y:y+h
      const c=pos(x+w/2,boundary+side*1.5,(base+upper)/2)
      block(c.x,c.z,w*unit,3*unit)
      function strip(mat:THREE.Material,bottom:number|null,top:number,depth:number,offset:number){
        const g=boxGeometryWorldUV(w*unit,bottom===null?c.y+top:top-bottom,depth,1.35)
        const p=g.attributes.position
        for(let j=0;j<p.count;j++){
          const grade=c.y-rise*p.getX(j)/(w*unit)
          p.setY(j,p.getY(j)>0?grade+top:bottom===null?0:grade+bottom)
        }
        g.computeVertexNormals()
        const mesh=new THREE.Mesh(g,mat)
        mesh.position.set(c.x,0,c.z+side*offset)
        mesh.receiveShadow=mesh.castShadow=true
        garden.add(mesh)
      }
      strip(m.stone,null,.235,1.02,0)
      strip(granite,.225,.28,.14,-.45)
      strip(m.hedge,.23,.79,.86,.065)
      for(let j=0;j<w*13;j++){
        const t=rng(),z=boundary+side*(.64+rng()*2.04)
        add(m.hedge,pos(x+w*t,z,upper-rise*t+.765),.23,.115+rng()*.09,.24,leaf)
      }
    }
  }
  // Paired bins sit outside the clear width of the first tread.
  const bin=pos(439,1027,0)
  for(const side of [-1,1]){
    const p=bin.clone().add(new THREE.Vector3(0,.47,side*.254))
    add(material(side<0?0xd9a238:0x21948e),p,.39,.69,.46)
    add(m.steelDark,p.clone().add(new THREE.Vector3(.2,.22,0)),.018,.113,.31)
    add(m.steelLight,p.clone().add(new THREE.Vector3(0,.51,0)),.57,.044,.51)
    add(cream,p.clone().add(new THREE.Vector3(.199,-.045,0)),.019,.14,.14,cube,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/4))
  }
  for(const z of [-.51,0,.51]) add(m.steelLight,bin.clone().add(new THREE.Vector3(0,.5,z)),.055,1,.05)
  block(bin.x,bin.z,.5,1.06)
  // The upper garden opens only to the third landing. The lower plaza opens east.
  function border(x:number,z:number,w:number,d:number,h:number){
    hedge(x,z,w,d,h)
    const p=pos(x+w/2,z+d/2,h)
    block(p.x,p.z,w*unit,d*unit)
  }
  for(const r of [court,terrace]){
    const east=r.x+r.w,south=r.y+r.h,h=r===court?level:terraceLevel
    border(r.x,r.y,1.2,r.h,h)
    border(r.x+1.2,south-1.2,r.w-1.2,1.2,h)
    if(r===court){
      border(east-1.2,r.y,1.2,r.h-1.2,h)
      border(r.x+1.2,r.y,path.x-r.x-1.2,1.2,h)
      border(path.x+path.w,r.y,east-path.x-path.w-1.2,1.2,h)
    }else{
      border(r.x+1.2,r.y,r.w-2.4,1.2,h)
      border(east-1.2,r.y,1.2,side.y-r.y,h)
      border(east-1.2,side.y+side.h,1.2,south-side.y-side.h-1.2,h)
      for(const x of [r.x+3,east-3]) add(edge,pos(x,r.y+r.h/2,h+.012),.07,.005,(r.h-6)*unit)
      for(const z of [r.y+3,south-3]) add(edge,pos(r.x+r.w/2,z,h+.012),(r.w-6)*unit,.005,.07)
    }
  }
  for(const z of [1095,1100,1105,1110]) add(m.hedge,pos(429,z,1.34),1.34,1.13,1.3,leaf)
  // Cycads with arching pinnate fronds along the stair borders.
  const greens=[0x31562c,0x507638,0x739748].map(material)
  for(const [x,z] of [[436,1047],[433,1023],[420,1047],[403,1023],[389,1048],[401,1050],[404,1058],[384,1064],[391,1080],[430,1077],[390,1105],[430,1097]]){
    const y=seniorBank(x,z)+.04
    const crown=pos(x,z,y+1.05)
    bar(wood,pos(x,z,y),crown,.23)
    for(let i=0;i<15;i++){
      const angle=i*2.4,dir=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle))
      const cross=new THREE.Vector3(-dir.z,0,dir.x)
      const at=(t:number)=>crown.clone().addScaledVector(dir,t*(.76+.27*(i%3))).addScaledVector(up,t*(1.74-.43*(i%3))-1.13*t*t)
      for(let j=1;j<=9;j++){
        const t=j/9,p=at(t)
        bar(greens[0],at(t-1/9),p,.018)
        for(const s of [-1,1]) bar(greens[i%3],p,at(t+.14).addScaledVector(cross,s*.27*Math.sin(t*2.9)),.065,leaf)
      }
    }
  }
  function pavilion(cx:number,cy:number,height:number,named:boolean){
    const center=pos(cx,cy,height)
    const local=(x:number,y:number,z:number)=>center.clone().add(new THREE.Vector3(x,y,z))
    const timber=(x:number,y:number,z:number,w:number,h:number,d:number,mat=cream)=>add(mat,local(x,y,z),w,h,d)
    for(const s of [-1,1]){
      for(const t of [-1,1]){
        const x=1.48*s,z=1.48*t
        timber(x,1.46,z,.235,2.92,.235)
        timber(x,.16,z,.33,.32,.33,granite)
        for(const h of [2.47,2.61]) timber(x,h,z,.38,.105,.38)
        block(center.x+x,center.z+z,.26,.26)
        if(named && t<0){
          timber(x,1.62,z-.129,.195,1.55,.035,wood)
          for(const k of [-1,1]) timber(x+k*.084,1.62,z-.149,.006,1.52,.007,gold)
        }
      }
      timber(0,2.7,s*1.48,3.78,.19,.18)
      timber(s*1.48,2.7,0,.18,.19,3.78)
      timber(0,2.91,s*2.08,4.25,.16,.12)
      timber(s*2.08,2.91,0,.12,.16,4.25)
    }
    // Leave the centre aisle open between the benches.
    for(const s of [-1,1]){
      const seat=(u:number,y:number,v:number)=>local(s*v,y,u)
      add(cream,seat(0,.44,1.39),.42,.105,2.94)
      for(const u of [-1.1,0,1.1]) add(granite,seat(u,.22,1.39),.18,.44,.15)
      for(let i=-7;i<=7;i++) bar(cream,seat(i*.18,.47,1.51),seat(i*.18,.91,1.65),.047,cube)
      bar(cream,seat(-1.48,.91,1.65),seat(1.48,.91,1.65),.094,cube)
      block(center.x+s*1.39,center.z,.42,2.94)
    }
    timber(0,2.96,0,4.24,.1,4.24)
    // Four pitched faces, half-round tile courses and capped hip ridges.
    const roof=new THREE.ConeGeometry(2.14*Math.SQRT2,1.04,4,1,false,Math.PI/4)
    add(clay[0],local(0,3.53,0),1,1,1,roof)
    for(let f=0;f<4;f++){
      const point=(u:number,t:number)=>local(u,3.015+t*1.04,2.14*(1-t)).sub(center).applyAxisAngle(up,f*Math.PI/2).add(center)
      for(let i=-13;i<=13;i++){
        const u=i*.155,limit=1-Math.abs(u)/2.14
        for(let k=0;k<limit*10;k++){
          const a=point(u,k/10),b=point(u,Math.min(limit,(k+1)/10+.009))
          bar(clay[Math.floor(rng()*clay.length)],a,b,.148)
          bar(clay[2],a,a.clone().lerp(b,.12),.161)
        }
      }
      for(let i=0;i<14;i++){
        const ridge=(t:number)=>point(2.14*(1-t),t).addScaledVector(up,.074)
        bar(clay[2],ridge(i/14),ridge((i+1)/14+.004),.205)
      }
    }
    if(!named) return
    timber(0,2.59,-1.68,1.42,.46,.085,wood)
    for(const s of [-1,1]) timber(0,2.59+s*.203,-1.728,1.37,.012,.01,gold)
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.22,.36),new THREE.MeshBasicMaterial({
      map:createTextTexture('亭 远 思',{color:'#91b780',background:'#522b20',height:160,padding:12})}))
    sign.position.copy(local(0,2.59,-1.73))
    sign.rotation.y=Math.PI
    garden.add(sign)

  }
  pavilion(395,1058,level,true)
  pavilion(419,1077,terraceLevel,false)
  for(const [mat,shapes] of parts) for(const [shape,list] of shapes){
    const mesh=new THREE.InstancedMesh(shape,mat,list.length)
    list.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    mesh.receiveShadow=mesh.castShadow=true
    garden.add(mesh)
  }
}
