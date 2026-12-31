import { loadTextureWithRetry } from './textures'
import {insideYard,phaseOne} from './phaseOne'
import * as THREE from 'three'
import { SCIENCE_LOBBY } from '../data/terrain'
import { scienceGlass, scienceTile } from './scienceMaterials'
import { buildOldDorm } from './oldDorm'
import { gymGlazing } from './gym'
import { buildGymSides } from './gymSides'
import type { Materials } from './materials'
import { facadeMaterials, finishWall, createGlazing } from './facadeMaterials'
import { assetUrl, mulberry32, createTextTexture } from './textures'
import { boxGeometryWorldUV } from './geometry'

interface Facade {
  blocks: number[][]
  windows: number[][]
  curtains?: number[][]
  decks?: number[][]
  ac?: number[][]
}
export type FacadeIndex = Record<string, Facade>

// Return the outward normal of a panel, including inward-facing courtyard walls.
function orientation([x, y, z, w, , d]: number[], blocks: number[][]) {
  const alongX = w > d
  let best = Infinity,
    side = 1
  for (const [bx, by, bz, bw, bh, bd] of blocks) {
    if (Math.abs(y - by) > bh / 2 + 0.01) continue
    const offset = alongX ? z - bz : x - bx
    const tangent = alongX ? Math.abs(x - bx) - bw / 2 : Math.abs(z - bz) - bd / 2
    const error = Math.abs(Math.abs(offset) - (alongX ? bd : bw) / 2) + Math.max(0, tangent)
    if (error < best) {
      side = Math.sign(offset) || 1
      best = error
    }
  }
  return alongX ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2
}

// Draped fabric with a short sleeve silhouette and folds along the clothesline.
function clothGeometry(shirt: boolean) {
  const geo = new THREE.PlaneGeometry(1, 1, 12, 9)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    const sleeve = shirt && y > 0.12 && y < 0.48
    const width = sleeve ? 1.34 : shirt && y > 0.48 ? 0.56 : 1
    pos.setXYZ(
      i,
      x * width,
      y - 0.033 * Math.sin(14 * x) * (0.5 - y) - 0.075 * Math.abs(x),
      0.04 * Math.sin(21 * x + y) + 0.024 * Math.cos(9 * x - y * 2),
    )
  }
  geo.computeVertexNormals()
  return geo
}

