import * as THREE from 'three'
import { track as stadium } from '../data/campus'
import {
  assetUrl,
  createCurtainTexture,
  createGlassCurtainTexture,
  createHedgeTexture,
  createLeafClusterTexture,
  createSoftShadowTexture,
  createTrackWallTexture,
  loadTextureWithRetry,
} from './textures'

export interface Materials {
  // 地面 / 铺装
  grass: THREE.MeshStandardMaterial
  pavers: THREE.MeshStandardMaterial
  asphalt: THREE.MeshStandardMaterial
  brick: THREE.MeshStandardMaterial
  concrete: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  turf: THREE.MeshStandardMaterial
  // 建筑外墙
  tile: THREE.MeshStandardMaterial
  stonePaint: THREE.MeshStandardMaterial
  glassCurtain: THREE.MeshStandardMaterial
  // 运动场
  track: THREE.MeshStandardMaterial
  trackWall: THREE.MeshStandardMaterial
  standTeal: THREE.MeshStandardMaterial
  standBlue: THREE.MeshStandardMaterial
  standRed: THREE.MeshStandardMaterial
  standMaroon: THREE.MeshStandardMaterial
  trackScreen: THREE.MeshStandardMaterial
  redConcrete: THREE.MeshStandardMaterial
  basketball: THREE.MeshStandardMaterial
  basketballHalf: THREE.MeshStandardMaterial
  tennis: THREE.MeshStandardMaterial
  football: THREE.MeshStandardMaterial
  courtSurround: THREE.MeshStandardMaterial
  // 金属 / 玻璃 / 屋顶
  steelDark: THREE.MeshStandardMaterial
  steelLight: THREE.MeshStandardMaterial
  windowFrame: THREE.MeshStandardMaterial
  windowFrameLight: THREE.MeshStandardMaterial
  windowGlass: THREE.MeshStandardMaterial
  windowGlassCurtain: THREE.MeshStandardMaterial
  acUnit: THREE.MeshStandardMaterial
  recess: THREE.MeshStandardMaterial
  doorGlass: THREE.MeshStandardMaterial
  roof: THREE.MeshStandardMaterial
  blueRoof: THREE.MeshStandardMaterial
  gateCream: THREE.MeshStandardMaterial
  gateRed: THREE.MeshStandardMaterial
  brass: THREE.MeshStandardMaterial
  yellowPaint: THREE.MeshStandardMaterial
  slabConcrete: THREE.MeshStandardMaterial
  stone: THREE.MeshStandardMaterial
  blackGranite: THREE.MeshStandardMaterial
  // 景观
  water: THREE.MeshPhysicalMaterial
  pondRim: THREE.MeshStandardMaterial
  boulder: THREE.MeshStandardMaterial
  conifer: THREE.MeshStandardMaterial
  hedge: THREE.MeshStandardMaterial
  foliage: THREE.MeshStandardMaterial
  leafA: THREE.MeshStandardMaterial
  leafB: THREE.MeshStandardMaterial
  trunk: THREE.MeshStandardMaterial
  palmLeaf: THREE.MeshStandardMaterial
  lampGlow: THREE.MeshStandardMaterial
  redFlag: THREE.MeshStandardMaterial
  contactShadow: THREE.MeshBasicMaterial
}

function loadPbr(
  loader: THREE.TextureLoader,
  folder: string,
  anisotropy: number,
): {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  aoMap: THREE.Texture
} {
  const load = (name: string, srgb: boolean): THREE.Texture => {
    const fallback = name === 'normal' ? 'rgb(128,128,255)' : '#ffffff'
    const texture = loadTextureWithRetry(loader.manager, assetUrl(`textures/${folder}/${name}.jpg`), fallback)
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = anisotropy
    return texture
  }
  return {
    map: load('diffuse', true),
    normalMap: load('normal', false),
    roughnessMap: load('rough', false),
    aoMap: load('ao', false),
  }
}

function pbrMaterial(
  loader: THREE.TextureLoader,
  folder: string,
  anisotropy: number,
  parameters: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  const maps = loadPbr(loader, folder, anisotropy)
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.65,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 1,
    metalness: 0,
    ...parameters,
  })
}

function setAnisotropy(texture: THREE.Texture, anisotropy: number): void {
  texture.anisotropy = anisotropy
  texture.needsUpdate = true
}

