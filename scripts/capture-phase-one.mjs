// Renders verification views of the phase I teaching wings. Run: node scripts/capture-phase-one.mjs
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
const out = 'docs/screenshots/phase-one'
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
        ?.children.some((child) => child.name === 'blender-teach1' && window.__campusExperience.scene.getObjectByName('blender-teacherOffice')),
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
    const checks=[
      [155,767.5,-Math.PI/2,360,0,233],
      [155,872.5,-Math.PI/2,360,0,233],
      [221,985,0,970,1,767],
      [341,1069,0,510,1,955],
      [341,955,-Math.PI/2,185,0,382],
      [382,955,-Math.atan(.334),620,1,823],
      [250,870,0,445,1,770],
      [250,824,-Math.PI/2,1065,0,490],
      [155,645,Math.PI,990,1,868],
      [445,1036,Math.PI/2,470,0,340],
    ]
    const result=checks.map(([x,z,yaw,count,axis,goal])=>{
      const end=walk(x,z,yaw,count)
      return {x,z,end,pass:Math.abs(end[axis]-goal)<3}
    })
    if(result.some(r=>!r.pass)) throw Error(JSON.stringify(result))
    return result
  }))
  for (const [name, pos, target, fov] of [
    ['passage',[155,8.84,767.5],[231,10,767.5],52],
    ['canopy',[341,8.84,1064],[341,10.2,955],71],
    ['slope',[155,8.84,737],[155,5,645],66],
    ['hall',[270,8.84,824],[400,9.95,824],60],
    ['portico',[370,9.54,824],[436,9.54,824],65],
    ['cross',[250,8.84,852],[250,14,808],78],
    ['courts',[180,36,714],[173,4,588],67],
    ['link',[341,8.84,955],[383,9,955],69],
    ['office',[65,19,820],[180,16,820],48],
    ['bridge',[243,14,1019],[221,15,949],68],
    ['stage',[286,8.84,978],[335,12.9,965],63],
    ['exit',[413,9.54,855],[425,10.5,820],72],
    ['steps',[381,8.84,950],[418,10.2,840],63],
    ['overview',[275,120,965],[275,0,964.9],57],
    ['atrium',[250,8.84,766],[239,17,814],74],
    ['upper',[250,23.74,764],[250,21.84,815],68],
    ['side',[156,8.84,738],[181,14,833],65],
    ['garden',[250,30.24,788],[250,6.24,788],66],
    ['southYard',[250,8.84,837],[269,14,877],75],
  ]) {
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
