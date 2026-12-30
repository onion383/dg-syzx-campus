import * as THREE from 'three'
import {
  buildings,
  mapToWorld,
  rectToWorld,
  type BuildingDef,
  type BuildingEntrance,
  type BuildingKind,
  type BuildingSign,
  type BuildingVolume,
  type FacadeSide,
  type WindowConfig,
} from '../data/campus'
import type { DetailBatch, WindowOptions } from './batchers'
import { boxGeometryWorldUV, planeGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { createTextTexture, mulberry32 } from './textures'
import { BLENDER_BUILDING_IDS } from './heroes'
import { SENIOR_Y, SCIENCE_TERRACE_Y, SCIENCE_LOBBY } from '../data/terrain'

const DEFAULT_WINDOWS: Record<BuildingKind, WindowConfig> = {
  teaching: { width: 1.5, height: 1.65, spacing: 3.6 },
  dorm: { width: 1.3, height: 1.45, spacing: 3.3 },
  tower: { width: 1.25, height: 1.45, spacing: 3.0 },
  gym: { width: 2.4, height: 3.2, spacing: 7 },
  library: { width: 1.7, height: 1.6, spacing: 3.8 },
  admin: { width: 1.35, height: 1.55, spacing: 2.9 },
  art: { width: 1.7, height: 1.6, spacing: 3.8 },
  canteen: { width: 2.2, height: 2.0, spacing: 5.0 },
  medical: { width: 1.3, height: 1.35, spacing: 3.0 },
  service: { width: 1.3, height: 1.4, spacing: 3.2 },
}

const SIDES: FacadeSide[] = ['s', 'n', 'e', 'w']

function sideVectors(side: FacadeSide): { nx: number; nz: number; rotY: number } {
  switch (side) {
    case 's':
      return { nx: 0, nz: 1, rotY: 0 }
    case 'n':
      return { nx: 0, nz: -1, rotY: Math.PI }
    case 'e':
      return { nx: 1, nz: 0, rotY: Math.PI / 2 }
    case 'w':
      return { nx: -1, nz: 0, rotY: -Math.PI / 2 }
  }
}

function hasOpenCorridor(def: BuildingDef): boolean {
  if (def.openCorridor !== undefined) return def.openCorridor
  if (def.kind === 'teaching' || def.kind === 'dorm') return true
  // 4号宿舍：长条形外廊高层，照片里能看到晾衣外廊
  if (def.kind === 'tower' && def.id === 'dorm4') return true
  return false
}

interface PatternItem {
  /** 这一组是几扇窗（同宽） */
  panes?: number
  /** 一扇窗的宽度（米），省略用立面默认值 */
  paneWidth?: number
  /** 同组窗之间的缝（米） */
  paneGap?: number
  /** 这一组之后留多少米实墙 */
  gap: number
  /** 楼梯间窄窗（通高、单扇） */
  stair?: boolean
  /** 纯实墙 */
  blank?: number
}

interface FacadePattern {
  pattern: PatternItem[]
  paneWidth: number
  paneGap: number
  /** 立面两端至少留多少米 */
  margin: number
  /** 随机多少比例的窗做窗帘/百叶 */
  curtainRatio: number
}

interface WindowSlot {
  along: number
  width: number
  height: number
  stair: boolean
  index: number
}

/**
 * 实拍照片里的教室/宿舍窗不是等距小方格，而是：
 * 2–4 扇一组的窗组 + 宽窄不一的实墙垛 + 楼梯间窄窗。
 * 下面按“窗组模式”从立面左端往右排，排不下时保留剩余实墙。
 */
const CLASSROOM_PATTERN: PatternItem[] = [
  { panes: 3, gap: 1.3 },
  { stair: true, gap: 1.5 },
  { panes: 2, gap: 1.8 },
  { panes: 4, gap: 1.4 },
  { panes: 3, gap: 2.1 },
  { panes: 2, gap: 1.0 },
  { stair: true, gap: 1.2 },
  { panes: 3, gap: 1.6 },
  { panes: 4, gap: 1.9 },
  { panes: 2, gap: 1.2 },
  { panes: 3, gap: 1.7 },
]

const DORM_PATTERN: PatternItem[] = [
  { panes: 2, gap: 1.4 },
  { panes: 3, gap: 2.1 },
  { panes: 2, gap: 0.9 },
  { stair: true, gap: 1.3 },
  { panes: 2, gap: 2.2 },
  { panes: 3, gap: 1.4 },
  { panes: 2, gap: 1.6 },
  { panes: 2, gap: 1.1 },
]

const PUBLIC_PATTERN: PatternItem[] = [
  { panes: 2, gap: 1.7 },
  { panes: 3, gap: 2.2 },
  { panes: 2, gap: 1.2 },
  { panes: 4, gap: 2.4 },
  { panes: 2, gap: 1.6 },
  { panes: 3, gap: 1.9 },
]

const ADMIN_PATTERN: PatternItem[] = [
  { panes: 1, gap: 1.4 },
  { panes: 2, gap: 1.9 },
  { panes: 1, gap: 1.1 },
  { panes: 2, gap: 2.2 },
  { panes: 1, gap: 1.6 },
]

const GYM_PATTERN: PatternItem[] = [
  { panes: 3, gap: 2.6 },
  { panes: 2, gap: 1.8 },
  { panes: 3, gap: 3.0 },
]

function hashSeed(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function patternFor(def: BuildingDef): FacadePattern {
  if (def.kind === 'dorm' || def.id === 'dorm4') {
    return { pattern: DORM_PATTERN, paneWidth: 1.03, paneGap: 0.16, margin: 1.25, curtainRatio: 0.32 }
  }
  if (def.kind === 'teaching') {
    return { pattern: CLASSROOM_PATTERN, paneWidth: 1.0, paneGap: 0.16, margin: 1.15, curtainRatio: 0.27 }
  }
  if (def.kind === 'gym') {
    return { pattern: GYM_PATTERN, paneWidth: 2.2, paneGap: 0.2, margin: 2.5, curtainRatio: 0.1 }
  }
  if (def.kind === 'admin') {
    return { pattern: ADMIN_PATTERN, paneWidth: 0.95, paneGap: 0.15, margin: 1.25, curtainRatio: 0.2 }
  }
  const paneWidth = def.kind === 'library' || def.kind === 'art' ? 1.15 : 1.2
  return {
    pattern: PUBLIC_PATTERN,
    paneWidth,
    paneGap: 0.18,
    margin: 1.4,
    curtainRatio: def.kind === 'canteen' ? 0.12 : 0.22,
  }
}

function layoutWindows(
  length: number,
  pattern: FacadePattern,
  windowHeight: number,
  floorH: number,
): WindowSlot[] {
  const margin = Math.min(pattern.margin, length * 0.16)
  const usable = length - margin * 2
  const result: WindowSlot[] = []
  const stairHeight = Math.min(2.35, floorH * 0.62)
  let cursor = 0
  let itemIndex = 0
  let slotIndex = 0
  while (cursor < usable - 0.5 && itemIndex < 64) {
    const item = pattern.pattern[itemIndex % pattern.pattern.length]
    if (item.blank) {
      cursor += item.blank
      itemIndex++
      continue
    }
    if (item.stair) {
      const stairWidth = 0.8
      if (cursor + stairWidth > usable) break
      result.push({
        along: -length / 2 + margin + cursor + stairWidth / 2,
        width: stairWidth,
        height: stairHeight,
        stair: true,
        index: slotIndex++,
      })
      cursor += stairWidth + item.gap
      itemIndex++
      continue
    }
    const panes = item.panes ?? 1
    const paneW = item.paneWidth ?? pattern.paneWidth
    const paneGap = item.paneGap ?? pattern.paneGap
    const groupWidth = panes * paneW + (panes - 1) * paneGap
    if (cursor + groupWidth > usable + 0.01) break
    for (let p = 0; p < panes; p++) {
      const center = cursor + p * (paneW + paneGap) + paneW / 2
      result.push({
        along: -length / 2 + margin + center,
        width: paneW,
        height: windowHeight,
        stair: false,
        index: slotIndex++,
      })
    }
    cursor += groupWidth + item.gap
    itemIndex++
  }
  return result
}

function addTowerWindows(def: BuildingDef, volume: BuildingVolume, batch: DetailBatch): void {
  const rect = rectToWorld(volume.rect)
  const baseY = volume.baseY ?? 0
  const floorH = volume.height / volume.floors
  const windowW = 1.24
  const windowH = Math.min(1.55, floorH * 0.52)
  // 南立面：中间一条竖向凹槽（楼梯/阳台），两侧各一组窗；
  // 5 号宿舍左 3 右 4，教师公寓左右各 3（按航拍截图数）。
  const centerWidth = Math.max(3.6, rect.w * 0.105)
  const pierWidth = 1.05
  const leftCount = 3
  const rightCount = def.id === 'teacherDorm' ? 3 : 4
  const leftStart = rect.minX + 1.1
  const leftEnd = rect.cx - centerWidth / 2 - pierWidth
  const rightStart = rect.cx + centerWidth / 2 + pierWidth
  const rightEnd = rect.maxX - 1.1
  const evenly = (start: number, end: number, count: number): number[] => {
    if (count <= 1) return [(start + end) / 2]
    const result: number[] = []
    for (let i = 0; i < count; i++) result.push(start + ((end - start) * i) / (count - 1))
    return result
  }
  const southPositions = [
    ...evenly(leftStart + windowW / 2, leftEnd - windowW / 2, leftCount),
    ...evenly(rightStart + windowW / 2, rightEnd - windowW / 2, rightCount),
  ].map((x) => x - rect.cx)

  const sideGroups: Record<'n' | 'e' | 'w', number[]> = { n: [], e: [], w: [] }
  for (const side of ['n', 'e', 'w'] as const) {
    const length = side === 'n' ? rect.w : rect.d
    const margin = 1.2
    const centerGap = length > 30 ? 4.6 : 2.3
    const half = (length - margin * 2 - centerGap) / 2
    const perGroup = half > 14 ? 3 : half > 8 ? 2 : 1
    const groupCenters = [-length / 2 + margin + half / 2, length / 2 - margin - half / 2]
    for (const gc of groupCenters) {
      const halfSpan = Math.max(windowW, half - windowW * 0.5 - 0.6) / 2
      for (let i = 0; i < perGroup; i++) {
        sideGroups[side].push(perGroup === 1 ? gc : gc - halfSpan + (2 * halfSpan * i) / (perGroup - 1))
      }
    }
  }

  for (let floor = 0; floor < volume.floors; floor++) {
    const y = baseY + (floor + 0.5) * floorH
    const styleSeed = `${def.id}:${volume.rect.x}:${floor}`
    const curtainChance = mulberry32(hashSeed(styleSeed + ':curtain'))
    const glassFor = (index: number): WindowOptions => {
      const rng = mulberry32(hashSeed(`${styleSeed}:${index}`))
      return {
        glass: rng() < 0.18 ? 'curtain' : 'glass',
        frame: 'dark',
      }
    }
    void curtainChance
    southPositions.forEach((along, i) => {
      batch.addWindow(rect.cx, rect.cz, rect.w / 2, rect.d / 2, 's', along, y, windowW, windowH, glassFor(i))
    })
    for (const side of ['n', 'e', 'w'] as const) {
      sideGroups[side].forEach((along, i) => {
        batch.addWindow(
          rect.cx,
          rect.cz,
          rect.w / 2,
          rect.d / 2,
          side,
          along,
          y,
          windowW,
          windowH,
          glassFor(100 + i),
        )
      })
    }
  }
}

function addWindows(def: BuildingDef, volume: BuildingVolume, batch: DetailBatch): void {
  if (volume.windows === false) return
  // 5 号宿舍塔楼、教师公寓：独立的高层立面（竖向凹槽 + 两侧窗组）
  if (def.kind === 'tower' && def.id !== 'dorm4') {
    addTowerWindows(def, volume, batch)
    return
  }
  const cfg: WindowConfig = { ...DEFAULT_WINDOWS[def.kind], ...def.window }
  const rect = rectToWorld(volume.rect)
  const baseY = volume.baseY ?? 0
  const floorH = volume.height / volume.floors
  const windowH = Math.min(cfg.height, floorH * 0.56)
  const pattern = patternFor(def)

  for (const side of SIDES) {
    const length = side === 's' || side === 'n' ? rect.w : rect.d
    if (length < 4) continue
    const slots = layoutWindows(length, pattern, windowH, floorH)
    for (let floor = 0; floor < volume.floors; floor++) {
      const y = baseY + (floor + 0.5) * floorH
      const rng = mulberry32(hashSeed(`${def.id}:${volume.rect.x}:${side}:${floor}`))
      for (const slot of slots) {
        const isCurtain = !slot.stair && rng() < pattern.curtainRatio
        const options: WindowOptions = {
          glass: isCurtain ? 'curtain' : 'glass',
          frame: 'light',
        }
        batch.addWindow(
          rect.cx,
          rect.cz,
          rect.w / 2,
          rect.d / 2,
          side,
          slot.along,
          y,
          slot.width,
          slot.height,
          options,
        )
        // 照片里窗下、外廊边有不少空调外机；按比例随机挂一些
        const acChance =
          def.kind === 'dorm' || def.id === 'dorm4'
            ? 0.14
            : def.kind === 'teaching'
              ? 0.09
              : def.kind === 'gym'
                ? 0
                : 0.06
        const acY = y - slot.height / 2 - 0.48
        if (!slot.stair && slot.width < 1.6 && acY > baseY + 1.35 && rng() < acChance) {
          batch.addACUnit(
            rect.cx,
            rect.cz,
            rect.w / 2,
            rect.d / 2,
            side,
            slot.along + (rng() - 0.5) * 0.35,
            acY,
          )
        }
      }
    }
  }
}

function addCorridors(def: BuildingDef, volume: BuildingVolume, batch: DetailBatch): void {
  if (!hasOpenCorridor(def)) return
  const rect = rectToWorld(volume.rect)
  const baseY = volume.baseY ?? 0
  const floorH = volume.height / volume.floors
  // 米黄色宿舍和 4 号宿舍的外廊栏杆是浅色；教学区是深灰金属栏杆
  const railStyle = def.material === 'stonePaint' || def.id === 'dorm4' ? 'light' : 'dark'
  for (let floor = 1; floor < volume.floors; floor++) {
    const y = baseY + floor * floorH
    for (const side of SIDES) {
      batch.addCorridor(rect.cx, rect.cz, rect.w, rect.d, side, y, railStyle)
    }
  }

  // 外廊的支撑柱：不是悬挑的纸片楼。柱子在外廊最外沿，落到地面。
  const columnSize = 0.44
  const columnOffset = 0.92
  const columnY = baseY + volume.height / 2
  const materialKind = def.material === 'tile' ? 'tile' : 'stonePaint'
  for (const x of [rect.minX - columnOffset, rect.maxX + columnOffset]) {
    for (const z of [rect.minZ - columnOffset, rect.maxZ + columnOffset]) {
      batch.addColumn(x, columnY, z, columnSize, volume.height, materialKind)
    }
  }
  const addRowColumns = (length: number, place: (along: number) => void): void => {
    const interior = Math.max(0, Math.round(length / 9) - 1)
    for (let i = 0; i < interior; i++) {
      place(-length / 2 + (length * (i + 1)) / (interior + 1))
    }
  }
  addRowColumns(rect.w, (along) => {
    batch.addColumn(
      rect.cx + along,
      columnY,
      rect.cz + rect.d / 2 + columnOffset,
      columnSize,
      volume.height,
      materialKind,
    )
    batch.addColumn(
      rect.cx + along,
      columnY,
      rect.cz - rect.d / 2 - columnOffset,
      columnSize,
      volume.height,
      materialKind,
    )
  })
  addRowColumns(rect.d, (along) => {
    batch.addColumn(
      rect.cx + rect.w / 2 + columnOffset,
      columnY,
      rect.cz + along,
      columnSize,
      volume.height,
      materialKind,
    )
    batch.addColumn(
      rect.cx - rect.w / 2 - columnOffset,
      columnY,
      rect.cz + along,
      columnSize,
      volume.height,
      materialKind,
    )
  })
}

function addVolume(
  def: BuildingDef,
  volume: BuildingVolume,
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
): void {
  const rect = rectToWorld(volume.rect)
  const baseY = volume.baseY ?? 0
  const uvScale = def.material === 'tile' ? 1 : 2
  const wallMaterial = def.material === 'tile' ? materials.tile : materials.stonePaint

  const body = new THREE.Mesh(boxGeometryWorldUV(rect.w, volume.height, rect.d, uvScale), wallMaterial)
  body.position.set(rect.cx, baseY + volume.height / 2, rect.cz)
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)

  // 四角白色/米黄色壁柱：给大平墙增加阴影竖线
  const pilasterSize = 0.56
  for (const x of [rect.minX, rect.maxX]) {
    for (const z of [rect.minZ, rect.maxZ]) {
      const pilaster = new THREE.Mesh(
        boxGeometryWorldUV(pilasterSize, volume.height, pilasterSize, uvScale),
        wallMaterial,
      )
      pilaster.position.set(x, baseY + volume.height / 2, z)
      pilaster.castShadow = true
      pilaster.receiveShadow = true
      group.add(pilaster)
    }
  }

  if (baseY === 0) {
    // 地面接触处的柔和阴影（补足环境光遮蔽）
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(rect.w + 6, rect.d + 6), materials.contactShadow)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(rect.cx, 0.041, rect.cz)
    shadow.renderOrder = 1
    group.add(shadow)
    const plinth = new THREE.Mesh(boxGeometryWorldUV(rect.w + 0.35, 0.8, rect.d + 0.35, 1.5), materials.stone)
    plinth.position.set(rect.cx, 0.4, rect.cz)
    plinth.castShadow = true
    plinth.receiveShadow = true
    group.add(plinth)
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(rect.w + 0.6, 0.24, rect.d + 0.6),
    def.id === 'canteen2' ? materials.blueRoof : materials.roof,
  )
  roof.position.set(rect.cx, baseY + volume.height + 0.12, rect.cz)
  roof.castShadow = true
  roof.receiveShadow = true
  group.add(roof)

  // 屋顶女儿墙（白色压顶）：让屋顶不再是“平板盒子”
  const parapetHeight = def.kind === 'tower' ? 1.0 : 0.78
  const parapetThickness = 0.28
  const roofTopY = baseY + volume.height + 0.24
  const edgeX = rect.w / 2 + 0.14
  const edgeZ = rect.d / 2 + 0.14
  const parapetY = roofTopY + parapetHeight / 2
  for (const z of [rect.cz - edgeZ, rect.cz + edgeZ]) {
    const wall = new THREE.Mesh(
      boxGeometryWorldUV(rect.w + 0.56, parapetHeight, parapetThickness, uvScale),
      wallMaterial,
    )
    wall.position.set(rect.cx, parapetY, z)
    wall.castShadow = true
    wall.receiveShadow = true
    group.add(wall)
  }
  for (const x of [rect.cx - edgeX, rect.cx + edgeX]) {
    const wall = new THREE.Mesh(
      boxGeometryWorldUV(parapetThickness, parapetHeight, rect.d + 0.56, uvScale),
      wallMaterial,
    )
    wall.position.set(x, parapetY, rect.cz)
    wall.castShadow = true
    wall.receiveShadow = true
    group.add(wall)
  }

  // 没有外廊的公共建筑：每层加一道白色腰线，打破白墙的空白
  if (!hasOpenCorridor(def) && def.kind !== 'tower' && volume.floors > 1) {
    const floorH = volume.height / volume.floors
    for (let floor = 1; floor < volume.floors; floor++) {
      const y = baseY + floor * floorH
      for (const z of [rect.cz - (rect.d / 2 + 0.11), rect.cz + (rect.d / 2 + 0.11)]) {
        const band = new THREE.Mesh(boxGeometryWorldUV(rect.w + 0.34, 0.16, 0.22, uvScale), wallMaterial)
        band.position.set(rect.cx, y, z)
        band.receiveShadow = true
        group.add(band)
      }
      for (const x of [rect.cx - (rect.w / 2 + 0.11), rect.cx + (rect.w / 2 + 0.11)]) {
        const band = new THREE.Mesh(boxGeometryWorldUV(0.22, 0.16, rect.d + 0.34, uvScale), wallMaterial)
        band.position.set(x, y, rect.cz)
        band.receiveShadow = true
        group.add(band)
      }
    }
  }

  // 高层屋顶的电梯机房/水箱 + 天线，丰富天际线
  if (def.kind === 'tower' && volume.floors >= 12) {
    const penthouseW = Math.min(rect.w * 0.32, 9)
    const penthouseD = Math.min(rect.d * 0.55, 6)
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(penthouseW, 2.7, penthouseD), materials.tile)
    penthouse.position.set(
      rect.cx + rect.w * 0.12,
      baseY + volume.height + 0.24 + 1.35,
      rect.cz - rect.d * 0.1,
    )
    penthouse.castShadow = true
    penthouse.receiveShadow = true
    group.add(penthouse)
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), materials.steelDark)
    antenna.position.set(rect.cx - rect.w * 0.24, baseY + volume.height + 2.1, rect.cz + rect.d * 0.12)
    group.add(antenna)
  }

  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(rect.minX, baseY, rect.minZ),
      new THREE.Vector3(rect.maxX, baseY + volume.height, rect.maxZ),
    ),
  )
}

