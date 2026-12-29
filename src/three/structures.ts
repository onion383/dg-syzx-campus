import { buildPlaza } from './plaza'
import * as THREE from 'three'
import {
  boundary,
  gateApproach,
  gateDetails,
  mapToWorld,
  rectToWorld,
  worldToMap,
} from '../data/campus'
import { fieldBounds } from '../data/terrain'
import { boxGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { createTextTexture } from './textures'
import { BLENDER_STRUCTURE_IDS } from './heroes'

const WALL_HEIGHT = 2.35
const WALL_CAP_HEIGHT = 0.22

function makeBoardTexture(text: string, width = 2048, height = 192): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')
  if (!c) throw new Error('2D canvas unavailable')
  const bg = c.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, '#17453f')
  bg.addColorStop(1, '#0e332f')
  c.fillStyle = bg
  c.fillRect(0, 0, width, height)
  c.strokeStyle = '#d5b35e'
  c.lineWidth = 10
  c.strokeRect(14, 14, width - 28, height - 28)
  let fontSize = Math.round(height * 0.62)
  const fontFamily = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "SimHei", sans-serif'
  c.font = `900 ${fontSize}px ${fontFamily}`
  while (c.measureText(text).width > width - 200 && fontSize > 24) {
    fontSize -= 2
    c.font = `900 ${fontSize}px ${fontFamily}`
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#efd17a'
  c.fillText(text, width / 2, height / 2 + fontSize * 0.03)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function addWall(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  x1px: number,
  y1px: number,
  x2px: number,
  y2px: number,
): void {
  const s = 0.34
  const a = mapToWorld(x1px, y1px)
  const b = mapToWorld(x2px, y2px)
  const horizontal = Math.abs(y2px - y1px) < Math.abs(x2px - x1px)
  const length = (horizontal ? Math.abs(x2px - x1px) : Math.abs(y2px - y1px)) * s
  if (length < 0.6) return
  const cx = (a.x + b.x) / 2
  const cz = (a.z + b.z) / 2
  const thickness = 0.42
  const body = new THREE.Mesh(
    boxGeometryWorldUV(horizontal ? length : thickness, WALL_HEIGHT, horizontal ? thickness : length, 1),
    materials.tile,
  )
  body.position.set(cx, WALL_HEIGHT / 2, cz)
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(horizontal ? length + 0.12 : 0.62, WALL_CAP_HEIGHT, horizontal ? 0.62 : length + 0.12),
    materials.stone,
  )
  cap.position.set(cx, WALL_HEIGHT + WALL_CAP_HEIGHT / 2, cz)
  cap.castShadow = true
  cap.receiveShadow = true
  group.add(cap)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(
        horizontal ? cx - length / 2 : cx - thickness / 2,
        0,
        horizontal ? cz - thickness / 2 : cz - length / 2,
      ),
      new THREE.Vector3(
        horizontal ? cx + length / 2 : cx + thickness / 2,
        WALL_HEIGHT + WALL_CAP_HEIGHT,
        horizontal ? cz + thickness / 2 : cz + length / 2,
      ),
    ),
  )
}

function addPillar(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  px: number,
  py: number,
  height: number,
  width = 1.05,
): THREE.Vector3 {
  const p = mapToWorld(px, py)
  const body = new THREE.Mesh(
    boxGeometryWorldUV(width, height, width, 1),
    materials.tile,
  )
  body.position.set(p.x, height / 2, p.z)
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.22, width + 0.25), materials.stone)
  cap.position.set(p.x, height + 0.11, p.z)
  cap.castShadow = true
  group.add(cap)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(p.x - width / 2, 0, p.z - width / 2),
      new THREE.Vector3(p.x + width / 2, height + 0.22, p.z + width / 2),
    ),
  )
  return new THREE.Vector3(p.x, height, p.z)
}

interface GateSpec {
  name: string
  cx: number
  py: number
  half: number
  main: boolean
}

