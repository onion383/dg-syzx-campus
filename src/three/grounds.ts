import * as THREE from 'three'
import { forecourtMaterial } from './gate'
import { buildSeniorApproach } from './seniorApproach'
import {
  basketballArea,
  boundary,
  mapToWorld,
  paths,
  pondPolygonPx,
  rectToWorld,
  smallCourtsArea,
  tennisArea,
  type PathDef,
  type SurfaceKind,
} from '../data/campus'
import {
  boxGeometryWorldUV,
  circleGeometryWorldUV,
  planeGeometryWorldUV,
  shapeGeometryWorldUV,
} from './geometry'
import type { Materials } from './materials'
import { mulberry32 } from './textures'
import { buildTrackComplex } from './track'
import {
  BASKETBALL_DEPTH,
  BASKETBALL_RAMP_PX,
  CENTRAL_PODIUM_SPECS,
  scienceBank, scienceSection, SCIENCE_STEPS,
  SCIENCE_TERRACE_PX,
  SCIENCE_TERRACE_STAIRS_PX,
  SCIENCE_TERRACE_Y,
  TEACH1_PODIUM_RECTS,
  TEACH1_PODIUM_Y,
  TEACH1_STAIRS_PX,
  fieldBounds,
  TRACK_DEPTH,
} from '../data/terrain'

function pointInPolygon(px: number, py: number, polygon: Array<{ x: number; y: number }>): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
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

function addFlatShape(
  group: THREE.Group,
  shape: THREE.Shape,
  center: { x: number; z: number },
  y: number,
  material: THREE.Material,
  uvScale = 1,
): THREE.Mesh {
  const geometry = shapeGeometryWorldUV(shape, uvScale)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(center.x, y, center.z)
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
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    boxGeometryWorldUV(Math.max(0.01, x1 - x0), Math.max(0.01, y1 - y0), Math.max(0.01, z1 - z0), 2),
    material,
  )
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

function addRailing(
  group: THREE.Group,
  materials: Materials,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  yBase: number,
): void {
  const horizontal = Math.abs(x1 - x0) >= Math.abs(z1 - z0)
  const length = horizontal ? Math.abs(x1 - x0) : Math.abs(z1 - z0)
  const posts = Math.max(2, Math.round(length / 2.4) + 1)
  const postGeo = new THREE.BoxGeometry(0.06, 1.0, 0.06)
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1)
    const post = new THREE.Mesh(postGeo, materials.steelLight)
    post.position.set(x0 + (x1 - x0) * t, yBase + 0.5, z0 + (z1 - z0) * t)
    post.castShadow = true
    group.add(post)
  }
  for (const h of [0.5, 0.97]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.055, 0.055), materials.steelLight)
    rail.rotation.y = horizontal ? 0 : Math.PI / 2
    rail.position.set((x0 + x1) / 2, yBase + h, (z0 + z1) / 2)
    rail.castShadow = true
    group.add(rail)
  }
}

function addRampSurface(
  group: THREE.Group,
  x0: number,
  x1: number,
  zLow: number,
  zHigh: number,
  lowY: number,
  highY: number,
  material: THREE.Material,
): void {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        x0,
        lowY,
        zLow,
        x1,
        highY,
        zHigh,
        x1,
        lowY,
        zLow,
        x0,
        lowY,
        zLow,
        x0,
        highY,
        zHigh,
        x1,
        highY,
        zHigh,
      ]),
      3,
    ),
  )
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array([
        x0 * 0.55,
        zLow * 0.55,
        x1 * 0.55,
        zHigh * 0.55,
        x1 * 0.55,
        zLow * 0.55,
        x0 * 0.55,
        zLow * 0.55,
        x0 * 0.55,
        zHigh * 0.55,
        x1 * 0.55,
        zHigh * 0.55,
      ]),
      2,
    ),
  )
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  group.add(mesh)
}

/** 篮球场下沉盆地：白瓷砖挡墙、不锈钢栏杆和南侧下行坡道（照片 100558）。 */
function addBasketballBasin(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const rect = rectToWorld(basketballArea)
  const depth = BASKETBALL_DEPTH
  const wallT = 0.34
  const topY = 0.95
  const bottomY = -depth - 0.35
  const ramp = BASKETBALL_RAMP_PX
  const gapX0 = mapToWorld(ramp.x0, ramp.y1).x
  const gapX1 = mapToWorld(ramp.x1, ramp.y1).x
  const rampTopZ = mapToWorld(basketballArea.x + basketballArea.w / 2, ramp.y1).z
  const walls: Array<[number, number, number, number]> = [
    [rect.minX, rect.maxX, rect.minZ - wallT, rect.minZ],
    [rect.minX - wallT, rect.minX, rect.minZ, rect.maxZ],
    [rect.maxX, rect.maxX + wallT, rect.minZ, rect.maxZ],
    [rect.minX, gapX0, rect.maxZ, rect.maxZ + wallT],
    [gapX1, rect.maxX, rect.maxZ, rect.maxZ + wallT],
    [gapX0 - wallT, gapX0, rect.maxZ, rampTopZ],
    [gapX1, gapX1 + wallT, rect.maxZ, rampTopZ],
  ]
  for (const [x0, x1, z0, z1] of walls) {
    addSolidBox(group, x0, x1, z0, z1, bottomY, topY, materials.tile)
    addSolidBox(
      group,
      x0 - 0.035,
      x1 + 0.035,
      z0 - 0.035,
      z1 + 0.035,
      topY,
      topY + 0.08,
      materials.steelLight,
    )
    colliders.push(new THREE.Box3(new THREE.Vector3(x0, -depth, z0), new THREE.Vector3(x1, topY + 0.08, z1)))
    addRailing(
      group,
      materials,
      x0 === x1 ? x0 : x0 + 0.03,
      z0 === z1 ? z0 : z0 + 0.03,
      x0 === x1 ? x0 : x1 - 0.03,
      z0 === z1 ? z0 : z1 - 0.03,
      topY + 0.08,
    )
  }
  // 坡道地面：从篮球场地面（-1.2m）向南升到跨校道（0m）
  addRampSurface(group, gapX0, gapX1, rect.maxZ, rampTopZ, -depth, 0, materials.pavers)
}