/**
 * 5 号宿舍 / 教师公寓南立面细节：
 * 中间一条竖向凹槽（深色 + 每层白色空调板/阳台板），槽两侧白色竖向翼板，
 * 以及每层一道白色横向线条。对照航拍截图 aerial-05。
 */
function addTowerFacadeDetails(
  def: BuildingDef,
  volume: BuildingVolume,
  group: THREE.Group,
  materials: Materials,
): void {
  if (def.id !== 'dorm5' && def.id !== 'teacherDorm') return
  const rect = rectToWorld(volume.rect)
  const baseY = volume.baseY ?? 0
  const floorH = volume.height / volume.floors
  const centerWidth = Math.max(3.6, rect.w * 0.105)

  // 竖向深色凹槽
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(centerWidth, volume.height - 1.1, 0.16),
    materials.recess,
  )
  recess.position.set(rect.cx, baseY + volume.height / 2 + 0.15, rect.maxZ + 0.08)
  group.add(recess)

  // 凹槽两侧的白色竖向翼板和顶部白色收边
  for (const direction of [-1, 1]) {
    const finWidth = 0.78
    const fin = new THREE.Mesh(boxGeometryWorldUV(finWidth, volume.height - 0.7, 0.5, 1), materials.tile)
    fin.position.set(
      rect.cx + direction * (centerWidth / 2 + finWidth / 2 + 0.15),
      baseY + (volume.height - 0.7) / 2,
      rect.maxZ + 0.25,
    )
    fin.castShadow = true
    fin.receiveShadow = true
    group.add(fin)
  }
  // 每一层的白色横向线条 + 凹槽里的白色楼板
  for (let floor = 1; floor < volume.floors; floor++) {
    const y = baseY + floor * floorH
    const band = new THREE.Mesh(boxGeometryWorldUV(rect.w + 0.18, 0.16, 0.22, 1), materials.tile)
    band.position.set(rect.cx, y, rect.maxZ + 0.11)
    band.castShadow = true
    band.receiveShadow = true
    group.add(band)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(centerWidth + 0.45, 0.14, 0.55), materials.slabConcrete)
    slab.position.set(rect.cx, y + 0.07, rect.maxZ + 0.34)
    slab.castShadow = true
    slab.receiveShadow = true
    group.add(slab)
  }
  // 楼顶下方的白色线条
  const band = new THREE.Mesh(boxGeometryWorldUV(rect.w + 0.25, 0.5, rect.d + 0.25, 1), materials.tile)
  band.position.set(rect.cx, baseY + volume.height - 0.55, rect.cz)
  band.castShadow = true
  band.receiveShadow = true
  group.add(band)
}

