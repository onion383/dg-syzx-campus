import * as THREE from 'three'
import { mulberry32 } from './textures'

// The view ray intersects a virtual room behind each pane. Door and transom
// edges stay on the glass while the blind and the back wall move independently.
export function createGlazing(probe: THREE.Texture) {
  const mat = new THREE.MeshStandardMaterial({
    map: probe,
    color: 0xffffff,
    metalness: 0.23,
    roughness: 0.16,
    envMapIntensity: 1.05,
  })
  mat.onBeforeCompile = (shader) => {
    const vars = 'varying vec3 paneView; varying vec3 paneData; varying vec2 paneUV; varying vec4 probeUV;\n'
    shader.vertexShader =
      vars +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 p = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz;
      vec3 v = cameraPosition - p;
      vec3 axis = normalize(instanceMatrix[0].xyz);
      paneView = vec3(dot(v,axis),v.y,dot(v,normalize(instanceMatrix[2].xyz)));
      paneData = instanceColor;
      paneUV = position.xy + .5;
      vec3 n = normalize(instanceMatrix[2].xyz);
      vec3 local = (instanceMatrix*vec4(position,1.)).xyz;
      probeUV = vec4(dot(local,axis),local.y-5.,abs(n.x),step(-.5,n.x+n.z));
    `,
      )
    shader.fragmentShader =
      vars +
      shader.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <color_fragment>',
        `
      vec2 q = paneUV;
      float seed = paneData.r;
      float isDoor = min(1.,paneData.b);
      vec2 ray = -paneView.xy / max(.08,abs(paneView.z));
      // Project the reflected ray onto a proxy plane 30 m past the facade.
      // Captures look outwards, hence the reversed horizontal texture axis.
      vec2 lens = .5 + vec2(-.30,.30)*(ray+probeUV.xy/30.);
      float cutoff = 1.-smoothstep(.39,.51,max(abs(lens.x-.5),abs(lens.y-.5)));
      vec3 reflected = texture2D(map,(probeUV.zw+clamp(lens,.018,.982))*.5).rgb;
      ray *= vec2(mix(1.,.44,isDoor),.66);
      vec2 start = vec2(.34,.24) + q*vec2(.32,.51);
      vec2 hit = (step(vec2(0.),ray)-start)/(ray+vec2(.00001));
      float depth = min(min(hit.x,hit.y),1.);
      vec2 wall = start + depth*ray;
      vec2 within = fract(wall*vec2(5.,3.));
      float pane = step(.08,within.x)*step(.12,within.y);
      vec3 room = mix(vec3(.035,.054,.059),vec3(.135,.166,.157),seed);
      room *= .46 + .54*depth;
      // Far windows, sill, desks, ceiling strip lights
      if(depth>.999 && wall.y>.31 && wall.y<.79) {
        room += pane*vec3(.11,.165,.17)*(.35+seed);
      }
      if(wall.y<.29) room *= .46;
      if(wall.y>.998) {
        float lamp = step(.92,fract(depth*3.))*step(.36,fract(wall.x*3.));
        room += lamp*vec3(.98,.92,.76)*step(.58,seed);
      }
      vec2 blind = q + .095*ray;
      float fold = sin(blind.x*73.+seed*22.)*.5+.5;
      float edge = min(blind.x,1.-blind.x);
      float width = mix(.025+.19*seed,.31+.25*seed,paneData.g)*(1.-isDoor);
      float fabric = 1.-smoothstep(width-.008,width+.008,edge+.027*sin(blind.y*4.));
      vec3 cloth = mix(vec3(.105,.18,.165),vec3(.41,.345,.25),step(.43,seed));
      room = mix(room,cloth*(.47+.53*fold)*(.68+.32*q.y),fabric);
      if(seed>.81 && isDoor<.5 && blind.y>1.-(seed-.8)*3.3){
        room = vec3(.27,.29,.275)*(.63+.37*smoothstep(.03,.29,fract(blind.y*46.)));
      }
      // Cooler reflected sky at a grazing angle, dark seals around the perimeter.
      float fresnel = pow(1.-abs(normalize(paneView).z),3.);
      vec2 rim = min(q,1.-q);
      float seal = smoothstep(.009,.023,min(rim.x,rim.y));
      vec3 tint = mix(vec3(.64,.83,.91),vec3(.91,.95,.89),seed);
      diffuseColor.rgb = (room*tint+vec3(.025,.05,.068)*(.3+q.y+fresnel))*mix(.12,1.,seal);
      diffuseColor.rgb *= .69+.31*smoothstep(.0,.18,rim.y);
      if(paneData.b>1.5) diffuseColor.rgb = vec3(.025,.16,.12)*(.57+seed*.51+q.y*.23);
      totalEmissiveRadiance += reflected * cutoff * (.23+.26*fresnel) * seal;
    `,
      )
  }
  return mat
}

// Vary weathering at building scale independently of the small ceramic tile UVs.
export function finishWall(source: THREE.MeshStandardMaterial, storey: number, corridor: boolean, start = 0) {
  const mat = source.clone()
  mat.customProgramCacheKey = () => 'facade-weather'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.floorData = { value: new THREE.Vector3(storey, corridor ? 1 : 0, start) }
    shader.vertexShader =
      'varying vec3 wallPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      wallPoint = position;
    `,
      )
    shader.fragmentShader =
      'varying vec3 wallPoint; uniform vec3 floorData;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float u = wallPoint.x+wallPoint.z;
      float y = wallPoint.y;
      float t = fract((y-floorData.z+.025)/floorData.x);
      float streak = .5+.24*sin(36.*u+.56*sin(y))+.18*sin(11.2*u)+.08*sin(87.3*u);
      float shade = .97+.025*sin(u*.65+y*.27)+.022*sin(4.15*u);
      shade *= 1.-(.26+streak*.22)*exp(-max(y,0.)*.96);
      float occlusion = .45*exp(-t*8.)+.76*exp(-(1.-t)*4.4)+.11;
      if(y>floorData.z) shade *= 1.-mix(.18,1.,floorData.y)*occlusion;
      shade *= 1.-(.18*streak+.04)*exp(-t*6.);
      diffuseColor.rgb *= vec3(shade,shade,shade*(1.+.08*(1.-shade)));
    `,
      )
  }
  return mat
}

function paintMap(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  draw(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function facadeMaterials() {
  const condenser = paintMap((c) => {
    c.fillStyle = '#cacbc3'
    c.fillRect(0, 0, 512, 320)
    c.fillStyle = '#414949'
    c.beginPath()
    c.arc(167, 160, 132, 0, Math.PI * 2)
    c.fill()
    c.translate(167, 160)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      c.fillStyle = '#171f23'
      c.fill(new Path2D('M0 0 Q-84 -100 0 -118 Q80 -107 0 0'))
    }
    c.strokeStyle = '#bdc4c1'
    c.lineWidth = 3
    for (let r = 21; r <= 132; r += 8) {
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.stroke()
    }
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6)
      c.fillStyle = '#b9b9b6'
      c.fillRect(-2, 0, 4, 133)
    }
    c.fillStyle = '#858f91'
    c.fillRect(161, -152, 3, 304)
    c.fillStyle = '#617781'
    c.fillRect(199, -118, 104, 26)
    for (let i = 0; i < 16; i++) c.fillRect(194, 12 + i * 6, 106, 2)
  })
  const rail = paintMap((c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = '#384449'
      c.fillRect(i * 64, 0, 12, 320)
      c.fillStyle = '#879397'
      c.fillRect(i * 64, 0, 3, 320)
    }
  })
  rail.wrapS = THREE.RepeatWrapping
  const bars = new THREE.MeshStandardMaterial({
    map: rail,
    side: THREE.DoubleSide,
    alphaTest: 0.28,
    roughness: 0.43,
    metalness: 0.4,
  })
  bars.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vMapUv.x *= floor(length(instanceMatrix[0].xyz)/1.18+.5);
    `,
    )
  }
  const rain = paintMap((c) => {
    const rng = mulberry32(98)
    const g = c.createLinearGradient(0, 0, 0, 320)
    g.addColorStop(0, 'rgba(0,0,0,.56)')
    g.addColorStop(0.4, 'rgba(0,0,0,.12)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 320)
    for (let i = 0; i < 145; i++) {
      c.globalAlpha = rng() * 0.29
      c.fillRect(rng() * 512, 0, rng() * 9, rng() * 310)
    }
  })
  return {
    bars,
    ac: new THREE.MeshStandardMaterial({ map: condenser, roughness: 0.65 }),
    runoff: new THREE.MeshBasicMaterial({ map: rain, transparent: true, depthWrite: false }),
    concrete: new THREE.MeshStandardMaterial({ roughness: 0.79 }),
    metal: new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.37 }),
  }
}