// 与 scripts/bake-textures.mjs 的文件名一致。凹凸贴图使用线性数据。
function baked(loader: THREE.TextureLoader, name: string, anisotropy: number) {
  const texture = loadTextureWithRetry(
    loader.manager,
    assetUrl('textures/baked/' + name + '.png'),
    name.endsWith('-bump') ? '#808080' : '#ffffff',
  )
  texture.colorSpace = name.endsWith('-bump') ? THREE.NoColorSpace : THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = anisotropy
  return texture
}

export function loadSportsTextures(materials: Materials, manager: THREE.LoadingManager) {
  const loader = new THREE.TextureLoader(manager)
  const load = (name: string) => baked(loader, name, materials.grass.map!.anisotropy)
  materials.track.map = load('track')
  materials.track.bumpMap = load('track-bump')
  materials.basketball.map = load('basketball')
  materials.basketballHalf.map = load('half')
  materials.tennis.map = load('tennis')
  materials.football.map = load('football')
}

export function createMaterials(manager: THREE.LoadingManager, maxAnisotropy: number): Materials {
  const anisotropy = Math.min(8, maxAnisotropy || 8)
  const loader = new THREE.TextureLoader(manager)

  const grass = pbrMaterial(loader, 'grass', anisotropy, {
    color: 0xa2ebac,
    normalScale: new THREE.Vector2(0.9, 0.9),
  })
  const pavers = pbrMaterial(loader, 'pavers', anisotropy, { color: 0xcbd5e3 })
  const asphalt = pbrMaterial(loader, 'asphalt', anisotropy, { color: 0xbcbcbc })
  // 广场砖：用石材铺装的颗粒纹理 + 暖灰色调，接近照片里的红灰混铺
  const brick = pavers.clone()
  brick.color.setHex(0xd8d7d2)
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8f8d87, roughness: 0.95, metalness: 0 })
  const wood = pbrMaterial(loader, 'planks', anisotropy, { color: 0xd8c2a4 })
  const turf = new THREE.MeshStandardMaterial({ color: 0x4b7d3a, roughness: 0.95, metalness: 0 })

  // 白色小瓷砖
  const tile = new THREE.MeshStandardMaterial({
    map: baked(loader, 'tile', anisotropy),
    bumpMap: baked(loader, 'tile-bump', anisotropy),
    bumpScale: 0.085,
    color: 0xe6e3dc,
    roughness: 0.46,
    metalness: 0,
    envMapIntensity: 0.38,
  })

  // 米黄色石漆
  const stonePaint = new THREE.MeshStandardMaterial({
    map: baked(loader, 'stone', anisotropy),
    bumpMap: baked(loader, 'stone-bump', anisotropy),
    bumpScale: 0.14,
    color: 0xf1eade,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.28,
  })

  const glassCurtainTex = createGlassCurtainTexture()
  setAnisotropy(glassCurtainTex, anisotropy)
  const glassCurtain = new THREE.MeshStandardMaterial({
    map: glassCurtainTex,
    roughness: 0.16,
    metalness: 0.3,
    envMapIntensity: 1.15,
  })

  const track = new THREE.MeshStandardMaterial({
    bumpScale: 0.7,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.25,
  })
  // Low-frequency weathering breaks up the repeated rubber grain. More scuffing
  // on the run-offs behind the goals, where the photos show dark repairs.
  track.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 fieldPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        fieldPoint=(modelMatrix*vec4(position,1.)).xz;
      `)
    shader.fragmentShader = 'varying vec2 fieldPoint;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        #include <color_fragment>
        vec2 p=fieldPoint;
        float worn=sin(.9*p.x+sin(.44*p.y))*sin(1.1*p.y+.5*sin(p.x*.69))
          +.41*sin(3.4*p.x+sin(5.*p.y))+.24*cos(7.5*p.y+3.7*p.x);
        vec2 localField=abs(p-vec2(${stadium.center.x},${stadium.center.z}));
        float apron=smoothstep(52.,55.,localField.y)*(1.-smoothstep(22.,30.,localField.x));
        float repair=smoothstep(.85,1.34,worn+.15*sin(40.*p.y));
        diffuseColor.rgb*=vec3(.73,.76,.85)*(.91+.075*worn);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.035,.038),apron*.65*repair);
      `)
  }
  const trackWallTex = createTrackWallTexture()
  setAnisotropy(trackWallTex, anisotropy)
  const trackWall = new THREE.MeshStandardMaterial({
    map: trackWallTex,
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  // 西侧看台的蓝绿分区涂装、红色分隔带和暗红色入口台阶，均按实拍取色。
  const standTeal = new THREE.MeshStandardMaterial({ color: 0x2ca68c, roughness: 0.9, metalness: 0 })
  const standBlue = new THREE.MeshStandardMaterial({ color: 0x2f79b7, roughness: 0.9, metalness: 0 })
  const standRed = new THREE.MeshStandardMaterial({ color: 0xa83a30, roughness: 0.88, metalness: 0 })
  const standMaroon = new THREE.MeshStandardMaterial({ color: 0x7a3530, roughness: 0.9, metalness: 0 })
  const trackScreen = new THREE.MeshStandardMaterial({ color: 0x1f725d, roughness: 0.88, metalness: 0 })

  let redConcrete: THREE.MeshStandardMaterial | undefined
  const basketball = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 })
  const basketballHalf = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 })
  const tennis = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 })
  const football = new THREE.MeshStandardMaterial({ color: 0xccd3cd, roughness: 0.95, metalness: 0 })
  const courtSurround = new THREE.MeshStandardMaterial({ color: 0xa85750, roughness: 0.92, metalness: 0 })

  const steelDark = new THREE.MeshStandardMaterial({ color: 0x2c3237, roughness: 0.44, metalness: 0.62 })
  const steelLight = new THREE.MeshStandardMaterial({ color: 0xc6cbd0, roughness: 0.25, metalness: 0.9 })
  const windowFrame = new THREE.MeshStandardMaterial({ color: 0x2a3034, roughness: 0.5, metalness: 0.55 })
  const windowFrameLight = new THREE.MeshStandardMaterial({
    color: 0xd8d8d2,
    roughness: 0.46,
    metalness: 0.3,
  })
  const windowGlass = new THREE.MeshStandardMaterial({
    color: 0x324852,
    roughness: 0.06,
    metalness: 0.68,
    envMapIntensity: 1.5,
  })
  const curtainTex = createCurtainTexture()
  curtainTex.anisotropy = anisotropy
  const windowGlassCurtain = new THREE.MeshStandardMaterial({
    map: curtainTex,
    roughness: 0.84,
    metalness: 0,
    color: 0xd8d1bf,
  })
  const acUnit = new THREE.MeshStandardMaterial({ color: 0xd6d3ca, roughness: 0.62, metalness: 0.12 })
  const recess = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.92, metalness: 0 })
  const doorGlass = new THREE.MeshStandardMaterial({
    color: 0x17262e,
    roughness: 0.08,
    metalness: 0.55,
    envMapIntensity: 1.3,
  })
  const roof = new THREE.MeshStandardMaterial({ color: 0x575b60, roughness: 0.9, metalness: 0.08 })
  const blueRoof = new THREE.MeshStandardMaterial({ color: 0x3a7ea5, roughness: 0.74, metalness: 0.06 })
  const gateCream = new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.72, metalness: 0 })
  const gateRed = new THREE.MeshStandardMaterial({ color: 0x743c33, roughness: 0.86, metalness: 0.02 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc5a05a, roughness: 0.36, metalness: 0.78 })
  const yellowPaint = new THREE.MeshStandardMaterial({ color: 0xd9ae35, roughness: 0.86, metalness: 0.02 })
  const slabConcrete = new THREE.MeshStandardMaterial({ color: 0xd9d6ce, roughness: 0.86, metalness: 0 })
  const stone = pbrMaterial(loader, 'plaster', anisotropy, {
    color: 0xa9c2db,
    normalScale: new THREE.Vector2(0.32, 0.32),
  })
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 masonry;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec4 pStone=vec4(position,1.);
      #ifdef USE_INSTANCING
        pStone=instanceMatrix*pStone;
      #endif
      masonry=(modelMatrix*pStone).xyz;
    `,
      )
    shader.fragmentShader =
      'varying vec3 masonry;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 cell=vec2((masonry.x+masonry.z)/1.2,masonry.y/.44);
      float variation=fract(sin(dot(floor(cell),vec2(19.43,33.71)))*2194.1);
      vec2 seam=min(fract(cell),1.-fract(cell));
      vec2 grout=smoothstep(vec2(.0),vec2(.008,.018)+fwidth(cell),seam);
      float grain=fract(sin(dot(floor(cell*vec2(405.,154.)),vec2(42.3,36.87)))*4375.1);
      diffuseColor.rgb*=.93+.13*variation+.17*(grain-.5);
      diffuseColor.rgb*=mix(.66+.34*grout.x*grout.y,1.,abs(normalize(cross(dFdx(masonry),dFdy(masonry))).y));
    `,
      )
  }
  // 该着色器只依赖世界坐标（modelMatrix * position），合批烘焙到世界空间后画面一致。
  stone.userData.staticMergeSafe = true
  const blackGranite = new THREE.MeshStandardMaterial({ color: 0x1f2327, roughness: 0.32, metalness: 0.25 })

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x156c86,
    roughness: 0.18,
    metalness: 0,
    transparent: true,
    opacity: 0.95,
    envMapIntensity: 0.72,
    clearcoat: 0.35,
    clearcoatRoughness: 0.12,
  })
  const pondRim = new THREE.MeshStandardMaterial({ color: 0xdbedf2, roughness: 0.8, metalness: 0 })
  const boulder = new THREE.MeshStandardMaterial({ color: 0xa99d84, roughness: 0.95, metalness: 0 })
  const conifer = new THREE.MeshStandardMaterial({
    color: 0x315a35,
    roughness: 0.94,
    metalness: 0,
    flatShading: true,
  })

  const hedgeTex = createHedgeTexture()
  setAnisotropy(hedgeTex, anisotropy)
  const hedge = new THREE.MeshStandardMaterial({
    map: hedgeTex,
    color: 0x8daf7e,
    roughness: 0.95,
    metalness: 0,
  })
  const foliage = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0,
    flatShading: true,
  })
  const leafTextureA = createLeafClusterTexture(0)
  const leafTextureB = createLeafClusterTexture(1)
  leafTextureA.anisotropy = anisotropy
  leafTextureB.anisotropy = anisotropy
  const leafA = new THREE.MeshStandardMaterial({
    map: leafTextureA,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0,
    color: 0xffffff,
  })
  const leafB = new THREE.MeshStandardMaterial({
    map: leafTextureB,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0,
    color: 0xffffff,
  })
  const trunk = new THREE.MeshStandardMaterial({ color: 0x5b4633, roughness: 1, metalness: 0 })
  const palmLeaf = new THREE.MeshStandardMaterial({
    color: 0x4b873c,
    roughness: 0.82,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: 0xffd897,
    emissiveIntensity: 1.4,
    roughness: 0.35,
    metalness: 0,
  })
  const redFlag = new THREE.MeshStandardMaterial({
    color: 0xc23c31,
    roughness: 0.82,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  const softShadowTex = createSoftShadowTexture()
  softShadowTex.anisotropy = anisotropy
  const contactShadow = new THREE.MeshBasicMaterial({
    map: softShadowTex,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    color: 0x000000,
    toneMapped: false,
  })

  return {
    grass,
    pavers,
    asphalt,
    brick,
    concrete,
    wood,
    turf,
    tile,
    stonePaint,
    glassCurtain,
    track,
    trackWall,
    standTeal,
    standBlue,
    standRed,
    standMaroon,
    trackScreen,
    // No current outdoor mesh uses this surface. Keep it available without two extra downloads.
    get redConcrete() {
      return redConcrete ??= new THREE.MeshStandardMaterial({
        map: baked(loader, 'red', anisotropy),
        bumpMap: baked(loader, 'red-bump', anisotropy),
        bumpScale: 0.35,
        roughness: 0.86,
        metalness: 0,
        envMapIntensity: 0.25,
      })
    },
    basketball,
    basketballHalf,
    tennis,
    football,
    courtSurround,
    steelDark,
    steelLight,
    windowFrame,
    windowFrameLight,
    windowGlass,
    windowGlassCurtain,
    acUnit,
    recess,
    doorGlass,
    roof,
    blueRoof,
    gateCream,
    gateRed,
    brass,
    yellowPaint,
    slabConcrete,
    stone,
    blackGranite,
    water,
    pondRim,
    boulder,
    conifer,
    hedge,
    foliage,
    leafA,
    leafB,
    trunk,
    palmLeaf,
    lampGlow,
    redFlag,
    contactShadow,
  }
}
