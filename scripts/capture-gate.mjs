import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import { createServer } from 'vite'
import fs from 'node:fs'
const server = await createServer({server:{host:'127.0.0.1',port:5197,hmr:false}})
await server.listen()
const browser = await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  page.on('pageerror',console.error)
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.goto(server.resolvedUrls.local[0],{timeout:90000})
  await page.waitForFunction(()=>window.__campusExperience?.ready &&
    window.__campusExperience.scene.getObjectByName('blender-seGate'),null,{timeout:120000})
  await page.evaluate(()=>{
    const e=window.__campusExperience
    e.renderer.setAnimationLoop(null)
    const {x,z}=e.scene.getObjectByName('blender-seGate').position
    const length=32.64, halfWidth=9.86
    // The retracted gate occupies the west edge only at the threshold.
    if(e.controls.canOccupy(x-5,z+.4,0)) throw Error('Missing retracted gate collider')
    for (const dx of [-5,-4,-3,0,1.5,5.35,5.95,6.42]) {
      for(let dz=-length-4;dz<20;dz+=.2) {
        if(dx===-5 && dz>-.19 && dz<1.01) continue
        if(!e.controls.canOccupy(x+dx,z+dz,0)) throw Error('Gate passage blocked at '+[dx,dz])
      }
    }
    for (let dx=8;dx<13.5;dx+=.15)
      if(e.controls.canOccupy(x+dx,z,0)) throw Error('Unintended right-side gap at '+dx)
    for(const side of [-1,1]) {
      for(let dz=-length;dz<0;dz+=.2)
        if(e.controls.canOccupy(x+side*halfWidth,z+dz,0)) throw Error('Open perimeter at '+[side,dz])
    }
  })
  for(const view of [
    ['gate-approach',0,17,-58.44,0,2,-15,48],
    ['gate-plan',0,64,-16.32,0,0,-16.33,40],
    ['gate-inside',0,1.7,-47.44,0,3.1,0,59],
    ['gate-inbound',-1.7,1.7,-3,0,2.1,-38,66],
    ['gate',-8,1.72,25,-1,4.65,0,47],
    ['gate-guardhouse',1.3,1.65,10.6,9.45,2.62,.65,43],
    ['gate-lane',.5,1.7,.7,7.7,2.56,0,51],
    ['gate-pylon',-5.6,1.7,11.7,-9.7,3.67,0,49],
    ['gate-front',0,1.7,27,0,5.5,0,46]
  ]){
    const png=await page.evaluate(([,x,y,z,u,v,w,fov])=>{
      const e=window.__campusExperience
      const c=e.camera.clone(), o=e.scene.getObjectByName('blender-seGate').position
      c.position.set(o.x+x,y,o.z+z)
      c.lookAt(o.x+u,v,o.z+w)
      c.fov=fov
      c.updateProjectionMatrix()
      e.renderer.render(e.scene,c)
      return e.renderer.domElement.toDataURL()
    },view)
    fs.writeFileSync('docs/screenshots/'+view[0]+'.png',Buffer.from(png.split(',')[1],'base64'))
    console.log(view[0])
  }
} finally {
  await browser.close()
  await server.close()
}
