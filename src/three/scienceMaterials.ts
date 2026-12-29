import * as THREE from 'three'

// Use the campus probe's four 118° views. World-space reflected direction
// keeps the skyline continuous across mullions and the curved lecture hall.
export function scienceGlass(probe: THREE.Texture) {
  const mat = new THREE.MeshStandardMaterial({roughness:.19,metalness:.28})
  mat.onBeforeCompile = shader => {
    shader.uniforms.campusProbe = {value:probe}
    shader.fragmentShader = 'uniform sampler2D campusProbe;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float wide = step(abs(ray.z),abs(ray.x));
      float dir = mix(ray.z,ray.x,wide);
      vec2 slot = vec2(wide,step(0.,dir));
      vec2 lens = vec2(mix(-ray.x,ray.z,wide)*sign(dir),ray.y)/max(abs(dir),.001);
      vec2 st = clamp(.5+.30*lens,.005,.995);
      vec3 mirror = texture2D(campusProbe,(slot+st)*.5).rgb;
      float edge = pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
      float rim = min(min(vPane.x,vPane.y),min(1.-vPane.x,1.-vPane.y));
      float seal = smoothstep(0.,.032,rim);
      diffuseColor.rgb *= (.49+.22*vPane.y)*(.46+.54*seal);
      totalEmissiveRadiance += mirror*vec3(.45,.73,1.)*(.32+.4*edge)*seal;
      `)
    shader.vertexShader='varying vec2 vPane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vPane = uv;')
    shader.fragmentShader='varying vec2 vPane;\n'+shader.fragmentShader
  }
  return mat
}

export function scienceTile(source:THREE.MeshStandardMaterial) {
  const mat=source.clone()
  mat.roughness=.58
  mat.bumpScale=.055
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 facadePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n facadePoint=(instanceMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 facadePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float h=facadePoint.y;
      float u=facadePoint.z+facadePoint.x;
      float runoff=.5+.21*sin(6.7*u+.1*h)+.16*sin(19.4*u)+.13*sin(48.5*u+.2*sin(h));
      float coping=facadePoint.x>10.7?10.93:21.03;
      float grime=exp(-abs(coping-h)*1.85)*(.19+.24*runoff)+.28*exp(-h*1.7);
      float shade=.99-.05*runoff-.028*sin(.77*u+.38*h)-grime;
      if(facadePoint.x<10.7 && h>3.2 && h<21.04){
        float margin=2.11-abs(mod(facadePoint.z+2.95,5.9)-2.95);
        shade-=.13*exp(-abs(margin)*5.)*runoff;
      }
      diffuseColor.rgb *= vec3(shade,shade,shade+.018);
    `)
  }
  return mat
}