function addSign(sign: BuildingSign, group: THREE.Group): void {
  const p = mapToWorld(sign.px, sign.py)
  const { nx, nz, rotY } = sideVectors(sign.side)
  const texture = createTextTexture(sign.text, {
    color: sign.color ?? '#f2d37c',
    stroke: '#4b3813',
    height: 256,
    padding: 16,
    weight: 800,
  })
  const image = texture.image as HTMLCanvasElement
  const aspect = image.height / image.width
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(sign.width, sign.width * aspect),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    }),
  )
  plane.position.set(p.x + nx * 0.14, sign.y, p.z + nz * 0.14)
  plane.rotation.y = rotY
  plane.renderOrder = 2
  group.add(plane)
}

function addEntrance(def: BuildingDef, group: THREE.Group, materials: Materials): void {
  const entrance: BuildingEntrance | undefined = def.entrance
  if (!entrance) return
  const p = mapToWorld(entrance.px, entrance.py)
  const { nx, nz } = sideVectors(entrance.side)
  const alongX = entrance.side === 's' || entrance.side === 'n'
  const doorY = 0.12 + entrance.height / 2
  const base = 0.12

  const door = new THREE.Mesh(
    alongX
      ? new THREE.BoxGeometry(entrance.width, entrance.height, 0.12)
      : new THREE.BoxGeometry(0.12, entrance.height, entrance.width),
    materials.doorGlass,
  )
  door.position.set(p.x + nx * 0.09, doorY, p.z + nz * 0.09)
  door.castShadow = false
  group.add(door)

  // 门框：左右立柱 + 上框 + 中梃
  const frameX = entrance.width / 2 + 0.09
  const frameTopY = base + entrance.height + 0.1
  const addBar = (sx: number, sy: number, sz: number, x: number, y: number, z: number): void => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), materials.steelDark)
    bar.position.set(x, y, z)
    bar.castShadow = true
    group.add(bar)
  }
  const out = 0.16
  if (alongX) {
    addBar(entrance.width + 0.36, 0.16, 0.2, p.x + nx * out, frameTopY, p.z + nz * out)
    addBar(0.16, entrance.height + 0.22, 0.2, p.x - frameX + nx * out, doorY, p.z + nz * out)
    addBar(0.16, entrance.height + 0.22, 0.2, p.x + frameX + nx * out, doorY, p.z + nz * out)
    addBar(0.08, entrance.height, 0.16, p.x + nx * out, doorY, p.z + nz * out)
  } else {
    addBar(0.2, 0.16, entrance.width + 0.36, p.x + nx * out, frameTopY, p.z + nz * out)
    addBar(0.2, entrance.height + 0.22, 0.16, p.x + nx * out, doorY, p.z - frameX + nz * out)
    addBar(0.2, entrance.height + 0.22, 0.16, p.x + nx * out, doorY, p.z + frameX + nz * out)
    addBar(0.16, entrance.height, 0.08, p.x + nx * out, doorY, p.z + nz * out)
  }

  if (entrance.canopy) {
    const canopyW = entrance.width + 2.4
    const canopyD = 1.9
    const canopyH = base + entrance.height + 0.55
    const canopy = new THREE.Mesh(
      alongX ? new THREE.BoxGeometry(canopyW, 0.2, canopyD) : new THREE.BoxGeometry(canopyD, 0.2, canopyW),
      materials.steelDark,
    )
    canopy.position.set(p.x + nx * (canopyD / 2 + 0.1), canopyH, p.z + nz * (canopyD / 2 + 0.1))
    canopy.castShadow = true
    canopy.receiveShadow = true
    group.add(canopy)
    // 雨棚前沿的浅色收边
    const trim = new THREE.Mesh(
      alongX
        ? new THREE.BoxGeometry(canopyW + 0.05, 0.09, 0.12)
        : new THREE.BoxGeometry(0.12, 0.09, canopyW + 0.05),
      materials.steelLight,
    )
    trim.position.set(p.x + nx * (canopyD + 0.12), canopyH + 0.1, p.z + nz * (canopyD + 0.12))
    group.add(trim)
  }

  if (entrance.steps) {
    for (let i = 0; i < 2; i++) {
      const stepW = entrance.width + 1.4 + i * 0.7
      const stepD = 0.8
      const stepH = 0.1 - i * 0.045
      const step = new THREE.Mesh(
        alongX ? new THREE.BoxGeometry(stepW, stepH, stepD) : new THREE.BoxGeometry(stepD, stepH, stepW),
        materials.stone,
      )
      const outDistance = 0.4 + i * 0.75
      step.position.set(p.x + nx * outDistance, stepH / 2, p.z + nz * outDistance)
      step.receiveShadow = true
      step.castShadow = true
      group.add(step)
    }
  }
}

