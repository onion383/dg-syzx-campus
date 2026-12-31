import * as THREE from 'three'
import {
  basketballArea,
  boundary,
  buildings,
  gateApproach,
  mapToWorld,
  paths,
  pondPolygonPx,
  smallCourtsArea,
  tennisArea,
  type PixelRect,
} from '../data/campus'
import type { Materials } from './materials'
import { mulberry32 } from './textures'
import {
  fieldBounds,
  TRACK_DEPTH,

  CENTRAL_PODIUM_SPECS,
  scienceBank,
  SCIENCE_TERRACE_PX,
  SCIENCE_TERRACE_Y,
  SCIENCE_TERRACE_STAIRS_PX,
  TEACH1_STAIRS_PX, TEACH1_PODIUM_Y,
  SENIOR_Y,
  seniorBank, SENIOR_ENTRY,
  westRoadY, courtGround,
} from '../data/terrain'

interface TreeSpec {
  base?: number
  px: number
  py: number
  trunkHeight: number
  canopyRadius: number
}

function expandRect(rect: PixelRect, pad: number): PixelRect {
  return { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 }
}

function isInside(px: number, py: number, rects: PixelRect[]): boolean {
  for (const r of rects) {
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return true
  }
  return false
}

function createBroadleafForest(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const rng = mulberry32(20261226)
  const trees: TreeSpec[] = []

  const addTree = (px: number, py: number, trunkHeight: number, canopyRadius: number): void => {
    trees.push({ px, py, trunkHeight, canopyRadius })
  }

  // 主路两侧的行道树
  const avenueY = [610, 660, 710, 760, 797, 860]
  for (const py of avenueY) {
    addTree(472, py, 2.9 + rng() * 0.5, 1.9 + rng() * 0.5)
    addTree(558, py, 2.9 + rng() * 0.5, 1.9 + rng() * 0.5)
  }

  // 围墙内侧/外侧的树带
  for (let px = 165; px <= 1160; px += 46) {
    if (px > 595 && px < 680) continue // 北门
    addTree(px, 113, 3.2 + rng() * 0.7, 2.6 + rng() * 0.7)
  }
  for (let px = 165; px <= 1160; px += 46) {
    if (px > 438 && px < 604) continue // 东南门
    addTree(px, 1146, 3.2 + rng() * 0.7, 2.6 + rng() * 0.7)
  }
  for (let py = 165; py <= 875; py += 48) {
    addTree(116, py, 3.2 + rng() * 0.7, 2.6 + rng() * 0.7)
  }
  for (let py = 150; py <= 1130; py += 48) {
    addTree(1200, py, 3.2 + rng() * 0.7, 2.6 + rng() * 0.7)
  }

  // 高一教学楼的两个内院：每个院子四棵小树
  for (const cy of [787.5, 855]) {
    for (const dx of [-13, 13]) {
      for (const dy of [-11, 11]) {
        trees.push({px:250+dx,py:cy+dy,base:TEACH1_PODIUM_Y,trunkHeight:2.5+rng()*.4,canopyRadius:1.48+rng()*.4})
      }
    }
  }

  // 随机树：避开建筑、铺装、运动场、水池
  const blocked: PixelRect[] = []
  for (const building of buildings) {
    for (const volume of building.volumes) blocked.push(expandRect(volume.rect, 7))
  }
  for (const path of paths) blocked.push(expandRect(path.rect, 4))
  // 老宿舍露天内院、门廊和接入步道
  for(const y of [314,471,646]){
    blocked.push({x:660,y:y-20,w:96,h:40})
    blocked.push({x:544,y:y-9,w:130,h:18})
  }
  // 跑道与内场
  blocked.push({ x: 928 - 13, y: 603 - 13, w: 260 + 26, h: 520 + 26 })
  // 田径场西侧看台、坡道前平台和两条入口支路（避免随机树长到看台/坡道上）
  blocked.push({ x: 866, y: 618, w: 66, h: 486 })
  blocked.push({ x: 770, y: 700, w: 165, h: 28 })
  blocked.push({ x: 824, y: 945, w: 110, h: 28 })
  for (const [px,py] of [[876,648],[883,679],[867,839],[870,861],[852,869],
    [883,1032],[885,1072],[1030,1129],[1092,1122],[1145,1070],[1170,1025]]) {
    addTree(px,py,3.7+rng(),4.1+rng()*1.6)
  }
  blocked.push(expandRect(basketballArea, 12))
  blocked.push(expandRect(SCIENCE_TERRACE_PX, 2))
  for (const spec of CENTRAL_PODIUM_SPECS) {
    if (!spec.stairs) continue
    blocked.push(
      expandRect(
        {
          x: spec.stairs.x0,
          y: spec.stairs.y0,
          w: spec.stairs.x1 - spec.stairs.x0,
          h: spec.stairs.y1 - spec.stairs.y0,
        },
        4,
      ),
    )
  }
  blocked.push({
    x: SCIENCE_TERRACE_STAIRS_PX.x0 - 2,
    y: SCIENCE_TERRACE_STAIRS_PX.y0 - 4,
    w: SCIENCE_TERRACE_STAIRS_PX.x1 - SCIENCE_TERRACE_STAIRS_PX.x0 + 4,
    h: SCIENCE_TERRACE_STAIRS_PX.y1 - SCIENCE_TERRACE_STAIRS_PX.y0 + 8,
  })

  blocked.push({
    x: TEACH1_STAIRS_PX.x0 - 4,
    y: TEACH1_STAIRS_PX.y0 - 6,
    w: TEACH1_STAIRS_PX.x1 - TEACH1_STAIRS_PX.x0 + 8,
    h: TEACH1_STAIRS_PX.y1 - TEACH1_STAIRS_PX.y0 + 8,
  })
  blocked.push(expandRect(smallCourtsArea, 8))
  blocked.push(expandRect(tennisArea, 8))
  // 水池包围盒
  let pondMinX = Infinity
  let pondMaxX = -Infinity
  let pondMinY = Infinity
  let pondMaxY = -Infinity
  for (const p of pondPolygonPx) {
    pondMinX = Math.min(pondMinX, p.x)
    pondMaxX = Math.max(pondMaxX, p.x)
    pondMinY = Math.min(pondMinY, p.y)
    pondMaxY = Math.max(pondMaxY, p.y)
  }
  blocked.push({ x: pondMinX - 8, y: pondMinY - 8, w: pondMaxX - pondMinX + 16, h: pondMaxY - pondMinY + 16 })
  // 东南门门卫室和入口附近
  blocked.push({ x: 440, y: 1138, w: 152, h: 56 })
  blocked.push({ x: 596, y: 96, w: 84, h: 40 })
  blocked.push({ x: 92, y: 92, w: 64, h: 40 })

  const tooClose = (px: number, py: number, minDistance: number): boolean => {
    for (const t of trees) {
      const dx = t.px - px
      const dy = t.py - py
      if (dx * dx + dy * dy < minDistance * minDistance) return true
    }
    return false
  }

  const targetRandom = 70
  let added = 0
  for (let attempt = 0; attempt < 6000 && added < targetRandom; attempt++) {
    const px = boundary.x0 + 14 + rng() * (boundary.fieldEast - boundary.x0 - 28)
    const py = boundary.y0 + 14 + rng() * (boundary.y1 - boundary.y0 - 28)
    if (isInside(px, py, blocked)) continue
    if (tooClose(px, py, 11)) continue
    addTree(px, py, 2.7 + rng() * 1.2, 2.0 + rng() * 1.4)
    added++
  }

  // Replace random trees only inside the new raised courtyard and its access path.
  for (let i = trees.length - 1; i >= 0; i--) {
    const { px, py } = trees[i]
    if(px<174 && py<=505){ trees.splice(i,1); continue }
    if(px>=105 && px<217 && py>505 && py<874){ trees.splice(i,1); continue }
    if(px>=140 && px<=445 && py>=183 && py<=510) trees.splice(i,1)
    if ((px > 105 && px < 450 && py > 956 && py < 1136) || (px>105 && px<151 && py>870 && py<=956) || (px>405 && px<490 && Math.abs(py-820)<110)) trees.splice(i, 1)
  }
  for(let py=144;py<484;py+=15) trees.push({px:109,py,base:courtGround(109,py)+.73,trunkHeight:3.85,canopyRadius:3.85})
  for(const [a,b,x] of [[512,640,183],[515,640,203],[811,874,110]])
    for(let py=a;py<b;py+=17) trees.push({px:x,py,base:westRoadY(py),trunkHeight:3.5,canopyRadius:2.75})
  for(const [px,py] of [[110,651],[122,651],[157,654],[112,730],[110,740],[158,734],[116,811],[132,811],[149,811],[160,811],[158,847]])
    trees.push({px,py,base:westRoadY(730),trunkHeight:3.4,canopyRadius:2.85})
  for(const py of [958.53,979.71,993.53]) trees.push({px:385.72,py,base:SENIOR_Y,trunkHeight:2.9,canopyRadius:1.8})
  for (const px of [250, 277, 304, 320]) {
    trees.push({
      px,
      py: 1058,
      trunkHeight: 2.08 + 0.18 * Math.sin(px),
      canopyRadius: 1.53 + 0.14 * Math.cos(px),
      base: SENIOR_Y,
    })
  }
  for(const [px,py] of [[389,1024],[407,1024],[423,1024],[436,1024],
    [386,1049],[406,1050],[418,1049],[431,1049],[387,1067],[389,1092],[391,1111],[409,1116],[433,1107],[423,1061],[433,1077]]){
    trees.push({px,py,base:seniorBank(px,py),trunkHeight:4.2,canopyRadius:3.45+.38*Math.cos(px)})
  }
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      addTree(518 + side * 42, side === -1 && i === 2 ? 1048 : 1000 + i * 20, 3.6 + rng(), 3.9 + rng() * 1.3)
    }
    for (const py of [892, 914, 936, 1068, 1092]) {
      addTree(518 + side * 32, py, 3.4 + rng(), 3.45 + rng())
    }
  }

  const branchRng = mulberry32(8051)
  for(const side of [-1,1]){
    trees.push({px:469,py:820+side*33,base:scienceBank(469,33),trunkHeight:5.6,canopyRadius:3.18})
  }
  for (const py of [767, 873]) {
    trees.push({ px: 420, py, base: SCIENCE_TERRACE_Y + 0.7, trunkHeight: 4.5, canopyRadius: 3.6 })
  }
  // 用田径场墙内的低地树列替换原来位于校园标高的树。
  for (let i=trees.length-1; i>=0; i--) {
    const {px,py} = trees[i]
    const {x,z} = mapToWorld(px, py)
    if (px >= boundary.dormEast - 2 && py < boundary.fieldNorth) {
      trees.splice(i,1)
      continue
    }
    if (x >= fieldBounds.west && z >= fieldBounds.north && z <= fieldBounds.south) trees.splice(i,1)
  }
  for (let py=boundary.y0+14; py<boundary.fieldNorth; py+=24) {
    addTree(boundary.dormEast-6, py, 3.5, 2.65)
  }
  for (let px=boundary.dormEast+7; px<883; px+=22) {
    addTree(px, boundary.fieldNorth+8, 3.5, 2.6)
  }
  // 食堂前两组树池，中间留出双门视线。
  for (const side of [-1,1]) {
    for (const dy of [33,53,73]) addTree(593,820+side*dy,3.9,3.65)
  }
  for (const px of [654,705,715]) addTree(px,907,3.1,2.26)
  const fieldRandom = mulberry32(5106)
  function fieldTree(px: number, py: number) {
    trees.push({px, py, base: -TRACK_DEPTH, trunkHeight: 3.6 + fieldRandom(), canopyRadius: 2.55 + fieldRandom()*1.15})
  }
  for (let px=905; px<1185; px+=25) {
    fieldTree(px, boundary.fieldNorth+10)
    fieldTree(px, boundary.y1-10)
  }
  for (let py=boundary.fieldNorth+10; py<boundary.y1-5; py+=24) fieldTree(boundary.fieldEast-8,py)
  // 校门对街的树冠，从校内透过门洞可见。
  for(let i=0;i<11;i++) addTree(450+i*13,gateApproach.end+118+3*Math.sin(i),4.6+Math.cos(i),4.3+.5*Math.sin(i))
  // 图书馆北墙与横向车道之间的树带，东门正面留出阶梯视线。
  for(const px of [237,255,274,291,307]) addTree(px,534,3.55+.4*Math.sin(px),3.42)
  for(const py of [549,565]) addTree(350,py,3.85,3.05)
  for(const py of [634,646]) addTree(364,py,3.7,2.85)
  addTree(379,538,4.6,3.6)
  for(let i=0;i<16;i++) addTree(421+Math.sin(i),208+i*16,4.1+.25*Math.cos(i),3.4+.38*Math.sin(i))
  for(const px of [185,238,291,331]) addTree(px,460,3.75,3.22)
  for(let i=0;i<12;i++) addTree(146,216+i*19,4.3,3.5)
  for(let i=trees.length-1;i>=0;i--){
    const {px,py}=trees[i]
    if(px>141&&px<178&&py>723&&py<932) trees.splice(i,1)
  }
  const shades = new THREE.InstancedMesh(
    new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    materials.contactShadow,
    trees.length,
  )
  group.add(shades)
  const branches = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.045, 0.145, 1, 7),
    materials.trunk,
    trees.length * 6,
  )
  const up = new THREE.Vector3(0, 1, 0)
  branches.castShadow = branches.receiveShadow = true
  group.add(branches)

  // 生成实例：树干 + 大量 alpha 叶片簇卡片（比实心低模球更像真树）
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.2, 1, 8)
  const trunks = new THREE.InstancedMesh(trunkGeo, materials.trunk, trees.length)
  trunks.castShadow = true
  trunks.receiveShadow = true
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const leafMatrices: [THREE.Matrix4[], THREE.Color[]][] = [
    [[], []],
    [[], []],
  ]

  trees.forEach((tree, index) => {
    const world = mapToWorld(tree.px, tree.py)
    const base = tree.base ?? courtGround(tree.px,tree.py)
    const senior = base === SENIOR_Y
    const trunkScale = senior ? 0.4 + tree.canopyRadius * 0.08 : 1.05 + tree.canopyRadius * 0.13
    dummy.position.set(world.x, base + tree.trunkHeight / 2, world.z)
    dummy.rotation.set(0, rng() * Math.PI * 2, 0)
    dummy.scale.set(trunkScale, tree.trunkHeight, trunkScale)
    dummy.updateMatrix()
    trunks.setMatrixAt(index, dummy.matrix)

    const r = tree.canopyRadius
    dummy.position.set(world.x, base + 0.046, world.z)
    dummy.scale.set(r * 1.74, 1, r * 1.74)
    dummy.updateMatrix()
    shades.setMatrixAt(index, dummy.matrix)
    if (
      (tree.px >= 214 && tree.px <= 286 && tree.py > 760 && tree.py < 880) ||
      (tree.py === 1058 && tree.px < SENIOR_ENTRY.x)
    ) {
      const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.8, 0.16, 16), materials.slabConcrete)
      bed.position.set(world.x, base + 0.09, world.z)
      bed.castShadow = bed.receiveShadow = true
      const bushes = new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.77, 0.32, 12), materials.hedge)
      bushes.position.set(world.x, base + 0.32, world.z)
      bushes.castShadow = bushes.receiveShadow = true
      group.add(bed, bushes)
      for (let j = 0; j < 42; j++) {
        const a = j * 2.4
        dummy.position.set(
          world.x + 0.65 * Math.sin(a),
          base + 0.36 + 0.04 * Math.cos(j * 5),
          world.z + 0.65 * Math.cos(a),
        )
        dummy.rotation.set(0.47 * Math.sin(j), a, 0.23 * Math.cos(j))
        dummy.scale.setScalar(0.48)
        dummy.updateMatrix()
        leafMatrices[0][0].push(dummy.matrix.clone())
        leafMatrices[0][1].push(new THREE.Color(0xb3be8b))
      }
      colliders.push(new THREE.Box3().setFromCenterAndSize(bed.position, new THREE.Vector3(1.54, 1, 1.54)))
    }
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + branchRng() * 0.7
      const start = new THREE.Vector3(world.x, base + tree.trunkHeight * (0.66 + j * 0.057), world.z)
      const dir = new THREE.Vector3(
        Math.cos(a) * r * 0.58,
        base + tree.trunkHeight - start.y + r * (0.26 + branchRng() * 0.34),
        Math.sin(a) * r * 0.58,
      )
      dummy.position.copy(start).addScaledVector(dir, 0.5)
      dummy.scale.set(trunkScale, dir.length(), trunkScale)
      dummy.quaternion.setFromUnitVectors(up, dir.normalize())
      dummy.updateMatrix()
      branches.setMatrixAt(index * 6 + j, dummy.matrix)
    }
    const cardCount = Math.min(72, Math.max(24, Math.round(18 + r * 12)))
    const variant = (index + Math.floor(rng() * 2)) % 2
    const matrices = leafMatrices[variant][0]
    const colors = leafMatrices[variant][1]
    const centerY = base + tree.trunkHeight + r * 0.52
    for (let i = 0; i < cardCount; i++) {
      // 椭球内随机一点，偏向树冠外层
      const u = rng() * 2 - 1
      const theta = rng() * Math.PI * 2
      const ring = Math.sqrt(Math.max(0, 1 - u * u))
      const shell = Math.pow(rng(), 0.42)*(senior ? .89 : 1)
      const ox = ring * Math.cos(theta) * r * 0.94 * shell
      const oz = ring * Math.sin(theta) * r * 0.94 * shell
      const oy = u * r * 0.69 * shell + (rng() - 0.5) * r * 0.16
      const size = r * (0.43 + rng() * 0.47) * (senior ? 0.82 : 1)
      dummy.position.set(world.x + ox, centerY + oy, world.z + oz)
      dummy.rotation.set((rng() - 0.5) * 1.15, rng() * Math.PI * 2, (rng() - 0.5) * 0.9)
      dummy.scale.set(size, size * (0.78 + rng() * 0.2), size)
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
      // 叶片卡片之间的明暗/黄绿变化
      const shade = (0.74 + rng() * 0.3) * (0.72 + (0.58 * oy) / r)
      color.setRGB(shade * (0.94 + rng() * 0.1), shade * (0.98 + rng() * 0.08), shade * (0.86 + rng() * 0.12))
      colors.push(color.clone())
    }

    const radius = tree.canopyRadius > 2.6 ? 0.36 : 0.26
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - radius, base, world.z - radius),
        new THREE.Vector3(world.x + radius, base + 2.4, world.z + radius),
      ),
    )
  })
  trunks.instanceMatrix.needsUpdate = true
  trunks.frustumCulled = false
  group.add(trunks)

  // A shallow curved cluster retains volume even when seen edge-on from a ramp.
  const leafGeometry = new THREE.PlaneGeometry(1, 1, 3, 3)
  const points=leafGeometry.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i)
    points.setZ(i,.11-.72*x*x-.49*y*y+.14*x*y)
  }
  leafGeometry.computeVertexNormals()
  ;[materials.leafA, materials.leafB].forEach((material, variant) => {
    const [matrices, colors] = leafMatrices[variant]
    if (matrices.length === 0) return
    const leaves = new THREE.InstancedMesh(leafGeometry, material, matrices.length)
    matrices.forEach((matrix, i) => {
      leaves.setMatrixAt(i, matrix)
      leaves.setColorAt(i, colors[i])
    })
    leaves.instanceMatrix.needsUpdate = true
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true
    leaves.castShadow = true
    leaves.receiveShadow = true
    leaves.frustumCulled = false
    group.add(leaves)
  })
}

function frondGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const rng = mulberry32(515)
  const segments = 36
  const rib = (t: number) => Math.sin(t*Math.PI)*.8 - 1.9*t*t
  for (let i=0; i<=segments; i++) {
    const t=i/segments
    positions.push(3.5*t,rib(t),-.03,3.5*t,rib(t),.03)
    if (i>0) {
      const a=i*2
      indices.push(a-2,a,a-1,a-1,a,a+1)
    }
  }
  for (const sign of [-1,1]) {
    for (let i=2;i<segments;i++) {
      const t=i/segments, x=3.5*t, y=rib(t)
      const span=Math.pow(Math.sin(t*Math.PI),.62)*(.45+rng()*.23)
      const k=positions.length/3
      positions.push(x,y,0,x+.108,rib(t+.031),0,
        x+.24,y-.095,sign*span*.65,x+.34,y-.136,sign*span*.65,
        x+.42,y-.24-span*.38,sign*span)
      indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function createPalms(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const palmPx: Array<[number, number, number]> = [
    [630, 990, 8.2],
    [668, 966, 7.3],
    [710, 966, 8.8],
    [750, 990, 7.6],
    [762, 1023, 8.5],
    [754, 1058, 7.5],
    [730, 1088, 8.3],
    [692, 1098, 7.2],
    [645, 1112, 8.0],
    [612, 1058, 7.6],
    [608, 1018, 8.4],
    [774, 1108, 7.4],
    [606, 985, 9.0],
    [770, 995, 9.0],
    [748, 1138, 8.6],
    // 东南门内的棕榈大道（对照用户提供的校门实拍）
    ...[12, 36, 60, 84].flatMap((offset,i): [number,number,number][] => [
      [(gateApproach.west+gateApproach.roadWest)/2, gateApproach.start+offset, 9.6-i*.32],
      [(gateApproach.east+gateApproach.roadEast)/2, gateApproach.start+offset, 9.2-i*.21],
    ]),
    [432,799,3.6],[439,796,3.1],[447,792,3.55],
    [432,841,3.2],[439,844,3.65],[447,848,3.05],
    [237,786,5.3],[263,790,6.1],[237,854,5.4],[263,856,6.2],
    [169,808,12.6],[169,816,10.9],[169,843,11.8],[169,852,13.5],
    [443,371,15.5],[443,398,16.4],
  ]
  const rng = mulberry32(9981)
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 8)
  const trunks = new THREE.InstancedMesh(trunkGeo, materials.trunk, palmPx.length)
  trunks.castShadow = true
  trunks.receiveShadow = true
  const frondCount = 14
  const leaves = new THREE.InstancedMesh(frondGeometry(), materials.palmLeaf, palmPx.length * frondCount)
  leaves.castShadow = true
  leaves.receiveShadow = false
  const dummy = new THREE.Object3D()
  let leafIndex = 0
  palmPx.forEach(([px, py, height], index) => {
    const world = mapToWorld(px, py)
    const base = (px===237||px===263||px===169) ? TEACH1_PODIUM_Y : px >= 405 && px < 450 && py>700 ? scienceBank(px,Math.abs(py-820)) : 0
    dummy.position.set(world.x, base + height / 2, world.z)
    dummy.rotation.set(0, rng() * 6, 0.025)
    dummy.scale.set(1, height, 1)
    dummy.updateMatrix()
    trunks.setMatrixAt(index, dummy.matrix)
    const crownY = base + height - 0.15
    for (let i = 0; i < frondCount; i++) {
      const angle = (i / frondCount) * Math.PI * 2 + rng() * 0.3
      const tilt = (rng() - 0.5) * 0.3
      dummy.position.set(world.x, crownY, world.z)
      dummy.rotation.set(0, angle, 0)
      dummy.scale.set(0.95 + rng() * 0.35, 1, 1.1)
      if(base || (px===443 && py<450)) dummy.scale.multiplyScalar(.62)
      dummy.updateMatrix()
      // 给叶片一点竖直倾斜（绕局部 Z 轴）
      const tiltMatrix = new THREE.Matrix4().makeRotationZ(tilt)
      leaves.setMatrixAt(leafIndex, new THREE.Matrix4().multiplyMatrices(dummy.matrix, tiltMatrix))
      leafIndex++
    }
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - 0.3, base, world.z - 0.3),
        new THREE.Vector3(world.x + 0.3, base + 2.5, world.z + 0.3),
      ),
    )
  })
  trunks.instanceMatrix.needsUpdate = true
  leaves.instanceMatrix.needsUpdate = true
  trunks.frustumCulled = false
  leaves.frustumCulled = false
  group.add(trunks, leaves)
}