function addGate(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  gate: GateSpec,
  side: 'n' | 's',
): void {
  const s = 0.34
  const z = mapToWorld(gate.cx, gate.py).z
  const centerX = mapToWorld(gate.cx, gate.py).x
  const edge = gate.half * s
  const pillarHeight = gate.main ? 4.9 : 4.3
  const pillarOffset = edge + 0.7
  const leftPillar = mapToWorld(gate.cx - pillarOffset / s, gate.py)
  const rightPillar = mapToWorld(gate.cx + pillarOffset / s, gate.py)
  addPillar(group, colliders, materials, gate.cx - pillarOffset / s, gate.py, pillarHeight, 1.1)
  addPillar(group, colliders, materials, gate.cx + pillarOffset / s, gate.py, pillarHeight, 1.1)
  const beamWidth = rightPillar.x - leftPillar.x + 1.2
  const beamHeight = gate.main ? 1.35 : 1.0
  const beamDepth = gate.main ? 1.1 : 0.8
  const beamY = pillarHeight + 0.28 + beamHeight / 2
  const beam = new THREE.Mesh(
    boxGeometryWorldUV(beamWidth, beamHeight, beamDepth, 1),
    materials.tile,
  )
  beam.position.set(centerX, beamY, z)
  beam.castShadow = true
  beam.receiveShadow = true
  group.add(beam)
  const topCap = new THREE.Mesh(
    new THREE.BoxGeometry(beamWidth + 0.3, 0.2, beamDepth + 0.3),
    materials.stone,
  )
  topCap.position.set(centerX, beamY + beamHeight / 2 + 0.1, z)
  topCap.castShadow = true
  group.add(topCap)

  // 校名牌
  const boardWidth = gate.main ? 17.5 : 7.0
  const boardHeight = gate.main ? 1.45 : 1.05
  const boardTexture = makeBoardTexture(gate.name === '东南门' ? '东莞实验中学' : gate.name)
  const boardMaterial = new THREE.MeshBasicMaterial({
    map: boardTexture,
    toneMapped: false,
  })
  for (const direction of [1, -1]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(boardWidth, boardHeight), boardMaterial)
    board.position.set(centerX, beamY, z + direction * (beamDepth / 2 + 0.03))
    board.rotation.y = direction === 1 ? 0 : Math.PI
    board.renderOrder = 2
    group.add(board)
  }

  // 东南门的门卫室
  if (gate.main) {
    const guardHouses = [gateDetails.se.guardLeft, gateDetails.se.guardRight]
    for (const guard of guardHouses) {
      const rect = mapToWorld(guard.x, guard.y)
      // 以像素为单位转世界尺寸
      const w = guard.w * s
      const d = guard.h * s
      const h = 3.0
      const house = new THREE.Mesh(
        boxGeometryWorldUV(w, h, d, 1),
        materials.tile,
      )
      house.position.set(rect.x + w / 2, h / 2, rect.z + d / 2)
      house.castShadow = true
      house.receiveShadow = true
      group.add(house)
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.2, d + 0.5), materials.roof)
      roof.position.set(rect.x + w / 2, h + 0.1, rect.z + d / 2)
      roof.castShadow = true
      group.add(roof)
      const windowMesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, 1.1), materials.windowGlass)
      windowMesh.position.set(rect.x + w / 2, 1.75, rect.z + d + 0.02)
      group.add(windowMesh)
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(rect.x, 0, rect.z),
          new THREE.Vector3(rect.x + w, h, rect.z + d),
        ),
      )
    }
  }
}

/**
 * 东南门（主校门）按照用户提供的实拍图重做：
 * 左侧红褐色石材门楼 + 白色横梁 + 梁顶六个金属校名字 + 右侧白瓷砖门卫室 +
 * 黄色网格的水泥前广场。参考 photos/raw/gate-reference.jpg。
 */
