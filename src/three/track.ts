import * as THREE from 'three'
import { track } from '../data/campus'
import {
  fieldBounds,
  TRACK_DEPTH,
  TRACK_ENTRIES,
  TRACK_ENTRY_CHEEK_THICKNESS,
  TRACK_ENTRY_DIMENSIONS,
  TRACK_ENTRY_WIDTH,
  TRACK_APRON_WIDTH,
  TRACK_STAND_HALF_LENGTH,
  TRACK_STAND_RISE,
  TRACK_STAND_ROWS,
  TRACK_STAND_TREAD,
  TRACK_WALL_THICKNESS,
  TRACK_WALL_TOP,
} from '../data/terrain'
import {
  boxGeometryWorldUV,
  planeGeometryWorldUV,
  shapeGeometryWorldUV,
  stadiumShape,
} from './geometry'
import type { Materials } from './materials'
import { createGoalNetTexture, createTextTexture, mulberry32 } from './textures'

const TRACK_FLOOR_Y = -TRACK_DEPTH
const TRACK_OUTER_R = track.outerHalfWidth
const TRACK_STRAIGHT_HALF = track.outerHalfLength - track.outerHalfWidth
const TRACK_LANE_TOTAL = track.laneWidth * track.laneCount
const TRACK_INNER_R = TRACK_OUTER_R - TRACK_LANE_TOTAL
const TRACK_EDGE_X = track.center.x - TRACK_OUTER_R
const TRACK_BACK_X = TRACK_ENTRY_DIMENSIONS.topX
const TRACK_FRONT_X = TRACK_ENTRY_DIMENSIONS.rampEndX
const TRACK_STAND_START = track.center.z - TRACK_STAND_HALF_LENGTH
const TRACK_STAND_END = track.center.z + TRACK_STAND_HALF_LENGTH

function addFlatShape(
  group: THREE.Group,
  shape: THREE.Shape,
  center: { x: number; z: number },
  y: number,
  material: THREE.Material,
  uvScale: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(shapeGeometryWorldUV(shape, uvScale), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(center.x, y, center.z)
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function addGroundPlane(
  group: THREE.Group,
  width: number,
  depth: number,
  cx: number,
  cz: number,
  y: number,
  material: THREE.Material,
  uvScale = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(planeGeometryWorldUV(width, depth, uvScale), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(cx, y, cz)
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function addSolidBox(
  group: THREE.Group,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  material: THREE.Material,
  uvScale = 2,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    boxGeometryWorldUV(
      Math.max(0.01, x1 - x0),
      Math.max(0.01, y1 - y0),
      Math.max(0.01, z1 - z0),
      uvScale,
    ),
    material,
  )
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

/** 沿 x 方向倾斜的坡面（西高东低），用于两个入口的无障碍坡道。 */
function addSlopeX(
  group: THREE.Group,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  material: THREE.Material,
): THREE.Mesh {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        x0, y0, z0,
        x1, y1, z0,
        x1, y1, z1,
        x0, y0, z1,
      ]),
      3,
    ),
  )
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array([
        x0 / 2.4, z0 / 2.4,
        x1 / 2.4, z0 / 2.4,
        x1 / 2.4, z1 / 2.4,
        x0 / 2.4, z1 / 2.4,
      ]),
      2,
    ),
  )
  geometry.setIndex([0, 2, 1, 0, 3, 2])
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

/** 入口两侧的绿色挡墙：上口随坡道下降，底部落到跑道面。 */
function addRampCheekWall(
  group: THREE.Group,
  xTop: number,
  rampStartX: number,
  rampEndX: number,
  z0: number,
  z1: number,
  parapet: number,
  material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape()
  shape.moveTo(xTop, TRACK_FLOOR_Y)
  shape.lineTo(rampEndX, TRACK_FLOOR_Y)
  shape.lineTo(rampEndX, TRACK_FLOOR_Y + parapet)
  shape.lineTo(rampStartX, parapet)
  shape.lineTo(xTop, parapet)
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0,
    steps: 1,
    bevelEnabled: false,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.z = z0
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function addBarBetween(
  group: THREE.Group,
  material: THREE.Material,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
): void {
  const dir = b.clone().sub(a)
  const length = dir.length()
  if (length < 1e-5) return
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), material)
  mesh.position.copy(a).add(b).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  mesh.castShadow = true
  group.add(mesh)
}