function createConiferForest(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  // 水池周围的南洋杉/松柏类高树（照片 1、2 中很显眼）
  const conifers: Array<[number, number, number]> = [
    [640, 966, 11],
    [752, 958, 12.5],
    [780, 1035, 10],
    [786, 1112, 11.5],
    [615, 1122, 10],
    // 田径场西侧入口步道旁的高大南洋杉（照片「田径场入口」两侧的深色树影）
    [887,699,16],[887,728,17],[867,698,14],[867,731,16],
    [889,763,14],[889,789,15],[886,901,17],[889,923,15],
    [889,946,18],[889,972,17],[869,944,16],[869,975,15],
    [845,944,16],[845,975,17],[824,942,15],[888,997,14],
  ]
  const rng = mulberry32(4017)
  const trunkGeo = new THREE.CylinderGeometry(.065,.31,1,10)
  // Needle sprays grow in staggered whorls. The same two-sided card is shared by all branches.
  const canvas = document.createElement('canvas')
  canvas.width=512
  canvas.height=192
  const ctx=canvas.getContext('2d')!
  ctx.lineCap='round'
  function stroke(x:number,y:number,u:number,v:number,width:number,color:string) {
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
  }
  for (let i=0;i<95;i++) {
    const x=5*i, y=89+25*Math.sin(i*.041), n=89+25*Math.sin((i+1)*.041)
    stroke(x,y,x+5,n,8-i*.06,'#685342')
    for (const side of [-1,1]) {
      const len=(.46+.54*rng())*(1-i/118)
      const dx=62*len, dy=side*81*len
      stroke(x,y,x+dx,y+dy,4,'#344528')
      for(let j=0;j<14;j++){
        const u=x+dx*j/14,v=y+dy*j/14
        stroke(u,v,u+8+13*rng(),v+side*(rng()*23-8),3+rng()*4,
          rng()>.5?'#444f29':'#728451')
      }
    }
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=4
  const frond = new THREE.PlaneGeometry(1,1,6,1).translate(.5,0,0)
  const foliage=new THREE.InstancedMesh(frond,new THREE.MeshStandardMaterial({
    map,side:THREE.DoubleSide,alphaTest:.29,roughness:.91,
  }),conifers.length*22*9)
  const twig=new THREE.Object3D()
  let index=0
  for (const [px, py, height] of conifers) {
    const world = mapToWorld(px, py)
    const tree = new THREE.Group()
    tree.position.set(world.x, 0, world.z)
    const trunk = new THREE.Mesh(trunkGeo, materials.trunk)
    trunk.scale.set(1,height,1)
    trunk.position.y=height/2
    trunk.castShadow=true
    tree.add(trunk)
    for(let level=0;level<22;level++){
      const t=level/22
      for(let arm=0;arm<9;arm++){
        const length=height*(.19-.155*t)*(.83+.34*rng())
        twig.position.set(world.x,2.55+(height-2.55)*t+rng()*.24,world.z)
        twig.rotation.set((rng()-.5)*2.45,level*2.33+arm*.698+rng()*.22,
          -.12+.71*t+rng()*.2,'YZX')
        twig.scale.set(length,.55+length*.25,1)
        twig.updateMatrix()
        foliage.setMatrixAt(index,twig.matrix)
        foliage.setColorAt(index++,new THREE.Color(0xa9c7b6).multiplyScalar(.54+.53*rng()+t*.25))
      }
    }
    group.add(tree)
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - 0.4, 0, world.z - 0.4),
        new THREE.Vector3(world.x + 0.4, 3.0, world.z + 0.4),
      ),
    )
  }
  foliage.count=index
  foliage.castShadow=foliage.receiveShadow=true
  group.add(foliage)
}

