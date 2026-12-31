import { loadTextureWithRetry } from './textures'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildings, mapToWorld, rectToWorld } from '../data/campus'
import {galleryBuilder} from './gallery'
import { SENIOR_Y, LINK_STEPS } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import { createGlazing, facadeMaterials, finishWall } from './facadeMaterials'
import type { Materials } from './materials'
import { assetUrl, createTextTexture, mulberry32 } from './textures'

// 原 GLB 把内院位置做成了一期西翼。只裁掉超出南翼檐口的旧几何，保留源资产。
export function trimLegacyWing(model: THREE.Group) {
  const limit=mapToWorld(0,960).z-model.position.z+1.65
  const matrix = new THREE.Matrix4()
  model.traverse(o=>{
    if (o instanceof THREE.InstancedMesh) {
      let kept=0
      const color=new THREE.Color()
      for(let i=0;i<o.count;i++) {
        o.getMatrixAt(i,matrix)
        if(matrix.elements[14]>limit) continue
        if(o.instanceColor) {o.getColorAt(i,color); o.setColorAt(kept,color)}
        o.setMatrixAt(kept++,matrix)
      }
      o.count=kept
      o.boundingSphere=null
    } else if(o instanceof THREE.Mesh) {
      const g=o.geometry as THREE.BufferGeometry
      const p=g.attributes.position
      const idx=g.index
      const keep:number[]=[]
      for(let i=0;i<(idx?.count??p.count);i+=3) {
        const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2
        if(Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<=limit) keep.push(a,b,c)
      }
      g.setIndex(keep)
    }
  })
}