/** 高一教学楼的石材基座与北翼入口外露台阶（照片 IMG_20260201_091331 的 1m 高台基）。 */
function addTeach1Foundation(group: THREE.Group, materials: Materials): void {
  for (const pxRect of TEACH1_PODIUM_RECTS) {
    const rect = rectToWorld(pxRect)
    addSolidBox(group, rect.minX, rect.maxX, rect.minZ, rect.maxZ, 0, TEACH1_PODIUM_Y, materials.stone)
  }
  const stairs = TEACH1_STAIRS_PX
  const x0 = mapToWorld(stairs.x0, stairs.y0).x
  const x1 = mapToWorld(stairs.x1, stairs.y0).x
  const zBottom = mapToWorld(stairs.x0, stairs.y0).z
  const zTop = mapToWorld(stairs.x0, stairs.y1).z
  const steps = 6
  const run = (zTop - zBottom) / steps
  const rise = TEACH1_PODIUM_Y / steps
  for (let i = 0; i < steps; i++) {
    addSolidBox(group, x0, x1, zBottom + i * run, zBottom + (i + 1) * run, 0, rise * (i + 1), materials.stone)
  }
}

/** 沿 X 的线性斜板（四角顶面从 (xLow,yLow) 升到 (xHigh,yHigh)），z 范围固定。 */
function addSlopeX(
  group: THREE.Group,
  xLow: number,
  xHigh: number,
  z0: number,
  z1: number,
  yLow: number,
  yHigh: number,
  material: THREE.Material,
): THREE.Mesh {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        xLow, yLow, z0, xHigh, yHigh, z0, xHigh, yHigh, z1,
        xLow, yLow, z0, xHigh, yHigh, z1, xLow, yLow, z1,
      ]),
      3,
    ),
  )
  geometry.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array([
        xLow * 0.5, z0 * 0.5, xHigh * 0.5, z0 * 0.5, xHigh * 0.5, z1 * 0.5,
        xLow * 0.5, z0 * 0.5, xHigh * 0.5, z1 * 0.5, xLow * 0.5, z1 * 0.5,
      ]),
      2,
    ),
  )
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

/** 科学楼/大阶梯课室前的抬高台地、挡墙栏杆与东侧 4 节宽台阶。 */
function addScienceTerrace(group: THREE.Group, materials: Materials): void {
  const rect = rectToWorld(SCIENCE_TERRACE_PX)
  const y = SCIENCE_TERRACE_Y
  const wallT = 0.4
  const top = mapToWorld(0, SCIENCE_TERRACE_STAIRS_PX.y0).z
  const bottom = mapToWorld(0, SCIENCE_TERRACE_STAIRS_PX.y1).z
  // 东缘台阶南北两侧不设挡墙：由弧形草坡从台地顶面平顺弯下（对应手绘「两边弯弯的是坡」）
  const walls = [
    [rect.minX - wallT, rect.maxX + wallT, rect.minZ - wallT, rect.minZ],
    [rect.minX - wallT, rect.minX, rect.minZ, rect.maxZ],
    [rect.minX - wallT, rect.maxX + wallT, rect.maxZ, rect.maxZ + wallT],
  ] as Array<[number, number, number, number]>
  addGroundPlane(group, rect.w, rect.d, rect.cx, rect.cz, y, materials.pavers, 2.4)
  for (const [x0, x1, z0, z1] of walls) {
    addSolidBox(group, x0, x1, z0, z1, 0, y, materials.stone)
    addRailing(
      group,
      materials,
      x0 === x1 ? x0 : x0 + 0.03,
      z0 === z1 ? z0 : z0 + 0.03,
      x0 === x1 ? x0 : x1 - 0.03,
      z0 === z1 ? z0 : z1 - 0.03,
      y,
    )
  }
  // 四段各 14 级，中间三处平台。
  const sx0 = mapToWorld(SCIENCE_TERRACE_STAIRS_PX.x0, SCIENCE_TERRACE_STAIRS_PX.y0).x
  const sx1 = mapToWorld(SCIENCE_TERRACE_STAIRS_PX.x1, SCIENCE_TERRACE_STAIRS_PX.y1).x // 东端，接地 y=0
  const mid = (top + bottom) / 2
  const centerHalf = 0.98
  const centerMat = materials.slabConcrete.clone()
  centerMat.color.setHex(0xf8f6ee)
  const treadMat = materials.stone.clone()
  treadMat.color.setHex(0xb5bab9)
  const {flights,perFlight,landing}=SCIENCE_STEPS
  const nosing = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color:0x838681}),2*flights*perFlight)
  nosing.name='science-step-edges'
  nosing.count=0
  nosing.receiveShadow=true
  group.add(nosing)
  const joints=new THREE.InstancedMesh(new THREE.BoxGeometry(),materials.steelDark,flights*perFlight*6)
  joints.count=0
  group.add(joints)
  const totalRisers = flights * perFlight
  const tread = (sx1 - sx0 - (flights - 1) * landing) / totalRisers
  const rise = y / totalRisers
  let cursor = sx1
  let level = 0
  const landings: Array<{ x: number; y: number }> = []
  for (let f = 0; f < flights; f++) {
    const start = cursor, base = level
    for (let r = 0; r < perFlight; r++) {
      const x0 = cursor - tread
      level += rise
      addSolidBox(group, x0, cursor, top, mid - centerHalf, 0, level, treadMat)
      addSolidBox(group, x0, cursor, mid + centerHalf, bottom, 0, level, treadMat)
      const width=mid-top-centerHalf
      for(const s of [-1,1]){
        const matrix=new THREE.Matrix4().makeScale(.061,.026,width)
        matrix.setPosition(cursor-.023,level-.009,mid+s*(centerHalf+width/2))
        nosing.setMatrixAt(nosing.count++,matrix)
        for(let j=1;j<4;j++){
          const joint=new THREE.Matrix4().makeScale(.008,rise-.027,.012)
          joint.setPosition(cursor,level-rise*.5-.012,mid+s*(centerHalf+width*j/4))
          joints.setMatrixAt(joints.count++,joint)
        }
      }
      cursor = x0
    }
    addSlopeX(group, start, cursor, mid-centerHalf, mid+centerHalf, base+.012, level+.012, centerMat)
    for (const edge of [mid-centerHalf, mid+centerHalf])
      addSlopeX(group,start,cursor,edge-.036,edge+.036,base+.018,level+.018,materials.steelDark)
    if (f < flights - 1) {
      const x0 = cursor - landing
      landings.push({ x: (x0 + cursor) / 2, y: level })
      addSolidBox(group, x0, cursor, top, bottom, 0, level+.012, treadMat)
      cursor = x0
    }
  }
  // 中央 4 组矮花盆（每组 3 盆，对应实拍白色带上的低矮花丛，不是一排高绿球）
  const centerPot = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.21, 0.16, 0.30, 12),
    materials.steelDark,
    12,
  )
  const centerLeaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 8, 6), materials.hedge, 12)
  const centerFlowerMat = new THREE.MeshStandardMaterial({roughness:.75})
  const centerBlooms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.06,0), centerFlowerMat, 12*42)
  const dummy = new THREE.Object3D()
  const centerGroups = [{x:sx1+.27,y:0}, ...landings]
  let ci = 0
  let cfi = 0
  for (const {x:px, y:height} of centerGroups) {
    const py = height + .012
    for (const dz of [-.64, 0, .64]) {
      dummy.position.set(px, py + 0.15, mid + dz)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      centerPot.setMatrixAt(ci, dummy.matrix)
      dummy.position.set(px, py + 0.38, mid + dz)
      dummy.scale.set(1.0, 0.62, 1.0)
      dummy.updateMatrix()
      centerLeaves.setMatrixAt(ci, dummy.matrix)
      for(let k=0;k<42;k++){
        const a=k*2.4+ci, radius=.235*Math.sqrt(k/42)
        dummy.position.set(px+radius*Math.cos(a),py+.62-.67*radius,mid+dz+radius*Math.sin(a))
        dummy.scale.setScalar(.92+.21*Math.sin(5*k))
        dummy.updateMatrix()
        centerBlooms.setColorAt(cfi,new THREE.Color([0x97205a,0xbc3576,0xdc4086][k%3]))
        centerBlooms.setMatrixAt(cfi++,dummy.matrix)
      }
      ci++
    }
  }
  centerPot.castShadow = centerLeaves.castShadow = centerBlooms.castShadow = true
  group.add(centerPot, centerLeaves, centerBlooms)
}