function addCanteen2Facade(def: BuildingDef, group: THREE.Group, materials: Materials): void {
  if (def.id !== 'canteen2') return
  const rect = rectToWorld(def.volumes[0].rect)

  // 南立面绿色玻璃幕墙（覆盖 1–2 层）
  const glass = new THREE.Mesh(planeGeometryWorldUV(rect.w * 0.86, 7.4, 4), materials.glassCurtain)
  glass.position.set(rect.cx, 4.35, rect.maxZ + 0.13)
  glass.receiveShadow = false
  group.add(glass)

  // 红色校训/标语
  const texture = createTextTexture('为学生的终身发展奠基', {
    color: '#bd2b24',
    height: 256,
    padding: 18,
    weight: 900,
  })
  const image = texture.image as HTMLCanvasElement
  const width = 26
  const height = width * (image.height / image.width)
  const slogan = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  slogan.position.set(rect.cx, 9.5, rect.maxZ + 0.18)
  slogan.renderOrder = 2
  group.add(slogan)
}

/**
 * 教学楼的横幅：照片 IMG_20240803_153849 里 3 号教学楼外廊挂着
 * “社会主义核心价值观 富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善”。
 * 这里挂在 3 号教学楼南侧第二层外廊栏杆外。
 */
function addTeachingBanners(def: BuildingDef, group: THREE.Group): void {
  if (def.id !== 'teach3') return
  const volume = def.volumes[0]
  const rect = rectToWorld(volume.rect)
  const floorH = volume.height / volume.floors
  const text = '社会主义核心价值观　富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善'
  const texture = createTextTexture(text, {
    background: '#ece8de',
    color: '#8f2027',
    height: 160,
    padding: 42,
    weight: 700,
  })
  const image = texture.image as HTMLCanvasElement
  const bannerH = 0.95
  const bannerW = Math.min(rect.w * 0.72, bannerH * (image.width / image.height))
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.86,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), material)
  banner.position.set(rect.cx - rect.w * 0.08, floorH * 1.85, rect.maxZ + 1.28)
  banner.castShadow = true
  group.add(banner)
}