function addNetQuad(
  group: THREE.Group,
  material: THREE.Material,
  points: THREE.Vector3[],
): void {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])), 3),
  )
  const width = points[0].distanceTo(points[1])
  const height = points[0].distanceTo(points[3])
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array([0, 0, width / 2.8, 0, width / 2.8, height / 2.8, 0, height / 2.8]),
      2,
    ),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  group.add(mesh)
}

function addLaneNumberAtlas(): THREE.CanvasTexture {
  const cellW = 256
  const cellH = 512
  const canvas = document.createElement('canvas')
  canvas.width = cellW * 8
  canvas.height = cellH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 360px "Arial Narrow", "DIN Alternate", "Microsoft YaHei", sans-serif'
  for (let i = 0; i < 8; i++) {
    const cx = i * cellW + cellW / 2
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(112, 46, 35, 0.24)'
    ctx.lineWidth = 9
    ctx.strokeText(String(i + 1), cx, cellH / 2 + 12)
    ctx.fillStyle = 'rgba(250, 247, 237, 0.94)'
    ctx.fillText(String(i + 1), cx, cellH / 2 + 12)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function buildTrackFloors(group: THREE.Group, materials: Materials): void {
  const center = track.center
  // 红色塑胶跑道
  const trackShape = stadiumShape(TRACK_OUTER_R, TRACK_STRAIGHT_HALF)
  trackShape.holes.push(stadiumShape(TRACK_INNER_R, TRACK_STRAIGHT_HALF))
  addFlatShape(group, trackShape, center, TRACK_FLOOR_Y + 0.02, materials.track, 3.0)

  // 照片「田径场弯道一侧」中球门后一直到弯道都是旧红色塑胶。
  addFlatShape(
    group,
    stadiumShape(TRACK_INNER_R, TRACK_STRAIGHT_HALF),
    center,
    TRACK_FLOOR_Y + 0.015,
    materials.track,
    3.0,
  )

  // 标准 11 人制足球场（105 × 68m）
  const field = new THREE.Mesh(new THREE.PlaneGeometry(68, 105), materials.football)
  field.material.polygonOffset = true
  field.material.polygonOffsetFactor = -1
  field.material.polygonOffsetUnits = -2
  field.rotation.x = -Math.PI / 2
  field.position.set(center.x, TRACK_FLOOR_Y + 0.03, center.z)
  field.receiveShadow = true
  group.add(field)

  const lineMaterial = new THREE.MeshStandardMaterial({
    color: 0xf4f1e5,
    roughness: 0.86,
    metalness: 0,
  })

  // 白色分道线（0 = 内沿）
  for (let k = 0; k <= track.laneCount; k++) {
    const radius = TRACK_INNER_R + k * track.laneWidth
    const halfWidth = 0.035
    const lineShape = stadiumShape(radius + halfWidth, TRACK_STRAIGHT_HALF)
    lineShape.holes.push(stadiumShape(radius - halfWidth, TRACK_STRAIGHT_HALF))
    addFlatShape(group, lineShape, center, TRACK_FLOOR_Y + 0.033, lineMaterial, 1)
  }

  // The long straight shares the inside curve until the lanes diverge.
  for (const sign of [-1, 1]) {
    const length = TRACK_STAND_HALF_LENGTH - TRACK_STRAIGHT_HALF
    const z = center.z + sign*(TRACK_STRAIGHT_HALF+length/2)
    addGroundPlane(group,TRACK_LANE_TOTAL,length,TRACK_EDGE_X+TRACK_LANE_TOTAL/2,z,
      TRACK_FLOOR_Y+.024,materials.track,3)
    for (let lane=0;lane<=track.laneCount;lane++) {
      addGroundPlane(group,.052,length,TRACK_EDGE_X+lane*track.laneWidth,z,
        TRACK_FLOOR_Y+.039,lineMaterial)
    }
  }
  // 入口 1 正对分道编号。
  const finishZ = TRACK_ENTRIES[0].centerZ + 1.55
  const laneMidX = center.x - (TRACK_INNER_R + TRACK_OUTER_R) / 2
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_LANE_TOTAL, 0.065),
    lineMaterial,
  )
  finishLine.rotation.x = -Math.PI / 2
  finishLine.position.set(laneMidX, TRACK_FLOOR_Y + 0.036, finishZ)
  finishLine.receiveShadow = true
  group.add(finishLine)

  // 起跑线 / 终点线前的车道号，贴图 8 格做成一整张图集。
  const atlas = addLaneNumberAtlas()
  const numberMaterial = new THREE.MeshStandardMaterial({
    map: atlas,
    transparent: true,
    alphaTest: 0.28,
    roughness: 0.85,
    metalness: 0,
    color: 0xffffff,
    depthWrite: false,
  })
  const numberGeo = new THREE.PlaneGeometry(0.82, 1.52)
  for (let lane = 0; lane < track.laneCount; lane++) {
    const geometry = numberGeo.clone()
    const laneUv = geometry.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < laneUv.count; i++) {
      laneUv.setX(i, (lane + laneUv.getX(i)) / track.laneCount)
    }
    laneUv.needsUpdate = true
    const mesh = new THREE.Mesh(geometry, numberMaterial)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(
      center.x - TRACK_INNER_R - (lane + 0.5) * track.laneWidth,
      TRACK_FLOOR_Y + 0.041,
      finishZ - 1.35,
    )
    group.add(mesh)
  }
  numberGeo.dispose()

  // 直道内侧两条旧起跑线，给西侧起点区增加一点真实感。
  for (const dz of [-30.5, -17.8, 13.9, 16, 17.55, 35.8]) {
    const mark = new THREE.Mesh(
      new THREE.PlaneGeometry(TRACK_LANE_TOTAL, 0.055),
      lineMaterial,
    )
    mark.rotation.x = -Math.PI / 2
    mark.position.set(laneMidX, TRACK_FLOOR_Y + 0.035, center.z + dz)
    mark.receiveShadow = true
    group.add(mark)
  }
  // Staggered exchange marks and the curved common start at the finish apron.
  const chalk = new THREE.Shape()
  const start = new THREE.Vector2(TRACK_EDGE_X, finishZ + 9.8)
  chalk.moveTo(0,0)
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    chalk.lineTo(t * TRACK_LANE_TOTAL, 9.8 * Math.sqrt(t))
  }
  for (let i = 32; i >= 0; i--) {
    const t = i / 32
    chalk.lineTo(t * TRACK_LANE_TOTAL, 9.8 * Math.sqrt(t) - .072)
  }
  addFlatShape(group, chalk, { x:start.x, z:start.y }, TRACK_FLOOR_Y+.04, lineMaterial, 1)
  for (let lane = 0; lane < 8; lane++) {
    const x = TRACK_EDGE_X + (lane+.5)*track.laneWidth
    addGroundPlane(group, 1.18, .066, x, finishZ+6+lane*1.58, TRACK_FLOOR_Y+.037, lineMaterial)
  }
}