function addTerraceLamp(
  group: THREE.Group,
  colliders: THREE.Box3[],
  materials: Materials,
  px: number,
  py: number,
  baseY: number,
): void {
  const p = mapToWorld(px, py)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.0, 8), materials.steelDark)
  pole.position.set(p.x, baseY + 1.5, p.z)
  pole.castShadow = true
  group.add(pole)
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), materials.lampGlow)
  globe.position.set(p.x, baseY + 3.12, p.z)
  group.add(globe)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.15, 0.18, 8), materials.steelDark)
  cap.position.set(p.x, baseY + 3.38, p.z)
  cap.castShadow = true
  group.add(cap)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(p.x - 0.14, baseY, p.z - 0.14),
      new THREE.Vector3(p.x + 0.14, baseY + 3.2, p.z + 0.14),
    ),
  )
}

/** 科学楼台地上的两个条形花池和台阶两侧灯柱，对应 172915 照片里大台阶两边的绿化。 */
function addScienceTerraceGarden(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const baseY = SCIENCE_TERRACE_Y
  const beds = [
    { x: 410, y: 746, w: 26, h: 30 },
    { x: 410, y: 864, w: 26, h: 40 },
  ]
  for (const bed of beds) {
    const r = rectToWorld(bed)
    addSolidBox(group, r.minX, r.maxX, r.minZ, r.maxZ, baseY, baseY + 0.34, materials.stone)
    const segments = 3
    for (let i = 0; i < segments; i++) {
      const gap = 0.16
      const z0 = r.minZ + (r.d / segments) * i + gap
      const z1 = r.minZ + (r.d / segments) * (i + 1) - gap
      addSolidBox(
        group,
        r.minX + 0.2,
        r.maxX - 0.2,
        z0,
        z1,
        baseY + 0.34,
        baseY + 0.34 + 0.55 + (i === 1 ? 0.14 : 0),
        materials.hedge,
      )
    }
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(r.minX, baseY, r.minZ),
        new THREE.Vector3(r.maxX, baseY + 1.1, r.maxZ),
      ),
    )
  }
  addTerraceLamp(group, colliders, materials, 431, 801, baseY)
  addTerraceLamp(group, colliders, materials, 431, 839, baseY)
}

/**
 * 台阶两侧的弧形草坡（用户手绘「两边弯弯的是坡」）：
 * 草坡沿南北两侧从台地高边向东、向外弯下去，坡脚是一条向外鼓出的弧线，
 * 而不是直的三棱柱。坡上沿台阶边布置绿篱花带、方形石墩和圆形大花盆（对应实拍）。
 */
