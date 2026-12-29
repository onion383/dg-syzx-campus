import * as THREE from 'three'

/**
 * 把 BoxGeometry 的 UV 从 0..1 改写为以米为单位的重复坐标。
 * BoxGeometry 的 6 个面各占 4 个顶点，顺序为 +x, -x, +y, -y, +z, -z。
 */
export function boxGeometryWorldUV(
  width: number,
  height: number,
  depth: number,
  uvScale = 1,
): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth)
  const uv = geometry.attributes.uv as THREE.BufferAttribute
  const faceDims: Array<[number, number]> = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ]
  for (let face = 0; face < 6; face++) {
    const [du, dv] = faceDims[face]
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v
      uv.setXY(i, (uv.getX(i) * du) / uvScale, (uv.getY(i) * dv) / uvScale)
    }
  }
  uv.needsUpdate = true
  return geometry
}

/** 平面（XY 平面，稍后绕 X 旋转 -90° 放到地面）的 UV 以米为单位重复 */
export function planeGeometryWorldUV(width: number, height: number, uvScale = 1): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, height)
  const uv = geometry.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * width) / uvScale, (uv.getY(i) * height) / uvScale)
  }
  uv.needsUpdate = true
  return geometry
}

/** 把几何体的 UV 改写成以米为单位的形状坐标 */
export function shapeGeometryWorldUV(shape: THREE.Shape, uvScale = 1): THREE.ShapeGeometry {
  const geometry = new THREE.ShapeGeometry(shape, 48)
  const pos = geometry.attributes.position as THREE.BufferAttribute
  const uv = geometry.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / uvScale, pos.getY(i) / uvScale)
  }
  uv.needsUpdate = true
  return geometry
}

/** 圆形平面 UV 缩放（UV 0..1 对应直径 2r） */
export function circleGeometryWorldUV(
  radius: number,
  segments: number,
  uvScale = 1,
): THREE.CircleGeometry {
  const geometry = new THREE.CircleGeometry(radius, segments)
  const uv = geometry.attributes.uv as THREE.BufferAttribute
  const span = radius * 2
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * span) / uvScale, (uv.getY(i) * span) / uvScale)
  }
  uv.needsUpdate = true
  return geometry
}

/**
 * 世界坐标的体育场形（两端半圆）轮廓。
 * 局部坐标：x 轴对应东西方向，y 轴对应世界 -z 方向（因为随后会绕 X 轴旋转 -90°）。
 */
export function stadiumShape(halfWidth: number, straightHalfLength: number): THREE.Shape {
  const shape = new THREE.Shape()
  const r = halfWidth
  const s = straightHalfLength
  shape.moveTo(-r, -s)
  shape.lineTo(-r, s)
  shape.absarc(0, s, r, Math.PI, 0, true)
  shape.lineTo(r, -s)
  shape.absarc(0, -s, r, 0, Math.PI, true)
  shape.closePath()
  return shape
}

/** 世界坐标 → 形状局部坐标（x, -z） */
export function toShapePoint(point: { x: number; z: number }, center: { x: number; z: number }): [number, number] {
  return [point.x - center.x, -(point.z - center.z)]
}

export function makePlane(
  width: number,
  height: number,
  material: THREE.Material,
  uvScale = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(planeGeometryWorldUV(width, height, uvScale), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  return mesh
}

export function makeBox(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  uvScale = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeometryWorldUV(width, height, depth, uvScale), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
  })
}