function addMainGate(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  gate: GateSpec,
): void {
  const s = 0.34
  const gateWorld = mapToWorld(gate.cx, gate.py)
  const centerX = gateWorld.x
  const z = gateWorld.z
  const edge = gate.half * s
  const leftEdge = centerX - edge
  const rightEdge = centerX + edge

  // ---- 左侧红褐色石材门楼 ----
  const blockW = 6.4
  const blockH = 7.1
  const blockD = 3.4
  const blockX = leftEdge - blockW / 2
  const block = new THREE.Mesh(
    boxGeometryWorldUV(blockW, blockH, blockD, 2.2),
    materials.gateRed,
  )
  block.position.set(blockX, blockH / 2, z)
  block.castShadow = true
  block.receiveShadow = true
  group.add(block)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(blockX - blockW / 2, 0, z - blockD / 2),
      new THREE.Vector3(blockX + blockW / 2, blockH, z + blockD / 2),
    ),
  )
  // 门楼上的铜牌
  const plaqueW = 1.35
  const plaqueH = 0.5
  const plaqueGeo = new THREE.PlaneGeometry(plaqueW, plaqueH)
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      if (row === 0 && col === 0) continue
      const plaque = new THREE.Mesh(plaqueGeo, materials.brass)
      plaque.position.set(
        blockX + (col - 1) * 1.75,
        3.0 + row * 0.82,
        z + blockD / 2 + 0.03,
      )
      group.add(plaque)
    }
  }
  // 门前绿篱
  const hedge = new THREE.Mesh(
    new THREE.BoxGeometry(blockW * 0.86, 0.68, 0.85),
    materials.hedge,
  )
  hedge.position.set(blockX, 0.34, z + blockD / 2 + 0.55)
  hedge.castShadow = true
  hedge.receiveShadow = true
  group.add(hedge)

  // ---- 右侧白瓷砖门卫室 ----
  const guardW = 5.8
  const guardH = 4.5
  const guardD = 4.6
  const guardX = rightEdge + guardW / 2
  const guardZ = z - 0.3
  const guardhouse = new THREE.Mesh(
    boxGeometryWorldUV(guardW, guardH, guardD, 1),
    materials.tile,
  )
  guardhouse.position.set(guardX, guardH / 2, guardZ)
  guardhouse.castShadow = true
  guardhouse.receiveShadow = true
  group.add(guardhouse)
  const guardRoof = new THREE.Mesh(
    new THREE.BoxGeometry(guardW + 0.5, 0.2, guardD + 0.5),
    materials.gateCream,
  )
  guardRoof.position.set(guardX, guardH + 0.1, guardZ)
  guardRoof.castShadow = true
  group.add(guardRoof)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(guardX - guardW / 2, 0, guardZ - guardD / 2),
      new THREE.Vector3(guardX + guardW / 2, guardH, guardZ + guardD / 2),
    ),
  )
  // 门卫室窗、门、空调外机、小牌子
  const guardFrontZ = guardZ + guardD / 2
  const windowFrameMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.35),
    materials.windowFrameLight,
  )
  windowFrameMesh.position.set(guardX - 0.6, 2.25, guardFrontZ + 0.02)
  group.add(windowFrameMesh)
  const guardWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.78, 1.15),
    materials.windowGlass,
  )
  guardWindow.position.set(guardX - 0.6, 2.25, guardFrontZ + 0.03)
  group.add(guardWindow)
  const guardDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 2.4),
    materials.doorGlass,
  )
  guardDoor.position.set(guardX + 1.7, 1.32, guardFrontZ + 0.03)
  group.add(guardDoor)
  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.4), materials.slabConcrete)
  acUnit.position.set(guardX + 2.05, 3.55, guardFrontZ + 0.22)
  acUnit.castShadow = true
  group.add(acUnit)
  const guardSignTex = createTextTexture('门卫室', {
    color: '#2e3134',
    height: 128,
    padding: 18,
    weight: 700,
  })
  const signImage = guardSignTex.image as HTMLCanvasElement
  const guardSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3 * (signImage.height / signImage.width)),
    new THREE.MeshBasicMaterial({
      map: guardSignTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  guardSign.position.set(guardX + 1.7, 3.15, guardFrontZ + 0.04)
  group.add(guardSign)

  // 右侧白色支柱（在门卫室前角）
  const columnX = rightEdge + 0.55
  const columnZ = z + 1.05
  const column = new THREE.Mesh(
    boxGeometryWorldUV(0.85, blockH, 0.95, 1),
    materials.tile,
  )
  column.position.set(columnX, blockH / 2, columnZ)
  column.castShadow = true
  column.receiveShadow = true
  group.add(column)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(columnX - 0.425, 0, columnZ - 0.475),
      new THREE.Vector3(columnX + 0.425, blockH, columnZ + 0.475),
    ),
  )

  // ---- 白色横梁 ----
  const beamLeft = leftEdge - blockW + 0.8
  const beamRight = rightEdge + guardW - 0.5
  const beamW = beamRight - beamLeft
  const beamH = 1.5
  const beamD = 2.8
  const beamY = blockH + beamH / 2
  const beamCenterX = (beamLeft + beamRight) / 2
  const beam = new THREE.Mesh(
    boxGeometryWorldUV(beamW, beamH, beamD, 2.0),
    materials.gateCream,
  )
  beam.position.set(beamCenterX, beamY, z)
  beam.castShadow = true
  beam.receiveShadow = true
  group.add(beam)
  // 横梁底部的一条浅色阴影线
  const beamShadow = new THREE.Mesh(
    new THREE.BoxGeometry(beamW + 0.05, 0.12, beamD + 0.05),
    materials.stone,
  )
  beamShadow.position.set(beamCenterX, blockH + 0.06, z)
  group.add(beamShadow)

  // ---- 梁顶六个金属校名字 ----
  const chars = ['东', '莞', '实', '验', '中', '学']
  const charSpacing = Math.min(2.9, (beamW - 5) / 6)
  const charWidth = 1.45
  const textY = beamY + beamH / 2 + 1.25
  chars.forEach((char, index) => {
    const texture = createTextTexture(char, {
      color: '#d1ab5d',
      stroke: '#3b2a11',
      height: 256,
      padding: 18,
      weight: 900,
    })
    const image = texture.image as HTMLCanvasElement
    const aspect = image.height / image.width
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    })
    const charX = beamCenterX + (index - (chars.length - 1) / 2) * charSpacing
    for (const direction of [1, -1]) {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(charWidth, charWidth * aspect),
        material,
      )
      plane.position.set(charX, textY, z + direction * (beamD / 2 + 0.04))
      plane.rotation.y = direction === 1 ? 0 : Math.PI
      plane.renderOrder = 2
      group.add(plane)
    }
    // 金属支架
    const support = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.35, 0.06),
      materials.steelDark,
    )
    support.position.set(charX, beamY + beamH / 2 + 0.68, z + beamD / 2 - 0.25)
    support.castShadow = true
    group.add(support)
  })

  // ---- 前广场黄色网格线 ----
  const forecourt = rectToWorld({ x: 452, y: gate.py, w: 126, h: 84 })
  const bandMinX = forecourt.minX + 2.5
  const bandMaxX = forecourt.maxX - 2.5
  const bandMinZ = z + 2.2
  const bandMaxZ = forecourt.maxZ - 1.2
  const bandW = bandMaxX - bandMinX
  const bandD = bandMaxZ - bandMinZ
  const lineY = 0.052
  for (let i = 0; i < 4; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, 0.012, 0.13),
      materials.yellowPaint,
    )
    line.position.set((bandMinX + bandMaxX) / 2, lineY, bandMinZ + (bandD * i) / 3)
    line.receiveShadow = true
    group.add(line)
  }
  for (let i = 0; i < 6; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.012, bandD),
      materials.yellowPaint,
    )
    line.position.set(bandMinX + (bandW * i) / 5, lineY, (bandMinZ + bandMaxZ) / 2)
    line.receiveShadow = true
    group.add(line)
  }
}