function addTerraceLawnSlopes(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const xHigh = mapToWorld(SCIENCE_TERRACE_PX.x + SCIENCE_TERRACE_PX.w, 0).x // 台地东缘
  const xLow = mapToWorld(SCIENCE_TERRACE_STAIRS_PX.x1, 0).x // 台阶东端（0m）
  const topY = SCIENCE_TERRACE_Y
  const top = mapToWorld(0, SCIENCE_TERRACE_STAIRS_PX.y0).z
  const bottom = mapToWorld(0, SCIENCE_TERRACE_STAIRS_PX.y1).z
  const random = mulberry32(821)
  const turf = materials.grass.clone()
  turf.color.setHex(0xbbe59c)
  const leaf = materials.hedge.clone()
  leaf.color.setRGB(2.4,1.15,1.21)
  const sprigs = new THREE.InstancedMesh(new THREE.PlaneGeometry(),materials.leafA,900*8)
  sprigs.count=0
  const sprigRng=mulberry32(849)
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),leaf,900)
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial(),480)
  const obj = new THREE.Object3D()
  bushes.count=flowers.count=0
  function plant(mesh:THREE.InstancedMesh,x:number,y:number,z:number,r:number,color:number) {
    obj.position.set(x,y,z)
    obj.scale.set(r,r*(.65+random()*.48),r*.88)
    obj.rotation.set(random()*.3,random()*6,random()*.3)
    obj.updateMatrix()
    mesh.setMatrixAt(mesh.count,obj.matrix)
    mesh.setColorAt(mesh.count++,new THREE.Color(color))
    if(mesh===bushes){
      for(let k=0;k<8;k++){
        const a=k*2.4+sprigRng(), t=sprigRng()
        const offset=r*Math.sqrt(1-t*t)
        obj.position.set(x+offset*Math.sin(a),y+r*t*.91,z+offset*Math.cos(a))
        obj.rotation.set(-t*1.3,a,sprigRng()*2,'YXZ')
        obj.scale.setScalar(r*(1.02+sprigRng()*.49))
        obj.updateMatrix()
        sprigs.setMatrixAt(sprigs.count,obj.matrix)
        sprigs.setColorAt(sprigs.count++,new THREE.Color(r<.35?0xe8e89a:0xadbf83))
      }
    }
  }
  for(const mesh of [bushes,flowers,sprigs]){
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
  for (const side of [-1, 1]) {
    const zInner = side < 0 ? top : bottom
    // 沿等距横断面拼合草坡、路缘与车道，端点与漫游高度共用坐标。
    function strip(start:number,end:number,edges:(d:number)=>number[],mat:THREE.Material,lift=0){
      const pos:number[]=[],uv:number[]=[],index:number[]=[]
      for(let d=start;d<=end;d++){
        const pair=edges(d)
        for(const px of pair){
          const {x,z}=mapToWorld(px,820+side*d)
          pos.push(x,scienceBank(px,d)+lift,z)
          uv.push(x*.33,z*.33)
        }
        if(d>start){
          const a=(d-start-1)*2
          if(side>0) index.push(a,a+2,a+1,a+1,a+2,a+3)
          else index.push(a,a+1,a+2,a+1,a+3,a+2)
        }
      }
      const g=new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
      g.setIndex(index)
      g.computeVertexNormals()
      const surface=new THREE.Mesh(g,mat)
      surface.receiveShadow=true
      group.add(surface)
    }
    const limit=side<0?90:110
    const end=SCIENCE_TERRACE_STAIRS_PX.x1
    strip(12,87,d=>[Math.max(438,scienceSection(d).outer),end],turf)
    strip(43,limit,d=>[438,scienceSection(d).inner],turf)
    // 南北两端封住坡体断面。
    const edgeZ=mapToWorld(0,820+side*limit).z
    const edgeX=mapToWorld(scienceSection(limit).inner,0).x
    const cap=new THREE.BufferGeometry()
    cap.setAttribute('position',new THREE.Float32BufferAttribute(
      [xHigh,0,edgeZ,edgeX,0,edgeZ,xHigh,topY,edgeZ],3))
    cap.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,5,0,0,3],2))
    cap.setIndex(side===1?[0,1,2]:[0,2,1])
    cap.computeVertexNormals()
    group.add(new THREE.Mesh(cap,materials.stone))
    // 同一条路连续越过门廊，路面随门廊向两边弯出。
    strip(0,87,d=>[scienceSection(d).inner,scienceSection(d).outer],materials.asphalt,.035)
    for(const edge of ['inner','outer'] as const){
      strip(0,87,d=>{
        const x=scienceSection(d)[edge]
        return edge==="inner"?[x,x+.36]:[x-.36,x]
      },materials.slabConcrete,.057)
    }
    // 丛植的常绿灌木，避让车道内弯和台阶。
    for(const [cx,d,r] of [[456,21,1.17],[459,24,1.02],[457,28,.82],[468,42,.83],[472,48,.64],[447,18,.78]]){
      const p=mapToWorld(cx,820+side*d)
      plant(bushes,p.x,scienceBank(cx,d)-.05,p.z,r*.95,0x395521)
      for(let i=0;i<38;i++){
        const a=random()*6.283, len=r*Math.sqrt(random())
        const dx=len*Math.cos(a),dz=len*Math.sin(a)
        const base=scienceBank(cx+dx/.34,d+dz/.34)
        plant(bushes,p.x+dx,base+r*.59+random()*.27-.27*len,p.z+side*dz,r*(.38+random()*.34),
          [0x698737,0x486c29,0x88a344,0x557a31][i%4])
      }
    }
    for(let i=0;i<180;i++){
      const t=random()
      plant(bushes,xHigh+(xLow-xHigh)*t,topY*(1-t)+.27,zInner+side*(.28+random()*.74),
        .18+random()*.17,i%3===0?0xc1ca51:0x93ae36)
    }

    // 沿台阶两侧的绿篱花带 + 方形石墩大花盆（实拍里每侧 4 个石墩花盆）
    const hedgeDepth = 1.05
    const hedgeMat = materials.hedge
    for (let i = 0; i < 4; i++) {
      const u0 = i / 4
      const u1 = (i + 1) / 4
      const x0 = xHigh + (xLow - xHigh) * u0
      const x1 = xHigh + (xLow - xHigh) * u1
      const h0 = topY * (1-u0)
      const h1 = topY * (1-u1)
      const hMid = (h0 + h1) / 2
      const zBedIn = zInner + side * 0.16
      const zBedOut = zInner + side * (0.16 + hedgeDepth)
      // 绿篱跟随坡面，避免整段水平盒体在下端悬空。
      const block=new THREE.Mesh(boxGeometryWorldUV(Math.hypot(x1-x0,h1-h0),.42,hedgeDepth),hedgeMat)
      block.position.set((x0+x1)/2,hMid+.085,(zBedIn+zBedOut)/2)
      block.rotation.z=Math.atan2(h1-h0,x1-x0)
      block.receiveShadow=true
      group.add(block)
      // 绿篱旁的锥形庭院灯与白色侧缘。
      const curb=new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1-x0,h1-h0),.46,.16),materials.slabConcrete)
      curb.position.set(block.position.x,hMid+.04,zInner+side*.08)
      curb.rotation.z=block.rotation.z
      group.add(curb)
      const lx=x0+.78*(x1-x0), ly=h0+.78*(h1-h0), lz=zInner+side*.31
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.025,.038,1.35,8),materials.steelDark)
      pole.position.set(lx,ly+.62,lz)
      const lens=new THREE.Mesh(new THREE.CylinderGeometry(.14,.079,.19,8),materials.lampGlow)
      lens.position.set(lx,ly+1.37,lz)
      const cap=new THREE.Mesh(new THREE.ConeGeometry(.18,.09,8),materials.steelDark)
      cap.position.set(lx,ly+1.51,lz)
      group.add(pole,lens,cap)
      // 方形石墩（贴台阶边）
      const px = (x0 + x1) / 2
      const pz = zInner + side * 0.62
      addSolidBox(group, px - 0.42, px + 0.42, pz - 0.42, pz + 0.42, Math.max(0, hMid - 0.45), hMid + 0.58, materials.stone)
      // 浅口白盆和簇生红花
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.32, 0.34, 16), materials.slabConcrete)
      bowl.position.set(px, hMid + 0.75, pz)
      bowl.castShadow = true
      group.add(bowl)
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), materials.hedge)
      leaves.scale.set(1, 0.42, 1)
      leaves.position.set(px, hMid + 0.93, pz)
      group.add(leaves)
      for(let k=0;k<54;k++){
        const a=k*2.4,r=.39*Math.sqrt(k/54)
        plant(flowers,px+r*Math.cos(a),hMid+1.09-.29*r+random()*.06,pz+r*Math.sin(a),
          .048+random()*.054,[0xd8254b,0x99233f,0xef4565,0xbb1335][k%4])
      }
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(px - 0.45, Math.max(0, hMid - 0.12), pz - 0.45),
          new THREE.Vector3(px + 0.45, hMid + 1.05, pz + 0.45),
        ),
      )
    }
  }
}

