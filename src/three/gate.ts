import { gateApproach, MAP } from '../data/campus'
import * as THREE from 'three'
import { assetUrl, mulberry32 } from './textures'
import type { Materials } from './materials'

// Gate-local geometry uses the opening centre as the origin. Positive X is
// the observer's right when standing outside the school.
export function finishGate(model: THREE.Group, m: Materials, manager: THREE.LoadingManager, colliders: THREE.Box3[]) {
  const probe = new THREE.TextureLoader(manager).load(assetUrl('reflections/se-gate.webp'))
  probe.colorSpace = THREE.SRGBColorSpace
  const glazing = new THREE.MeshStandardMaterial({map:probe,metalness:.32,roughness:.18})
  glazing.onBeforeCompile = shader => {
    const vars='varying vec3 gateView, gatePoint, gateNormal;\n'
    shader.vertexShader = vars+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      gatePoint=position;
      gateNormal=normal;
      gateView=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader = vars+shader.fragmentShader.replace('#include <map_fragment>',`
      bool west=gateNormal.x<-.5;
      vec2 ray=vec2(west?gateView.z:gateView.x,gateView.y)/max(.2,dot(gateNormal,gateView));
      vec2 uv=clamp(.5+vec2(.29,-.29)*ray,.02,.98);
      vec3 reflection=texture2D(map,.5*(uv+(west?vec2(1.,0.):vec2(0.,1.)))).rgb;
      float u=west?gatePoint.z:gatePoint.x;
      float shade=.5+.5*cos(44.*(u-.23*ray.x));
      vec3 room=vec3(.022,.029,.032)+shade*.009;
      float fresnel=pow(1.-abs(dot(normalize(gateView),gateNormal)),3.);
      diffuseColor.rgb=room+reflection*(.23+.55*fresnel)*vec3(.72,.82,.84);
    `)
  }
  const stone=m.gateRed.clone()
  stone.color.setHex(0x6f3433)
  stone.roughness=.52
  const porcelain=m.gateCream.clone()
  porcelain.color.setHex(0xd9d5cc)
  for (const mat of [stone,porcelain]) {
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 gatePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ngatePos=position;')
      shader.fragmentShader='varying vec3 gatePos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float x=gatePos.x+gatePos.z;
        float y=gatePos.y;
        float streak=sin(x*33.+.4*sin(3.*y))*sin(x*7.)+.7*cos(x*72.);
        float grain=fract(sin(dot(floor(vec2(x,y)*190.),vec2(31.48,51.7)))*3678.);
        float edge=exp(-y*2.)+.35*exp(-abs(y-8.21)*3.);
        diffuseColor.rgb*=(.95+.025*streak+.055*grain+.02*sin(4.*x+1.2*y))*(1.-.36*edge);
      `)
    }
  }
  model.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return
    if (o.material.name==='gateGlazing') o.material=glazing
    else if(o.material===m.gateRed) o.material=stone
    else if(o.material===m.gateCream || o.material.name==='gatePorcelain') o.material=porcelain
  })

  // Etched marks are deliberately indistinct. Award names cannot be read in the reference.
  const rng=mulberry32(260201)
  const atlas=document.createElement('canvas')
  atlas.width=1024
  atlas.height=512
  const ctx=atlas.getContext('2d')!
  const labels = [[-10.78,6.18,.78,1.58,.52]]
  for(let i=0;i<12;i++) labels.push([-10.78+(i%4-1.5)*1.36,5.32-.80*Math.floor(i/4),.78,1.18,.56])
  for(let i=0;i<2;i++) labels.push([11.73+i*.94,2.31,2.08,.81,.59])
  const map=new THREE.CanvasTexture(atlas)
  map.anisotropy=8
  map.colorSpace=THREE.SRGBColorSpace
  const ink=new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false})
  labels.forEach(([x,y,z,w,h],i)=>{
    const col=i%4, row=Math.floor(i/4)
    ctx.save()
    ctx.translate(col*256,row*128)
    ctx.fillStyle=i===1||i===13?'#dfbe76':'#362523'
    for(const [count,size,cy] of [[6,8,24],[8+i%3,17,56],[6,6,94]]) {
      for(let k=0;k<count;k++){
        const u=128+(k-count/2)*size*1.15
        for (let j=0;j<10;j++) ctx.fillRect(u+rng()*size*.75,cy+rng()*size*.75,
          size*(j%2?.13:.39),size*(j%2?.42:.115))
      }
    }
    ctx.restore()
    const geo=new THREE.PlaneGeometry(w*.93,h*.9)
    const uv=geo.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,(uv.getX(j)+col)/4,(uv.getY(j)+3-row)/4)
    const label=new THREE.Mesh(geo,ink)
    label.position.set(x,y,z)
    model.add(label)
  })
  map.needsUpdate=true

  // Negative gate-local Z runs north into the school. Keep the two lanes on the office's west side.
  const length=(gateApproach.end-gateApproach.start)*MAP.metersPerPixel
  const fromCenter=(px:number)=>(px-gateApproach.center)*MAP.metersPerPixel
  const divider=fromCenter(gateApproach.divider)
  const batches=new Map<THREE.Material, THREE.Matrix4[]>()
  function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    if(!batches.has(mat)) batches.set(mat,[])
    batches.get(mat)!.push(new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
  }
  function solid(x:number,z:number,w:number,d:number,h:number) {
    colliders.push(new THREE.Box3().setFromCenterAndSize(
      model.position.clone().add(new THREE.Vector3(x,h/2,z)),new THREE.Vector3(w,h,d)))
  }
  const white=new THREE.MeshStandardMaterial({color:0xf9f6da,emissive:0x48442b})
  const banner=new THREE.MeshStandardMaterial({color:0xc41430,emissive:0x47020a,roughness:.88})
  const blue=new THREE.MeshStandardMaterial({color:0x4579a4,roughness:.62})
  const ball=new THREE.SphereGeometry(1,16,10)
  const shrubs=new THREE.InstancedMesh(ball,m.hedge,14)
  const lamps=new THREE.InstancedMesh(ball,white,12)
  model.add(shrubs,lamps)
  shrubs.castShadow=shrubs.receiveShadow=true
  for(const s of [-1,1]) {
    const offset=s<0?0:1
    const setback=s<0?.74:2.64
    const z=-(length+setback)/2, d=length-setback
    const road=fromCenter(s<0?gateApproach.roadWest:gateApproach.roadEast)
    const wallX=fromCenter(s<0?gateApproach.west:gateApproach.east)
    const outer=wallX-s*.21
    const x=(road+outer)/2, bed=Math.abs(outer-road)
    box(m.stone,x,.105,z,bed,.21,d)
    box(m.hedge,x,.405,z,bed-.14,.52,d-.12)
    solid(x,z,bed,d,.69)
    const lampX=road+s*.48
    for(let i=0;i<7;i++){
      const r=.74+.19*rng()
      shrubs.setMatrixAt(i+offset*7,new THREE.Matrix4().makeScale(r,r*.96,r)
        .setPosition(x+s*.32,.83,-4.8-i*(length-6.5)/6))
    }
    for(let i=0;i<6;i++){
      const lz=-4.65-i*(length-6)/5
      box(m.steelDark,lampX,1.14,lz,.065,1.1,.065)
      lamps.setMatrixAt(i+offset*6,new THREE.Matrix4().makeScale(.16,.16,.16).setPosition(lampX,1.77,lz))
      const u=road+s*.14
      box(m.steelLight,u,2.28,lz+.63,.052,4.56,.052)
      box(m.steelLight,u-s*.36,4.42,lz+.63,.79,.038,.04)
      box(banner,u-s*.37,3.49,lz+.63,.65,1.82,.026)
      box(m.steelLight,u-s*.37,2.58,lz+.63,.68,.04,.04)
    }
    // 广场一端的宣传栏朝北，栏下绿篱贴南墙转角。
    const bx=wallX+s*5.36
    box(m.stone,bx,.12,-length-.92,10.4,.24,1.4)
    box(m.hedge,bx,.45,-length-.92,10.25,.55,1.3)
    solid(bx,-length-.92,10.4,1.4,.75)
    box(m.steelDark,bx,1.55,-length-.27,8.74,1.55,.11)
    box(m.gateCream,bx,1.55,-length-.34,8.56,1.4,.045)
    box(blue,bx,2.12,-length-.37,8.55,.22,.023)
    for(let j=0;j<6;j++) {
      const cx=bx+(j-2.5)*1.4
      box(blue,cx,1.88,-length-.37,.97,.08,.023)
      for(let k=0;k<7;k++) box(m.stone,cx,1.75-k*.12,-length-.37,1.05+rng()*.2,.036,.022)
    }
    // 校外沿墙低层住宅，留出门前硬地与侧巷。
    const wall=new THREE.MeshStandardMaterial({color:s>0?0xd3a399:0xe4dfd1})
    const h=s>0?13.6:17.2
    const b=s*24.7
    box(m.concrete,wallX+s*17,.006,-length/2,34,.02,length-.45)
    box(wall,b,h/2,-13,15,h,21)
    solid(b,-13,15,21,h)
    box(m.slabConcrete,b,h,-13,15.55,.27,21.55)
    box(blue,(wallX+s*17.2)/2,3.3,-length/2,17.2-Math.abs(wallX),.14,length-5)
    for(let j=0;j<5;j++) box(m.steelDark,wallX+s*.55,1.65,-3-j*(length-6)/4,.12,3.3,.12)
    for(let floor=1;floor<(s>0?4:5);floor++) {
      const y=floor*3.35+1.6
      box(m.slabConcrete,b,y-1.44,-13,15.35,.14,21.35)
      for(let j=0;j<5;j++) {
        const wz=-5-j*4
        box(glazing,s*17.16,y,wz,.15,1.85,2.25)
        box(m.windowFrameLight,s*17.05,y,wz,.1,1.88,.065)
        box(m.gateCream,s*17.05,y-.96,wz,.33,.1,2.45)
      }
      for(let j=0;j<4;j++) {
        const wx=b+(j-1.5)*3.6
        for(const side of [-1,1]) {
          box(glazing,wx,y,-13+side*10.51,2.25,1.85,.09)
          box(m.windowFrameLight,wx,y,-13+side*10.57,.06,1.87,.05)
        }
      }
    }
  }
  // 分隔线在广场口收尾，门卫一侧的人行道全程贯通。
  for(let i=0;i<=16;i++) {
    const z=-2.8-i*(length-3.7)/16
    box(m.steelLight,divider,.42,z,.085,.84,.085)
    box(m.gateRed,divider,.64,z,.09,.15,.09)
  }
  for(const y of [.27,.77]) box(m.steelLight,divider,y,-(length+1.9)/2,.048,.048,length-3.7)
  solid(divider,-(length+1.9)/2,.12,length-3.7,.86)
  // 门外横街与对街绿篱。
  box(m.asphalt,0,.002,34,96,.016,11)
  box(m.slabConcrete,0,.06,39.65,96,.13,.28)
  box(m.hedge,0,.61,41.45,55,1.22,1.54)
  for(let i=-9;i<=9;i++) box(white,i*5,.016,34,2.7,.01,.12)
  const cube=new THREE.BoxGeometry()
  for(const [mat,matrices] of batches) {
    const mesh=new THREE.InstancedMesh(cube,mat,matrices.length)
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    mesh.castShadow=mesh.receiveShadow=true
    model.add(mesh)
  }
}

export function forecourtMaterial(source: THREE.MeshStandardMaterial) {
  const mat=source.clone()
  mat.color.setHex(0x98958f)
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 slab;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nslab=(modelMatrix*vec4(position,1.)).xz;')
    shader.fragmentShader='varying vec2 slab;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=slab/vec2(4.7,5.2);
      vec2 e=min(fract(p),1.-fract(p));
      float seam=smoothstep(.001,.002+fwidth(p.x)+fwidth(p.y),min(e.x,e.y));
      float grain=fract(sin(dot(floor(slab*116.),vec2(11.82,63.9)))*3678.);
      float weather=sin(7.*p.x+cos(22.*p.y))*sin(5.*p.y)+.6*cos(24.*p.x+sin(13.*p.y));
      diffuseColor.rgb*=(.72+.16*grain+.063*weather)*(.6+.4*seam);
    `)
  }
  return mat
}