interface WallRun {
  inner: THREE.Vector2[]
  outer: THREE.Vector2[]
  tops: number[]
}

function addWallRun(
  group: THREE.Group,
  materials: Materials,
  run: WallRun,
): void {
  const bottom = TRACK_FLOOR_Y - 0.18
  const top = run.tops
  const sidePositions: number[] = []
  const sideUvs: number[] = []
  const sideIndices: number[] = []
  const capPositions: number[] = []
  const capUvs: number[] = []
  const capIndices: number[] = []
  const n = run.inner.length
  let distance = 0

  const addFace = (points: THREE.Vector2[]): void => {
    const base = sidePositions.length / 3
    let length = 0
    for (let i = 0; i < points.length; i++) {
      if (i > 0) length += points[i].distanceTo(points[i - 1])
      sidePositions.push(points[i].x, bottom, points[i].y, points[i].x, top[i], points[i].y)
      sideUvs.push(length / 4, 0, length / 4, 1)
      if (i < points.length - 1) {
        const a = base + i * 2
        sideIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
  }
  addFace(run.inner)
  addFace(run.outer)

  // 墙顶压顶（浅色混凝土）
  for (let i = 0; i < n - 1; i++) {
    const seg = run.inner[i].distanceTo(run.inner[i + 1])
    const v0 = distance
    const v1 = distance + seg
    const base = capPositions.length / 3
    capPositions.push(
      run.inner[i].x,
      top[i] + 0.005,
      run.inner[i].y,
      run.outer[i].x,
      top[i] + 0.005,
      run.outer[i].y,
      run.outer[i + 1].x,
      top[i + 1] + 0.005,
      run.outer[i + 1].y,
      run.inner[i + 1].x,
      top[i + 1] + 0.005,
      run.inner[i + 1].y,
    )
    capUvs.push(v0 / 2, 0, v0 / 2, 0.25, v1 / 2, 0.25, v1 / 2, 0)
    capIndices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    distance = v1
  }

  const wallGeometry = new THREE.BufferGeometry()
  wallGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3))
  wallGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(sideUvs, 2))
  wallGeometry.setIndex(sideIndices)
  wallGeometry.computeVertexNormals()
  const wallMesh = new THREE.Mesh(wallGeometry, materials.trackWall)
  wallMesh.castShadow = true
  wallMesh.receiveShadow = true
  group.add(wallMesh)

  const capGeometry = new THREE.BufferGeometry()
  capGeometry.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3))
  capGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(capUvs, 2))
  capGeometry.setIndex(capIndices)
  capGeometry.computeVertexNormals()
  const capMesh = new THREE.Mesh(capGeometry, materials.slabConcrete)
  capMesh.castShadow = true
  capMesh.receiveShadow = true
  group.add(capMesh)
}