/** 图书馆 / 行政楼 / 艺术楼的石材基座和入口外露台阶。 */
function addCentralPodiums(group: THREE.Group, materials: Materials): void {
  for (const spec of CENTRAL_PODIUM_SPECS) {
    for (const pxRect of spec.rects) {
      const r = rectToWorld(pxRect)
      addSolidBox(group, r.minX, r.maxX, r.minZ, r.maxZ, 0, spec.height, materials.stone)
    }
    const stairs = spec.stairs
    if (!stairs) continue
    const r = rectToWorld({
      x: stairs.x0,
      y: stairs.y0,
      w: stairs.x1 - stairs.x0,
      h: stairs.y1 - stairs.y0,
    })
    const steps = spec.id === 'canteen1' ? 3 : 6
    const rise = spec.height / steps
    if (stairs.axis === 'x') {
      const run = (r.maxX - r.minX) / steps
      for (let i = 0; i < steps; i++) {
        const x0 = stairs.topAtMin ? r.maxX - (i + 1) * run : r.minX + i * run
        const x1 = stairs.topAtMin ? r.maxX - i * run : r.minX + (i + 1) * run
        addSolidBox(group, x0, x1, r.minZ, r.maxZ, 0, rise * (i + 1), materials.stone)
      }
    } else {
      const run = (r.maxZ - r.minZ) / steps
      for (let i = 0; i < steps; i++) {
        const z0 = stairs.topAtMin ? r.maxZ - (i + 1) * run : r.minZ + i * run
        const z1 = stairs.topAtMin ? r.maxZ - i * run : r.minZ + (i + 1) * run
        addSolidBox(group, r.minX, r.maxX, z0, z1, 0, rise * (i + 1), materials.stone)
      }
    }
  }
}

const SURFACE_MATERIAL: Record<SurfaceKind, keyof Materials> = {
  pavers: 'pavers',
  brick: 'brick',
  asphalt: 'asphalt',
  concrete: 'concrete',
}

const SURFACE_UV: Record<SurfaceKind, number> = {
  pavers: 2.4,
  brick: 1.7,
  asphalt: 3.2,
  concrete: 2.4,
}

const SURFACE_Y: Record<SurfaceKind, number> = {
  asphalt: 0.012,
  concrete: 0.014,
  pavers: 0.018,
  brick: 0.025,
}

const hoopBlue = new THREE.MeshStandardMaterial({ color: 0x315c86, roughness: 0.5, metalness: 0.25 })
const hoopWhite = new THREE.MeshStandardMaterial({ color: 0xe6ebee, roughness: 0.65 })
const hoopOrange = new THREE.MeshStandardMaterial({ color: 0xe0762b, roughness: 0.45, metalness: 0.3 })
const hoopNet = new THREE.MeshStandardMaterial({
  color: 0xeef0ec,
  roughness: 0.9,
  transparent: true,
  opacity: 0.56,
  side: THREE.DoubleSide,
})

