import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import { createServer } from 'vite'
import fs from 'node:fs'
const server = await createServer({server:{host:'127.0.0.1',port:5197,hmr:false}})
await server.listen()
const browser = await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(server.resolvedUrls.local[0],{timeout:90000})
  await page.waitForFunction(()=>window.__campusExperience?.ready &&
    window.__campusExperience.scene.getObjectByName('blender-bigsteps'),null,{timeout:120000})
  await page.evaluate(async()=>{
    const e=window.__campusExperience
    e.renderer.setAnimationLoop(null)
    if(e.scene.getObjectByName('science-step-edges')?.count!==112) throw Error('Expected 56 steps on each side')
    const {x,z} = e.scene.getObjectByName('blender-bigsteps').position
    const {scienceSection}=await import('/src/data/terrain.ts')
    for(const offset of [-1,0,1]){
      const points=[]
      for(let d=-89;d<=89;d+=.25){
        const {inner,outer,height}=scienceSection(Math.abs(d))
        points.push([x+((inner+outer)/2-377.5)*.34+offset,z+d*.34,height])
      }
      let h=0
      for(const [xx,zz,height] of points.concat(points.slice().reverse())){
        if(!e.controls.canOccupy(xx,zz,h)) throw Error('Drive blocked at '+[xx-x,zz-z,h])
        h=e.controls.groundAt(xx,zz)
        if(Math.abs(h-height)>.01) throw Error('Carriageway height mismatch')
      }
    }
    let h=7.84
    for(let dx=14;dx>=3.2;dx-=.1){
      if(!e.controls.canOccupy(x+dx,z,h)) throw Error('Lobby blocked '+dx)
      h=e.controls.groundAt(x+dx,z)
    }
    if(Math.abs(h-10.84)>.001) throw Error('Lobby landing')
    for(const dz of [-2,2]) {
      let ground=0
      for(const dir of [-1,1]){
        for(let i=0;i<=240;i++){
          const dx=dir<0?39-28*i/240:11+28*i/240
          if(!e.controls.canOccupy(x+dx,z+dz,ground)) throw Error('Stairs blocked at '+[dx,dz])
          ground=e.controls.groundAt(x+dx,z+dz)
        }
        if(Math.abs(ground-(dir<0?7.84:0))>.001) throw Error('Unexpected terrace height '+ground)
      }
    }
  })
  for(const view of [
    ['science-lobby',19.5,9.45,0,8,9.48,0,50],
    ['science-through',13.7,9.5,13,13.7,9.5,-6,64],
    ['science-roads',75,54,0,12,6,0,48],
    ['science-drive',35,2.5,32,21,9,5,64],
    ['science-front',65,2.4,0,10,14.8,0,39],
    ['science-aerial',63,46,47,7,15,0,41],
    ['science-entry',48,4,1,19,9,0,44]
  ]){
    const png=await page.evaluate(([,x,y,z,u,v,w,fov])=>{
      const e=window.__campusExperience
      const c=e.camera.clone(), o=e.scene.getObjectByName('blender-bigsteps').position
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
  if(errors.length) throw Error(errors.join('\n'))
  console.log('Rendering and routes OK')
} finally {
  await browser.close()
  await server.close()
}


