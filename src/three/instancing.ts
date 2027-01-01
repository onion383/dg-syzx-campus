import * as THREE from 'three'

// 跨父级合并同类 InstancedMesh，并按世界网格分块：
// 同一个（几何形状 + 材质 + 阴影/渲染顺序/层）的实例批次，在校园里往往被拆成几十个
// 独立的 InstancedMesh（每栋楼、每个构件各建一个），每个都要一次 draw call。
// 这里把各网格的世界变换烘焙进实例矩阵，合并成每个 512m 网格一块、开启视锥剔除的批次：
// 实例总数、每个实例的矩阵与颜色、材质、阴影、三角形数、画面完全一致，只是提交次数更少。
export const INSTANCE_CELL_SIZE = 512

// 运行时会被切换可见性的节点（体育馆日/夜屋面字），不能脱离父级合并。
const DYNAMIC_GROUPS = new Set(['gym-day', 'gym-anniversary'])

function inDynamicGroup(object: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node && node !== root; node = node.parent) {
    if (DYNAMIC_GROUPS.has(node.name)) return true
  }
  return false
}

function geometrySignature(geometry: THREE.BufferGeometry): string {
  const params = (geometry as unknown as { parameters?: unknown }).parameters
  return [
    geometry.type,
    params ? JSON.stringify(params) : '',
    Object.keys(geometry.attributes).sort().join(','),
    !!geometry.index,
  ].join('|')
}

// target 追加 world * instance（列主序 4x4）。
function pushWorldMatrix(target: number[], matrices: ArrayLike<number>, offset: number, world: THREE.Matrix4): void {
  const e = world.elements
  const m0 = matrices[offset], m1 = matrices[offset + 1], m2 = matrices[offset + 2], m3 = matrices[offset + 3]
  const m4 = matrices[offset + 4], m5 = matrices[offset + 5], m6 = matrices[offset + 6], m7 = matrices[offset + 7]
  const m8 = matrices[offset + 8], m9 = matrices[offset + 9], m10 = matrices[offset + 10], m11 = matrices[offset + 11]
  const m12 = matrices[offset + 12], m13 = matrices[offset + 13], m14 = matrices[offset + 14], m15 = matrices[offset + 15]
  target.push(
    e[0] * m0 + e[4] * m1 + e[8] * m2 + e[12] * m3,
    e[1] * m0 + e[5] * m1 + e[9] * m2 + e[13] * m3,
    e[2] * m0 + e[6] * m1 + e[10] * m2 + e[14] * m3,
    e[3] * m0 + e[7] * m1 + e[11] * m2 + e[15] * m3,
    e[0] * m4 + e[4] * m5 + e[8] * m6 + e[12] * m7,
    e[1] * m4 + e[5] * m5 + e[9] * m6 + e[13] * m7,
    e[2] * m4 + e[6] * m5 + e[10] * m6 + e[14] * m7,
    e[3] * m4 + e[7] * m5 + e[11] * m6 + e[15] * m7,
    e[0] * m8 + e[4] * m9 + e[8] * m10 + e[12] * m11,
    e[1] * m8 + e[5] * m9 + e[9] * m10 + e[13] * m11,
    e[2] * m8 + e[6] * m9 + e[10] * m10 + e[14] * m11,
    e[3] * m8 + e[7] * m9 + e[11] * m10 + e[15] * m11,
    e[0] * m12 + e[4] * m13 + e[8] * m14 + e[12] * m15,
    e[1] * m12 + e[5] * m13 + e[9] * m14 + e[13] * m15,
    e[2] * m12 + e[6] * m13 + e[10] * m14 + e[14] * m15,
    e[3] * m12 + e[7] * m13 + e[11] * m14 + e[15] * m15,
  )
}

export function mergeInstancedMeshes(root: THREE.Object3D, cellSize = INSTANCE_CELL_SIZE): void {
  root.updateMatrixWorld(true)

  const groups = new Map<string, THREE.InstancedMesh[]>()
  root.traverse((object) => {
    const mesh = object as THREE.InstancedMesh
    if (!mesh.isInstancedMesh || mesh.count < 2 || mesh.name || !mesh.parent) return
    if (mesh.morphTargetInfluences || Array.isArray(mesh.material)) return
    if (mesh.material.transparent || inDynamicGroup(mesh, root)) return
    const key = [
      geometrySignature(mesh.geometry),
      mesh.material.id,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.renderOrder,
      mesh.layers.mask,
      !!mesh.instanceColor,
    ].join('#')
    const list = groups.get(key)
    if (list) list.push(mesh)
    else groups.set(key, [mesh])
  })

  const world = new THREE.Vector3()
  const orphanedGeometries = new Set<THREE.BufferGeometry>()

  for (const meshes of groups.values()) {
    const template = meshes[0]
    const colorItemSize = template.instanceColor?.itemSize ?? 0
    const hasColor = colorItemSize > 0
    const cells = new Map<string, { matrices: number[]; colors: number[] | null }>()

    for (const mesh of meshes) {
      const matrices = mesh.instanceMatrix.array as ArrayLike<number>
      const colors = mesh.instanceColor?.array as ArrayLike<number> | undefined
      for (let i = 0; i < mesh.count; i++) {
        const offset = i * 16
        world
          .set(matrices[offset + 12], matrices[offset + 13], matrices[offset + 14])
          .applyMatrix4(mesh.matrixWorld)
        const key = `${Math.floor(world.x / cellSize)}:${Math.floor(world.z / cellSize)}`
        let cell = cells.get(key)
        if (!cell) {
          cell = { matrices: [], colors: hasColor ? [] : null }
          cells.set(key, cell)
        }
        pushWorldMatrix(cell.matrices, matrices, offset, mesh.matrixWorld)
        if (cell.colors && colors) {
          const c = i * colorItemSize
          for (let j = 0; j < colorItemSize; j++) cell.colors.push(colors[c + j])
        }
      }
    }

    // 单个网格且全部实例落在同一格：不重建，只补正确的包围球以便视锥剔除生效。
    if (meshes.length === 1 && cells.size === 1) {
      template.computeBoundingSphere()
      template.frustumCulled = true
      continue
    }

    for (const cell of cells.values()) {
      const count = cell.matrices.length / 16
      const chunk = new THREE.InstancedMesh(template.geometry, template.material, count)
      ;(chunk.instanceMatrix.array as Float32Array).set(cell.matrices)
      chunk.instanceMatrix.needsUpdate = true
      if (cell.colors && hasColor) {
        chunk.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cell.colors), colorItemSize)
      }
      chunk.castShadow = template.castShadow
      chunk.receiveShadow = template.receiveShadow
      chunk.renderOrder = template.renderOrder
      chunk.layers.mask = template.layers.mask
      chunk.frustumCulled = true
      chunk.matrixAutoUpdate = false
      chunk.updateMatrix()
      chunk.computeBoundingSphere()
      root.add(chunk)
    }

    for (const mesh of meshes) {
      mesh.parent?.remove(mesh)
      if (mesh.geometry !== template.geometry) orphanedGeometries.add(mesh.geometry)
      mesh.dispose()
    }
  }

  if (orphanedGeometries.size) {
    const kept = new Set<THREE.BufferGeometry>()
    root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh) kept.add(mesh.geometry)
    })
    for (const geometry of orphanedGeometries) if (!kept.has(geometry)) geometry.dispose()
  }
}
