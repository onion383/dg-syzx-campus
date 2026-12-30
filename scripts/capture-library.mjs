// Library facade, roof and entry clearance. Run node scripts/capture-library.mjs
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
const out = 'docs/screenshots/library'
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
        ?.children.some((child) => child.name === 'blender-library'),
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
    const landing=walk(375,597.5,Math.PI/2,240)
    if(landing[0]>331 || Math.abs(landing[2]-7.42)>.05)
      throw Error('Library entry blocked: '+JSON.stringify(landing))
    const north=walk(335,524,Math.PI,338)
    const south=walk(335,597.5,Math.PI,136)
    const turn=walk(south[0],south[1],-Math.PI/2,60)
    const end=walk(turn[0],turn[1],Math.PI,142)
    if(north[1]<590 || turn[0]<347 || end[1]<654 || [north,south,turn,end].some(p=>Math.abs(p[2]-7.42)>.06))
      throw Error('Gallery blocked: '+JSON.stringify({north,south,turn,end}))
    return {landing,north,south,turn,end}
  }))
  for (const [name, pos, target, fov] of [
    ['front',[383,3,597.5],[328,10,597.5],61],
    ['door',[367,1.9,597.5],[328,6.6,597.5],56],
    ['gallery',[335,1.7,521],[335,3.65,568],61],
    ['south',[361,10,609],[341,3.9,642],62],
    ['turn',[348,3.5,627],[348,3.9,669],64],
    ['truss',[353,2.1,604],[328,6.75,597.5],69],
    ['aerial',[417,42,446],[273,12,597.5],42],
    ['roof',[220,52,527],[273,19,597.5],55],
    ['north',[270,3,493],[270,10,540],60]
  ]) {
    const url = await page.evaluate(({pos,target,fov}) => {
      const e = window.__campusExperience
      const c = e.camera.clone()
      c.position.set((pos[0]-640)*.34,pos[1]+3.92,(pos[2]-650)*.34)
      c.near = .16
      c.fov = fov
      c.updateProjectionMatrix()
      if (pos[0] === target[0] && pos[2] === target[2]) c.up.set(1,0,0)
      c.lookAt((target[0]-640)*.34,target[1]+3.92,(target[2]-650)*.34)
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
