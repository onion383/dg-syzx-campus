import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GYM_HEIGHT_SCALE } from '../data/zones/public'
import { boxGeometryWorldUV } from './geometry'
import { finishWall } from './facadeMaterials'
import type { Materials } from './materials'

// 按南北方向记录窗洞，负值为远离正门的北端。高窗、竖窗和正门斜翼两侧共用。
const openings = [
  [-39,-36.53,3],[-35.44,-31.49,4],[-29.86,-22.65,8],
  [-21.04,-13.88,8],[-12.24,-5.1,8],[-3.38,-.91,3],[.53,12.4,12],
] as const

export function buildGymSides(model:THREE.Group,m:Materials,probe:THREE.Texture,colliders:THREE.Box3[]){
  const g=new THREE.Group()
  g.name='体育馆 · 对称高窗与坡屋面'
  // 父节点只对原 GLB 做过高度校正，新构件直接按米建模。
  g.scale.y=1/GYM_HEIGHT_SCALE
  model.add(g)
  const tile=finishWall(m.tile,16,false)
  tile.color.setHex(0xf6f7f5)
  const frames=new THREE.MeshStandardMaterial({color:0x829398,roughness:.37,metalness:.32})
  const zinc=new THREE.MeshStandardMaterial({color:0x99b6bf,metalness:.32,roughness:.52})
  const seam=new THREE.MeshStandardMaterial({color:0xb7cbcf,metalness:.28,roughness:.46})
  const dark=new THREE.MeshStandardMaterial({color:0x243f41,roughness:.68})
  // 东西两面的反射从各自的环境图象限采样，镜头斜看时玻璃更亮。
  const glass=new THREE.ShaderMaterial({
    uniforms:{env:{value:probe}},
    vertexShader:`
      varying vec3 eye;
      varying vec2 pane;
      varying vec3 data;
      void main(){
        vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);
        eye=cameraPosition-wp.xyz;
        pane=uv;
        data=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:`
      uniform sampler2D env;
      varying vec3 eye;
      varying vec2 pane;
      varying vec3 data;
      void main(){
        vec3 v=normalize(eye);
        float side=data.g*2.-1.;
        vec2 ray=vec2(side*v.z,v.y)/max(.14,abs(v.x));
        vec2 p=.5+vec2(-.31,.31)*ray+.018*(data.r-.5);
        vec3 reflected=texture2D(env,(vec2(1.,data.g)+clamp(p,.02,.98))*.5).rgb;
        float folds=.5+.5*sin(37.*pane.x+data.r*2.);
        vec3 tint=mix(vec3(.012,.032,.036),vec3(.023,.071,.055),data.b);
        tint*=.64+.36*data.r+.15*folds+.17*pane.y;
        vec2 rim=min(pane,1.-pane);
        float edge=smoothstep(.0,.032,min(rim.x,rim.y));
        gl_FragColor=vec4((tint+reflected*(.115+.4*pow(1.-abs(v.x),3.)))*(.58+.42*edge),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const parts=new Map<THREE.Material,THREE.BufferGeometry[]>()
  const panes:THREE.Matrix4[]=[],colors:THREE.Color[]=[]
  function add(mat:THREE.Material,geo:THREE.BufferGeometry){
    if(!parts.has(mat)) parts.set(mat,[])
    parts.get(mat)!.push(geo)
  }
  function box(mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0){
    add(mat,boxGeometryWorldUV(w,h,d,1.22).rotateZ(tilt).translate(x,y,z))
  }
  // 两坡压型金属板，屋脊沿南北向。南端保留标语架后的平屋顶。
  const half=29.13,rise=2.76,eave=17.99,ridge=eave+rise
  const slope=Math.atan2(rise,half),length=Math.hypot(half,rise)
  box(seam,0,ridge+.08,-12.1,.48,.15,56.94)
  box(dark,0,ridge+.22,-13.1,.87,.16,1.06)
  box(frames,0,ridge+1.01,-13.1,.061,1.62,.061)
  for(const side of [-1,1]){
    box(zinc,side*half/2,eave+rise/2,-12.1,length,.16,56.82,-side*slope)
    for(let j=0;j<=106;j++)
      box(seam,side*half/2,eave+rise/2+.096,-40.47+j*.535,length,.055,.044,-side*slope)
  }
  // 封闭南北山尖，避免从斜上方看到屋面下的空隙。
  for(const z of [-40.42,16.15]){
    const end=new THREE.Shape()
    end.moveTo(-half,eave-.06)
    end.lineTo(0,ridge)
    end.lineTo(half,eave-.06)
    end.closePath()
    add(m.slabConcrete,new THREE.ExtrudeGeometry(end,{depth:.1,bevelEnabled:false}).translate(0,0,z))
  }
  for(const s of [-1,1]){
    function panel(mat:THREE.Material,a:number,b:number,lo:number,hi:number,face:number,depth:number){
      box(mat,s*(face-depth/2),(lo+hi)/2,(a+b)/2,depth,hi-lo,b-a)
    }
    function window(a:number,b:number,lo:number,hi:number,n:number,rows:number,face:number,green=1,lean=0){
      // 南端翼墙外倾，框与玻璃跟随同一斜率。
      const mid=(lo+hi)/2
      function bar(u:number,v:number,w:number,h:number,d:number,offset:number,mat=frames){
        const geo=boxGeometryWorldUV(d,h,w)
        const pos=geo.getAttribute('position')
        for(let i=0;i<pos.count;i++) pos.setX(i,pos.getX(i)+s*lean*pos.getY(i))
        geo.computeVertexNormals()
        add(mat,geo.translate(s*(face+offset+lean*(v-mid)),v,u))
      }
      bar((a+b)/2,mid,b-a+.1,hi-lo+.1,.095,-.061,dark)
      const width=(b-a)/n,height=(hi-lo)/rows
      for(let j=0;j<n;j++) for(let k=0;k<rows;k++){
        const u=a+(j+.5)*width,v=lo+(k+.5)*height
        const matrix=new THREE.Matrix4().makeRotationY(s*Math.PI/2)
          .scale(new THREE.Vector3(width,height,1))
          .setPosition(s*(face+lean*(v-mid)),v,u)
        matrix.elements[4]=s*lean*height
        panes.push(matrix)
        colors.push(new THREE.Color(.15+.8*Math.abs(Math.sin(j*12.13+k*.81+a)),s>0?1:0,green))
      }
      for(let j=0;j<=n;j++) bar(a+j*width,mid,j===0||j===n?.11:.054,hi-lo,.096,.03)
      for(let k=0;k<=rows;k++) bar((a+b)/2,lo+k*height,b-a,k===rows/2?.14:.062,.105,.036)
      bar((a+b)/2,lo-.07,b-a+.26,.115,.35,.034,m.slabConcrete)
      bar((a+b)/2,hi+.1,b-a+.18,.17,.33,.041,tile)
    }
    // 以连续瓷砖墙盖住旧版横窗框。高窗两侧用加厚的墙垛形成窗洞进深。
    panel(tile,-40.39,40.12,0,17.82,28.36,.36)
    panel(m.stone,-40.39,40.12,0,.66,28.62,.35)
    panel(tile,-40.39,13.55,.66,6.73,28.58,.24)
    panel(tile,-40.39,13.55,12.86,17.78,28.58,.24)
    let edge=-40.39
    for(const [a,b,n] of openings){
      panel(tile,edge,a,6.73,12.86,28.58,.24)
      window(a,b,6.73,12.86,n,4,28.44)
      edge=b
    }
    panel(tile,edge,13.55,6.73,12.86,28.58,.24)
    // 最后一扇长窗在靠楼梯间的一角斜收。
    const corner=new THREE.Shape()
    corner.moveTo(0,0)
    corner.lineTo(6.7,0)
    corner.lineTo(6.7,4.37)
    corner.closePath()
    const wedge=new THREE.ExtrudeGeometry(corner,{depth:.22,bevelEnabled:false})
    wedge.rotateY(-Math.PI/2).translate(s*28.52+.11,6.58,5.78)
    add(m.slabConcrete,wedge)
    panel(tile,-40.46,14.4,16.1,17.96,29.04,1)
    panel(m.steelLight,-40.49,14.44,16.05,16.16,29.12,.84)
    for(const z of [-30.7,-13.07,-.17]){
      panel(tile,z-.12,z+.12,.68,16.08,28.74,.22)
    }
    // 突出的楼梯间和侧翼横窗。
    panel(tile,13.55,17.77,.62,18.03,28.69,.57)
    window(14.06,16.98,11.37,16.05,3,2,28.78,.32)
    panel(tile,17.77,25.44,0,20.12,29.36,1.35)
    panel(tile,17.77,25.44,17.76,20.12,28.18,6.15)
    panel(m.roof,17.9,25.31,20.12,20.18,29.16,6.96)
    panel(m.slabConcrete,17.67,25.54,20.11,20.26,29.45,7.56)
    panel(m.slabConcrete,12.4,17.77,18.09,19.98,24.4,4.72)
    panel(tile,12.21,17.84,19.88,20.12,24.61,5.13)
    for(let j=0;j<6;j++) panel(frames,12.72,17.34,19+j*.125,19.055+j*.125,24.45,.09)
    window(19.83,22.61,3.65,18.04,3,9,29.44,.04)
    for(const v of [6.84,10.03,13.24]) panel(frames,19.8,22.66,v-.12,v+.12,29.52,.07)
    // 正门两侧上宽下窄的斜墙，与南立面外挑边线相接。
    const lean=4.39/(11.21*GYM_HEIGHT_SCALE)
    const wing=boxGeometryWorldUV(4.08,8.3,14.74,1.22)
    const p=wing.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const outer=28.45+(p.getY(i)+4.15)*lean
      p.setX(i,s*p.getX(i)>0?s*outer:s*28.01)
    }
    wing.computeVertexNormals()
    add(tile,wing.translate(0,13.66,32.81))
    window(26.5,35.21,11.58,16.02,10,3,28.54+(13.8-9.51)*lean,.69,lean)
    panel(m.slabConcrete,25.44,40.16,9.37,9.53,28.65,.63)
    panel(m.slabConcrete,12.7,24.7,3.23,3.43,30.07,1.94)
    for(const [a,b,depth] of [[-40.39,17.77,28.74],[17.77,25.44,29.36],[25.44,40.12,28.45]]){
      colliders.push(new THREE.Box3().setFromPoints([new THREE.Vector3(s*28,0,a),new THREE.Vector3(s*depth,17,b)]).translate(model.position))
    }
  }
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),glass,panes.length)
  panes.forEach((t,i)=>{mesh.setMatrixAt(i,t);mesh.setColorAt(i,colors[i])})
  g.add(mesh)
  for(const [mat,geos] of parts){
    const batch=new THREE.Mesh(mergeGeometries(geos.map(geo=>geo.index?geo.toNonIndexed():geo)),mat)
    batch.castShadow=batch.receiveShadow=true
    g.add(batch)
  }
}
