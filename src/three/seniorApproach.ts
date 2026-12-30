import * as THREE from 'three'
import { mapToWorld, rectToWorld } from '../data/campus'
import { SENIOR_DECKS, SENIOR_RAMP, SENIOR_STAIRS, SENIOR_Y } from '../data/terrain'
import { boxGeometryWorldUV, planeGeometryWorldUV } from './geometry'
import type { Materials } from './materials'
import { mulberry32 } from './textures'

// Pale rectangular granite paving, with the same scale and joint positions across deck seams.
function courtyardStone(source: THREE.MeshStandardMaterial) {
  const stone = source.clone()
  stone.color.setHex(0xc7d7ea)
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 pavement;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      pavement=(modelMatrix*vec4(position,1.)).xz;
    `,
      )
    shader.fragmentShader =
      'varying vec2 pavement;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 cell=pavement/vec2(.6,.4);
      float tone=fract(sin(dot(floor(cell),vec2(19.37,71.97)))*3123.8);
      vec2 distanceToEdge=min(fract(cell),1.-fract(cell));
      vec2 joint=smoothstep(vec2(.001),vec2(.009)+fwidth(cell),distanceToEdge);
      float stripe=step(.975,fract((pavement.y+1.2)/6.4));
      diffuseColor.rgb*= (.84+.2*tone)*(.54+.46*joint.x*joint.y)*(1.-stripe*.29);
    `,
      )
  }
  return stone
}