export function buildBuildings(
  root: THREE.Group,
  colliders: THREE.Box3[],
  batch: DetailBatch,
  materials: Materials,
): void {
  const group = new THREE.Group()
  group.name = 'buildings'
  root.add(group)
  // Distance to the actual footprint keeps long walls grounded at the corners.
  const shade = new THREE.MeshBasicMaterial({
    color: 0x171919,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  shade.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 edgeDistance; varying vec2 halfSize;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      halfSize=.5*vec2(modelMatrix[0][0],-modelMatrix[1][2]); edgeDistance=position.xy*2.*halfSize;
    `,
      )
    shader.fragmentShader =
      'varying vec2 edgeDistance; varying vec2 halfSize;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      diffuseColor.a=.56*exp(-1.45*length(max(vec2(0.),3.-halfSize+abs(edgeDistance))));
    `,
      )
  }
  const plane = new THREE.PlaneGeometry()

  for (const def of buildings) {
    if (BLENDER_BUILDING_IDS.has(def.id)) {
      if(def.id==='teacherOffice') continue
      // 老宿舍需保留中间楼梯间和两翼走道，由 oldDorm 按墙段创建碰撞。
      if (/^dorm[1234]$/.test(def.id) || ['admin','canteen1','teach2','teach3'].includes(def.id)) continue
      // 这些建筑的视觉外观由 Blender 导出的 GLB 提供。
      // 这里只保留碰撞盒与地面接触阴影，避免出现两份重叠的模型。
      for (const volume of def.volumes) {
        const rect = rectToWorld(volume.rect)
        if(def.id==="teach1" && volume.rect.y>=815) continue
        if(def.id==='science'){
          for(const [z0,z1] of [[rect.minZ,mapToWorld(0,815).z],[mapToWorld(0,830).z,rect.maxZ]])
            colliders.push(new THREE.Box3(new THREE.Vector3(rect.minX,SCIENCE_TERRACE_Y,z0),
              new THREE.Vector3(rect.maxX,SCIENCE_TERRACE_Y+volume.height,z1)))
          continue
        }
        // 主楼门廊后的楼梯间留空，三面墙分别参与碰撞。
        if (def.id==='bigsteps') {
          const back=rect.cx+SCIENCE_LOBBY.rear
          const w=SCIENCE_LOBBY.halfWidth
          for(const [x0,x1,z0,z1] of [
            [rect.minX,back,rect.minZ,rect.cz],
            [rect.minX,back,rect.cz+w,rect.maxZ],
            [back,rect.maxX,rect.minZ,rect.cz-w],
            [back,rect.maxX,rect.cz+w,rect.maxZ],
          ]) colliders.push(new THREE.Box3(new THREE.Vector3(x0,SCIENCE_TERRACE_Y,z0),
              new THREE.Vector3(x1,SCIENCE_TERRACE_Y+volume.height,z1)))
          continue
        }
        const baseY = volume.baseY ?? 0
        colliders.push(
          new THREE.Box3(
            new THREE.Vector3(rect.minX, baseY, rect.minZ),
            new THREE.Vector3(rect.maxX, baseY + volume.height, rect.maxZ),
          ),
        )
        if (baseY === 0) {
          const shadow = new THREE.Mesh(plane, shade)
          shadow.scale.set(rect.w + 6, rect.d + 6, 1)
          shadow.rotation.x = -Math.PI / 2
          shadow.position.set(rect.cx, (def.id==='teach3'?SENIOR_Y:0)+0.041, rect.cz)
          shadow.renderOrder = 1
          group.add(shadow)
        }
      }
      continue
    }
    for (const volume of def.volumes) {
      addVolume(def, volume, group, colliders, materials)
      addTowerFacadeDetails(def, volume, group, materials)
      addWindows(def, volume, batch)
      addCorridors(def, volume, batch)
    }
    addCanteen2Facade(def, group, materials)
    addTeachingBanners(def, group)
    for (const sign of def.signs ?? []) addSign(sign, group)
    addEntrance(def, group, materials)
  }
}