// 只沿校界布墙。西侧短墙接看台背面，直道两端留空。
function buildFieldWalls(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const { west, east, north, south } = fieldBounds
  const t = TRACK_WALL_THICKNESS
  const h = TRACK_WALL_TOP
  const posts: THREE.Matrix4[] = []
  function wall(points: [number, number, number][], dx: number, dz: number, fence = true) {
    const inner = points.map(([x,z]) => new THREE.Vector2(x,z))
    const outer = points.map(([x,z]) => new THREE.Vector2(x+dx,z+dz))
    const tops = points.map(([, , y]) => y)
    addWallRun(group, materials, {inner, outer, tops})
    const bounds = new THREE.Box3()
    for (const [x,z,y] of points) {
      bounds.expandByPoint(new THREE.Vector3(x, TRACK_FLOOR_Y, z))
      bounds.expandByPoint(new THREE.Vector3(x+dx, y+.6, z+dz))
    }
    colliders.push(bounds)
    if (!fence) return
    const rail = points.map(([x,z,y]) => new THREE.Vector3(x+dx/2,y+.64,z+dz/2))
    for (let i=1; i<rail.length; i++) {
      const a = rail[i-1], b = rail[i]
      addBarBetween(group, materials.steelLight, a, b, .034)
      const n = Math.ceil(a.distanceTo(b)/2.45)
      for (let k=0; k<n; k++) {
        const p = a.clone().lerp(b,k/n)
        posts.push(new THREE.Matrix4().makeTranslation(p.x,p.y-.32,p.z))
      }
    }
  }
  for (const [z, end, sign] of [[north, TRACK_STAND_START, -1], [south, TRACK_STAND_END, 1]]) {
    wall([[west-t,z,h+1.85],[west+4,z,h+1.85],[west+10,z,h],[east+t,z,h]],0,sign*t)
    wall([[west,z,h+1.85],[west,z-sign*5,h],[west,end,h]],-t,0,false)
  }
  wall([[east,north,h],[east,south,h]],t,0)
  const uprights = new THREE.InstancedMesh(new THREE.CylinderGeometry(.024,.024,.64,6), materials.steelLight, posts.length)
  posts.forEach((matrix,i) => uprights.setMatrixAt(i,matrix))
  group.add(uprights)
}

interface ColorZone {
  z0: number
  z1: number
  material: THREE.Material
}

