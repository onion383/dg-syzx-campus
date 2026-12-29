import * as THREE from 'three'
import type { FacadeSide } from '../data/campus'
import type { Materials } from './materials'

export type WindowGlassStyle = 'glass' | 'curtain'
export type WindowFrameStyle = 'dark' | 'light'
export type RailStyle = 'dark' | 'light'

export interface WindowOptions {
  glass?: WindowGlassStyle
  frame?: WindowFrameStyle
}

function addInstanced(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  castShadow: boolean,
  receiveShadow: boolean,
): void {
  if (matrices.length === 0) return
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  mesh.instanceMatrix.needsUpdate = true
  mesh.frustumCulled = false
  mesh.castShadow = castShadow
  mesh.receiveShadow = receiveShadow
  group.add(mesh)
}

/**
 * 收集窗、外廊楼板和栏杆的变换，最后用 InstancedMesh 一次性画出来。
 * 窗户分「深色玻璃 / 拉窗帘」和「深色框 / 浅色框」，外廊栏杆也分深色与浅色（米黄宿舍用浅色）。
 */
export class DetailBatch {
  private readonly glassDark: THREE.Matrix4[] = []
  private readonly glassCurtain: THREE.Matrix4[] = []
  private readonly framesDark: THREE.Matrix4[] = []
  private readonly framesLight: THREE.Matrix4[] = []
  private readonly metalDark: THREE.Matrix4[] = []
  private readonly metalLight: THREE.Matrix4[] = []
  private readonly columnsTile: THREE.Matrix4[] = []
  private readonly columnsStone: THREE.Matrix4[] = []
  private readonly slabs: THREE.Matrix4[] = []
  private readonly acUnits: THREE.Matrix4[] = []
  private readonly position = new THREE.Vector3()
  private readonly quaternion = new THREE.Quaternion()
  private readonly scale = new THREE.Vector3()
  private readonly euler = new THREE.Euler()

  private matrix(
    x: number,
    y: number,
    z: number,
    rotationY: number,
    sx: number,
    sy: number,
    sz: number,
  ): THREE.Matrix4 {
    this.position.set(x, y, z)
    this.quaternion.setFromEuler(this.euler.set(0, rotationY, 0))
    this.scale.set(sx, sy, sz)
    return new THREE.Matrix4().compose(this.position, this.quaternion, this.scale)
  }

  /** 在立面（米制半宽/半深）上放一扇窗，along 为沿立面方向的距离 */
  addWindow(
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    side: FacadeSide,
    along: number,
    y: number,
    width: number,
    height: number,
    options: WindowOptions = {},
  ): void {
    let x = cx
    let z = cz
    let rotationY = 0
    let nx = 0
    let nz = 0
    switch (side) {
      case 's':
        x = cx + along
        z = cz + halfD
        rotationY = 0
        nz = 1
        break
      case 'n':
        x = cx + along
        z = cz - halfD
        rotationY = Math.PI
        nz = -1
        break
      case 'e':
        x = cx + halfW
        z = cz + along
        rotationY = Math.PI / 2
        nx = 1
        break
      case 'w':
        x = cx - halfW
        z = cz + along
        rotationY = -Math.PI / 2
        nx = -1
        break
    }
    const frameMatrix = this.matrix(
      x + nx * 0.025,
      y,
      z + nz * 0.025,
      rotationY,
      width + 0.17,
      height + 0.15,
      1,
    )
    if ((options.frame ?? 'light') === 'dark') this.framesDark.push(frameMatrix)
    else this.framesLight.push(frameMatrix)

    const glassMatrix = this.matrix(x + nx * 0.06, y, z + nz * 0.06, rotationY, width, height, 1)
    if ((options.glass ?? 'glass') === 'curtain') this.glassCurtain.push(glassMatrix)
    else this.glassDark.push(glassMatrix)
  }