export function buildSeniorApproach(group: THREE.Group, colliders: THREE.Box3[], m: Materials) {
  const ramp = rectToWorld(SENIOR_RAMP),
    stairs = rectToWorld(SENIOR_STAIRS)
  const high = SENIOR_Y
  const rng = mulberry32(162324)
  const paving = courtyardStone(m.stone)
  const rail = new THREE.MeshStandardMaterial({ color: 0x323c3b, metalness: 0.54, roughness: 0.43 })
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    scale = 1,
  ) {
    const mesh = new THREE.Mesh(boxGeometryWorldUV(w, h, d, scale), mat)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  function block(x: number, z: number, w: number, d: number) {
    colliders.push(
      new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, high/2+1, z), new THREE.Vector3(w, high+2, d)),
    )
  }
  for (const rect of SENIOR_DECKS) {
    const r = rectToWorld(rect)
    box(r.cx, high / 2, r.cz, r.w, high, r.d, m.stone, 2)
    box(r.cx, high + 0.005, r.cz, r.w, 0.01, r.d, paving, 2)
  }
  // The south entrance already has two shallow Blender steps on the landing.
  const risers=Math.round(high/.14)
  for (let i = 0; i < risers; i++) {
    const h = (high * (i + 1)) / risers
    box(stairs.cx, h / 2, stairs.maxZ - ((i + 0.5) * stairs.d) / risers, stairs.w, h, stairs.d / risers, m.stone, 2)
  }

  // A rigid inclined plane with world-scale UVs. The walk height uses the same endpoints.
  const run = Math.hypot(ramp.w, high)
  const angle = Math.atan2(high, ramp.w)
  // The wall shadow and darkened tile joints taper away near the upper landing.
  const bricks = m.pavers.clone()
  bricks.color.setHex(0xbac7d2)
  bricks.onBeforeCompile = (shader) => {
    shader.uniforms.rampDims = { value: new THREE.Vector2(run, ramp.d) }
    shader.vertexShader =
      'varying vec2 slopeXY;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      slopeXY=position.xy;
    `,
      )
    shader.fragmentShader =
      'varying vec2 slopeXY;uniform vec2 rampDims;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float margin=max(0.,rampDims.y*.5-abs(slopeXY.y));
      float depth=clamp(.5+slopeXY.x/rampDims.x,0.,1.);
      float ao=1.-(.36+.53*depth)*exp(-margin*3.);
      diffuseColor.rgb*=ao;
    `,
      )
  }
  const deck = new THREE.Mesh(planeGeometryWorldUV(run, ramp.d, 2.1), bricks)
  deck.name = 'clinic-to-teach3'
  deck.rotation.set(-Math.PI / 2, 0, -angle, 'ZXY')
  deck.position.set(ramp.cx, high / 2 + 0.011, ramp.cz)
  deck.receiveShadow = true
  group.add(deck)
  const instances = new Map<THREE.Material, THREE.Matrix4[]>()
  const obj = new THREE.Object3D()
  function trim(x: number, y: number, z: number, w: number, h: number, d: number, mat = rail, slope = 0) {
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(0, 0, slope)
    obj.updateMatrix()
    if (!instances.has(mat)) instances.set(mat, [])
    instances.get(mat)!.push(obj.matrix.clone())
  }

  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(), m.leafB, 2 * 105 * 6)
  let index = 0
  for (const side of [-1, 1]) {
    const edge = ramp.cz + (side * ramp.d) / 2
    const z = edge + side * 0.13
    // IMG_20230605_162324: horizontal top course, small white tiles and dark steel balusters.
    const top = high + 0.21
    const wall = box(ramp.cx, top / 2, z, ramp.w, top, 0.26, m.tile)
    const verts = wall.geometry.attributes.position
    const tones = []
    for (let i = 0; i < verts.count; i++) {
      const t = verts.getY(i) > 0 ? 0.98 : 0.46
      tones.push(t, t, t * 0.97)
    }
    wall.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3))
    const tiles = m.tile.clone()
    tiles.vertexColors = true
    wall.material = tiles
    box(ramp.cx, top + 0.028, z, ramp.w + 0.05, 0.056, 0.31, m.slabConcrete)
    box(ramp.cx, high / 2, edge + side * 1.36, ramp.w, high, 2.2, m.tile)
    box(ramp.cx, high + 0.045, edge + side * 1.36, ramp.w, 0.09, 2.2, m.grass, 2.6)
    block(ramp.cx, edge + side * 1.23, ramp.w, 2.46)
    trim(ramp.cx, top + 0.98, z, ramp.w, 0.066, 0.074)
    trim(ramp.cx, top + 0.155, z, ramp.w, 0.041, 0.043)
    const bays = 14
    for (let i = 0; i <= bays * 10; i++) {
      const x = ramp.minX + (i * ramp.w) / (bays * 10)
      const post = i % 10 === 0
      trim(x, top + (post ? 0.52 : 0.57), z, post ? 0.06 : 0.022, post ? 0.95 : 0.81, post ? 0.06 : 0.022)
      if (post) trim(x, top + 0.078, z, 0.124, 0.046, 0.12)
    }
    // Narrow drainage channels at the foot of the walls.
    trim(ramp.cx, high / 2 + 0.017, edge - side * 0.096, run, 0.012, 0.18, m.steelDark, -angle)
    trim(ramp.cx, high / 2 + 0.025, edge - side * 0.194, run, 0.02, 0.036, m.stone, -angle)
    for (let i = 0; i < 105; i++) {
      const x = ramp.minX + ((i + 0.5) * ramp.w) / 105
      for (let j = 0; j < 6; j++) {
        const size = 0.45 + rng() * 0.55
        obj.position.set(
          x + (rng() - 0.5) * 0.38,
          high + 0.23 + rng() * 0.42,
          edge + side * (0.6 + 1.29 * rng()),
        )
        obj.scale.set(size, size, 1)
        obj.rotation.set(rng() - 0.5, rng() * Math.PI, rng() - 0.5)
        obj.updateMatrix()
        leaves.setMatrixAt(index, obj.matrix)
        leaves.setColorAt(index++, new THREE.Color().setHSL(0.19 + rng() * 0.08, 0.38, 0.32 + rng() * 0.35))
      }
    }
    // Campus path lights stand outside the clear walkway at the top of the ramp.
    const poleX = ramp.minX - 1.5,
      poleZ = edge + side * 0.65
    trim(poleX, high + 2.65, poleZ, 0.092, 5.3, 0.092, m.slabConcrete)
    trim(poleX, high + 0.22, poleZ, 0.18, 0.44, 0.18)
    trim(poleX, high + 5.27, poleZ - side * 0.37, 0.115, 0.098, 0.82, m.steelLight)
    trim(poleX, high + 5.18, poleZ - side * 0.65, 0.25, 0.1, 0.69, m.lampGlow)
    block(poleX, poleZ, 0.23, 0.23)
  }
  leaves.castShadow = leaves.receiveShadow = true
  group.add(leaves)
  // Transverse drain on level ground just before the incline.
  trim(ramp.maxX + 0.19, 0.027, ramp.cz, 0.28, 0.015, ramp.d, m.steelDark)
  for (let i = 0; i < 76; i++)
    trim(ramp.maxX + 0.19, 0.039, ramp.minZ + ((i + 0.5) * ramp.d) / 76, 0.25, 0.012, 0.028, m.steelLight)
  for (const [mat, matrices] of instances) {
    const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, matrices.length)
    matrices.forEach((matrix, i) => parts.setMatrixAt(i, matrix))
    parts.castShadow = parts.receiveShadow = true
    group.add(parts)
  }
}