function standZones(materials: Materials): ColorZone[] {
  const c = track.center.z
  const spec: Array<[number, number, THREE.Material]> = [
    [-79,-65,materials.standTeal],
    [-65,-64,materials.standRed],
    [-64,-54,materials.standBlue],
    [-54,-40,materials.standTeal],
    [-40,-39,materials.standRed],
    [-39,-31,materials.standBlue],
    [-31, -30.2, materials.standRed],
    [-30.2, -18, materials.standTeal],
    [-18, -17.2, materials.standRed],
    [-17.2, -12, materials.standBlue],
    [-12, -8, materials.standTeal],
    [-8, -7.2, materials.standRed],
    [-7.2, 7.2, materials.standBlue],
    [7.2, 8, materials.standRed],
    [8, 12, materials.standTeal],
    [12, 17.2, materials.standBlue],
    [17.2, 18, materials.standRed],
    [18, 30.2, materials.standTeal],
    [30.2, 31, materials.standRed],
    [31, 47, materials.standTeal],
    [47, 48, materials.standRed],
    [48, 61, materials.standBlue],
    [61, 62, materials.standRed],
    [62, 79, materials.standTeal],
  ]
  return spec.map(([a, b, material]) => ({ z0: c + a, z1: c + b, material }))
}

/** 跑道旁的单横杆，两端在坡口之前收住，平地上可以沿看台通行。 */
function addFrontStandRailing(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  z0: number,
  z1: number,
): void {
  const x = TRACK_EDGE_X - .46
  const y = TRACK_FLOOR_Y
  const height = .86
  const count = Math.ceil((z1-z0)/3.6)
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.028,.028,height,8), materials.steelLight, count+1)
  for (let i=0;i<=count;i++) {
    posts.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,y+height/2,z0+(z1-z0)*i/count))
  }
  posts.castShadow = true
  group.add(posts)
  addBarBetween(group,materials.steelLight,
    new THREE.Vector3(x,y+height,z0),new THREE.Vector3(x,y+height,z1),.031)
  colliders.push(new THREE.Box3(
    new THREE.Vector3(x-.03,y,z0),new THREE.Vector3(x+.03,y+height,z1)))
}

function buildGrandstand(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
): void {
  const gapHalf = TRACK_ENTRY_WIDTH / 2 + TRACK_ENTRY_CHEEK_THICKNESS
  const gaps = TRACK_ENTRIES.map((entry) => ({
    z0: entry.centerZ - gapHalf,
    z1: entry.centerZ + gapHalf,
  })).sort((a, b) => a.z0 - b.z0)
  const segments: Array<[number, number]> = []
  let cursor = TRACK_STAND_START
  for (const gap of gaps) {
    if (gap.z0 > cursor + 0.01) segments.push([cursor, gap.z0])
    cursor = Math.max(cursor, gap.z1)
  }
  if (cursor < TRACK_STAND_END - 0.01) segments.push([cursor, TRACK_STAND_END])

  const zones = standZones(materials)
  const apronX = (TRACK_FRONT_X + TRACK_EDGE_X) / 2
  addGroundPlane(group, TRACK_APRON_WIDTH, 2*TRACK_STAND_HALF_LENGTH,
    apronX, track.center.z, TRACK_FLOOR_Y+.016, materials.trackScreen, 3)
  const rostrumHalf = 7.2
  for (const [segStart, segEnd] of segments) {
    for (const zone of zones) {
      const z0 = Math.max(segStart, zone.z0)
      const z1 = Math.min(segEnd, zone.z1)
      if (z1 - z0 < 0.02) continue
      // 每排蓝绿座位对应两级红色踏步，第二级与座面齐平。
      const stepsPerRow = zone.material === materials.standRed ? 2 : 1
      const rise = TRACK_STAND_RISE / stepsPerRow
      const tread = TRACK_STAND_TREAD / stepsPerRow
      for (let step = 0; step < TRACK_STAND_ROWS * stepsPerRow; step++) {
        const top = TRACK_FLOOR_Y + (step + 1) * rise
        const x0 = TRACK_FRONT_X - (step + 1) * tread
        const x1 = TRACK_FRONT_X - step * tread
        addSolidBox(group, x0, x1, z0, z1, TRACK_FLOOR_Y, top, zone.material)
      }
    }
    const clearance = 3.6
    addFrontStandRailing(group, colliders, materials,
      segStart === TRACK_STAND_START ? segStart : segStart+clearance,
      segEnd === TRACK_STAND_END ? segEnd : segEnd-clearance)
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(TRACK_BACK_X, TRACK_FLOOR_Y, segStart),
        new THREE.Vector3(TRACK_FRONT_X, 1.08, segEnd),
      ),
    )
  }

  const middle = track.center.z
  addSolidBox(group, TRACK_BACK_X, TRACK_FRONT_X, middle-rostrumHalf, middle+rostrumHalf,
    TRACK_FLOOR_Y, .04, materials.standTeal)
  addSolidBox(group, TRACK_FRONT_X-.35, TRACK_FRONT_X+.04, middle-rostrumHalf, middle+rostrumHalf,
    -.04, .22, materials.slabConcrete)
  const bannerTexture = createTextTexture('角逐赛场竞风采  激扬意气写青春', {
    color: '#ffde63',
    background: '#c42a1c',
    height: 180,
    padding: 18,
    weight: 900,
  })
  const aspect =
    (bannerTexture.image as HTMLCanvasElement).width /
    (bannerTexture.image as HTMLCanvasElement).height
  const bannerHeight = 0.93
  const bannerWidth = Math.min(12.6, bannerHeight * aspect)
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(bannerWidth, bannerHeight),
    new THREE.MeshStandardMaterial({
      map: bannerTexture,
      roughness: 0.82,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  )
  // 主席台正对跑道（朝东）的绿色前挡板
  banner.rotation.y = Math.PI / 2
  banner.position.set(
    TRACK_FRONT_X + 0.028,
    TRACK_FLOOR_Y + 1.74,
    track.center.z,
  )
  group.add(banner)
  // 标语上下两条浅色压边
  for (const dy of [-0.49, 0.49]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.06, bannerWidth + 0.22),
      materials.slabConcrete,
    )
    trim.position.set(TRACK_FRONT_X + 0.02, TRACK_FLOOR_Y + 1.74 + dy, track.center.z)
    group.add(trim)
  }
}