  /** 在某一层楼板高度添加外廊楼板 + 金属栏杆 */
  addCorridor(
    cx: number,
    cz: number,
    width: number,
    depth: number,
    side: FacadeSide,
    floorY: number,
    railStyle: RailStyle = 'dark',
  ): void {
    const halfW = width / 2
    const halfD = depth / 2
    const slabTop = floorY + 0.14
    const railHeight = 1.02
    const railExtent = 1.1
    const length = side === 'n' || side === 's' ? width : depth
    const railLength = length + 0.6
    const metal = railStyle === 'light' ? this.metalLight : this.metalDark

    // 楼板
    let slabX = cx
    let slabZ = cz
    let slabW = 0
    let slabD = 0
    switch (side) {
      case 's':
        slabZ = cz + halfD + 0.55
        slabW = width + 0.6
        slabD = 1.1
        break
      case 'n':
        slabZ = cz - halfD - 0.55
        slabW = width + 0.6
        slabD = 1.1
        break
      case 'e':
        slabX = cx + halfW + 0.55
        slabW = 1.1
        slabD = depth + 0.6
        break
      case 'w':
        slabX = cx - halfW - 0.55
        slabW = 1.1
        slabD = depth + 0.6
        break
    }
    this.slabs.push(this.matrix(slabX, floorY + 0.07, slabZ, 0, slabW, 0.14, slabD))

    // 栏杆的横向位置
    let railX = cx
    let railZ = cz
    let railSizeX = 0
    let railSizeZ = 0
    switch (side) {
      case 's':
        railZ = cz + halfD + railExtent
        railSizeX = railLength
        railSizeZ = 0.06
        break
      case 'n':
        railZ = cz - halfD - railExtent
        railSizeX = railLength
        railSizeZ = 0.06
        break
      case 'e':
        railX = cx + halfW + railExtent
        railSizeX = 0.06
        railSizeZ = railLength
        break
      case 'w':
        railX = cx - halfW - railExtent
        railSizeX = 0.06
        railSizeZ = railLength
        break
    }
    // 上、下横杆
    metal.push(this.matrix(railX, slabTop + railHeight, railZ, 0, railSizeX, 0.065, railSizeZ))
    metal.push(this.matrix(railX, slabTop + 0.13, railZ, 0, railSizeX, 0.045, railSizeZ))

    // 竖杆
    const postCount = Math.max(2, Math.round(railLength / 1.25))
    for (let i = 0; i < postCount; i++) {
      const t = postCount === 1 ? 0.5 : i / (postCount - 1)
      const along = -railLength / 2 + t * railLength
      if (side === 's' || side === 'n') {
        metal.push(this.matrix(cx + along, slabTop + 0.56, railZ, 0, 0.05, 0.96, 0.05))
      } else {
        metal.push(this.matrix(railX, slabTop + 0.56, cz + along, 0, 0.05, 0.96, 0.05))
      }
    }
  }

  /** 外廊支撑柱：白色瓷砖教学楼 / 米黄色石漆宿舍分别合并成两个实例批次 */
  addColumn(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    materialKind: 'tile' | 'stonePaint',
  ): void {
    const matrix = this.matrix(x, y, z, 0, width, height, width)
    if (materialKind === 'tile') this.columnsTile.push(matrix)
    else this.columnsStone.push(matrix)
  }

  /** 立面空调外机：贴在窗下，小盒子 */
  addACUnit(
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    side: FacadeSide,
    along: number,
    y: number,
    width = 0.92,
    height = 0.55,
    depth = 0.38,
  ): void {
    let x = cx
    let z = cz
    let rotationY = 0
    switch (side) {
      case 's':
        x = cx + along
        z = cz + halfD + depth / 2
        break
      case 'n':
        x = cx + along
        z = cz - halfD - depth / 2
        rotationY = Math.PI
        break
      case 'e':
        x = cx + halfW + depth / 2
        z = cz + along
        rotationY = Math.PI / 2
        break
      case 'w':
        x = cx - halfW - depth / 2
        z = cz + along
        rotationY = -Math.PI / 2
        break
    }
    this.acUnits.push(this.matrix(x, y, z, rotationY, width, height, depth))
  }

  build(materials: Materials): THREE.Group {
    const group = new THREE.Group()
    group.name = 'detail-batch'
    const plane = new THREE.PlaneGeometry(1, 1)
    const box = new THREE.BoxGeometry(1, 1, 1)

    addInstanced(group, plane, materials.windowFrame, this.framesDark, false, false)
    addInstanced(group, plane, materials.windowFrameLight, this.framesLight, false, false)
    addInstanced(group, plane, materials.windowGlass, this.glassDark, false, false)
    addInstanced(group, plane, materials.windowGlassCurtain, this.glassCurtain, false, false)
    addInstanced(group, box, materials.slabConcrete, this.slabs, true, true)
    addInstanced(group, box, materials.steelDark, this.metalDark, true, true)
    addInstanced(group, box, materials.steelLight, this.metalLight, true, true)
    addInstanced(group, box, materials.tile, this.columnsTile, true, true)
    addInstanced(group, box, materials.stonePaint, this.columnsStone, true, true)
    addInstanced(group, box, materials.acUnit, this.acUnits, true, true)
    return group
  }
}
