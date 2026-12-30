// Renders verification views of the phase II and III teaching wings. Run: node scripts/capture-teaching.mjs
import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5199, strictPort: false, hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
const out = 'docs/screenshots/teaching'
fs.mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (error) => console.log('[pageerror]', error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('[console]', message.text())
  })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__campusExperience?.ready, null, { timeout: 90000 })
  await page.waitForFunction(
    () =>
      window.__campusExperience.scene
        .getObjectByName('campus')
        ?.children.some((child) => child.name === 'blender-teach1'),
    null,
    { timeout: 120000 },
  )
  await page.evaluate(() => {
    document.querySelector('.gate')?.setAttribute('style', 'display:none')
    document.querySelector('.hud')?.setAttribute('style', 'display:none')
    document.querySelector('.vignette')?.setAttribute('style', 'display:none')
    window.__campusExperience.renderer.setAnimationLoop(null)
  })

  console.log(await page.evaluate(()=>{
    const e=window.__campusExperience
    const c=e.controls
    const walk=(x,z,yaw,count)=>{
      c.teleport((x-640)*.34,(z-650)*.34,yaw,0)
      c.locked=true
      c.keys.add('KeyW')
      for(let i=0;i<count;i++) c.update(.016)
      c.keys.clear()
      c.locked=false
      const p=e.camera.position
      return [p.x/.34+640,p.z/.34+650,p.y]
    }
    const cross=walk(258,1045,Math.PI/2,395)
    const slope=walk(445,1036,Math.PI/2,535)
    if(cross[0]>175 || slope[0]>350 || [cross,slope].some(p=>Math.abs(p[2]-8.84)>.05))
      throw Error('Blocked courtyard or approach: '+JSON.stringify({cross,slope}))
    return {cross,slope}
  }))
  for (const [name, pos, target, fov] of [
    ['phase3',[171,41,1048],[171,0,1047.9],44],
    ['arrival',[342,14,985],[222,9,1049],52],
    ['phase2',[272,5,969],[284,11,1073],45],
    ['bridge',[317,3,1023],[214,10,1019],50],
    ['inner',[204,2.6,1024],[157,10.6,1063],64],
    ['gallery',[167,8,1044],[211,10,1046],72],
    ['above',[231,89,1032],[231,0,1031],47],
    ['stage',[296,2.6,982],[356,5.66,958],42],
  ]) {
    pos[1]+=6.24
    target[1]+=6.24
    const url = await page.evaluate(({pos,target,fov}) => {
      const e = window.__campusExperience
      const c = e.camera.clone()
      c.position.set((pos[0]-640)*.34,pos[1],(pos[2]-650)*.34)
      c.near = .16
      c.fov = fov
      c.updateProjectionMatrix()
      if (pos[0] === target[0] && pos[2] === target[2]) c.up.set(1,0,0)
      c.lookAt((target[0]-640)*.34,target[1],(target[2]-650)*.34)
      e.renderer.shadowMap.needsUpdate = true
      e.renderer.render(e.scene,c)
      return e.renderer.domElement.toDataURL()
    }, {pos,target,fov})
    fs.writeFileSync(out+'/'+name+'.png',Buffer.from(url.split(',')[1],'base64'))
    console.log('captured',name)
  }
} finally {
  await browser.close()
  await server.close()
}