function buildEntry(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  entry: (typeof TRACK_ENTRIES)[number],
): void {
  const { topX, rampStartX, rampEndX, bottomX } = TRACK_ENTRY_DIMENSIONS
  const z0 = entry.zMin
  const z1 = entry.zMax
  const parapet = 0.62
  const rampLength = rampEndX - rampStartX
  const rampY = (x: number): number => {
    const t = Math.max(0, Math.min(1, (x - rampStartX) / rampLength))
    return -TRACK_DEPTH * t
  }

  // 顶部平台（与校道齐平）
  addSolidBox(group, topX, rampStartX, z0, z1, -0.22, 0.0, materials.standMaroon)
  // 深红色无障碍坡道，代替原先的台阶。
  addSlopeX(group, rampStartX, rampEndX, z0, z1, 0, -TRACK_DEPTH, materials.standMaroon)
  addGroundPlane(group, TRACK_APRON_WIDTH, z1-z0, (rampEndX+bottomX)/2,
    entry.centerZ, TRACK_FLOOR_Y+.022, materials.standMaroon)
  // Drain at the lane edge, leaving the entire apron level.
  addSolidBox(group,bottomX-.33,bottomX-.04,z0,z1,TRACK_FLOOR_Y+.023,TRACK_FLOOR_Y+.031,materials.steelDark)
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(.29,.012,.019),materials.steelLight,88)
  for(let j=0;j<88;j++) slats.setMatrixAt(j,new THREE.Matrix4().makeTranslation(
    bottomX-.185,TRACK_FLOOR_Y+.034,z0+(j+.5)*(z1-z0)/88))
  group.add(slats)
  // 坡顶和坡脚的浅色收边
  addSolidBox(
    group,
    rampStartX - 0.18,
    rampStartX,
    z0 + 0.02,
    z1 - 0.02,
    0.0,
    0.012,
    materials.slabConcrete,
  )
  const bottomStripLength = 0.26
  addSlopeX(
    group,
    rampEndX - bottomStripLength,
    rampEndX,
    z0 + 0.02,
    z1 - 0.02,
    rampY(rampEndX - bottomStripLength) + 0.006,
    -TRACK_DEPTH + 0.006,
    materials.slabConcrete,
  )

  // 两个坡口仅设绿色矮墙，金属栏杆只在跑道沿线。
  for (const [wz0, wz1] of [
    [z0 - TRACK_ENTRY_CHEEK_THICKNESS, z0],
    [z1, z1 + TRACK_ENTRY_CHEEK_THICKNESS],
  ]) {
    addRampCheekWall(group, topX, rampStartX, rampEndX, wz0, wz1, parapet, materials.standTeal)
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(topX, TRACK_FLOOR_Y, wz0),
        new THREE.Vector3(rampEndX, 0.66, wz1),
      ),
    )
  }
}