export function createFacades(m: Materials, manager: THREE.LoadingManager, colliders: THREE.Box3[]) {
  const fabrics = [clothGeometry(true), clothGeometry(false)]
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide })
  const shared = facadeMaterials()
  const cube = new THREE.BoxGeometry(),
    plane = new THREE.PlaneGeometry()
  const pipe = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
  return (
    model: THREE.Group, id: string, data?: Facade,
    probe: THREE.Texture = loadTextureWithRetry(manager, assetUrl('reflections/' + id + '.webp'), '#3a4a54'),
  ) => {
    probe.colorSpace = THREE.SRGBColorSpace
    if (id === 'gym') {
      gymGlazing(model, probe)
    }
    const mats = { ...shared, glass: createGlazing(probe) }
    const rng = mulberry32(830 + id.charCodeAt(0) * 13 + id.length)
    const batches = new Map<
      string,
      { geo: THREE.BufferGeometry; mat: THREE.Material; records: [THREE.Matrix4, THREE.Color][] }
    >()
    const obj = new THREE.Object3D()
    function add(
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      color: THREE.ColorRepresentation,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      angle = 0,
      pitch = 0,
    ) {
      const key = geo.uuid + mat.uuid
      if (!batches.has(key)) batches.set(key, { geo, mat, records: [] })
      obj.position.set(x, y, z)
      obj.scale.set(w, h, d)
      obj.rotation.set(pitch, angle, 0)
      obj.updateMatrix()
      batches.get(key)!.records.push([obj.matrix.clone(), new THREE.Color(color)])
    }
    if (!data) {
      buildOldDorm(model,id,m,mats,colliders,add,fabrics,cloth)
      return finishBatches()
    }
    if(id==='teacherOffice'){
      model.clear()
      phaseOne(model,true,m,mats,add,colliders)
      return finishBatches()
    }
    if(id==='teach1'){
      data={...data,windows:data.windows.filter(([x,,z])=>!insideYard(x,z)),
        curtains:data.curtains?.filter(([x,,z])=>!insideYard(x,z)),
        ac:data.ac?.filter(([x,,z])=>!insideYard(x,z)),
        decks:data.decks?.filter(([x,,z])=>!insideYard(x,z))}
    }
    if(id==='science'){
      const outside=([,y,z,,,d]:number[])=>y>3.18 || z+d/2< -5.1 || z-d/2>0
      data={...data,windows:data.windows.filter(outside),curtains:data.curtains?.filter(outside)}
    }
    const tower = id === 'dorm5-canteen2' || id === 'teacher-dorm'
    const start = id === 'dorm5-canteen2' ? 11 : 0
    const floor = tower
      ? start
        ? 50 / 16
        : 54 / 17
      : data.decks
        ? data.decks[0][1] - 0.07
        : data.windows[0][1] * 2
    const wall = finishWall(m.tile, floor, !!data.decks || tower, start)
    const stucco = finishWall(m.stonePaint, floor, !!data.decks)
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (id==='bigsteps' && o.material!==m.brass && !o.material.name.startsWith('led')) {
        o.visible=false
        return
      }
      if(id==='science' && o.material!==m.windowGlass && o.material!==m.windowGlassCurtain){
        // Remove the imported ground-floor wall and frame faces across the passage.
        const g=o.geometry as THREE.BufferGeometry
        g.computeBoundingBox()
        if(g.boundingBox!.min.y<3.18){
          const p=g.attributes.position, idx=g.index
          const keep:number[]=[]
          for(let i=0;i<(idx?.count??p.count);i+=3){
            const a=idx?.getX(i)??i,b=idx?.getX(i+1)??i+1,c=idx?.getX(i+2)??i+2
            if(Math.min(p.getY(a),p.getY(b),p.getY(c))>=3.18 ||
              Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>=0 ||
              Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<=-5.1) keep.push(a,b,c)
          }
          g.setIndex(keep)
        }
      }
      // 保留 Blender 的立体字，按照片中每片墙垛的中心重新排版。
      if (id === 'science' && o.material.name === 'plaqueRed') o.visible = false
      if (id === 'science' && o.material === m.brass) {
        o.geometry.computeBoundingBox()
        const index = Math.round(o.geometry.boundingBox!.getCenter(new THREE.Vector3()).z / 2.5)
        o.position.set(20.02, -2.63, index * (5.9 - 2.5) - 3.4)
      }
      if (id === 'bigsteps' && (o.material === m.brass || o.material.name.startsWith('led'))) {
        o.geometry.computeBoundingBox()
        const center = o.geometry.boundingBox!.getCenter(new THREE.Vector3())
        if (center.x > 9) {
          if (o.material === m.brass) {
            const z = Math.sign(center.z) * 5.55
            o.rotation.y = Math.atan(.064 * z)
            const target = new THREE.Vector3(18.54 - .032*z*z + .14, center.y > 8 ? 7.02 : 4.98, z)
            o.position.copy(target.sub(center.applyEuler(o.rotation)))
          } else {
            o.scale.z = 1.15
            o.position.set(9.21, -2.025, 0)
          }
        }
      }
      if (
        o.material === m.windowGlass ||
        o.material === m.windowGlassCurtain ||
        (id === 'dorm5-canteen2' && o.material === m.glassCurtain)
      )
        o.visible = false
      if (o.material === m.tile) o.material = wall
      if (id === 'clinic' && o.material === m.brass) o.position.y += 0.95
      if (o.material === m.stonePaint) o.material = stucco
    })
    if(id==='teach1') phaseOne(model,false,m,mats,add,colliders)
    if(id==='science'){
      // Recessed infill behind the original windows, with an open east-west lobby.
      for(const [a,b] of [[-34,-5.1],[0,34]])
        add(boxGeometryWorldUV(21.62,3.2,b-a),wall,0xffffff,0,1.6,(a+b)/2,1,1,1)
      add(boxGeometryWorldUV(21.62,15.4,67.86),wall,0xffffff,0,10.9,0,1,1,1)
      add(cube,mats.concrete,0xeee9d8,0,3.12,-2.55,21.76,.18,5.1)
      add(cube,mats.metal,0xb43626,0,2.89,-4.72,21.76,.1,.1)
      for(let i=-3;i<=3;i++){
        add(cube,m.lampGlow,0xffffff,i*3,3,-2.55,.58,.055,.58)
        for(const s of [-1,1]){
          const z=-2.55+s*2.48
          add(cube,mats.metal,0x95372a,i*3,1.59,z,2.38,1.25,.09)
          add(cube,mats.concrete,0xe7dfc9,i*3,1.59,z-s*.052,2.24,1.11,.03)
          for(let k=-1;k<=1;k++) add(cube,mats.concrete,k?0x92b4c1:0x457587,i*3+k*.69,1.54,z-s*.076,.62,.79,.02)
        }
      }
    }
    if (id === 'gym') buildGymSides(model,m,probe,colliders)
    if (id === 'teach3') {
      // Door locations are inferred from the solid piers between the grouped windows.
      for (const dx of [-3.15, 0.55, 5.32, 12.35, 16.15, 22.22, 27.3, 33.02, 38.12]) {
        add(cube, mats.metal, 0xa3a6a1, dx, 1.16, -7.84, 0.97, 2.28, 0.36)
        add(cube, mats.metal, 0x777e7d, dx, 2.45, -7.73, 0.97, 0.33, 0.11)
        for (let j = -3; j <= 3; j++) {
          add(cube, mats.metal, 0x323b3c, dx + j * 0.125, 2.45, -7.796, 0.092, 0.244, 0.018)
        }
        add(cube, mats.metal, 0x535c60, dx + 0.354, 1.05, -8.04, 0.058, 0.245, 0.04)
        add(cube, mats.metal, 0xe1e0d9, dx + 0.302, 1.091, -8.077, 0.148, 0.031, 0.034)
        add(cube, mats.metal, 0x727874, dx, 0.058, -7.97, 1.06, 0.112, 0.62)
      }
      for (const x of [5.98, 16.76, 27.98]) {
        add(pipe, mats.metal, 0x803f37, x, 10.85, -7.966, 0.093, 21.7, 0.093)
        add(cube, mats.metal, 0x9f382b, x, 0.34, -8.04, 0.45, 0.65, 0.31)
        add(cube, mats.metal, 0xebc6a6, x, 0.51, -8.207, 0.26, 0.047, 0.014)
      }
    }
    if (id === 'dorm5-canteen2') {
      const gap = 50.3 / 28
      for (let j = 0; j < 28; j++)
        for (let row = 0; row < 2; row++) {
          add(
            cube,
            mats.glass,
            new THREE.Color(0.28 + rng() * 0.48, 0, 2),
            (j - 13.5) * gap,
            2.5 + row * 3.7,
            8.53,
            gap,
            3.7,
            0.06,
          )
        }
      for (const h of [3.54, 7.26]) add(cube, mats.metal, 0x849593, 0, h, 8.607, 50.3, 0.048, 0.06)
    }
    // 阶梯课室已按照片重建，旧窗框会穿过楼梯。
    if(id==='bigsteps') data={windows:[],blocks:[]}
    for (const panes of [data.windows, data.curtains ?? []]) {
      for (const panel of panes) {
        const [px, y, pz, w, h, d] = panel
        if(id==='gym' && Math.abs(px)>28) continue
        const a = orientation(panel, data.blocks),
          wide = Math.max(w, d)
        const sin = Math.sin(a),
          cos = Math.cos(a)
        const door = wide > 2.4 || (h > 2.36 && wide < 1.3)
        // Bring these entrance assemblies past the 30 cm stone plinth in the original meshes.
        const offset=door && (id==='teach3'||id==='clinic') ? .31 : 0
        const x=px+offset*sin,z=pz+offset*cos
        if(offset){
          for(const k of [-1,0,1]){
            add(cube,mats.metal,0xc6c8c6,x+k*wide/2,y,z-.1,.083,h+.058,.36)
          }
          for(const k of [-1,1]){
            add(cube,mats.metal,0xb0b4b3,x,y+k*h/2,z-.1,wide+.09,.084,.36)
          }
        }
        add(
          cube,
          mats.glass,
          new THREE.Color(rng(), Number(panes === data.curtains), Number(door)),
          x,
          y,
          z,
          wide,
          h,
          Math.min(w, d),
          a,
        )
        if (door) {
          for (const k of [-1, 1]) {
            add(
              cube,
              mats.metal,
              0xbcc2c2,
              x + k * 0.145 * cos + 0.11 * sin,
              y * 0.04 + 1.08,
              z - k * 0.145 * sin + 0.11 * cos,
              0.038,
              0.64,
              0.055,
              a,
            )
          }
          add(cube, mats.metal, 0xc5c7c5, x + sin * 0.08, y + h * 0.29, z + cos * 0.08, wide, 0.066, 0.087, a)
        } else {
          // Soft dirt streak under projecting sills on the wall, behind the glass.
          const inset = Math.min(w, d) * 0.5 - 0.002
          add(
            plane,
            mats.runoff,
            0xffffff,
            x - inset * sin,
            y - h / 2 - 0.41,
            z - inset * cos,
            wide + 0.24,
            0.51,
            1,
            a,
          )
        }
      }
    }
    for (const panel of data.ac ?? []) {
      const [x, y, z, w, h, d] = panel
      const a = orientation(panel, data.blocks),
        sin = Math.sin(a),
        cos = Math.cos(a)
      const front = Math.min(w, d) / 2 + 0.009
      add(
        plane,
        mats.ac,
        0xffffff,
        x + front * sin,
        y,
        z + front * cos,
        Math.max(w, d) - 0.026,
        h - 0.026,
        1,
        a,
      )
      for (const k of [-1, 1]) {
        add(
          cube,
          mats.metal,
          0x676d6e,
          x + k * cos * 0.34,
          y - h / 2 - 0.025,
          z - k * sin * 0.34,
          0.045,
          0.05,
          0.45,
          a,
        )
      }
    }
    const dorm = id.startsWith('dorm')
    const fascia = dorm ? 0xe4d4b6 : 0xe3e3de
    for (const deck of data.decks ?? []) {
      const [x, y, z, w, , d] = deck
      const a = orientation(deck, data.blocks),
        len = Math.max(w, d)
      const sin = Math.sin(a),
        cos = Math.cos(a)
      const fx = x + 0.55 * sin,
        fz = z + 0.55 * cos
      add(cube, mats.concrete, fascia, fx, y - 0.14, fz, len, 0.44, 0.18, a)
      add(cube, mats.metal, 0x757873, fx + 0.055 * sin, y - 0.37, fz + 0.055 * cos, len, 0.034, 0.081, a)
      add(plane, mats.bars, 0xffffff, fx, y + 0.645, fz, len, 0.898, 1, a)
      if (id === 'teach3' && cos < -0.99) {
        // The courtyard photo shows deep ceramic spandrels with a short exposed rail.
        const parapet = new THREE.Mesh(boxGeometryWorldUV(len, 1.22, 0.19), m.tile)
        parapet.position.set(fx, y + 0.16, fz - 0.07)
        parapet.castShadow = parapet.receiveShadow = true
        model.add(parapet)
        add(cube, mats.metal, 0x858986, fx, y + 0.81, fz - 0.06, len, 0.06, 0.13)
        add(cube, mats.metal, 0x813d32, fx, y - 0.26, z + 0.17, len, 0.09, 0.09)
        for (let u = -len / 2 + 0.9; u < len / 2; u += 3.5) {
          add(cube, mats.concrete, 0xddddd3, x + u, y - 0.195, z, 0.19, 0.23, 1.1)
          add(cube, mats.metal, 0x393d3a, x + u, y - 0.168, z + 0.17, 0.032, 0.214, 0.031)
        }
        const level = Math.round(y / floor)
        if (level === 2 || level === 4) {
          const gold = level === 4
          const lettering = createTextTexture(
            gold
              ? '教　学　3　号　楼'
              : '社会主义核心价值观　富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善',
            { height: gold ? 256 : 144, color: gold ? '#f4d688' : '#812a35', padding: 8 },
          )
          lettering.anisotropy = 8
          const face = new THREE.Mesh(
            new THREE.PlaneGeometry(gold ? 8.4 : 31, 1.09),
            new THREE.MeshStandardMaterial({
              map: lettering,
              alphaTest: 0.35,
              roughness: 0.48,
              emissive: gold ? 0x8e6e32 : 0x310707,
            }),
          )
          face.position.set(15.5, y + 0.14, fz - 0.181)
          face.rotation.y = Math.PI
          face.receiveShadow = true
          model.add(face)
        }
      }
      if (dorm) {
        add(cube, mats.concrete, fascia, fx, y + 0.24, fz, len, 0.44, 0.14, a)
        add(cube, mats.metal, 0x929791, x, y + floor - 0.55, z, len, 0.032, 0.032, a)
        const palette = [0x424d68, 0x8794a5, 0xe3e4df, 0xcbdad9, 0x434441, 0xa6867d]
        for (let u = -len / 2 + 1; u < len / 2 - 1; u += 0.86 + rng() * 0.36) {
          if (rng() > 0.42) continue
          const height = 0.32 + rng() * 0.32
          add(
            fabrics[Number(rng() > 0.65)],
            cloth,
            palette[Math.floor(rng() * palette.length)],
            x + u * cos,
            y + floor - 0.54 - height / 2,
            z - u * sin,
            0.28 + rng() * 0.14,
            height,
            1,
            a + (rng() - 0.5) * 0.24,
          )
        }
      }
      // Ceiling fixtures and conduits are anchored to the soffit.
      add(cube, mats.metal, 0x777b79, x - 0.24 * sin, y - 0.098, z - 0.24 * cos, len, 0.044, 0.042, a)
      for (let u = -len / 2 + 2.4; u < len / 2; u += 5.4) {
        add(cube, mats.concrete, 0xe5e4db, x + u * cos, y - 0.116, z - u * sin, 1.17, 0.088, 0.18, a)
      }
    }
    // Drainage pipes and clamps on the returns, clear of the panes.
    for (const [x, y, z, w, h, d] of data.blocks) {
      if (id === 'se-gate') continue
      for (const s of [-1, 1])
        for (const k of [-1, 1]) {
          const px = x + k * (w / 2 - 0.52),
            pz = z + s * (d / 2 + 0.12)
          add(pipe, mats.concrete, 0xb9b7ae, px, y, pz, 0.118, h, 0.118)
          for (let dy = 0.54; dy < h; dy += floor) {
            add(pipe, mats.metal, 0x747773, px, y - h / 2 + dy, pz, 0.145, 0.075, 0.145)
            add(cube, mats.metal, 0x858885, px, y - h / 2 + dy, pz - 0.06 * s, 0.06, 0.058, 0.13)
          }
        }
    }
    if (tower) {
      // Keep the original three/four bay rhythm on either side of the stair core.
      const width = start ? 46.24 : 50.32,
        front = start ? 7.14 : 8.16
      const core = width * 0.105,
        levels = start ? 16 : 17
      for (const s of [-1, 1]) {
        const count = s > 0 && start ? 4 : 3,
          bay = ((width - core) * 0.5) / count
        for (let j = 0; j <= count; j++) {
          const x = s * (core / 2 + bay * j)
          add(
            cube,
            mats.concrete,
            0xe7dfcf,
            x,
            start + (floor * levels) / 2,
            front + 0.735,
            0.31,
            floor * levels,
            1.47,
          )
        }
      }
      for (let j = 0; j <= levels; j++) {
        const y = start + floor * j
        add(cube, mats.concrete, 0xe6decd, 0, y + 0.015, front + 0.73, width, 0.205, 1.53)
        if (j === levels || (!start && j === 0)) continue
        for (const s of [-1, 1]) {
          const x = (s * (width + core)) / 4,
            w = (width - core) / 2
          add(cube, mats.concrete, 0xe2d8c3, x, y + 0.39, front + 1.39, w, 0.77, 0.18)
          add(cube, mats.metal, 0x686962, x, y + 1.17, front + 1.39, w, 0.056, 0.07)
          add(plane, mats.bars, 0xffffff, x, y + 0.96, front + 1.39, w, 0.41, 1)
          add(cube, mats.metal, 0x9a9994, x, y + floor - 0.52, front + 0.94, w, 0.033, 0.033)
          for (let u = -w / 2 + 1; u < w / 2 - 0.45; u += 0.92 + rng() * 0.3) {
            if (rng() > 0.4) continue
            const h = 0.3 + rng() * 0.3
            add(
              fabrics[Number(rng() > 0.65)],
              cloth,
              [0xf1efdf, 0x445269, 0x959b98, 0x3a4142, 0x87a3bb][Math.floor(rng() * 5)],
              x + u,
              y + floor - 0.51 - h / 2,
              front + 0.94,
              0.26 + 0.13 * rng(),
              h,
              1,
              (rng() - 0.5) * 0.4,
            )
          }
        }
        add(plane, mats.bars, 0xffffff, 0, y + 0.61, front + 0.14, core, 1.04, 1)
        add(cube, mats.metal, 0x697170, 0, y + 1.13, front + 0.14, core, 0.068, 0.085)
      }
    }
    if (id === 'bigsteps') {
      // 东立面向 +X，照片左侧为 +Z。各窗槽退到白色墙垛背后。
      const porcelain=scienceTile(m.tile)
      const tile = (x:number,y:number,z:number,w:number,h:number,d:number) =>
        add(boxGeometryWorldUV(w,h,d),porcelain,0xffffff,x,y,z,1,1,1)
      const frame = 0x364553, white = 0xf3f1e9
      const glass = scienceGlass(probe)
      const pier = boxGeometryWorldUV(1.12,17.83,4.22)
      tile(0,16.53,0,19.12,10.94,27.9)
      tile(9.27,7.15,0,.60,7.94,27.9)
      for(let i=-2;i<=2;i++){
        const z=i*5.9
        add(pier,porcelain,0xffffff,10.1,12.115,z,1,1,1)
        add(cube,mats.metal,0x942325,10.718,19.47,z,.11,1.46,1.46)
        add(cube,mats.concrete,0xc6c4bb,10.11,3.18,z,1.24,.14,4.29)
      }
      for(let i=-1.5;i<=1.5;i++){
        const z=i*5.9
        add(cube,mats.metal,0x1a2739,9.68,12.1,z,.2,17.9,1.71)
        for(let j=0;j<6;j++){
          const y=3.2+2.97*j
          for(const s of [-1,1]){
            add(cube,glass,[0x305383,0x254676,0x466fa0][(j+(s+1))%3],9.84,y+1.73,z+s*.39,.09,2.39,.75)
            add(cube,mats.metal,0xc3c9ca,9.94,y+1.48,z+s*.79,.14,2.97,.054)
          }
          add(cube,glass,0x172f56,9.85,y+.26,z,.11,.5,1.51)
          add(cube,mats.metal,frame,9.93,y+.52,z,.1,.055,1.58)
          if(Math.abs(i)>1 || j>=3){
            const side=Math.sign(i)
            add(cube,mats.concrete,0xcacac1,10.22,y+.37,z+side*.575,.71,.51,.39)
            for(let l=0;l<5;l++)
              add(cube,mats.metal,0x677077,10.58,y+.23+l*.068,z+side*.575,.025,.031,.31)
          }
        }
        add(cube,mats.metal,0xb4bcca,9.95,12.1,z,.14,17.82,.058)
      }
      add(cube,glass,0x192c44,9.73,21.53,0,.25,.99,27.88)
      for(let j=-14;j<=14;j++) add(cube,mats.metal,frame,9.92,21.53,j*.98,.14,1,.065)
      add(cube,mats.concrete,white,.65,22.39,0,21.8,.8,29.5)
      add(cube,mats.concrete,0x797977,.65,22.84,0,21.92,.11,29.62)
      // 航拍可见的女儿墙、楼梯间与成组机位。设备尺寸按相邻开间估算。
      for(const s of [-1,1]){
        add(cube,mats.concrete,white,.65+s*10.73,23.04,0,.21,.36,29.4)
        add(cube,mats.concrete,white,.65,23.04,s*14.61,21.42,.36,.2)
        tile(-3.8,23.73,s*8.9,5.7,1.68,4.35)
        add(cube,mats.concrete,0xd7d6ce,-3.8,24.63,s*8.9,6,.15,4.65)
        for(let k=0;k<7;k++)
          add(cube,mats.metal,frame,-.92,23.47+k*.09,s*8.9,.09,.057,2.37)
        for(let i=0;i<3;i++){
          const z=s*(4.5+i*1.58)
          add(cube,mats.concrete,0xcececa,6.3,23.25,z,1.06,.72,1.2)
          add(pipe,mats.metal,0x43474a,6.3,23.63,z,.81,.07,.81)
          for(let j=-3;j<=3;j++)
            add(cube,mats.metal,0x90928d,6.3+j*.097,23.68,z,.032,.03,.75)
        }
        add(cube,mats.metal,0xa1a39f,2.58,23.03,s*7.7,6.54,.27,.42)
      }
      for(const s of [-1,1]){
        tile(3.2,11.7,s*15.5,10.2,23.4,3.1)
        obstacle(3.2,s*15.5,10.2,3.1)
        add(cube,mats.concrete,white,3.2,23.49,s*15.5,10.49,.19,3.32)
        for(let j=0;j<7;j++){
          const y=1.6+j*3.33
          add(cube,mats.metal,frame,8.36,y,s*15.5,.12,1.1,1.33)
          add(cube,glass,0x3a536d,8.43,y,s*15.5,.045,.97,1.21)
          add(cube,mats.concrete,white,8.45,y-.57,s*15.5,.36,.09,1.47)
          add(cube,mats.metal,frame,8.49,y,s*15.5,.06,1,.045)
        }
        for(const z of [8.4,12.65]){
          add(cube,mats.concrete,white,8.85,1.6,s*z,1.15,3.2,.72)
          obstacle(8.85,s*z,1.15,.72)
        }
      }
      // 扇形课室，顶面、底面及弧窗沿用同一条弦线。
      const bow=(z:number)=>18.54-.032*z*z
      const outline = new THREE.Shape()
      outline.moveTo(9.4,7)
      for(let j=-14;j<=14;j++) outline.lineTo(bow(j/2),-j/2)
      outline.lineTo(9.4,-7)
      outline.closePath()
      const shell=new THREE.ExtrudeGeometry(outline,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2)
      const cladding=shell.clone()
      const {position,normal,uv}=cladding.attributes
      for(let i=0;i<position.count;i++){
        const face=Math.abs(normal.getX(i))>.5
        uv.setXY(i,face?position.getZ(i):position.getX(i),position.getY(i)*7.39)
      }
      add(cladding,porcelain,0xffffff,0,3.54,0,1,7.39,1)
      add(shell,mats.concrete,0x454648,-.01,10.93,0,1.002,.17,1.006)
      add(shell,mats.concrete,0xd6d3c9,0,3.31,0,1.004,.23,1.012)
      for(let j=-7;j<7;j++){
        const a=bow(j), b=bow(j+1), x=(a+b)/2, z=j+.5
        const angle=Math.atan2(b-a,1), length=Math.hypot(b-a,1)
        for(let row=1;row<30;row++)
          add(cube,mats.concrete,0xd3d1c9,x+.021,3.54+row*.24,z,.032,.018,length+.01,angle)
        if(Math.abs(z)>6) continue
        add(cube,glass,0x396c9e,x+.081,8.86,z,.086,1.28,length,angle)
        for(const y of [8.21,9.51])
          add(cube,mats.metal,frame,x+.1,y,z,.15,.066,length+.05,angle)
        add(cube,mats.metal,frame,a+.12,8.86,j,.12,1.32,.052,angle)
      }
      add(cube,mats.metal,frame,bow(6)+.12,8.86,6,.12,1.32,.052)
      add(cube,mats.metal,frame,18.57,6,0,.17,3.99,8.96)
      for(const s of [-1,1]){
        add(cube,mats.metal,frame,13.45,7.39,s*7.04,5.4,3.98,.14)
        for(let i=0;i<6;i++) for(let j=0;j<3;j++)
          add(cube,glass,j===2?0x294569:0x193152,11.225+i*.89,6.11+j*1.28,s*7.13,.843,1.22,.07)
        for(const x of [11.1,16.43]){
          const z=5.79*s
          const column=new THREE.CylinderGeometry(.39,.39,3.32,36)
          const uv=column.attributes.uv
          for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*2.35,uv.getY(i)*3.32)
          add(column,porcelain,white,x,1.66,z,1,1,1)
          add(pipe,mats.concrete,0x999792,x,.165,z,.83,.33,.83)
          add(pipe,mats.concrete,white,x,3.18,z,.94,.26,.94)
          obstacle(x,z,.76,.76)
        }
        add(cube,mats.concrete,0xe1ded3,13.45,3.17,s*5.79,7.55,.3,.83)
        for(const x of [11.8,14.2,16.6]) add(pipe,m.lampGlow,0xffffff,x,3.29,s*2.7,.29,.05,.29)
      }
      // 门廊后方的贯通楼梯，踏步与行走高度使用相同的进深和高差。
      const {foot,run,rise,steps,halfWidth:w,rear}=SCIENCE_LOBBY
      const head=foot-run
      const tread=run/steps, riser=rise/steps
      const mid=(rear-9.46)/2
      tile(mid,7.13,0,rear+9.46,7.86,20.4)
      tile(mid,1.6,-5.1,rear+9.46,3.2,10.2)
      tile(mid,1.6,(10.2+w)/2,rear+9.46,3.2,10.2-w)
      for(const x of [-8,-5,-2,1]) add(cube,m.lampGlow,white,x,3.155,w/2,.56,.07,.56)
      tile(9.3,2.94,w/2,.42,.52,w)
      const exit=new THREE.MeshBasicMaterial({map:createTextTexture('安全出口',{height:128,color:'#ffffff'})})
      add(cube,mats.metal,0x136846,9.07,2.93,w/2,.05,.32,1.05)
      add(plane,exit,white,9.035,2.93,w/2,.88,.25,1,-Math.PI/2)
      tile((rear+9.42)/2,8.58,0,9.42-rear,4.96,2*w)
      for(const s of [-1,1]){
        tile(5.94,5.53,s*(10.2+w)/2,6.68,11.06,10.2-w)
        tile(9.76,1.67,s*(w+7)/2,1.08,3.34,7-w)
        obstacle(9.76,s*(w+7)/2,1.08,7-w)
        // 门廊两侧蓝色公告栏。
        add(cube,mats.metal,frame,9.35,1.86,s*8.57,.18,1.64,2.92)
        add(cube,mats.concrete,0xb9d6e1,9.47,1.86,s*8.57,.08,1.48,2.75)
        add(cube,mats.metal,0x22639a,9.52,2.44,s*8.57,.05,.29,2.75)
        for(let j=0;j<8;j++)
          add(cube,mats.concrete,0x768895,9.53,1.32+.116*j,s*8.57,.035,.025,2.36)
      }
      add(cube,mats.concrete,0xab9280,(rear+head)/2,rise/2,-w/2,head-rear,rise,w)
      add(cube,mats.metal,0x332d29,rear+.04,rise+1.34,-w/2,.07,2.68,w)
      for(const z of [-1.95,-.7]){
        add(cube,mats.metal,0x594536,rear+.11,rise+1.22,z,.09,2.43,1.2)
        add(cube,glass,0x27424a,rear+.17,rise+1.58,z,.05,1.28,.98)
      }
      for(let i=0;i<steps;i++){
        const h=(i+1)*riser,x=foot-i*tread
        add(cube,mats.concrete,0xb59886,x-tread/2,h/2,-w/2,tread,h,w)
        add(cube,mats.concrete,0xd4b9a1,x-tread/2+.009,h-.019,-w/2,tread+.018,.038,w)
        add(cube,mats.metal,0x756456,x-.025,h+.003,-w/2,.024,.008,w)
      }
      const rail=new THREE.CylinderGeometry(.032,.032,Math.hypot(run,rise),14)
        .rotateZ(Math.atan2(run,rise))
      for(const s of [-1,1]){
        const z=-w/2+s*(w/2-.14)
        for(const h of [.57,.94]){
          add(rail,mats.metal,frame,foot-run/2,rise/2+h,z,1,1,1)
          add(cube,mats.metal,frame,(head+rear)/2,rise+h,z,head-rear,.055,.055)
        }
        for(let i=0;i<=steps;i+=4)
          add(pipe,mats.metal,frame,foot-i*tread,.49+i*riser,z,.063,.98,.063)
      }
      // 左面三行金字，右面为红底荣誉栏和蓝色公示牌。
      for(const [i,line] of ['富强 民主 文明 和谐','自由 平等 公正 法治','爱国 敬业 诚信 友善'].entries()){
        const map=createTextTexture(line,{height:128,color:'#dab576',stroke:'#71502e'})
        const mat=new THREE.MeshStandardMaterial({map,alphaTest:.4,roughness:.32,metalness:.32})
        add(plane,mat,0xffffff,10.326,2.38-i*.53,4.13,2.69,.5,1,Math.PI/2)
      }
      add(cube,mats.metal,0x95703c,10.37,1.84,-4.28,.13,1.24,2.93)
      add(cube,mats.concrete,0x922126,10.45,1.84,-4.28,.05,1.13,2.83)
      for(let i=0;i<6;i++){
        const z=-3.24-.68*(i%3), y=1.57+Math.floor(i/3)*.54
        add(cube,mats.metal,i%2?0xc2a56e:0xd6ceba,10.5,y,z,.05,.43,.62)
        for(let j=-1;j<=1;j++)
          add(cube,mats.metal,0x62392a,10.53,y+.065*j,z,.014,.017,j?.36:.45)
      }
      add(cube,mats.concrete,0xe7e6d4,10.5,1.84,-5.31,.06,1.05,.65)
      add(cube,mats.metal,0x254977,10.54,2.22,-5.31,.03,.28,.65)
      // 口部铺砖与车道齐平，不盖住贯通的沥青路面。
      add(cube,m.pavers,0xdcd9cd,10.6,.013,0,2.5,.026,14)
    }
    // Local X/Z in metres. Ground-level obstacles use the same coordinates as the mesh.
    function obstacle(x: number, z: number, w: number, d: number) {
      const center = new THREE.Vector3(x, 1, z).add(model.position)
      colliders.push(new THREE.Box3().setFromCenterAndSize(center, new THREE.Vector3(w, 4, d)))
    }
    const ivory = 0xe8e7de, graphite = 0x394143
    if (id === 'teach3') {
      // 01:34. Recess the switchbacks behind the open colonnade along the west wing.
      const front=-3.58, back=-5.88, z0=-44.4, bay=5.1
      for(let i=0;i<=7;i++){
        const z=z0+i*bay
        add(cube,mats.concrete,ivory,front,11.28,z,.5,22.56,.44)
        obstacle(front,z,.5,.44)
      }
      for(let level=1;level<=6;level++){
        const y=level*floor
        add(cube,mats.concrete,ivory,(front+back)/2,y,-26.55,2.65,.34,35.9)
        add(cube,mats.concrete,ivory,front,y-.07,-26.55,.43,.58,35.88)
        if(level===6) continue
        for(let i=0;i<7;i++){
          const z=z0+(i+.5)*bay
          add(plane,mats.bars,0xffffff,front,y+.71,z,bay,1.06,1,Math.PI/2)
          add(cube,mats.metal,graphite,front,y+1.25,z,.09,.085,bay)
        }
      }
      // Two flights per storey with landings, tiled stringers and individual treads.
      for(const start of [-41.85,-16.35]){
        obstacle(back+.15,start+1.6,3.02,5.84)
        for (const z of [start-1.25,start+4.45])
          add(cube,mats.concrete,ivory,back-.95,11,z,.32,22,.34)
        for(let level=0; level<5;level++){
          const y=level*floor
          for(const dir of [1,-1]){
            const x=back+.15+dir*.72
            const base=y+(dir===1?0:floor/2)
            const end=start+(dir===1?3.85:-.65)
            add(cube,mats.concrete,ivory,back+.15,base+floor/2-.11,end,2.94,.22,1.34)
            if (dir === 1) {
              const top = base + floor/2
              add(plane,mats.bars,0xffffff,back+.15,top+.52,end+.64,2.89,1.04,1)
              add(cube,mats.metal,graphite,back+.15,top+1.05,end+.64,2.92,.07,.07)
            }
            for(let k=0;k<11;k++){
              const z=start+1.6+dir*(k-5)*.29, top=base+(k+1)*floor/22
              add(cube,mats.concrete,0xc2c1b8,x,top-.145,z,1.43,.29,.295)
              add(cube,mats.metal,graphite,x+dir*.67,top+.45,z,.036,.96,.036)
            }
            for(const [dy,h,w,mat,color] of [
              [-.19,.29,.17,mats.concrete,ivory],[.99,.067,.067,mats.metal,graphite]
            ] as const){
              add(cube,mat,color,x+dir*.67,base+floor/4+dy,start+1.6,
                w,h,Math.hypot(3.19,floor/2)+.16,0,-dir*Math.atan2(floor/2,3.19))
            }
          }
        }
      }
    }
    if (id === 'dorm5-canteen2') {
      // 01:44. The low base continues between the towers under a trellis.
      add(cube,mats.concrete,ivory,31.28,5.5,0,4.1,11,15.6)
      obstacle(31.28,0,4.1,15.6)
      for(const z of [-6,6]) {
        add(cube,mats.metal,graphite,28.23,13.38,z,10.25,.21,.16)
        for(const x of [24,28,32])
          add(cube,mats.metal,graphite,x,12.17,z,.14,2.55,.14)
      }
      for(let j=0;j<=10;j++)
        add(cube,mats.metal,0x686762,23.5+j*.94,13.55,0,.115,.16,12.55)
      for(let j=0;j<4;j++)
        add(cube,mats.glass,new THREE.Color(.43,0,2),29.78+j,5.2,7.83,.93,6.1,.09)
    }
    finishBatches()
    function finishBatches() {
      for (const { geo, mat, records } of batches.values()) {
        const mesh = new THREE.InstancedMesh(geo, mat, records.length)
        records.forEach(([matrix, color], i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, color)
        })
        mesh.castShadow = mat !== mats.runoff && mat !== mats.glass && mat !== mats.bars
        mesh.receiveShadow = true
        model.add(mesh)
      }
    }
  }
}