export function buildTeachingCourt(root:THREE.Group,m:Materials,colliders:THREE.Box3[],manager:THREE.LoadingManager) {
  const detail=facadeMaterials()
  const tile=finishWall(m.tile,3.75,true)
  tile.color.set(0xfff9ef)
  tile.emissiveMap=tile.map
  tile.emissive.set(0xffefd8)
  tile.emissiveIntensity=.115
  const steel=new THREE.MeshStandardMaterial({color:0x566265,roughness:.34,metalness:.6})
  const door=new THREE.MeshStandardMaterial({color:0x685e56,metalness:.38,roughness:.47})
  const bulletin=new THREE.MeshStandardMaterial({color:0x248798})
  const unit=new THREE.BoxGeometry(), plane=new THREE.PlaneGeometry()
  const rng=mulberry32(31025)
  const storey=3.75, height=storey*6
  const up=new THREE.Vector3(0,1,0)
  const phase3=buildings.find(b=>b.id==='teach2')!
  const phase2=buildings.find(b=>b.id==='teach3')!
  for(const def of [phase2,phase3]) {
    const old=def===phase2
    const group=new THREE.Group()
    group.name='blender-'+def.id
    const anchor=rectToWorld(def.volumes[0].rect)
    group.position.set(anchor.cx,SENIOR_Y,anchor.cz)
    root.add(group)
    const probe=loadTextureWithRetry(manager,assetUrl('reflections/'+def.id+'.webp'),'#3a4a54')
    probe.colorSpace=THREE.SRGBColorSpace
    const glass=createGlazing(probe)
    const walls:THREE.BufferGeometry[]=[]
    const batches=new Map<THREE.Material,{matrices:THREE.Matrix4[],colors:THREE.Color[]}>()
    let yaw=0
    const origin=new THREE.Vector3()
    function frame(x:number,z:number,angle=0) {
      yaw=angle
      origin.set(x-anchor.cx,0,z-anchor.cz)
    }
    function at(x:number,y:number,z:number) {
      return new THREE.Vector3(x,y,z).applyAxisAngle(up,yaw).add(origin)
    }
    function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0) {
      const matrix=new THREE.Matrix4().makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeRotationZ(tilt)).setPosition(at(x,y,z))
      if(mat===tile) {
        walls.push(boxGeometryWorldUV(w,h,d,1.1).applyMatrix4(matrix))
        return
      }
      if(!batches.has(mat)) batches.set(mat,{matrices:[],colors:[]})
      const batch=batches.get(mat)!
      batch.matrices.push(matrix.scale(new THREE.Vector3(w,h,d)))
      if(mat===glass) batch.colors.push(new THREE.Color(.12+.77*rng(),rng()>.82?1:0,0))
    }
    function block(x:number,z:number,w:number,d:number,h=height) {
      const center=at(x,h/2,z).add(group.position)
      const size=Math.abs(Math.sin(yaw))>.5?new THREE.Vector3(d,h,w):new THREE.Vector3(w,h,d)
      colliders.push(new THREE.Box3().setFromCenterAndSize(center,size))
    }
    function sign(text:string,x:number,y:number,z:number,w:number,h:number,color:string,bg?:string,vertical=false) {
      const map=createTextTexture(text,{height:160,padding:6,color,background:bg,fontFamily:'KaiTi, Microsoft YaHei, sans-serif'})
      if(vertical) {
        const c=document.createElement('canvas')
        c.width=110
        c.height=120*text.length+140
        const ctx=c.getContext('2d')!
        ctx.fillStyle=bg!
        ctx.fillRect(0,0,c.width,c.height)
        ctx.fillStyle=color
        ctx.font='bold 84px Microsoft YaHei'
        ctx.textAlign='center'
        Array.from(text).forEach((ch,i)=>ctx.fillText(ch,55,160+i*120))
        map.image=c
        map.needsUpdate=true
      }
      map.anisotropy=8
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,alphaTest:.35,side:THREE.DoubleSide}))
      mesh.position.copy(at(x,y,z))
      mesh.rotation.y=yaw
      group.add(mesh)
    }
    function rail(x:number,y:number,z:number,w:number,parapet=false) {
      const base=parapet ? .82 : 0
      if(parapet) box(tile,x,y+.32,z,w,1,.19)
      box(detail.bars,x,y+(1.13+base)/2,z,w,1.13-base,1)
      for(const level of [base+.08,1.14]) box(steel,x,y+level,z,w,.055,.064)
      const n=Math.ceil(w/1.75)
      for(let k=0;k<=n;k++) box(steel,x-w/2+k*w/n,y+(1.16+base)/2,z,.043,1.16-base,.045)
    }
    function windowGroup(x:number,y:number,z:number,w:number) {
      box(m.recess,x,y+1.85,z,w,2.18,.085)
      for(let i=0;i<4;i++) {
        const u=x+(i-1.5)*w/4
        box(glass,u,y+1.85,z+.056,w/4-.034,2.12,1)
        box(m.windowFrameLight,u-w/8,y+1.85,z+.088,.047,2.2,.082)
        if(i%2===0) box(steel,u,y+1.48,z+.117,.022,1.43,.023)
      }
      box(m.windowFrameLight,x+w/2,y+1.85,z+.088,.06,2.2,.09)
      for(const t of [.77,2.23,2.94]) box(m.windowFrameLight,x,y+t,z+.084,w+.06,.058,.094)
      box(m.slabConcrete,x,y+.707,z+.08,w+.18,.08,.265)
    }
    function classroom(x:number,y:number,z:number,w:number,access:boolean) {
      for(const s of [-1,1]) {
        const bw=access?(w-2.98)/2:(w-1.16)/2
        windowGroup(x+s*(bw/2+.19),y,z,bw)
        if(!access) continue
        const u=x+s*(w/2-.73)
        box(m.recess,u,y+1.35,z,1.04,2.7,.115)
        box(rng()<.13?m.recess:door,u,y+1.16,z+.061,.96,2.28,.05)
        box(m.steelLight,u+.33,y+1.07,z+.137,.036,.28,.062)
        for(const v of [-.5,-.25,0,.25,.5]) box(steel,u+v,y+2.5,z+.1,.032,.39,.048)
        for(const v of [2.29,2.53,2.7]) box(m.windowFrameLight,u,y+v,z+.087,1.03,.036,.063)
        if(s===1) {
          box(bulletin,u-.69,y+1.63,z+.09,.28,.59,.055)
          box(m.slabConcrete,u-.69,y+1.59,z+.13,.24,.32,.018)
        }
      }
      box(metalPipe,x,y+1.88,z+.17,.075,3.75,.075)
    }
    const metalPipe=m.gateRed
    for(const [index,v] of def.volumes.entries()) {
      const r=rectToWorld(v.rect)
      const vertical=index===1
      const len=vertical?r.d:r.w, depth=vertical?r.w:r.d
      const n=old?5:[4,7,2][index]
      const span=len/n
      const aisle=2.38
      const back=old?0:aisle
      const core=depth-aisle-back
      const angle=vertical?Math.PI/2:0
      frame(r.cx,r.cz,angle)
      box(m.roof,0,height+.045,0,len,.09,depth)
      // 屋顶检修间与沿女儿墙内侧敷设的消防管线。
      const hut=old ? -len/2+2.5 : len/2-2.5
      if(index!==2) {
        box(tile,hut,height+1.31,0,4.45,2.53,4.8)
        box(m.slabConcrete,hut,height+2.62,0,4.69,.15,5.04)
        box(door,hut,height+1.16,2.44,1,2.15,.09)
      }
      for(const side of [-1,1]) {
        box(m.gateRed,0,height+.22,side*(depth/2-.9),len-1.8,.07,.07)
        box(m.gateRed,side*(len/2-.9),height+.22,0,.07,.07,depth-1.8)
      }
      for(const s of [-1,1]) {
        box(tile,s*(len/2-.105),height+.47,0,.21,.92,depth)
        box(tile,0,height+.47,s*(depth/2-.105),len,.92,.21)
      }
      for(let j=0;j<n;j++) {
        const x=-len/2+(j+.5)*span
        const arch=old && j===0
        const bottom=arch?storey:0
        box(tile,x,(height+bottom)/2,(aisle-back)/2,span,height-bottom,core)
        if(!arch) block(x,(aisle-back)/2,span,core)
        else for(const s of [-1,1]) {
          box(tile,x+s*(span/2-.3),storey/2,0,.6,storey,depth)
          block(x+s*(span/2-.3),0,.6,depth)
        }
      }
      for(let l=1;l<=6;l++) box(tile,0,l*storey-.175,0,len,.35,depth)
      for(const s of [-1,1]) {
        frame(r.cx,r.cz,angle+(s<0?Math.PI:0))
        const access=s<0 || !old
        const edge=depth/2-.1
        for(let j=0;j<n;j++) {
          const x=-len/2+(j+.5)*span
          const arch=old && (s<0?j===n-1:j===0)
          for(let l=0;l<6;l++) {
            if(!l && arch) continue
            classroom(x,l*storey,depth/2-(access?aisle:0)+.018,span,access)
          }
        }
        if(!access) continue
        for(let l=1;l<=6;l++) {
          const y=l*storey
          box(tile,0,y-.235,edge,len,.55,.23)
          if(l===6) continue
          if(old) rail(-.92,y,edge,len-1.84,true)
          else {
            const gaps:[number,number][]=[]
            if(index===2 && s>0) gaps.push([len/2-1.8,len/2])
            if(index===0 && s<0) {
              gaps.push([-len/2,-len/2+1.8])
              const start=r.cx-mapToWorld(148,1070).x
              if(l<=2) gaps.push([start-15.2,start-13.2])
              if(l===3) gaps.push([start-5.6,start])
              if(l===5) gaps.push([start-9.2,start-7.2])
            }
            if(index===1 && s>0) {
              if(l===1) gaps.push([6-len/2,10-len/2])
              if(l===3) gaps.push([-len/2,4.7-len/2])
              if(l===4) gaps.push([8.6-len/2,10.6-len/2])
            }
            let start=-len/2
            for(const [a,b] of gaps) {
              if(a>start) rail((a+start)/2,y,edge,a-start)
              start=b
            }
            if(start<len/2) rail((start+len/2)/2,y,edge,len/2-start)
          }
        }
        if(old) {
          sign('教　学　3　号　楼',0,storey*4+.16,edge+.14,13.4,1.44,'#d9a844')
          sign('社会主义核心价值观　富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善',
            0,storey*2+.16,edge+.132,36,1.16,'#762f35','#e1ede6')
        } else {
          for(let i=0;i<=n;i++) {
            const x=(i/n-.5)*(len-.42)
            box(tile,x,height/2,edge-.12,.42,height,.44)
            block(x,edge-.12,.42,.44)
          }
        }
      }
    }
    if(!old) {
      // 北段贴一期南翼，南段向西错一跨。连廊下方为广场通往内院的通道。
      const banners=['青春有志奋发向上','勤学善思笃行致远','志存高远脚踏实地','自强不息厚德载物']
      for(const [k,[px,a,b,spans]] of [[221,960,1022,4],[211,1022,1070,3]].entries()) {
        const p=mapToWorld(px,(a+b)/2)
        const len=mapToWorld(0,b).z-mapToWorld(0,a).z
        frame(p.x,p.z,Math.PI/2)
        const w=3.52
        for(const s of [-1,1]) {
          for(let i=0;i<=spans;i++) {
            const x=(i/spans-.5)*(len-.44)
            box(tile,x,height/2,s*(w/2-.2),.44,height,.4)
            block(x,s*(w/2-.2),.44,.4)
            if(!k && s===1 && i<4) sign(banners[i],x,13.08,w/2+.032,.69,18.05,'#f5cf59','#a31f25',true)
          }
        }
        for(let l=1;l<=6;l++) {
          const y=l*storey
          box(tile,0,y-.19,0,len,.38,w)
          for(const s of [-1,1]) {
            box(tile,0,y-.24,s*(w/2-.1),len,.55,.2)
            if(l<6) {
              const gap=(!k && s<0) ? 3.4 : 0
              rail(gap/2,y,s*(w/2-.08),len-gap)
            }
          }
          // 局部 +x 朝北。平台在北段南端向西接上南段，留出转弯口。
          if(!k){
            box(tile,-len/2+1.7,y-.19,-w/2-1.7,3.4,.38,3.4)
            rail(-len/2+1.7,y,-w/2-3.32,3.4)
            frame(p.x,mapToWorld(0,b).z)
            rail(1.7,y,-.08,3.4)
            rail(-3.46,y,-3.32,3.4)
            frame(p.x,p.z,Math.PI/2)
          }
        }
      }
      // The court canopy leaves the building squarely. Turn under the south gallery.
      // 由教学楼正交出发，在架空层内横穿，到山墙前转向五级台阶。
      const linkX=(py:number)=>py>=960?341:py===950?384:388+Math.max(0,930-py)/3
      const ally=m.steelLight
      const vault=galleryBuilder(group,ally,(mat,a,b,t)=>{
        const delta=b.clone().sub(a)
        const rotation=new THREE.Quaternion().setFromUnitVectors(up,delta.clone().normalize())
        const matrix=new THREE.Matrix4().compose(a.clone().lerp(b,.5),rotation,new THREE.Vector3(t,delta.length(),t))
        if(!batches.has(mat)) batches.set(mat,{matrices:[],colors:[]})
        batches.get(mat)!.matrices.push(matrix)
      })
      for(const [start,end,bays,lift] of [[1070,960,22,0],[950,935,4,0],[930,840,18,LINK_STEPS.count*LINK_STEPS.rise]]){
        const p=mapToWorld(linkX(start),start),q=mapToWorld(linkX(end),end)
        const length=Math.hypot(q.x-p.x,q.z-p.z)
        frame(p.x,p.z,Math.atan2(p.x-q.x,p.z-q.z))
        vault((u,v,h)=>at(v,lift+2.68+h,-u),length,3.32,bays)
        const paving=new THREE.Mesh(boxGeometryWorldUV(3.48,.046,length,2.25),m.pavers)
        paving.position.copy(at(0,lift+.035,-length/2))
        paving.rotation.y=yaw
        paving.receiveShadow=true
        group.add(paving)
        for(const side of [-1,1]){
          box(steel,side*1.53,lift+.067,-length/2,.095,.018,length)
          for(let i=0;i<=bays;i+=2){
            const x=side*1.58,z=-length*i/bays+(end===935 && i===bays ? .75 : 0)-(start===930 && i===0 ? .75 : 0)
            box(ally,x,lift+1.36,z,.094,2.72,.094)
            box(ally,x,lift+.21,z,.16,.39,.16)
            box(m.gateRed,x,lift+.67,z,.101,.12,.101)
            block(x,z,.15,.15)
          }
        }
        for(let i=2;i<bays;i+=6){
          const z=-length*i/bays
          box(bulletin,0,lift+2.84,z,2.18,.41,.04)
          const motto=i%4?'书山有路勤为径':'学海无涯苦作舟'
          sign(motto,0,lift+2.84,z+.025,1.88,.29,'#eaf8fe')
        }
      }
      const steps=mapToWorld(388,935)
      frame(steps.x,steps.z)
      const stairRun=steps.z-mapToWorld(388,930).z
      vault((u,v,h)=>at(v,2.68+h+u/stairRun*LINK_STEPS.count*LINK_STEPS.rise,-u),stairRun,3.32,2)
      for(let i=0;i<LINK_STEPS.count;i++){
        const h=(i+1)*LINK_STEPS.rise
        box(m.stone,0,h/2,-(i+.5)*.34,6.12,h,.34)
        box(m.slabConcrete,0,h-.015,-i*.34,.01+6.12,.032,.048)
      }
      const entry=mapToWorld(361,955)
      frame(entry.x,entry.z)
      box(m.pavers,.51,.03,0,18.2,.06,3.4)
      for(const x of [-6.8,7.82]){
        box(m.slabConcrete,x,3.41,0,3.46,.22,3.4)
        box(m.lampGlow,x,3.28,0,1.16,.05,.54)
      }
      box(m.gateRed,0,3.17,-1.1,20.8,.08,.08)
      for(const x of [-7,-3,1,5,8]) box(m.lampGlow,x,3.29,0,.55,.07,.55)
      for(let l=1;l<=6;l++){
        const y=l*storey
        box(tile,0,y-.2,0,21.08,.4,3.4)
        for(const side of [-1,1]){
          rail(0,y,1.59*side,21.08,true)
          if(side>0 && l<6) for(const x of [-5.7,-4.48,4.51,5.73]){
            box(m.slabConcrete,x,y+.08,1.98,.92,.66,.65)
            box(steel,x,y+.08,2.319,.84,.56,.035)
            for(let k=-4;k<=4;k++) box(m.windowFrameLight,x,y+.08+k*.062,2.35,.84,.023,.023)
            for(const s of [-1,1]) box(steel,x+s*.34,y-.29,1.98,.06,.06,.77)
          }
          for(const x of [-10.3,-3.1,3.4,10.3]){
            box(tile,x,y-storey/2,side*1.47,.41,storey,.41)
            if(l===1) block(x,side*1.47,.41,.41)
          }
        }
      }
      // The far end of the stage looks onto the west gable: four dark window bands,
      // an extra clerestory at the top and a recessed ground-floor notice board.
      const gable=mapToWorld(389.25,975)
      frame(gable.x,gable.z,-Math.PI/2)
      box(tile,0,9.08,-.5,17,18.16,1)
      block(0,-.5,17,1)
      for(let l=1;l<=4;l++){
        const y=1.61+l*3.57
        box(m.recess,-2.46,y,0,7.54,1.88,.09)
        for(let k=0;k<8;k++){
          const u=-5.72+k*.93
          box(glass,u,y,.06,.87,1.73,.01)
          box(steel,u,y+.32,.08,.93,.055,.05)
          if(l===4&&k<5){
            box(m.recess,u,y+1.31,.01,.94,.87,.08)
            box(glass,u,y+1.31,.064,.87,.8,.01)
          }
        }
        box(m.slabConcrete,-2.46,y-.97,.08,7.63,.085,.28)
      }
      box(bulletin,-2,1.72,.06,8.6,1.72,.09)
      for(let k=-2;k<=2;k++) box(m.slabConcrete,-2+k*1.65,1.64,.12,1.55,1.37,.055)
      box(steel,-2,2.73,.45,9.2,.13,1.03)
      for(const px of [-5.6,1.6,6.3]) {
        box(m.stone,px,.18,1.2,1.45,.36,1.42)
        box(m.hedge,px,.43,1.2,1.26,.31,1.24)
      }
      // 西南角为局部原点，x 向东，n 向北。短梯在半层平台换向。
      const corner=mapToWorld(148,1070)
      function local(x=0,n=0,a=0) { frame(corner.x+x,corner.z-n,a) }
      function guard(x:number,n:number,u:number,v:number,y:number) {
        local((x+u)/2,(n+v)/2,Math.atan2(v-n,u-x))
        rail(0,y,0,Math.hypot(u-x,v-n))
      }
      function slab(x:number,n:number,w:number,d:number,y:number) {
        local()
        box(tile,x+w/2,y-.26,-n-d/2,w,.52,d)
        for(let i=1;i<w/2.5;i++) box(tile,x+i*2.5,y-.61,-n-d/2,.19,.18,d-.25)
      }
      function pier(x:number,n:number,h:number) {
        local()
        const g=new THREE.CylinderGeometry(.255,.255,h,24)
        const uv=g.attributes.uv
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*1.5,uv.getY(i)*h/1.1)
        const column=new THREE.Mesh(g,tile)
        column.position.copy(at(x,h/2,-n))
        column.castShadow=column.receiveShadow=true
        group.add(column)
        block(x,-n,.5,.5,h)
      }
      // 每段跨四分之一层，中途保持一段水平踏面，外侧梁与扶手随梯段折线变化。
      function climb(x:number,n:number,a:number,y:number) {
        local(x,n,a)
        const rise=storey/4, run=1.86, flat=1.48
        for(let j=0;j<2;j++) {
          const start=j*(run+flat), base=y+j*rise
          const angle=Math.atan2(rise,run), len=Math.hypot(run,rise)
          box(tile,start+run/2,base+rise/2-.21,0,len+.08,.44,2,angle)
          for(let i=0;i<6;i++) {
            box(m.stone,start+(i+.5)*run/6,base+(i+1)*rise/6-.09,0,run/6,.18,1.86)
          }
          for(const s of [-1,1]) {
            box(tile,start+run/2,base+rise/2-.2,s*.95,len+.12,.5,.1,angle)
            for(const h of [.09,1.14]) box(steel,start+run/2,base+rise/2+h,s*.95,len,.055,.064,angle)
            for(let i=0;i<=15;i++) box(steel,start+run*i/15,base+rise*i/15+.58,s*.95,.031,1.16,.031)
          }
        }
        box(tile,2.6,y+rise-.26,0,flat,.52,2)
        for(const s of [-1,1]) rail(2.6,y+rise,s*.95,flat)
      }
      const f=storey
      // 二层北挑台，底层只保留支柱。
      slab(0,6,5,4,f)
      guard(0,10,5,10,f)
      guard(5,10,5,6,f)
      guard(5,6,0,6,f)
      pier(4.65,9.64,f)
      pier(.38,9.64,f)
      // 下部两跑错开，平台中留圆形采光孔。
      const mid=1.5*f
      local()
      const outline=new THREE.Shape()
      outline.moveTo(0,0)
      for(const [x,n] of [[8,0],[8,6],[0,6],[0,0]]) outline.lineTo(x,n)
      const hole=new THREE.Path()
      hole.absarc(4.6,3,1.25,0,2*Math.PI,true)
      outline.holes.push(hole)
      const deck=new THREE.ExtrudeGeometry(outline,{depth:.52,bevelEnabled:false,curveSegments:32})
      deck.rotateX(-Math.PI/2)
      const p=at(0,mid-.52,0)
      deck.translate(p.x,p.y,p.z)
      deck.setIndex(Array.from({length:deck.attributes.position.count},(_,i)=>i))
      walls.push(deck)
      for(let i=0;i<24;i++) {
        const a=i*Math.PI/12,b=(i+1)*Math.PI/12
        guard(4.6+1.32*Math.cos(a),3+1.32*Math.sin(a),4.6+1.32*Math.cos(b),3+1.32*Math.sin(b),mid)
      }
      guard(0,6,8,6,mid)
      guard(8,2,8,4,mid)
      guard(8,0,0,0,mid)
      guard(0,0,0,6,mid)
      climb(13.2,5,Math.PI,f)
      climb(8,1,0,mid)
      slab(13.2,0,2,6,f)
      guard(13.2,6,15.2,6,f)
      guard(15.2,6,15.2,0,f)
      guard(13.2,0,13.2,4,f)
      slab(13.2,0,2,2,2*f)
      guard(13.2,2,15.2,2,2*f)
      guard(15.2,2,15.2,0,2*f)
      pier(14.88,5.7,f)
      pier(14.88,.32,2*f)
      // 中部悬挑和上部直角转向的短梯。
      slab(0,0,5.6,4.7,3*f)
      guard(0,4.7,5.6,4.7,3*f)
      guard(5.6,4.7,5.6,0,3*f)
      pier(5.32,4.42,3*f)
      slab(0,8.6,2,2,4*f)
      guard(0,10.6,2,10.6,4*f)
      guard(2,10.6,2,8.6,4*f)
      climb(1,8.6,-Math.PI/2,4*f)
      slab(0,1.4,2,2,4.5*f)
      guard(0,1.4,2,1.4,4.5*f)
      guard(0,1.4,0,3.4,4.5*f)
      climb(2,2.4,0,4.5*f)
      slab(7.2,0,2,3.4,5*f)
      guard(7.2,3.4,9.2,3.4,5*f)
      guard(9.2,3.4,9.2,0,5*f)
      guard(7.2,0,7.2,1.4,5*f)
      pier(1.72,10.28,4*f)
      pier(1.72,1.72,4.5*f)
      // 小舞台靠一期南立面，西侧短梯与广场相接。
      const stage=rectToWorld({x:295,y:960,w:35,h:12})
      frame(stage.cx,stage.cz)
      box(m.stone,0,.39,0,stage.w,.78,stage.d)
      box(m.stone,0,.823,0,stage.w+.12,.086,stage.d+.1)
      box(tile,0,11.51,-stage.d/2-1.27,stage.w,23.02,2.6)
      for(let j=1;j<6;j++){
        const y=j*storey+1.66
        box(m.recess,4.94,y,-1.956,.93,2.18,.1)
        for(let k=-3;k<=3;k++) box(steel,4.94,y+k*.26,-1.89,.92,.045,.055)
      }
      box(m.slabConcrete,-5.6,11.5,-1.9,.13,23,.13)
      box(m.recess,-4.55,2.01,-1.91,1.23,2.29,.11)
      box(door,-4.55,2.01,-1.83,1.12,2.19,.07)
      // Red-and-white photo display above the stage, with a grid of framed class pictures.
      box(steel,.38,2.94,-1.9,7.13,2.99,.12)
      box(m.slabConcrete,.38,2.94,-1.816,7,2.88,.06)
      sign('奋斗的青春',-1.53,3.67,-1.77,3.1,1.32,'#fff7db','#a6353d')
      sign('坚持',-1.52,2.18,-1.77,1.6,.88,'#a43632')
      for(let i=0;i<5;i++) for(let j=0;j<4;j++){
        const x=.48+i*.71, y=1.91+j*.62
        box(bulletin,x,y,-1.768,.64,.52,.03)
        box(m.windowFrameLight,x,y+.115,-1.74,.59,.19,.02)
        for(let k=-2;k<=2;k++) box((k+i+j)%3?steel:m.gateRed,x+k*.11,y-.06,-1.73,.085,.14,.018)
      }
      block(0,0,stage.w,stage.d,.86)
      for(let i=0;i<5;i++) {
        const x=-stage.w/2-(i+.5)*.32
        box(m.stone,x,.086*(5-i),0,.32,.172*(5-i),stage.d)
      }
      block(-stage.w/2-.8,0,1.6,stage.d,.86)
    }
    const shell=new THREE.Mesh(mergeGeometries(walls),tile)
    shell.castShadow=shell.receiveShadow=true
    group.add(shell)
    walls.forEach(g=>g.dispose())
    for(const [mat,{matrices,colors}] of batches) {
      const flat=mat===glass || mat===detail.bars
      const mesh=new THREE.InstancedMesh(flat?plane:unit,mat,matrices.length)
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
      colors.forEach((color,i)=>mesh.setColorAt(i,color))
      mesh.castShadow=!flat
      mesh.receiveShadow=true
      group.add(mesh)
    }
  }
}
