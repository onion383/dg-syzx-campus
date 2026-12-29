import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mapToWorld, sculpturePx } from '../data/campus'
import type { Materials } from './materials'

// 以 IMG_20260201_173902 中基座宽度为比例尺。截面沿螺线展开，保留飘带的厚度。
function ribbonGeometry() {
  const pos: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= 128; i++) {
    const t = i / 128
    const a = (1 - t) * Math.PI * 2.92
    const r = 0.64 + 0.92 * t ** 1.5
    const top = 1.76 + 4.36 * t
    const bottom = Math.max(1.39, top - 1.66 + 1.48 * t)
    const corners = [
      [r, bottom],
      [r, top],
      [r - 0.105, top],
      [r - 0.105, bottom],
    ]
    for (let j = 0; j < 4; j++) {
      const k = pos.length / 3
      for (const [radius, y] of [corners[j], corners[(j + 1) % 4]]) {
        pos.push(radius * Math.cos(a), y, radius * Math.sin(a))
      }
      if (i) indices.push(k - 8, k - 7, k, k, k - 7, k + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// 沿车长放样圆角横截面。每一站依次记录纵向位置、下沿、上沿、半宽与顶宽比例。
function coachwork(stations: number[][]) {
  const pos: number[] = [],
    indices: number[] = []
  const contour = [
    [0, 0],
    [0.89, 0],
    [0.97, 0.08],
    [1, 0.44],
    [0.99, 0.76],
    [0.94, 0.91],
    [0.8, 0.977],
    [0.48, 1],
    [0, 1],
  ]
  const profile = [
    ...contour,
    ...contour
      .slice(1, -1)
      .reverse()
      .map(([z, h]) => [-z, h]),
  ]
  const n = profile.length
  stations.forEach(([x, base, top, width, taper], i) => {
    profile.forEach(([z, h], j) => {
      pos.push(x, base + (top - base) * h, z * width * (1 - h * taper))
      if (!i) return
      const a = i * n + j,
        b = i * n + ((j + 1) % n)
      indices.push(a - n, a, b, b, b - n, a - n)
    })
  })
  const end = pos.length / 3 - n
  for (let j = 1; j < n - 1; j++) indices.push(0, j, j + 1, end, end + j + 1, end + j)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function carShell(suv: boolean) {
  const roof = suv ? 1.67 : 1.46
  const rear = suv ? 1.56 : 1.04
  return {
    body: coachwork([
      [-2.33, 0.34, 0.68, 0.68, 0.09],
      [-2.26, 0.26, 0.79, 0.83, 0.06],
      [-2.04, 0.21, 0.865, 0.92, 0.04],
      [-1.5, 0.19, 0.94, 0.946, 0.04],
      [-0.98, 0.18, 1, 0.933, 0.04],
      [0.45, 0.18, 1.03, 0.936, 0.04],
      [1.46, 0.19, 1.085, 0.955, 0.04],
      [2.07, 0.23, 1.04, 0.914, 0.04],
      [2.29, 0.32, 0.93, 0.78, 0.06],
    ]),
    cabin: coachwork([
      [-1.29, 0.91, 0.97, 0.845, 0.04],
      [-1.12, 0.925, 1.05, 0.878, 0.06],
      [-0.49, 0.94, roof - 0.06, 0.866, 0.13],
      [-0.22, 0.95, roof, 0.865, 0.145],
      [0.44, 0.97, roof + 0.013, 0.868, 0.15],
      [rear, 0.99, roof - 0.044, 0.852, 0.14],
      [suv ? 1.99 : 1.79, 1, 1.06, 0.826, 0.05],
    ]),
    roof: coachwork([
      [-0.57, roof - 0.14, roof - 0.05, 0.62, 0.08],
      [-0.36, roof - 0.066, roof + 0.023, 0.67, 0.035],
      [0.4, roof - 0.042, roof + 0.051, 0.696, 0.04],
      [rear - 0.08, roof - 0.086, roof + 0.012, 0.679, 0.045],
      [rear + 0.12, roof - 0.138, roof - 0.049, 0.64, 0.05],
    ]),
    rear,
    height: roof,
  }
}

function trafficBoard() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 760
  const c = canvas.getContext('2d')!
  c.fillStyle = '#e3e9df'
  c.fillRect(0, 0, 768, 292)
  c.fillStyle = '#16539e'
  c.fillRect(8, 8, 752, 276)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#ffdb74'
  c.font = 'bold 138px "Microsoft YaHei",sans-serif'
  c.fillText('慢', 154, 146)
  c.strokeStyle = c.fillStyle
  c.lineWidth = 9
  c.beginPath()
  c.arc(154, 146, 110, 0, Math.PI * 2)
  c.stroke()
  c.font = 'bold 103px "Microsoft YaHei",sans-serif'
  c.fillStyle = '#ffffff'
  c.fillText('车辆慢行', 505, 146)
  c.beginPath()
  c.arc(384, 526, 219, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#161a22'
  c.fill(new Path2D('M245 497 L361 497 L485 436 L485 616 L361 555 L245 555 Z'))
  c.fillRect(305, 550, 35, 52)
  c.strokeStyle = '#161a22'
  c.lineWidth = 14
  for (const r of [54, 91]) {
    c.beginPath()
    c.arc(457, 526, r, -0.76, 0.76)
    c.stroke()
  }
  c.strokeStyle = '#ce1236'
  c.lineWidth = 41
  c.beginPath()
  c.arc(384, 526, 183, 0, Math.PI * 2)
  c.moveTo(253, 395)
  c.lineTo(515, 657)
  c.stroke()
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide })
}

export function buildPlaza(root: THREE.Group, colliders: THREE.Box3[], m: Materials) {
  const p = mapToWorld(sculpturePx.x, sculpturePx.y)
  const group = new THREE.Group()
  group.name = 'earth-globe-sculpture'
  group.position.set(p.x, 0.031, p.z)
  root.add(group)
  function obstacle(x: number, z: number, w: number, d: number) {
    colliders.push(
      new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(p.x + x, 1, p.z + z),
        new THREE.Vector3(w, 2, d),
      ),
    )
  }
  function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    mesh.castShadow = true
    group.add(mesh)
    return mesh
  }
  const metal = m.steelLight.clone()
  metal.color.setHex(0xb1adab)
  metal.roughness = 0.125
  metal.side = THREE.DoubleSide
  for (const [radius, y, h] of [
    [1.94, 0.39, 0.78],
    [0.96, 1.09, 0.62],
  ]) {
    part(new THREE.CylinderGeometry(radius, radius, h, 8), m.blackGranite, 0, y, 0).rotation.y = Math.PI / 8
    part(
      new THREE.CylinderGeometry(radius + 0.018, radius + 0.018, 0.033, 8),
      m.blackGranite,
      0,
      y + h / 2,
      0,
    ).rotation.y = Math.PI / 8
  }
  obstacle(0, 0, 3.6, 3.6)
  // 侧柱向外斜切，主柱顶端向前倾斜
  for (const side of [-1, 0, 1]) {
    const radius = side ? 0.16 : 0.215
    const h = side ? 6.52 : 7.48
    const geo = new THREE.CylinderGeometry(radius, radius, h, 40)
    const v = geo.attributes.position
    for (let i = 0; i < v.count; i++) {
      if (v.getY(i) > 0) v.setY(i, h / 2 + (side ? side * v.getX(i) : -v.getZ(i)) * 0.85)
    }
    geo.computeVertexNormals()
    part(geo, metal, 0.33 * side, 1.4 + h / 2, side ? 0.16 : 0)
  }
  part(ribbonGeometry(), metal, 0, 0, 0)
  part(new THREE.SphereGeometry(0.173, 28, 20), metal, 1.48, 6.29, 0.025)
  part(new THREE.SphereGeometry(0.245, 28, 20), metal, 0, 9.11, 0)
  for (let i = 0; i < 3; i++) {
    const ring = part(new THREE.TorusGeometry(0.83, 0.025, 8, 72), metal, 0, 9.14, 0)
    ring.scale.y = 0.62
    ring.rotation.set(0.18 + i * 0.48, i * 1.04, 0.48, 'YXZ')
    const ball = new THREE.Vector3(0.83, 0, 0).applyEuler(ring.rotation)
    part(new THREE.SphereGeometry(0.085, 16, 12), metal, ball.x, 9.26 + ball.y, ball.z)
  }

  // 重复的小件按几何与材质合批，避免每辆车、每块反光条单独绘制。
  const box = new THREE.BoxGeometry()
  const rounded = new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
  const wheel = new THREE.CylinderGeometry(0.5, 0.5, 1, 24).rotateX(Math.PI / 2)
  const paint = new THREE.MeshStandardMaterial({ metalness: 0.34, roughness: 0.32 })
  const rubber = new THREE.MeshStandardMaterial({ roughness: 0.88 })
  const glass = new THREE.MeshStandardMaterial({ metalness: 0.57, roughness: 0.15 })
  const batches = new Map<
    string,
    { geo: THREE.BufferGeometry; mat: THREE.Material; items: [THREE.Matrix4, number][] }
  >()
  const obj = new THREE.Object3D()
  function add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    yaw = 0,
  ) {
    const key = geo.uuid + mat.uuid
    if (!batches.has(key)) batches.set(key, { geo, mat, items: [] })
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(0, yaw, tilt, 'YXZ')
    obj.updateMatrix()
    batches.get(key)!.items.push([obj.matrix.clone(), color])
  }
  const shadow = new THREE.PlaneGeometry().rotateX(-Math.PI / 2)
  add(shadow, m.contactShadow, 0xffffff, 0, 0.012, 0, 6, 1, 6)
  for (const s of [-1, 1]) {
    for (let j = -1; j <= 1; j++) {
      add(box, paint, j === 0 ? 0xf6efe3 : 0xc21120, s * 0.54 + j * 0.16, 0.73, 1.797, 0.16, 0.06, 0.012)
    }
  }

  // 广场入口右侧慢行和禁鸣标志，背面为镀锌板。
  part(new THREE.CylinderGeometry(0.042, 0.064, 3.26, 16), m.steelLight, 5.9, 1.63, 21.8)
  part(new THREE.PlaneGeometry(1.65, 1.63), trafficBoard(), 5.9, 2.65, 21.89)
  add(box, m.steelLight, 0xffffff, 5.9, 3.15, 21.86, 1.65, 0.62, 0.04)
  part(new THREE.CylinderGeometry(0.462, 0.462, 0.04, 48), m.steelLight, 5.9, 2.34, 21.86).rotation.x =
    Math.PI / 2
  obstacle(5.9, 21.8, 0.32, 0.32)

  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const x = side * 42 * 0.34,
        z = i * 20 * 0.34
      add(box, rubber, 0x483a2c, x, 0.01, z, 1.48, 0.025, 1.48)
      add(shadow, m.contactShadow, 0xffffff, x, 0.038, z, 3.9, 1, 3.9)
      for (const k of [-1, 1]) {
        add(box, m.stone, 0xeeeeee, x + k * 0.79, 0.055, z, 0.12, 0.11, 1.7)
        add(box, m.stone, 0xeeeeee, x, 0.055, z + k * 0.79, 1.46, 0.11, 0.12)
      }
    }
  }
  const shells = [carShell(false), carShell(true)]
  const colors = [0xe8e9e5, 0x272e39, 0x838c95, 0xe7e8eb, 0x495e79, 0xc8c4ba, 0x302e32]
  for (const s of [-1, 1]) {
    // 暗红分隔砖和排水篦子
    add(box, rubber, 0x875751, s * 4.8, 0.002, 0, 0.21, 0.004, 46)
    for (const z of [-17, -6, 6, 17, 20.5]) {
      add(box, rubber, 0x484642, s * 5.45, 0.006, z, 0.44, 0.012, 0.74)
      for (let j = -5; j <= 5; j++)
        add(box, paint, 0x949089, s * 5.45, 0.014, z + j * 0.064, 0.4, 0.01, 0.026)
    }
    for (const z of [-19, 19]) {
      add(box, m.stone, 0xeeeeee, s * 11.7, 0.16, z, 10, 0.32, 1.55)
      add(rounded, m.hedge, 0xffffff, s * 11.7, 0.56, z, 9.8, 0.62, 1.38)
      obstacle(s * 11.7, z, 10, 1.55)
    }
    for (let i = 0; i <= 12; i++) {
      if (s !== -1 || i !== 10) add(box, rubber, 0xe1dcca, s * 10, 0.004, (i - 6) * 2.8, 5, 0.008, 0.07)
      // West-side pedestrian opening aligned with the clinic-to-teach3 ramp.
      if (s === -1 && (i === 9 || i === 10)) continue
      if (i === 12 || i === 5 || i === 6 || (i + s) % 5 === 0) continue
      const z = (i - 5.5) * 2.8
      const x = s * (9.95 + 0.18 * Math.cos(i * 4))
      const color = colors[(i + 3 + s * 2) % colors.length]
      const suv = (i + s) % 3 === 0
      const shell = shells[Number(suv)]
      const yaw = s === 1 ? 0 : Math.PI
      obstacle(x, z, 4.59, 1.9)
      add(shadow, m.contactShadow, 0xffffff, x, 0.016, z, 7.25, 1, 3.84)
      add(shadow, m.contactShadow, 0xffffff, x, 0.015, z, 6, 1, 2.95)
      add(shell.body, paint, color, x, 0, z, 1, 1, 1, 0, yaw)
      add(shell.cabin, glass, 0x405164, x, 0, z, 1, 1, 1, 0, yaw)
      add(shell.roof, paint, color, x, 0, z, 1, 1, 1, 0, yaw)
      add(rounded, rubber, 0x151619, x - s * 2.319, 0.5, z, 0.061, 0.318, 1.13)
      for (let j = 0; j < 4; j++)
        add(box, paint, 0x757a7f, x - s * 2.35, 0.415 + j * 0.052, z, 0.012, 0.013, 1.04)
      for (const k of [-1, 1]) {
        const h = shell.height - 1
        add(box, rubber, 0x141719, x + s * 0.285, 1 + h / 2, z + k * 0.814, 0.105, h, 0.063, 0, 0)
        for (const dir of [-1, 1]) {
          const a = dir < 0 ? -1.24 : suv ? 1.95 : 1.75
          const b = dir < 0 ? -0.415 : shell.rear
          const v = new THREE.Vector3(s * (b - a), h - 0.079, -k * 0.168)
          add(
            box,
            paint,
            color,
            x + (s * (a + b)) / 2,
            0.992 + h * 0.5,
            z + k * 0.762,
            v.length(),
            0.067,
            0.075,
            Math.atan2(v.y, Math.hypot(v.x, v.z)),
            Math.atan2(-v.z, v.x),
          )
          add(rounded, paint, 0xb4b5b5, x + s * (dir * 0.58 + 0.57), 0.887, z + k * 0.91, 0.183, 0.034, 0.036)
        }
        add(rounded, paint, color, x - s * 0.89, 1.067, z + k * 0.938, 0.21, 0.123, 0.26)
        add(rounded, glass, 0xe8ebe7, x - s * 2.23, 0.714, z + k * 0.59, 0.147, 0.118, 0.395, 0, s * k * 0.44)
        add(
          rounded,
          glass,
          0xba1520,
          x + s * 2.24,
          0.826,
          z + k * 0.57,
          0.121,
          0.162,
          0.458,
          0,
          -s * k * 0.37,
        )
        add(box, paint, 0x1e4a80, x + k * (k === -s ? 2.361 : 2.297), 0.52, z, 0.027, 0.15, 0.46)
        for (const dir of [-1, 1]) {
          const cx = x + dir * 1.47
          add(wheel, rubber, 0x151518, cx, 0.347, z + k * 0.869, 0.697, 0.697, 0.209)
          add(wheel, paint, 0x8e9397, cx, 0.347, z + k * 0.977, 0.478, 0.478, 0.018)
          add(wheel, rubber, 0x292a2b, cx, 0.347, z + k * 0.989, 0.408, 0.408, 0.012)
          for (let spoke = 0; spoke < 5; spoke++) {
            add(box, paint, 0xc9cace, cx, 0.347, z + k * 0.998, 0.42, 0.031, 0.014, (spoke * Math.PI) / 5)
          }
          add(wheel, paint, 0x67696b, cx, 0.347, z + k * 1.009, 0.115, 0.115, 0.022)
        }
      }
    }
  }
  for (const { geo, mat, items } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length)
    items.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, new THREE.Color(color))
    })
    mesh.castShadow = mesh.receiveShadow = mat !== m.contactShadow
    group.add(mesh)
  }
}