/** 从校外看，车行道、分隔花箱、人行道依次位于门卫室左边。 */
function addSouthGateColliders(colliders: THREE.Box3[]): void {
  const gate = boundary.gates.find((g) => g.id === 'se')!
  const gateWorld = mapToWorld(gate.cx, gateApproach.end)
  // Keep in sync with blender/scripts/build_se_gate.py after the 2026 photo
  // refinement: the old v0 gate used the full 9.86m map half-width as the
  // clear opening, which made the gate far too wide and low.
  const edge = 7.7
  const leftEdge = gateWorld.x - edge
  const rightEdge = gateWorld.x + edge
  const z = gateWorld.z

  // trapezoidal maroon pylon: collision uses its wide base
  const pylonBaseW = 7.8
  const pylonH = 10.2
  const pylonD = 1.4
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(leftEdge - pylonBaseW, 0, z - pylonD / 2),
      new THREE.Vector3(leftEdge, pylonH, z + pylonD / 2),
    ),
  )
  // clipped hedge and round bushes at the pylon base
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(leftEdge - pylonBaseW + 0.3, 0, z + 0.85),
      new THREE.Vector3(leftEdge - 0.3, 0.72, z + 2.12),
    ),
  )
  // The office window is set back .68 m from the plaque pier. The beam support
  // starts on the roof, so it must not block the recess at walking height.
  for (const [x0, x1, z0, z1] of [
    [0, 3.37, -2.6, 1.32],
    [3.37, 5.8, -2.6, 2],
    [-.82, 0, 1.48, 1.59],
  ]) {
    colliders.push(new THREE.Box3(
      new THREE.Vector3(rightEdge + x0, 0, z + z0),
      new THREE.Vector3(rightEdge + x1, 5.54, z + z1),
    ))
  }
  // retracted folding gate stacked at the west side of the opening
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(leftEdge + 0.05, 0, z + 0.18),
      new THREE.Vector3(leftEdge + 3.2, 1.9, z + 0.64),
    ),
  )
  // Keep the full pedestrian corridor clear between divider and guardhouse.
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(gateWorld.x + 2.46, 0, z + 1.29),
      new THREE.Vector3(gateWorld.x + 4.16, 0.86, z + 2.11),
    ),
  )
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(gateWorld.x + 4.18, 0, z + 1.13),
      new THREE.Vector3(gateWorld.x + 4.72, 2.74, z + 1.77),
    ),
  )
}