/** 一套室外篮球架：蓝色立柱（有碰撞）、白色篮板、橙色篮圈和球网。 */
function addBasketballHoop(
  group: THREE.Group,
  colliders: THREE.Box3[],
  x: number,
  rimZ: number,
  dir: 1 | -1,
  baseY: number,
): void {
  const boardZ = rimZ - dir * 0.35
  const poleZ = rimZ - dir * 2.1
  const floorY = baseY + 0.025
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    px: number,
    py: number,
    pz: number,
  ): void => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(px, py, pz)
    mesh.castShadow = true
    group.add(mesh)
  }
  // pole and base
  add(new THREE.CylinderGeometry(0.07, 0.09, 3.9, 10), hoopBlue, x, floorY + 1.95, poleZ)
  add(new THREE.BoxGeometry(0.46, 0.12, 0.46), hoopBlue, x, floorY + 0.06, poleZ)
  // support arm
  const armZ0 = Math.min(poleZ, boardZ)
  const armZ1 = Math.max(poleZ, boardZ)
  add(new THREE.BoxGeometry(0.08, 0.08, armZ1 - armZ0), hoopBlue, x, floorY + 3.35, (poleZ + boardZ) / 2)
  // backboard
  add(new THREE.BoxGeometry(1.8, 1.05, 0.06), hoopWhite, x, floorY + 3.425, boardZ)
  // orange target outline on the court-facing side
  const targetZ = boardZ + dir * 0.045
  const targetY = floorY + 3.36
  const targetW = 0.62
  const targetH = 0.46
  const barT = 0.035
  add(new THREE.BoxGeometry(targetW, barT, 0.025), hoopOrange, x, targetY + targetH / 2, targetZ)
  add(new THREE.BoxGeometry(targetW, barT, 0.025), hoopOrange, x, targetY - targetH / 2, targetZ)
  add(new THREE.BoxGeometry(barT, targetH, 0.025), hoopOrange, x - targetW / 2 + barT / 2, targetY, targetZ)
  add(new THREE.BoxGeometry(barT, targetH, 0.025), hoopOrange, x + targetW / 2 - barT / 2, targetY, targetZ)
  // rim connector, rim and net
  add(
    new THREE.BoxGeometry(0.08, 0.05, Math.abs(rimZ - boardZ)),
    hoopOrange,
    x,
    floorY + 3.05,
    (boardZ + rimZ) / 2,
  )
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 8, 24), hoopOrange)
  rim.rotation.x = Math.PI / 2
  rim.position.set(x, floorY + 3.05, rimZ)
  rim.castShadow = true
  group.add(rim)
  const net = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.45, 10, 1, true), hoopNet)
  net.position.set(x, floorY + 2.825, rimZ)
  group.add(net)
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(x - 0.16, baseY, poleZ - 0.16),
      new THREE.Vector3(x + 0.16, floorY + 3.9, poleZ + 0.16),
    ),
  )
}

function addPaths(group: THREE.Group, materials: Materials): void {
  // Ground-floor aprons and the two paved teaching courtyards.
  for (const rect of [
    { x: 214, y: 760, w: 72, h: 55 },
    { x: 214, y: 830, w: 72, h: 50 },
    { x: 380, y: 1000, w: 58, h: 19 },
    { x: 450, y: 181, w: 325, h: 40 },
    { x: 648, y: 706, w: 121, h: 30 },
    // 西侧人行入口与主干道、北门车道衔接
    { x: 544, y: 640, w: 121, h: 12 },
    { x: 654, y: 465, w: 12, h: 12 },
    { x: 654, y: 308, w: 8, h: 12 },
  ]) {
    const r = rectToWorld(rect)
    addGroundPlane(group, r.w, r.d, r.cx, r.cz, 0.009, materials.pavers, 2.8)
  }
  const forecourt = forecourtMaterial(materials.concrete)
  paths.forEach((path: PathDef, index: number) => {
    const rect = rectToWorld(path.rect)
    addGroundPlane(
      group,
      rect.w,
      rect.d,
      rect.cx,
      rect.cz,
      SURFACE_Y[path.surface] + index * 0.00025,
      path.id === 'gateForecourt' || path.id === 'gateDrive' ? forecourt : materials[SURFACE_MATERIAL[path.surface]],
      SURFACE_UV[path.surface],
    )
  })
}

