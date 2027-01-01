import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// 运行时会被切换可见性的节点（体育馆日/夜屋面字），不能脱离父级合并。
const DYNAMIC_GROUPS = new Set(['gym-day', 'gym-anniversary'])

export interface MergeStaticOptions {
  /** 世界坐标分块边长（米）；0 表示整个根节点合并成一组。 */
  cellSize?: number
  /** 至少几个同材质/同分块的网格才值得合并。 */
  minGroup?: number
  /** 是否也合并同材质的透明网格（要求同材质/同渲染顺序，合并后按块排序）。 */
  includeTransparent?: boolean
}

/**
 * 只有“着色器只依赖世界坐标与常量”的改写材质才允许合批：
 * 合并后 modelMatrix 是 root 的矩阵、顶点烘焙到 root 空间，
 * 用 `modelMatrix * position` 得到的世界坐标与合并前一致。
 */
export function isMergeSafeMaterial(material: THREE.Material): boolean {
  return (
    material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ||
    material.userData.staticMergeSafe === true
  )
}

function geometrySignature(geometry: THREE.BufferGeometry): string {
  const attributes = Object.keys(geometry.attributes)
    .sort()
    .map((name) => {
      const attribute = geometry.attributes[name] as THREE.BufferAttribute
      return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}`
    })
    .join(',')
  return [!!geometry.index, attributes].join('|')
}

/**
 * 把静态、不透明、可合批的网格按「材质 + 阴影/顺序/层 + 几何属性签名 + 世界网格」合并，
 * 减少 draw call；三角形数、材质、贴图、实例颜色均不变。
 * 允许跨父级：顶点用世界矩阵烘焙，合并后的网格挂在 root 下。
 */
export function mergeStaticMeshes(root: THREE.Object3D, options: MergeStaticOptions = {}): number {
  const cellSize = options.cellSize ?? 512
  const minGroup = options.minGroup ?? 3
  root.updateMatrixWorld(true)
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert()

  const inDynamicGroup = (object: THREE.Object3D): boolean => {
    for (let node: THREE.Object3D | null = object; node && node !== root; node = node.parent) {
      if (DYNAMIC_GROUPS.has(node.name)) return true
    }
    return false
  }

  const batches = new Map<string, THREE.Mesh[]>()
  const origin = new THREE.Vector3()
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!(mesh instanceof THREE.Mesh) || mesh.type !== 'Mesh' || mesh instanceof THREE.InstancedMesh) return
    if ((mesh.userData as { staticMerged?: boolean }).staticMerged) return
    if (!mesh.visible || !mesh.parent || !mesh.geometry || mesh.children.length) return
    if (Array.isArray(mesh.material)) return
    const material = mesh.material
    if (!material || !isMergeSafeMaterial(material)) return
    if (material.transparent && !options.includeTransparent) return
    if (mesh.customDepthMaterial || mesh.customDistanceMaterial || !mesh.frustumCulled) return
    if (inDynamicGroup(mesh)) return
    const geometry = mesh.geometry
    if (Object.keys(geometry.morphAttributes).length || geometry.drawRange.count !== Infinity) return
    if (mesh.matrixWorld.determinant() <= 0) return

    origin.setFromMatrixPosition(mesh.matrixWorld)
    const cell = cellSize > 0 ? `${Math.floor(origin.x / cellSize)}:${Math.floor(origin.z / cellSize)}` : 'all'
    const key = [
      material.id,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.renderOrder,
      mesh.layers.mask,
      geometrySignature(geometry),
      cell,
    ].join('#')
    const list = batches.get(key)
    if (list) list.push(mesh)
    else batches.set(key, [mesh])
  })

  let saved = 0
  const relative = new THREE.Matrix4()
  const removedGeometries = new Set<THREE.BufferGeometry>()
  for (const meshes of batches.values()) {
    if (meshes.length < minGroup) continue
    const first = meshes[0]
    const parts: THREE.BufferGeometry[] = []
    for (const mesh of meshes) {
      relative.multiplyMatrices(rootInverse, mesh.matrixWorld)
      const part = mesh.geometry.clone().applyMatrix4(relative)
      parts.push(part)
    }
    const geometry = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    if (!geometry) continue
    geometry.computeBoundingSphere()
    geometry.computeBoundingBox()

    const merged = new THREE.Mesh(geometry, first.material)
    merged.castShadow = first.castShadow
    merged.receiveShadow = first.receiveShadow
    merged.renderOrder = first.renderOrder
    merged.layers.mask = first.layers.mask
    merged.frustumCulled = true
    ;(merged.userData as { staticMerged?: boolean }).staticMerged = true
    for (const mesh of meshes) {
      removedGeometries.add(mesh.geometry)
      mesh.parent?.remove(mesh)
    }
    root.add(merged)
    saved += meshes.length - 1
  }

  if (removedGeometries.size) {
    const kept = new Set<THREE.BufferGeometry>()
    root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh) kept.add(mesh.geometry)
    })
    for (const geometry of removedGeometries) if (!kept.has(geometry)) geometry.dispose()
  }
  return saved
}
