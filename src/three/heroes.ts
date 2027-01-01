import { loadTextureWithRetry } from './textures'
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
import { CENTRAL_PODIUM_Y, SCIENCE_TERRACE_Y, TEACH1_PODIUM_Y } from '../data/terrain'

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

// 在同步生成地形和材质之前发起请求，让下载与场景构建重叠。
export function createHeroLoader(manager: THREE.LoadingManager) {
  const draco = new DRACOLoader(manager)
  draco.setDecoderPath(assetUrl('draco/'))
  draco.preload()
  const index = new THREE.FileLoader(manager)
    .setResponseType('json')
    .loadAsync(assetUrl('models/facades.json'))
    .then((value) => value as unknown as FacadeIndex)
    .catch(() => null)
  return { index, draco }
}

export type BuildingZone = 'gate' | 'south' | 'north'

function zoneOf(asset: HeroAssetDef): BuildingZone {
  if (asset.ids.includes('seGate')) return 'gate'
  return asset.originPx.y < 720 ? 'north' : 'south'
}

export function requestHeroAssets(manager: THREE.LoadingManager, shared: ReturnType<typeof createHeroLoader>, zone: BuildingZone) {
  const loader = new GLTFLoader(manager).setDRACOLoader(shared.draco)
  const models = HERO_ASSETS.filter(asset => zoneOf(asset) === zone).map(asset => {
    const id = asset.url.slice('models/'.length, -4)
    const probe = loadTextureWithRetry(manager, assetUrl('reflections/' + id + '.webp'), '#3a4a54')
    probe.colorSpace = THREE.SRGBColorSpace
    const url = assetUrl(asset.url)
    manager.itemStart(url)
    // 预取阶段只下载 GLB 字节流（纯网络 I/O）；解压/解析与场景构建留到首帧后由 loadBlenderHeroes 触发，
    // 这样提前下载不会占用首屏主线程。
    const buffer = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.arrayBuffer()
      })
      .finally(() => manager.itemEnd(url))
    buffer.catch(() => {})
    return { asset, id, probe, buffer }
  })
  return { index: shared.index, models, zone, loader }
}

/**
 * 加载 Blender 导出的 GLB，并把 Blender 里的材质名映射回项目已有的 Three.js 材质
 * （瓷砖贴图、玻璃、窗帘、钢栏杆、标语红色等在 Three.js 中继续生效）。
 */
export function loadBlenderHeroes(
  requests: ReturnType<typeof requestHeroAssets>,
  root: THREE.Group,
  materials: Materials,
  manager: THREE.LoadingManager,
  colliders: THREE.Box3[],
  onModelAdded?: () => void,
): () => void {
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

  const decorate = requests.zone === 'gate' ? null : createFacades(materials, manager, colliders)
  const resourcePath = assetUrl('models/')
  for (const { asset, id, probe, buffer } of requests.models) {
    // 立面和碰撞盒也完成后再通知加载管理器。
    const marker = 'hero:' + asset.url
    manager.itemStart(marker)
    const gltf = buffer.then(bytes => requests.loader.parseAsync(bytes, resourcePath))
    void Promise.all([gltf, requests.index]).then(([result, data]) => {
      const model = result.scene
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
      // The gate is already a complete hand-built Blender asset.  The incremental
      // facade data was extracted from an older gate and added old mirrored
      // windows/AC on top of the new guardhouse, which made the window look
      // backwards.  Never apply the generic facade overlay to the gate.
      if (data?.[id]) decorate?.(model, id, data[id], probe)
      if (id === 'teach1') trimLegacyWing(model)
      if(id==='clinic'||id==='tansuo') model.scale.x=.6
      if (id === 'gym') detailGym(model)
      if (id === 'se-gate') finishGate(model, materials, probe, colliders)
      root.add(model)
      onModelAdded?.()
    }).catch(error => {
      console.warn('[campus] Blender GLB 加载失败：', asset.url, error)
    }).finally(() => manager.itemEnd(marker))
  }
  // The gate is supplied entirely by its GLB. Other districts also have procedural buildings.
  const zone = requests.zone
  return () => {
    if (!decorate) return
    if (zone === 'south') {
      buildCanteen(root, materials, colliders, manager)
      buildTeachingCourt(root, materials, colliders, manager)
    } else if (zone === 'north') {
      buildLibrary(root, materials, colliders, manager)
      buildAdmin(root, materials, colliders, manager)
      buildDormFour(root, materials, colliders, manager)
    }
    // 旧宿舍使用实拍重建的参数模型。沿用场景名称，以便地图、反射烘焙和调试定位。
    for (const {def,origin} of oldDormLayouts) {
      if (zone !== (def.id === 'dorm1' ? 'south' : 'north')) continue
      const model=new THREE.Group()
      model.position.set(origin.cx,0,origin.cz)
      model.rotation.y=-Math.PI/2
      model.updateMatrixWorld()
      model.name='blender-'+def.id
      decorate(model,def.id)
      root.add(model)
    }
  }
}