function createGardenFurniture(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  // 景石（照片里水池旁的大石头）
  const boulders: Array<[number, number, number, number, number]> = [
    [642, 1110, 1.9, 1.15, 1.5],
    [610, 1006, 0.95, 0.55, 0.8],
    [733, 1122, 1.1, 0.65, 0.9],
  ]
  for (const [px, py, sx, sy, sz] of boulders) {
    const world = mapToWorld(px, py)
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), materials.boulder)
    rock.position.set(world.x, sy * 0.72, world.z)
    rock.scale.set(sx, sy, sz)
    rock.rotation.set(0.2, px * 0.13, 0.12)
    rock.castShadow = true
    rock.receiveShadow = true
    group.add(rock)
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - sx * 0.75, 0, world.z - sz * 0.75),
        new THREE.Vector3(world.x + sx * 0.75, sy * 1.2, world.z + sz * 0.75),
      ),
    )
  }

  // 银灰色金属框 + 浅色木条的公园长椅（照片 2）
  const benches: Array<[number, number, number]> = [
    [612, 1008, 0],
    [612, 1070, 0],
    [700, 1128, Math.PI / 2],
  ]
  for (const [px, py, rotY] of benches) {
    const world = mapToWorld(px, py)
    const bench = new THREE.Group()
    bench.position.set(world.x, 0, world.z)
    bench.rotation.y = rotY
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 1.75), materials.wood)
    seat.position.set(0, 0.48, 0)
    seat.castShadow = true
    seat.receiveShadow = true
    bench.add(seat)
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 1.75), materials.wood)
    back.position.set(-0.31, 0.78, 0)
    back.castShadow = true
    bench.add(back)
    for (const z of [-0.7, 0.7]) {
      for (const x of [-0.2, 0.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), materials.steelLight)
        leg.position.set(x, 0.23, z)
        leg.castShadow = true
        bench.add(leg)
      }
    }
    group.add(bench)
    const alongZ = Math.abs(Math.sin(rotY)) < 0.5
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - (alongZ ? 0.45 : 1.05), 0, world.z - (alongZ ? 1.05 : 0.45)),
        new THREE.Vector3(world.x + (alongZ ? 0.45 : 1.05), 1.05, world.z + (alongZ ? 1.05 : 0.45)),
      ),
    )
  }
}

