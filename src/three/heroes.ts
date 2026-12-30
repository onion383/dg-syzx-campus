import * as THREE from 'three'
import { buildTeachingCourt, trimLegacyWing } from './teachingCourt'
import { buildCanteen } from './canteen'
import { buildLibrary } from './library'
import { buildAdmin } from './admin'
import { buildDormFour } from './dormFour'
import { finishGate } from './gate'
import { detailGym } from './gym'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { oldDormLayouts } from '../data/oldDorm'
import { gateApproach, mapToWorld } from '../data/campus'
import type { Materials } from './materials'
import { assetUrl } from './textures'
import { createFacades, type FacadeIndex } from './facades'
import { CENTRAL_PODIUM_Y, SCIENCE_TERRACE_Y, TEACH1_PODIUM_Y, LIBRARY_TERRACE } from '../data/terrain'

/**
 * 已经由 Blender 建模并替换掉 Three.js 程序化体量的建筑。
 * 这些建筑的外观由 public/models/*.glb 提供；碰撞盒和地面接触阴影仍由数据生成。
 */
interface HeroAssetDef {
  ids: string[]
  url: string
  originPx: { x: number; y: number }
  /** 放在抬高的台地/地基上时的垂直位移（米） */
  baseY?: number
}

const HERO_ASSETS: HeroAssetDef[] = [
  {
    ids: ['canteen2', 'dorm5'],
    url: 'models/dorm5-canteen2.glb',
    // 5号宿舍/2号饭堂组合的中心点（地图像素）
    originPx: { x: 538, y: 156 },
  },
  {
    ids: ['teacherDorm'],
    url: 'models/teacher-dorm.glb',
    // 教师公寓 rect x636..784, y131..179
    originPx: { x: 710, y: 155 },
  },
  {
    ids: ['teach1'],
    url: 'models/teach1.glb',
    // 高一教学楼整体 bounding box 中心
    originPx: { x: 265, y: 878 },
    baseY: TEACH1_PODIUM_Y,
  },
  {
    ids: ['teacherOffice'],
    url: 'models/teacherOffice.glb',
    // 教师办公楼 rect x180..214, y730..930
    originPx: { x: 197, y: 820 },
    baseY: TEACH1_PODIUM_Y,
  },
  {
    ids: ['tansuo'],
    url: 'models/tansuo.glb',
    // 探究楼 rect x350..380, y950..1000
    originPx: { x: 401, y: 975 }, baseY: TEACH1_PODIUM_Y,
  },
  {
    ids: ['clinic'],
    url: 'models/clinic.glb',
    // 医务室 rect x380..455, y950..1000
    originPx: { x: 432.5, y: 975 }, baseY: TEACH1_PODIUM_Y,
  },
  {
    ids: ['gym'],
    url: 'models/gym.glb',
    // 体育馆 rect x450..615, y236..472
    originPx: { x: 532.5, y: 354 },
    baseY: CENTRAL_PODIUM_Y,
  },
  {
    ids: ['art'],
    url: 'models/art.glb',
    // 艺术楼 rect x355..459, y652..700
    originPx: { x: 407, y: 676 },
    baseY: CENTRAL_PODIUM_Y,
  },
  {
    ids: ['science'],
    url: 'models/science.glb',
    // 科学楼 rect x286..350, y730..930
    originPx: { x: 318, y: 830 },
    baseY: SCIENCE_TERRACE_Y,
  },
  {
    ids: ['bigsteps'],
    url: 'models/bigsteps.glb',
    // 大阶梯课室 rect x350..405, y790..850
    originPx: { x: 377.5, y: 820 },
    baseY: SCIENCE_TERRACE_Y,
  },
  {
    ids: ['seGate'],
    url: 'models/se-gate.glb',
    // 东南门门洞中心（与 boundary.gates.se / gateDetails.se 一致）
    originPx: { x: 515, y: gateApproach.end },
  },
]

export const BLENDER_BUILDING_IDS = new Set([
  'canteen2',
  'dorm5',
  'teach3',
  'teacherDorm',
  'teacherOffice',
  'teach2',
  'teach1',
  'tansuo',
  'clinic',
  'gym',
  'library',
  'admin',
  'art',
  'dorm1',
  'dorm2',
  'dorm3',
  'dorm4',
  'canteen1',
  'science',
  'bigsteps',
])
export const BLENDER_STRUCTURE_IDS = new Set(['seGate'])

