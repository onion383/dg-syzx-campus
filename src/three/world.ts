import * as THREE from 'three'
import { DetailBatch } from './batchers'
import { buildBuildings } from './buildings'
import { buildGrounds } from './grounds'
import { createMaterials, type Materials } from './materials'
import { buildCityBackdrop } from './city'
import { buildStructures } from './structures'
import { buildVegetation } from './vegetation'

export interface World {
  root: THREE.Group
  colliders: THREE.Box3[]
  materials: Materials
  sun: THREE.DirectionalLight
}

export function buildWorld(
  scene: THREE.Scene,
  manager: THREE.LoadingManager,
  maxAnisotropy: number,
): World {
  const materials = createMaterials(manager, maxAnisotropy)
  const root = new THREE.Group()
  root.name = 'campus'
  scene.add(root)
  const colliders: THREE.Box3[] = []

  buildGrounds(root, colliders, materials)
  const batch = new DetailBatch()
  buildBuildings(root, colliders, batch, materials)
  root.add(batch.build(materials))
  buildStructures(root, colliders, materials)
  buildVegetation(root, colliders, materials)
  buildCityBackdrop(root, colliders)

  // 天空/环境光由 Experience 里的 HDRI 提供；这里添加太阳光和半球补光
  const hemi = new THREE.HemisphereLight(0xc3dcff, 0x5a6848, 0.3)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight(0xfff1dc, 3.0)
  sun.position.set(-165, 170, 120)
  sun.target.position.set(0, 0, 20)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.camera.left = -260
  sun.shadow.camera.right = 260
  sun.shadow.camera.top = 280
  sun.shadow.camera.bottom = -280
  sun.shadow.camera.near = 20
  sun.shadow.camera.far = 650
  sun.shadow.bias = -0.00011
  sun.shadow.normalBias = 0.06
  sun.shadow.radius = 1.5
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target)

  // 远处略淡的空气透视
  scene.fog = new THREE.Fog(0xc9d8e8, 65, 615)

  return { root, colliders, materials, sun }
}