function createLamps(group: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const lampPx: Array<[number, number]> = [
    [474, 600],
    [474, 720],
    // 主楼台阶处的灯具随坡面布置，见 grounds.ts。
    [474, 1090],
    [558, 600],
    [558, 720],
    [558, 840],
    [558, 1090],
    [578, 990],
    [578, 1100],
    [640, 950],
    [760, 950],
    [800, 395],
    [800, 551],
    [892, 810],
    [892, 878],
    [892, 945],
    [892, 1002],
  ]
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.1, 3.8, 8)
  const globeGeo = new THREE.SphereGeometry(0.26, 12, 8)
  const capGeo = new THREE.CylinderGeometry(0.34, 0.16, 0.2, 8)
  for (const [px, py] of lampPx) {
    const world = mapToWorld(px, py)
    const pole = new THREE.Mesh(poleGeo, materials.steelDark)
    pole.position.set(world.x, 1.9, world.z)
    pole.castShadow = true
    group.add(pole)
    const globe = new THREE.Mesh(globeGeo, materials.lampGlow)
    globe.position.set(world.x, 3.95, world.z)
    group.add(globe)
    const cap = new THREE.Mesh(capGeo, materials.steelDark)
    cap.position.set(world.x, 4.25, world.z)
    cap.castShadow = true
    group.add(cap)
    colliders.push(
      new THREE.Box3(
        new THREE.Vector3(world.x - 0.14, 0, world.z - 0.14),
        new THREE.Vector3(world.x + 0.14, 3.8, world.z + 0.14),
      ),
    )
  }
}

