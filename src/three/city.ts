import * as THREE from 'three'
import { boundary, mapToWorld, playerLimitPx } from '../data/campus'
import { mulberry32 } from './textures'

interface CityRect {
  x: number
  y: number
  w: number
  h: number
}

function inside(rect: CityRect, px: number, py: number): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h
}

/**
 * 校园外围的城市低模背景：航拍图里学校被密集的城市包围。
 * 这里只做体量，不做门窗细节；全部用一个 InstancedMesh，位于玩家可达范围之外，不参与碰撞。
 */
export function buildCityBackdrop(root: THREE.Group, colliders: THREE.Box3[]): void {
  const rng = mulberry32(20260102)
  const excluded: CityRect = {
    x: playerLimitPx.x0 - 38,
    y: playerLimitPx.y0 - 38,
    w: playerLimitPx.x1 - playerLimitPx.x0 + 76,
    h: playerLimitPx.y1 - playerLimitPx.y0 + 76,
  }
  // 北门/西北门外的主要道路留空
  const roadGaps: CityRect[] = [
    { x: 606, y: -280, w: 62, h: 300 },
    { x: 92, y: -280, w: 62, h: 320 },
    { x: 470, y: 1270, w: 88, h: 300 },
  ]
  const palette = [0xd8d4cb, 0xc9c4ba, 0xb8b4ab, 0xa6a5a1, 0xe2dcd1, 0x9a9b98, 0xcdbda8]
  const gridStep = 54
  const items: Array<{
    x: number
    z: number
    w: number
    h: number
    d: number
    color: THREE.Color
  }> = []

  for (let py = -250; py <= 1520; py += gridStep) {
    for (let px = -250; px <= 1560; px += gridStep) {
      if (rng() < 0.14) continue
      const cx = px + gridStep / 2 + (rng() - 0.5) * 12
      const cy = py + gridStep / 2 + (rng() - 0.5) * 12
      if (inside(excluded, cx, cy)) continue
      if (roadGaps.some((gap) => inside(gap, cx, cy))) continue
      const towerChance = 0.09 + (py < 250 || px > 1220 ? 0.04 : 0)
      const isTower = rng() < towerChance
      const widthPx = isTower ? 22 + rng() * 14 : 18 + rng() * 22
      const depthPx = isTower ? 22 + rng() * 14 : 18 + rng() * 22
      const height = isTower ? 38 + rng() * 48 : 8 + rng() * 18
      // 避免建筑体量压到校园/玩家可达范围
      if (
        cx + widthPx / 2 > excluded.x &&
        cx - widthPx / 2 < excluded.x + excluded.w &&
        cy + depthPx / 2 > excluded.y &&
        cy - depthPx / 2 < excluded.y + excluded.h
      ) {
        continue
      }
      // The track looks onto a continuous row of low-rise residential blocks.
      if (cx > 1236 && cy > 502 && cy < 1240 && (cx < 1320 || isTower)) continue
      const world = mapToWorld(cx, cy)
      const color = new THREE.Color(palette[Math.floor(rng() * palette.length)])
      color.offsetHSL(0, 0, (rng() - 0.5) * 0.08)
      items.push({
        x: world.x,
        z: world.z,
        w: widthPx * 0.34,
        h: height,
        d: depthPx * 0.34,
        color,
      })
    }
  }

  const rowRng = mulberry32(714959)
  const colors = [0xc78769,0xd2ab91,0xe3d2af,0xd09478,0xb57859,0xcab9a4]
  for (let z=-41; z<192;) {
    const d=8+rowRng()*7, w=12+rowRng()*4, h=(4+Math.floor(rowRng()*4))*3.05
    const x=mapToWorld(1262,863).x+rowRng()*3
    const color=new THREE.Color(colors[Math.floor(rowRng()*colors.length)])
    items.push({x,z,w,d,h,color})
    items.push({x:x+1,z:z+1,w:w*.42,d:d*.55,h:h+2.7,color:color.clone().multiplyScalar(.88)})
    z+=d+1.1+rowRng()*1.3
  }
  // 东北缺角沿用校外住宅背景，保留靠近两道校墙的街巷。
  const blockRandom = mulberry32(814581)
  for (let py=boundary.fieldNorth-44; py>boundary.y0+20; py-=57) {
    for (let px=boundary.dormEast+47; px<boundary.fieldEast; px+=54) {
      const {x,z} = mapToWorld(px+blockRandom()*6, py+blockRandom()*4)
      const w=11+blockRandom()*4, d=10+blockRandom()*4
      const h=(3+Math.floor(blockRandom()*4))*3.1
      const color=new THREE.Color(colors[Math.floor(blockRandom()*colors.length)])
      items.push({x,z,w,d,h,color})
      items.push({x:x-1,z:z+1,w:w*.42,d:d*.5,h:h+2.4,color:color.clone().multiplyScalar(.89)})
      colliders.push(new THREE.Box3(new THREE.Vector3(x-w/2,0,z-d/2),new THREE.Vector3(x+w/2,h,z+d/2)))
    }
  }
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: 0.02,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 cityCoords;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float span = abs(normal.x)>.5 ? instanceMatrix[2].z : instanceMatrix[0].x;
      cityCoords = vec3(uv*max(vec2(1.),floor(vec2(span/2.6,instanceMatrix[1].y/3.15))),abs(normal.y));
    `,
      )
    shader.fragmentShader =
      'varying vec3 cityCoords;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 bay=fract(cityCoords.xy);
      vec2 edge=max(fwidth(cityCoords.xy),vec2(.001));
      float r=fract(sin(dot(floor(cityCoords.xy),vec2(31.6,11.9)))*491.5);
      vec2 mask=1.-smoothstep(vec2(.31,.29)-edge*.5,vec2(.31,.29)+edge*.5,abs(bay-.5));
      float windowMask=mask.x*mask.y*(1.-cityCoords.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.11,.145)+r*.092,windowMask);
      diffuseColor.rgb*=.79+.21*smoothstep(.0,.19,bay.y);
    `,
      )
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, items.length)
  const dummy = new THREE.Object3D()
  items.forEach((item, index) => {
    dummy.position.set(item.x, item.h / 2, item.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(item.w, item.h, item.d)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
    mesh.setColorAt(index, item.color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.name = 'city-backdrop'
  root.add(mesh)
}
