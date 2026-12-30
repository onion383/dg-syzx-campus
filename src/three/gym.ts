import * as THREE from 'three'
import { GYM_HEIGHT_SCALE, GYM_SIGN_CENTER } from '../data/zones/public'

// The anniversary decorations are removable. Keep the geometry in gym-local metres.
const verses = [
  '栉风沐雨励精图治砥砺前行续华章',
  '筚路蓝缕弦歌不辍薪火相传三十载',
  '培根铸魂弘扬尚学传统广植桃李待春风',
  '立德树人打造创新氛围再创教坛新业',
  '旗峰叠翠群山逶迤莞邑圣地好风光',
  '东江揽胜浪涛奔腾实中精心育英才',
  '芝兰满堂桃李芬芳千秋盛图',
  '桃李盈门良才辈出三十华诞',
  '贺实中佳节莘莘学子感恩宏图',
  '迎三十华诞再创辉煌硕果',
  '百年树人春风化雨桃李芬芳',
  '十年树木辛勤园丁三尺讲台绣锦绣',
]

function surface(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function screen(text: string) {
  const map = surface(2048, 128, ctx => {
    ctx.fillStyle = '#231d20'
    ctx.fillRect(0, 0, 2048, 128)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 110px "Microsoft YaHei", sans-serif'
    ctx.fillStyle = '#e03a30'
    ctx.shadowColor = '#d02a21'
    ctx.shadowBlur = 9
    ctx.fillText(text, 1024, 66)
    ctx.fillStyle = '#160f1459'
    for (let i = 0; i < 2048; i += 5) ctx.fillRect(i, 0, 1, 128)
    for (let i = 0; i < 128; i += 5) ctx.fillRect(0, i, 2048, 1)
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(23.63, 1.44),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }))
  mesh.position.set(0, 7.8, 42.09)
  return mesh
}

// Reuse the south quadrant of the campus reflection capture. Keep the real folds
// visible behind the front pane and increase reflection towards grazing angles.
export function gymGlazing(model: THREE.Group, probe: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({
    map: probe, transparent: true, depthWrite: false, toneMapped: false,
  })
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 gymLocal, gymRay;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        gymLocal = (instanceMatrix * vec4(position,1.)).xyz;
        gymRay = (modelMatrix * vec4(gymLocal,1.)).xyz - cameraPosition;
      `)
    shader.fragmentShader = 'varying vec3 gymLocal, gymRay;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `
        vec2 grid = floor(gymLocal.xy / vec2(1.16,1.55));
        float seed = fract(sin(dot(grid, vec2(23.31,52.87)))*763.21);
        vec2 ray = gymRay.xy / max(0.1, -gymRay.z);
        vec2 lens = .5 + vec2(-.30,.30)*(ray+(gymLocal.xy-vec2(0.,5.))/30.);
        lens += .009*(seed-.5);
        float cut = 1.-smoothstep(.38,.50,max(abs(lens.x-.5),abs(lens.y-.5)));
        vec3 capture = texture2D(map,(vec2(0.,1.)+clamp(lens,.015,.985))*.5).rgb;
        vec3 tint = mix(vec3(.042,.081,.078),vec3(.26,.42,.52),smoothstep(-.1,.85,ray.y));
        float fresnel = pow(1.-abs(normalize(gymRay).z),2.);
        diffuseColor = vec4(mix(tint,capture*vec3(.65,.81,.77),cut*.82), .15+.093*seed+.42*fresnel);
      `)
  }
  const panes = new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,4)
  const m = new THREE.Matrix4()
  ;[[0,15.5,39.84,56,16.94],[-11.26,3.72,39.84,14.9,4.5],
    [11.26,3.72,39.84,14.9,4.5],[0,1.91,39.62,7.4,3.72]]
    .forEach(([x,y,z,w,h],i)=>panes.setMatrixAt(i,m.makeScale(w,h,1).setPosition(x,y,z)))
  model.add(panes)
}

export function detailGym(model: THREE.Group) {
  model.scale.y = GYM_HEIGHT_SCALE
  // 屋顶字的顶点使用馆内坐标，以字架中线为轴还原字形比例。
  for (const child of model.children) {
    if (!child.name.startsWith('hero_text')) continue
    child.scale.y = 1 / GYM_HEIGHT_SCALE
    child.position.y = GYM_SIGN_CENTER * (1 - child.scale.y)
  }
  const day = screen('东 莞 实 验 中 学　体 育 馆')
  day.name = 'gym-day'
  model.add(day)
  const event = new THREE.Group()
  event.name = 'gym-anniversary'
  event.visible = false
  event.add(screen('热烈庆祝东莞实验中学建校三十周年'))
  model.add(event)

  const fabric = surface(1536, 2048, ctx => {
    for (const [i, verse] of verses.entries()) {
      const l = i * 128
      const red = ctx.createLinearGradient(l, 0, l + 128, 0)
      red.addColorStop(0, '#961221')
      red.addColorStop(.2, '#df1728')
      red.addColorStop(.75, '#c60e23')
      red.addColorStop(1, '#931227')
      ctx.fillStyle = red
      ctx.fillRect(l, 0, 128, 2048)
      ctx.fillStyle = '#ffce55'
      ctx.font = 'bold 88px "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      Array.from(verse).forEach((ch, j) => ctx.fillText(ch, l+64, 120+j*1808/(verse.length-1)))
    }
  })
  const cloth = new THREE.MeshStandardMaterial({ map: fabric, roughness: .88, side: THREE.DoubleSide })
  const pole = new THREE.MeshStandardMaterial({ color: 0x7e1721 })
  const rail = new THREE.BoxGeometry(1.62, .083, .089)
  for (let i = 0; i < 12; i++) {
    const x = (i < 6 ? -1 : 1) * (15.46 + (i < 6 ? 5-i : i-6) * 2.25)
    const geo = new THREE.PlaneGeometry(1.46, 23.98, 12, 48)
    const { position, uv } = geo.attributes
    for (let j = 0; j < position.count; j++) {
      const u = uv.getX(j), v = uv.getY(j)
      const wave = Math.sin(Math.PI*v)
      position.setZ(j, 2.41 - 1.2*v + wave*(.94 + .055*Math.sin(16*u+5*v+i)))
      position.setX(j, position.getX(j) + wave*.12*Math.sin(i+v*6))
      uv.setX(j, (i + .006 + u*.988)/12)
    }
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, cloth)
    mesh.position.set(x, 12.2, 40.12)
    mesh.castShadow = mesh.receiveShadow = true
    event.add(mesh)
    for (const [y,z] of [[24.19,1.21],[.21,2.41]]) {
      const rod = new THREE.Mesh(rail, pole)
      rod.position.set(x, y, 40.12+z)
      event.add(rod)
    }
  }
}

