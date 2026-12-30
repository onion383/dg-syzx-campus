// Administration block and changes in ground level.
import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5196, strictPort: false, hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
const out = 'docs/screenshots/admin'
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
        ?.children.some((child) => child.name === 'blender-admin'),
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
    const ramp=walk(436,523,Math.PI/2,412)
    const covered=walk(436,510.5,Math.PI/2,414)
    const down=walk(372,510.5,-Math.PI/2,267)
    const stairs=walk(426,534,Math.PI/2,212)
    const back=walk(391,546,Math.PI,379)
    const branch=walk(354.5,458,Math.PI,283)
    const routes={ramp,stairs,covered,back,branch}
    if(ramp[0]>346 || covered[0]>346 || down[0]<429 || Math.abs(down[2]-1.7)>.01 ||
      stairs[0]>381 || back[1]<628 || branch[1]<519 ||
      Object.values(routes).some(p=>Math.abs(p[2]-5.62)>.01))
      throw Error('Upper court blocked: '+JSON.stringify({...routes,down}))
    return {...routes,down}
  }))
  for (const [name, pos, target, fov] of [
    ['front',[538,15,601],[408,10.6,595],40],
    ['compare',[510,1.7,607],[450,10,526],56],
    ['aerial',[661,47,592],[432,10,566],33],
    ['rear',[342,7.7,614],[391,10,592],53],
    ['slope',[390,53,498],[390,0,523],38],
    ['plan',[390,55,521],[390,0,521],32],
    ['walk',[452,2.2,523],[390,3.8,523],56],
    ['stairs',[427,1.7,510.5],[390,5,510.5],65],
    ['porch',[366,5.62,587],[393,10,594],66],
  ]) {
    const url = await page.evaluate(({pos,target,fov}) => {
      const e = window.__campusExperience
      const c = e.camera.clone()
      c.position.set((pos[0]-640)*.34,pos[1],(pos[2]-650)*.34)
      c.near = .16
      c.fov = fov
      c.updateProjectionMatrix()
      if (pos[0] === target[0] && pos[2] === target[2]) c.up.set(0,0,1)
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
