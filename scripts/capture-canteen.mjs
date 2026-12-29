// Renders verification views of the student canteen. Run: node scripts/capture-canteen.mjs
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
const out = 'docs/screenshots/canteen'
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
        ?.children.some((child) => child.name.startsWith('blender-')),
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
    c.teleport(12.92,90.44,0,0)
    c.locked=true
    c.keys.add('KeyW')
    for(let i=0;i<220;i++) c.update(.016)
    c.keys.clear()
    c.locked=false
    if(e.camera.position.z>78.2 || e.camera.position.z<77 || e.camera.position.y<2)
      throw Error('Side entrance blocked: '+e.camera.position.toArray())
    return [e.camera.position.toArray(),...[-3.4,3.4].map(u=>{
      c.teleport(-17,57.8+u,-Math.PI/2,0)
      c.locked=true
      c.keys.add('KeyW')
      for(let i=0;i<240;i++) c.update(.016)
      c.keys.clear()
      c.locked=false
      return e.camera.position.toArray()
    })]
  }))
  for (const [name, pos, target, fov] of [
    ['kitchen', [-15,18,104],[14,5.5,81],37],
    ['side-door',[12.92,1.76,86],[12.92,2.45,77],40],
    ['yard', [16,3.2,94],[17,3.1,79],63],
    ['corner',[-16,1.72,25],[11,6.7,39],59],
    ['left', [14,23,-9],[18,10.8,39],35],
    ['porch',[-14,1.72,48],[-4,3.1,59],62],
    ['front',[-35,3.1,57.8],[-4,8.1,57.8],46],
    ['aerial',[-55,32,100],[13,7,59],39],
    ['doors',[-19,1.73,59],[-3,3.4,58],46],
    ['rear',[83,31,43],[19,7,58],38],
  ]) {
    const url = await page.evaluate(({pos,target,fov}) => {
      const e = window.__campusExperience
      const c = e.camera.clone()
      c.position.set(...pos)
      c.near = pos[2] === -9 ? 36 : .16
      c.fov = fov
      c.updateProjectionMatrix()
      if (pos[0] === target[0] && pos[2] === target[2]) c.up.set(1,0,0)
      c.lookAt(...target)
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


