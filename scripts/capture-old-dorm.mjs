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
    window.__campusExperience.scene.getObjectByName('blender-dorm1'),null,{timeout:120000})
  await page.evaluate(async()=>{
    const e=window.__campusExperience
    e.renderer.setAnimationLoop(null)
    for(const id of ['dorm1','dorm2','dorm3']){
      const {x,z,y:base}=e.scene.getObjectByName('blender-'+id).position
      for(const dx of [-.65,0,.65]){
        for(let dz=19;dz>=6;dz-=.15)
          if(!e.controls.canOccupy(x-dz,z+dx,base)) throw Error(id+' gate blocked '+[dx,dz])
      }
      const width=5.78
      for(const direction of [-1,1]){
        let u=0,v=6,h=base
        function walk(a,b,expected){
          const count=Math.max(1,Math.ceil(Math.hypot(a-u,b-v)/.13))
          for(let i=count;i>0;i--){
            u+=(a-u)/i
            v+=(b-v)/i
            const xx=x-v,zz=z+u
            if(!e.controls.canOccupy(xx,zz,h)) throw Error('Blocked '+[id,u,v,h])
            h=e.controls.groundAt(xx,zz,h)
          }
          if(Math.abs(h-base-expected)>.05) throw Error('Height mismatch '+[id,u,v,h,expected])
        }
        let a=direction
        walk(a*4.51,6,0)
        walk(a*4.51,1.0,0)
        for(let k=0;k<7;k++){
          walk(0,1.0,(k+.5)*3.2)
          walk(0,-1.0,(k+.5)*3.2)
          a=-a
          walk(a*(width+.85),-1.0,(k+1)*3.2)
          walk(a*(width+.85),7,(k+1)*3.2)
          walk(a*(width+.85),1.0,(k+1)*3.2)
        }
        for(let k=7;k>0;k--){
          walk(a*(width+.85),-1.0,k*3.2)
          walk(0,-1.0,(k-.5)*3.2)
          walk(0,1.0,(k-.5)*3.2)
          a=-a
          walk(a*(width+.85),1.0,(k-1)*3.2)
        }
      }
      if(e.controls.canOccupy(x-12.25,z+1.7,base)) throw Error(id+' missing gate collision')
      if(e.controls.canOccupy(x-13.9,z+2.8,base)) throw Error('Window collision missing')
      if(!e.controls.canOccupy(x-13.9,z+1.6,base)) throw Error('Gate not recessed')
    }
  })
  for(const view of [
    ['old-dorm-stairs',4.76,4.9,1.09,.5,5.35,.62,71],
    ['old-dorm-landing',0,6.5,1.54,0,6.98,-.4,99],
    ['old-dorm-aerial',42,52,45,0,11,0,39],
    ['old-dorm-balconies',-35,2,30,-16,12,4,53],
    ['old-dorm-gate',.23,1.53,17.2,0,1.54,12,40],
    ['old-dorm-recess',2.56,1.5,18,-.75,1.52,12.53,51],
    ['old-dorm-top',0,72,.01,0,0,0,59],
    ['old-dorm-court',0,10,10,1,15,2,86],
    ['old-dorm-front',0,2,49,0,13,7,49]
  ]){
    const png=await page.evaluate(([,x,y,z,u,v,w,fov])=>{
      const e=window.__campusExperience
      const c=e.camera.clone(), o=e.scene.getObjectByName('blender-dorm1').position
      if(y===72){
        c.position.set(o.x,y,o.z+.01)
        c.lookAt(o.x,0,o.z)
      }else{
        c.position.set(o.x-z,y,o.z+x)
        c.lookAt(o.x-w,v,o.z+u)
      }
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