function buildEntries(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
): void {
  for (const entry of TRACK_ENTRIES) buildEntry(group, colliders, materials, entry)
}

function buildApproaches(group: THREE.Group, materials: Materials): void {
  // 西侧看台后的南北向步道，以及连接两座入口的支路。
  const promenadeWidth = 3.2
  const promenadeX = TRACK_BACK_X - promenadeWidth / 2
  const promenadeMat = materials.pavers.clone()
  promenadeMat.color.setHex(0x9c8781)
  addGroundPlane(
    group,
    promenadeWidth,
    TRACK_STAND_HALF_LENGTH * 2 + 8,
    promenadeX,
    track.center.z,
    0.02,
    promenadeMat,
    2.4,
  )
  const branchMat = materials.pavers.clone()
  branchMat.color.setHex(0x8b7772)
  for (const entry of TRACK_ENTRIES) {
    const startX = TRACK_BACK_X - promenadeWidth - (entry.id === 'entry1' ? 20 : 40)
    const endX = TRACK_BACK_X - promenadeWidth / 2
    addGroundPlane(
      group,
      endX - startX,
      4.8,
      (startX + endX) / 2,
      entry.centerZ,
      0.021,
      branchMat,
      2.4,
    )
  }
}

function buildTopiary(group: THREE.Group, materials: Materials): void {
  const rng = mulberry32(7031)
  const { west, east, north, south } = fieldBounds
  const row: THREE.Vector2[] = []
  for (const z of [north+1.15, south-1.15]) {
    for (let x=west+1.5; x<east-2; x+=2.45) row.push(new THREE.Vector2(x,z))
  }
  for (let z=north+1.15; z<south-1; z+=2.45) row.push(new THREE.Vector2(east-1.15,z))
  const shrubs = new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,9), materials.hedge, row.length)
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.065,.095,.5,6), materials.trunk, row.length)
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), materials.contactShadow, row.length)
  const dummy = new THREE.Object3D()
  row.forEach(({x,y:z},i) => {
    const r = .54 + rng()*.18
    dummy.position.set(x,TRACK_FLOOR_Y+.6,z)
    dummy.scale.set(r,r*.84,r)
    dummy.updateMatrix()
    shrubs.setMatrixAt(i,dummy.matrix)
    shrubs.setColorAt(i,new THREE.Color().setScalar(.75+rng()*.4))
    stems.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,TRACK_FLOOR_Y+.24,z))
    shade.setMatrixAt(i,new THREE.Matrix4().makeScale(3*r,1,3*r).setPosition(x,TRACK_FLOOR_Y+.008,z))
  })
  shrubs.castShadow = shrubs.receiveShadow = true
  group.add(shrubs,stems,shade)
}