function addBasketballArea(
  group: THREE.Group,
  materials: Materials,
  area: { x: number; y: number; w: number; h: number },
  fullCourts: boolean,
  baseY = 0,
  colliders: THREE.Box3[] = [],
): void {
  const rect = rectToWorld(area)
  // 红褐色缓冲区
  addGroundPlane(group, rect.w, rect.d, rect.cx, rect.cz, 0.024 + baseY, materials.courtSurround)

  if (fullCourts) {
    // 4 列 × 2 行全场（15 × 28m）
    const marginX = 3.0
    const gapX = 2.0
    const gapZ = 4.0
    const courtW = 15
    const courtL = 28
    const blockW = 4 * courtW + 3 * gapX
    const blockL = 2 * courtL + gapZ
    const startX = rect.minX + marginX
    const startZ = rect.cz - blockL / 2
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = startX + col * (courtW + gapX) + courtW / 2
        const cz = startZ + row * (courtL + gapZ) + courtL / 2
        const court = new THREE.Mesh(new THREE.PlaneGeometry(courtW, courtL), materials.basketball)
        court.rotation.x = -Math.PI / 2
        court.position.set(cx, 0.032 + baseY, cz)
        court.receiveShadow = true
        group.add(court)
        addBasketballHoop(group, colliders, cx, cz - courtL / 2 + 1.5, 1, baseY)
        addBasketballHoop(group, colliders, cx, cz + courtL / 2 - 1.5, -1, baseY)
      }
    }
    // 东侧三个半场
    const halfCount = 3
    const halfSize = 15
    const halfGap = 3
    const halfBlock = halfCount * halfSize + (halfCount - 1) * halfGap
    const halfX = rect.maxX - 2.5 - halfSize / 2
    const halfStartZ = rect.cz - halfBlock / 2
    for (let i = 0; i < halfCount; i++) {
      const cz = halfStartZ + i * (halfSize + halfGap) + halfSize / 2
      const court = new THREE.Mesh(new THREE.PlaneGeometry(halfSize, halfSize), materials.basketballHalf)
      court.rotation.x = -Math.PI / 2
      court.position.set(halfX, 0.032 + baseY, cz)
      court.receiveShadow = true
      group.add(court)
      addBasketballHoop(group, colliders, halfX, cz + halfSize / 2 - 1.5, -1, baseY)
    }
  } else {
    // 两个半场（上下排列）
    const halfSize = 15
    const gap = 3
    const centers = [rect.cz - (halfSize + gap) / 2, rect.cz + (halfSize + gap) / 2]
    for (const cz of centers) {
      const court = new THREE.Mesh(new THREE.PlaneGeometry(halfSize, halfSize), materials.basketballHalf)
      court.rotation.x = -Math.PI / 2
      court.position.set(rect.cx, 0.032 + baseY, cz)
      court.receiveShadow = true
      group.add(court)
      addBasketballHoop(group, colliders, rect.cx, cz + halfSize / 2 - 1.5, -1, baseY)
    }
  }
}

function addTennisCourt(group: THREE.Group, materials: Materials): void {
  const center = mapToWorld(tennisArea.x + tennisArea.w / 2, tennisArea.y + tennisArea.h / 2)
  addGroundPlane(group, 26, 44, center.x, center.z, 0.024, materials.courtSurround)
  const court = new THREE.Mesh(new THREE.PlaneGeometry(24, 42), materials.tennis)
  court.rotation.x = -Math.PI / 2
  court.position.set(center.x, 0.032, center.z)
  court.receiveShadow = true
  group.add(court)

  // 球网：细长的深色网格用半透明材质近似
  const netMaterial = new THREE.MeshStandardMaterial({
    color: 0x252b2f,
    roughness: 0.8,
    metalness: 0.1,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  })
  const net = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 0.9), netMaterial)
  net.position.set(center.x, 0.55, center.z)
  group.add(net)
  for (const dx of [-6.7, 6.7]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6), materials.steelDark)
    post.position.set(center.x + dx, 0.55, center.z)
    post.castShadow = true
    group.add(post)
  }
}

function addPond(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const points = pondPolygonPx.map((p) => mapToWorld(p.x, p.y))
  let sx = 0
  let sz = 0
  for (const p of points) {
    sx += p.x
    sz += p.z
  }
  const center = { x: sx / points.length, z: sz / points.length }

  const makeShape = (scale: number): THREE.Shape => {
    const shape = new THREE.Shape()
    points.forEach((p, i) => {
      const x = center.x + (p.x - center.x) * scale
      const z = center.z + (p.z - center.z) * scale
      const px = x - center.x
      const py = -(z - center.z)
      if (i === 0) shape.moveTo(px, py)
      else shape.lineTo(px, py)
    })
    shape.closePath()
    return shape
  }

  // 池沿：外圈深色石边 + 内圈浅蓝色水泥 + 水面（参考用户拍的实景）
  addFlatShape(group, makeShape(1.2), center, 0.024, materials.stone, 2)
  addFlatShape(group, makeShape(1.09), center, 0.03, materials.pondRim, 2)
  // 蓝色水面
  addFlatShape(group, makeShape(1.0), center, 0.04, materials.water, 6)

  // 睡莲叶片
  const padGeometry = new THREE.CircleGeometry(0.42, 14)
  const padMaterial = new THREE.MeshStandardMaterial({
    color: 0x3f6d3e,
    roughness: 0.78,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  const padRng = mulberry32(908)
  let placed = 0
  let attempts = 0
  while (placed < 18 && attempts < 400) {
    attempts++
    const px = 626 + padRng() * 112
    const py = 976 + padRng() * 116
    // 四个方向都还在水面内，避免叶片压到池沿/岸上
    const margin = 2
    if (
      !pointInPolygon(px, py, pondPolygonPx) ||
      !pointInPolygon(px - margin, py, pondPolygonPx) ||
      !pointInPolygon(px + margin, py, pondPolygonPx) ||
      !pointInPolygon(px, py - margin, pondPolygonPx) ||
      !pointInPolygon(px, py + margin, pondPolygonPx)
    ) {
      continue
    }
    const world = mapToWorld(px, py)
    const pad = new THREE.Mesh(padGeometry, padMaterial)
    pad.rotation.x = -Math.PI / 2
    pad.rotation.z = padRng() * Math.PI * 2
    pad.position.set(world.x, 0.052 + placed * 0.0008, world.z)
    pad.scale.setScalar((0.6 + padRng() * 0.85) * 0.85)
    pad.receiveShadow = true
    group.add(pad)
    placed++
  }

  // 水池西侧小石桥/汀步
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 5.0), materials.slabConcrete)
  bridge.position.set(center.x - 6.5, 0.2, center.z + 6.0)
  bridge.rotation.y = 0.45
  bridge.castShadow = true
  bridge.receiveShadow = true
  group.add(bridge)

  // 水池碰撞盒（防止走进水里）
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minZ = Math.min(minZ, p.z)
    maxZ = Math.max(maxZ, p.z)
  }
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(minX + 1.2, 0, minZ + 1.2),
      new THREE.Vector3(maxX - 1.2, 1.2, maxZ - 1.2),
    ),
  )
}

