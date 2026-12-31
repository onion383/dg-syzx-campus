import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Only batch static, opaque siblings. Keep spatial cells small for frustum culling.
// Named objects, instancing, transparency and separately toggled groups stay intact.
export function mergeStaticMeshes(root: THREE.Object3D) {
  const batches = new Map<string, THREE.Mesh[]>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object.type !== 'Mesh' ||
        object instanceof THREE.InstancedMesh || object.name || !object.visible ||
        object.children.length || !object.parent || Array.isArray(object.material) ||
        object.material.transparent || object.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        object.customDepthMaterial || object.customDistanceMaterial || !object.frustumCulled) return
    const geometry = object.geometry
    if (geometry.attributes.position.count > 500 || geometry.drawRange.count !== Infinity ||
        Object.keys(geometry.morphAttributes).length) return
    object.updateMatrix()
    if (object.matrix.determinant() <= 0) return
    const key = [object.parent.id, object.material.id, object.castShadow, object.receiveShadow,
      object.renderOrder, object.layers.mask, !!geometry.index, Object.keys(geometry.attributes).sort().join(),
      Math.floor(object.position.x / 36), Math.floor(object.position.z / 36)].join(':')
    const list = batches.get(key)
    if (list) list.push(object)
    else batches.set(key, [object])
  })

  for (const meshes of batches.values()) {
    if (meshes.length < 3) continue
    const geometry = mergeGeometries(meshes.map(mesh => mesh.geometry.clone().applyMatrix4(mesh.matrix)))
    if (!geometry) continue
    const first = meshes[0]
    const merged = new THREE.Mesh(geometry, first.material)
    merged.castShadow = first.castShadow
    merged.receiveShadow = first.receiveShadow
    merged.renderOrder = first.renderOrder
    merged.layers.mask = first.layers.mask
    const parent = first.parent!
    parent.remove(...meshes)
    parent.add(merged)
  }
}