function buildFootballGoals(group: THREE.Group, materials: Materials): void {
  const center = track.center
  const fieldY = TRACK_FLOOR_Y + 0.03
  const halfGoal = 3.66
  const postHeight = 2.44
  const backHeight = 1.1
  const depth = 2.0
  const goalWhite = new THREE.MeshStandardMaterial({
    color: 0xf0f2ef,
    roughness: 0.42,
    metalness: 0.28,
  })
  const netTex = createGoalNetTexture()
  netTex.anisotropy = 8
  const goalNet = new THREE.MeshStandardMaterial({
    map: netTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0,
    color: 0xf3f2e9,
  })

  for (const dir of [-1, 1] as const) {
    const goalLineZ = center.z + dir * 52.5
    const backZ = goalLineZ + dir * depth
    const leftX = center.x - halfGoal
    const rightX = center.x + halfGoal
    for (const x of [leftX, rightX]) {
      addBarBetween(
        group,
        goalWhite,
        new THREE.Vector3(x, fieldY, goalLineZ),
        new THREE.Vector3(x, fieldY + postHeight, goalLineZ),
        0.065,
      )
      addBarBetween(
        group,
        goalWhite,
        new THREE.Vector3(x, fieldY, backZ),
        new THREE.Vector3(x, fieldY + backHeight, backZ),
        0.045,
      )
      addBarBetween(
        group,
        goalWhite,
        new THREE.Vector3(x, fieldY + postHeight, goalLineZ),
        new THREE.Vector3(x, fieldY + backHeight, backZ),
        0.04,
      )
    }
    addBarBetween(
      group,
      goalWhite,
      new THREE.Vector3(leftX, fieldY + postHeight, goalLineZ),
      new THREE.Vector3(rightX, fieldY + postHeight, goalLineZ),
      0.065,
    )
    addBarBetween(
      group,
      goalWhite,
      new THREE.Vector3(leftX, fieldY + backHeight, backZ),
      new THREE.Vector3(rightX, fieldY + backHeight, backZ),
      0.045,
    )
    addBarBetween(
      group,
      goalWhite,
      new THREE.Vector3(leftX, fieldY, backZ),
      new THREE.Vector3(rightX, fieldY, backZ),
      0.045,
    )
    // 后网、顶网、两侧网和底网
    addNetQuad(group, goalNet, [
      new THREE.Vector3(leftX, fieldY, backZ),
      new THREE.Vector3(rightX, fieldY, backZ),
      new THREE.Vector3(rightX, fieldY + backHeight, backZ),
      new THREE.Vector3(leftX, fieldY + backHeight, backZ),
    ])
    addNetQuad(group, goalNet, [
      new THREE.Vector3(leftX, fieldY + postHeight, goalLineZ),
      new THREE.Vector3(rightX, fieldY + postHeight, goalLineZ),
      new THREE.Vector3(rightX, fieldY + backHeight, backZ),
      new THREE.Vector3(leftX, fieldY + backHeight, backZ),
    ])
    for (const x of [leftX, rightX]) {
      addNetQuad(group, goalNet, [
        new THREE.Vector3(x, fieldY, goalLineZ),
        new THREE.Vector3(x, fieldY + postHeight, goalLineZ),
        new THREE.Vector3(x, fieldY + backHeight, backZ),
        new THREE.Vector3(x, fieldY, backZ),
      ])
    }
    addNetQuad(group, goalNet, [
      new THREE.Vector3(leftX, fieldY + 0.02, goalLineZ),
      new THREE.Vector3(rightX, fieldY + 0.02, goalLineZ),
      new THREE.Vector3(rightX, fieldY + 0.02, backZ),
      new THREE.Vector3(leftX, fieldY + 0.02, backZ),
    ])
  }

  // Portable goals seen either side of the entrance in 田径场跑道.png.
  for (const dz of [18, 45]) {
    const p = (x:number,y:number,z:number) =>
      new THREE.Vector3(center.x-32.4+x,fieldY+y,center.z+dz+z)
    for (const s of [-1,1]) {
      addBarBetween(group,goalWhite,p(0,0,s*1.55),p(0,1.85,s*1.55),.043)
      addBarBetween(group,goalWhite,p(0,1.85,s*1.55),p(-1.1,0,s*1.55),.032)
      addBarBetween(group,goalWhite,p(-1.1,0,s*1.55),p(0,0,s*1.55),.032)
    }
    addBarBetween(group,goalWhite,p(0,1.85,-1.55),p(0,1.85,1.55),.044)
    addBarBetween(group,goalWhite,p(-1.1,0,-1.55),p(-1.1,0,1.55),.03)
  }
  // 四角角旗
  const flagMat = materials.yellowPaint.clone()
  flagMat.side = THREE.DoubleSide
  for (const dx of [-34, 34]) {
    for (const dz of [-52.5, 52.5]) {
      const x = center.x + dx
      const z = center.z + dz
      addBarBetween(
        group,
        goalWhite,
        new THREE.Vector3(x, fieldY, z),
        new THREE.Vector3(x, fieldY + 1.45, z),
        0.018,
      )
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), flagMat)
      flag.position.set(x + 0.22, fieldY + 1.3, z)
      group.add(flag)
    }
  }
}

export function buildTrackComplex(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
): void {
  buildTrackFloors(group, materials)
  buildFieldWalls(group, colliders, materials)
  buildGrandstand(group, colliders, materials)
  buildEntries(group, colliders, materials)
  buildApproaches(group, materials)
  buildTopiary(group, materials)
  buildFootballGoals(group, materials)
}