/** 地理园/水池边的低矮灌木丛：同样用 alpha 叶片卡片组成，给花园补一层近景绿量 */
function createGardenShrubs(group: THREE.Group, materials: Materials): void {
  const rng = mulberry32(4242)
  const spots: Array<[number, number, number]> = [
    [608, 1040, 1.25],
    [612, 1002, 1.0],
    [644, 960, 1.2],
    [688, 948, 1.15],
    [730, 954, 1.1],
    [766, 982, 1.25],
    [766, 1046, 1.05],
    [742, 1084, 1.1],
    [700, 1104, 1.1],
    [656, 1110, 1.0],
    [610, 1072, 1.0],
  ]
  const leafMatrices: [THREE.Matrix4[], THREE.Color[]][] = [
    [[], []],
    [[], []],
  ]
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  spots.forEach(([px, py, radius], spotIndex) => {
    const world = mapToWorld(px, py)
    const cardCount = Math.max(7, Math.round(radius * 9))
    for (let i = 0; i < cardCount; i++) {
      const variant = (spotIndex + i) % 2
      const angle = rng() * Math.PI * 2
      const distance = Math.sqrt(rng()) * radius * 0.55
      dummy.position.set(
        world.x + Math.cos(angle) * distance,
        radius * 0.38 + rng() * radius * 0.7,
        world.z + Math.sin(angle) * distance,
      )
      dummy.rotation.set((rng() - 0.5) * 1.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.85)
      const size = radius * (0.85 + rng() * 0.5)
      dummy.scale.set(size, size * (0.8 + rng() * 0.15), 1)
      dummy.updateMatrix()
      leafMatrices[variant][0].push(dummy.matrix.clone())
      const shade = 0.72 + rng() * 0.28
      color.setRGB(shade, shade * (0.95 + rng() * 0.08), shade * 0.84)
      leafMatrices[variant][1].push(color.clone())
    }
  })
  const geometry = new THREE.PlaneGeometry(1, 1)
  ;[materials.leafA, materials.leafB].forEach((material, variant) => {
    const [matrices, colors] = leafMatrices[variant]
    if (matrices.length === 0) return
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, colors[i])
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    group.add(mesh)
  })
}

export function buildVegetation(root: THREE.Group, colliders: THREE.Box3[], materials: Materials): void {
  const group = new THREE.Group()
  group.name = 'vegetation'
  root.add(group)
  createBroadleafForest(group, colliders, materials)
  createPalms(group, colliders, materials)
  createConiferForest(group, colliders, materials)
  createGardenShrubs(group, materials)
  createGardenFurniture(group, colliders, materials)
  createLamps(group, colliders, materials)
}