export function buildStructures(
  root: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
): void {
  const group = new THREE.Group()
  group.name = 'structures'
  root.add(group)

  const { x0, dormEast, fieldNorth, y0, y1 } = boundary
  const standWest = worldToMap(fieldBounds.west, 0).x
  const nw = boundary.gates.find((g) => g.id === 'nw')!
  const north = boundary.gates.find((g) => g.id === 'north')!
  const se = boundary.gates.find((g) => g.id === 'se')!

  // 围墙（避开三个门）
  addWall(group, colliders, materials, x0 + nw.half * 2, y0, north.cx - north.half, y0)
  addWall(group, colliders, materials, north.cx + north.half, y0, dormEast, y0)
  addWall(group, colliders, materials, x0, y0, x0, y1)
  addWall(group, colliders, materials, dormEast, y0, dormEast, fieldNorth)
  addWall(group, colliders, materials, dormEast, fieldNorth, standWest, fieldNorth)
  const {west, east, end} = gateApproach
  addWall(group, colliders, materials, x0, y1, west, y1)
  addWall(group, colliders, materials, east, y1, standWest, y1)
  for (const x of [west,east]) addWall(group, colliders, materials, x, y1, x, end)
  if (!BLENDER_STRUCTURE_IDS.has('seGate')) {
    addWall(group, colliders, materials, west, end, se.cx-se.half, end)
    addWall(group, colliders, materials, se.cx+se.half, end, east, end)
  }

  addGate(
    group,
    colliders,
    materials,
    { name: nw.name, cx: nw.cx, py: y0, half: nw.half, main: nw.main },
    'n',
  )
  addGate(
    group,
    colliders,
    materials,
    { name: north.name, cx: north.cx, py: y0, half: north.half, main: north.main },
    'n',
  )
  if (BLENDER_STRUCTURE_IDS.has('seGate')) {
    // 东南门的外观由 public/models/se-gate.glb 提供；保留碰撞盒即可。
    addSouthGateColliders(colliders)
  } else {
    addMainGate(group, colliders, materials, {
      name: se.name,
      cx: se.cx,
      py: end,
      half: se.half,
      main: se.main,
    })
  }

  buildPlaza(group, colliders, materials)
}