/**
 * 加载 Blender 导出的 GLB，并把 Blender 里的材质名映射回项目已有的 Three.js 材质
 * （瓷砖贴图、玻璃、窗帘、钢栏杆、标语红色等在 Three.js 中继续生效）。
 */
export function loadBlenderHeroes(
  root: THREE.Group,
  materials: Materials,
  manager: THREE.LoadingManager,
  renderer: THREE.WebGLRenderer,
  colliders: THREE.Box3[],
): void {
  const materialByName: Record<string, THREE.Material> = {
    tile: materials.tile,
    stonePaint: materials.stonePaint,
    windowFrame: materials.windowFrame,
    windowFrameLight: materials.windowFrameLight,
    windowGlass: materials.windowGlass,
    windowGlassCurtain: materials.windowGlassCurtain,
    steelDark: materials.steelDark,
    steelLight: materials.steelLight,
    slabConcrete: materials.slabConcrete,
    roof: materials.roof,
    blueRoof: materials.blueRoof,
    glassCurtain: materials.glassCurtain,
    acUnit: materials.acUnit,
    recess: materials.recess,
    stone: materials.stone,
    redFlag: materials.redFlag,
    brass: materials.brass,
    hedge: materials.hedge,
    gateCream: materials.gateCream,
    gateRed: materials.gateRed,
    yellowPaint: materials.yellowPaint,
  }

  const loader = new GLTFLoader(manager)
  const draco = new DRACOLoader(manager)
  draco.setDecoderPath(assetUrl('draco/'))
  loader.setDRACOLoader(draco)
  buildCanteen(root, materials, colliders, manager)
  buildLibrary(root, materials, colliders, manager)
  buildAdmin(root, materials, colliders, manager)
  buildDormFour(root, materials, colliders, manager)
  buildTeachingCourt(root, materials, colliders, manager)
  const decorate = createFacades(materials, manager, colliders)
  // 旧宿舍使用实拍重建的参数模型。沿用场景名称，以便地图、反射烘焙和调试定位。
  for (const {def,origin} of oldDormLayouts) {
    const model=new THREE.Group()
    model.position.set(origin.cx,def.id==='dorm3'?LIBRARY_TERRACE:0,origin.cz)
    model.rotation.y=-Math.PI/2
    model.updateMatrixWorld()
    model.name='blender-'+def.id
    decorate(model,def.id)
    root.add(model)
  }
  const index = new THREE.FileLoader(manager)
    .setResponseType('json')
    .loadAsync(assetUrl('models/facades.json'))
    .then((value) => value as unknown as FacadeIndex)
    .catch(() => null)
  for (const asset of HERO_ASSETS) {
    // 额外挂一个加载项，确保 loading 界面等到 GLB 解析完成才关闭
    const marker = `hero:${asset.url}`
    manager.itemStart(marker)
    loader.load(
      assetUrl(asset.url),
      async (gltf) => {
        const model = gltf.scene
        model.name = `blender-${asset.ids.join('-')}`
        const origin = mapToWorld(asset.originPx.x, asset.originPx.y)
        model.position.set(origin.x, asset.baseY ?? 0, origin.z)
        model.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return
          const mesh = child as THREE.Mesh
          mesh.castShadow = true
          mesh.receiveShadow = true
          const replace = (source: THREE.Material): THREE.Material => materialByName[source.name] ?? source
          if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(replace)
          else mesh.material = replace(mesh.material)
        })
        const data = await index
        const id = asset.url.slice('models/'.length, -4)
        // The gate is already a complete hand-built Blender asset.  The incremental
        // facade data was extracted from an older gate and added old mirrored
        // windows/AC on top of the new guardhouse, which made the window look
        // backwards.  Never apply the generic facade overlay to the gate.
        if (data?.[id] && id !== 'se-gate') decorate(model, id, data[id])
        if (id === 'teach1') trimLegacyWing(model)
        if(id==='clinic'||id==='tansuo') model.scale.x=.6
        if (id === 'gym') detailGym(model)
        if (id === 'se-gate') finishGate(model, materials, manager, colliders)
        root.add(model)
        // 静态阴影只生成一次；模型异步到达后需要重新烘一次 shadow map
        renderer.shadowMap.needsUpdate = true
        manager.itemEnd(marker)
      },
      undefined,
      (error) => {
        console.warn(`[campus] Blender GLB 加载失败（${asset.url}），对应建筑暂时缺失：`, error)
        manager.itemEnd(marker)
      },
    )
  }
}