/** 体育场西侧的绿化 + 小花坛（水池周围） */
function addGardenDetails(group: THREE.Group, materials: Materials): void {
  // 水池花园内几块浅色铺装（形成图中的白色弧形观景带）
  const gardenPaths: Array<[number, number, number, number]> = [
    [-3.5, 2.2, 7.0, 2.2],
    [-6.2, 5.8, 2.4, 8.0],
    [5.0, -3.6, 5.4, 2.2],
    [6.0, 4.2, 5.0, 2.0],
  ]
  const gardenCenter = rectToWorld({ x: 650, y: 1045, w: 250, h: 170 })
  for (const [dx, dz, w, d] of gardenPaths) {
    addGroundPlane(group, w, d, gardenCenter.cx + dx, gardenCenter.cz + dz, 0.03, materials.pavers, 2.2)
  }

  // 环形花坛（砖红色），在雕塑广场四角
  const plaza = rectToWorld({ x: 452, y: 932, w: 230, h: 138 })
  const bedMaterial = materials.brick
  for (const [dx, dz] of [
    [-35, -20],
    [35, -20],
    [-35, 20],
    [35, 20],
  ]) {
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.45, 20), bedMaterial)
    bed.position.set(plaza.cx + dx, 0.225, plaza.cz + dz)
    bed.castShadow = true
    bed.receiveShadow = true
    group.add(bed)
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.08, 20), materials.hedge)
    soil.position.set(plaza.cx + dx, 0.47, plaza.cz + dz)
    group.add(soil)
  }
}

/** 草坪洞口：下沉篮球场 + 南侧坡道（两者拼成一个 T 形洞口）。 */
function createBasketballLawnHole(): THREE.Path {
  const r = rectToWorld(basketballArea)
  const ramp = BASKETBALL_RAMP_PX
  const rampTop = mapToWorld(ramp.x0, ramp.y1)
  const rampBottom = mapToWorld(ramp.x0, ramp.y0)
  const rampRight = mapToWorld(ramp.x1, ramp.y0)
  const points = [
    { x: r.minX, z: r.maxZ },
    { x: r.minX, z: r.minZ },
    { x: r.maxX, z: r.minZ },
    { x: r.maxX, z: r.maxZ },
    { x: rampRight.x, z: r.maxZ },
    { x: rampRight.x, z: rampBottom.z },
    { x: rampTop.x, z: rampTop.z },
    { x: rampBottom.x, z: r.maxZ },
  ]
  const hole = new THREE.Path()
  points.forEach((p, i) => {
    const x = p.x
    const y = -p.z
    if (i === 0) hole.moveTo(x, y)
    else hole.lineTo(x, y)
  })
  hole.closePath()
  return hole
}

export function buildGrounds(root: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const group = new THREE.Group()
  group.name = 'grounds'
  root.add(group)

  // 校园草坪在看台背面结束。田径场低地一直延伸到东侧场外。
  const grassMin = -450
  const grassMax = 450
  const lawnShape = new THREE.Shape()
  lawnShape.moveTo(grassMin, grassMin)
  const { west, east, north, south, streetEdge } = fieldBounds
  lawnShape.lineTo(streetEdge, grassMin)
  lawnShape.lineTo(streetEdge, -south)
  lawnShape.lineTo(west, -south)
  lawnShape.lineTo(west, -north)
  const corner = mapToWorld(boundary.dormEast, boundary.y0)
  lawnShape.lineTo(corner.x, -north)
  lawnShape.lineTo(corner.x, -corner.z)
  lawnShape.lineTo(streetEdge, -corner.z)
  lawnShape.lineTo(streetEdge, grassMax)
  lawnShape.lineTo(grassMin, grassMax)
  lawnShape.closePath()
  lawnShape.holes.push(createBasketballLawnHole())
  const lawn = new THREE.Mesh(shapeGeometryWorldUV(lawnShape, 5.5), materials.grass)
  lawn.rotation.x = -Math.PI / 2
  lawn.position.y = -0.006
  lawn.receiveShadow = true
  group.add(lawn)
  addGroundPlane(group, grassMax - streetEdge, grassMax - grassMin, (streetEdge + grassMax) / 2, 0, lawn.position.y, materials.grass, 5.5)
  // 宿舍东墙与田径场北墙外是校外街区。
  addGroundPlane(group, streetEdge - corner.x, north - corner.z,
    (streetEdge + corner.x) / 2, (north + corner.z) / 2, lawn.position.y, materials.asphalt, 5)
  const lowY = -TRACK_DEPTH - .006
  const midZ = (north + south) / 2
  addGroundPlane(group, east - west, south - north, (west + east) / 2, midZ, lowY, materials.grass, 5.5)
  addGroundPlane(group, streetEdge - east, south - north, (east + streetEdge) / 2, midZ, lowY, materials.pavers, 4)
  for (const z of [north, south]) {
    addSolidBox(group, east, streetEdge, z - .06, z + .06, lowY, 0, materials.slabConcrete)
  }
  addSolidBox(group, streetEdge, streetEdge+.1, north, south, lowY, 0, materials.slabConcrete)
  addPaths(group, materials)
  buildTrackComplex(group, colliders, materials)
  addBasketballArea(group, materials, basketballArea, true, -BASKETBALL_DEPTH, colliders)
  addBasketballArea(group, materials, smallCourtsArea, false, 0, colliders)
  addBasketballBasin(group, colliders, materials)
  addTennisCourt(group, materials)
  addPond(group, colliders, materials)
  addGardenDetails(group, materials)
  addTeach1Foundation(group, materials)
  buildSeniorApproach(group, colliders, materials)
  addScienceTerrace(group, materials)
  addScienceTerraceGarden(group, colliders, materials)
  addTerraceLawnSlopes(group, colliders, materials)
  addCentralPodiums(group, materials)
}
