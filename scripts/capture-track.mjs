// Renders verification views of the sunken track. Run: node scripts/capture-track.mjs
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
const out = 'docs/screenshots/track'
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

  // 验证玩家能沿坡道走进场内，也能从场内走回入口平台。
  await page.evaluate(() => {
    const ex = window.__campusExperience
    const rows = new Map()
    ex.scene.traverse(mesh => {
      if (mesh.material?.color?.getHex() !== 0xa83a30) return
      mesh.geometry.computeBoundingBox()
      const box = mesh.geometry.boundingBox
      const key = mesh.position.z
      if (!rows.has(key)) rows.set(key, [])
      rows.get(key).push([mesh.position.y + box.max.y, box.max.x - box.min.x])
    })
    if (!rows.size) throw Error('Missing red stairways')
    for (const steps of rows.values()) {
      steps.sort((a,b) => a[0]-b[0])
      if (steps.length !== 12 || steps.some(([y,w],i) =>
        Math.abs(y - (i-11)*.2) > .001 || Math.abs(w-.7) > .001))
        throw Error('Incorrect red stair geometry')
    }
    ex.camera.position.set(100.5, -.55, 91.6)
    ex.camera.lookAt(91, -.85, 89.55)
    ex.renderer.render(ex.scene, ex.camera)
  })
  await page.screenshot({ path: out+'/13-red-steps.png' })
  const walks = await page.evaluate(() => {
    const ex = window.__campusExperience
    const controls = ex.controls
    const walk = (fromX, fromZ, yaw, steps) => {
      controls.teleport(fromX, fromZ, yaw, -0.1)
      controls.locked = true
      controls.keys.add('KeyW')
      for (let i = 0; i < steps; i++) controls.update(0.016)
      controls.keys.clear()
      controls.locked = false
      const p = ex.camera.position
      return { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) }
    }
    const cornerEast = walk(49, -44, -Math.PI/2, 240)
    const cornerNorth = walk(70, -15, 0, 240)
    if (cornerEast.x > 59.16 || cornerNorth.z < -23.46) throw Error('Open northeast boundary')
    console.log('corner',cornerEast,cornerNorth)
    // Walk parallel to the stand across both ramp mouths on the level strip.
    const apron = walk(96.22, 12, Math.PI, 1500)
    if (apron.z < 110 || apron.y > -.6) throw Error('Blocked apron: '+JSON.stringify(apron))
    return [714,959].map(py => {
      const z = (py-650)*.34
      return {py, down:walk((883-640)*.34,z,-Math.PI/2,350),
        up:walk((1016-640)*.34,z,Math.PI/2,560)}
    })
  })
  console.log('walk check',walks)
  for (const walk of walks) {
    if (walk.down.y > -.6 || walk.down.x < 99 || walk.up.y < 1.5)
      throw Error('Blocked track ramp at '+walk.py)
  }
  for (const [name, pos, target, fov] of [
    ['18-campus-corner', [86,126,-43], [86,0,-43.001], 61],
    ['19-wall-turn', [71,1.7,-11], [78,1.8,-26], 70],
    ['15-boundary', [139,117,74.97], [139,-2,74.97], 55],
    ['16-green-belt', [157,-.68,144], [176,-.95,156], 62],
    ['17-straight', [103,3,125], [108,-1,155], 65],
  ]) {
    const url = await page.evaluate(({pos,target,fov}) => {
      const e = window.__campusExperience
      const c = e.camera.clone()
      c.position.set(...pos)
      c.near = .16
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
  if (!process.argv.includes('--boundary')) {
  const views = [
    { name: '14-apron', px: 923, py: 975, yaw: .17, pitch: -.18 },
    { name: '01-entry2-looking-east', px: 883, py: 714, yaw: -Math.PI / 2, pitch: -.16 },
    { name: '02-entry2-from-field', px: 1016, py: 714, yaw: Math.PI / 2, pitch: .11 },
    { name: '03-rostrum-from-field', px: 1014, py: 863, yaw: Math.PI / 2, pitch: .1 },
    { name: '04-entry1-from-field', px: 1016, py: 959, yaw: Math.PI / 2, pitch: .1 },
    { name: '05-south-curve', px: 1058, py: 985, yaw: Math.PI, pitch: -.1 },
    { name: '06-stand-looking-east', px: 883, py: 959, yaw: -Math.PI / 2, pitch: -.16 },
    { name: '08-lanes-finish-from-track', px: 945, py: 939, yaw: Math.PI, pitch: -.24 },
    { name: '09-rostrum-close', px: 970, py: 863, yaw: Math.PI / 2, pitch: .2 },
    { name: '11-entry2-top-oblique', px: 878, py: 704, yaw: -1.15, pitch: -.32 },
  ]
  for (const view of views) {
    await page.evaluate((v) => {
      const ex = window.__campusExperience
      ex.teleportToMap(v.px, v.py, v.yaw, v.pitch)
      ex.renderer.shadowMap.needsUpdate = true
      ex.renderer.render(ex.scene, ex.camera)
    }, view)
    await page.screenshot({ path: `${out}/${view.name}.png` })
    console.log('captured', view.name)
  }

  // 斜俯视，检查看台、入口台阶、挡墙、草坪洞口是否贴合。
  await page.evaluate(() => {
    const ex = window.__campusExperience
    const camera = ex.camera
    camera.position.set(64, 80, 4)
    camera.fov = 50
    camera.updateProjectionMatrix()
    camera.lookAt(140, -2.5, 82)
    ex.renderer.shadowMap.needsUpdate = true
    ex.renderer.render(ex.scene, camera)
  })
  await page.screenshot({ path: `${out}/07-overview.png` })
  console.log('captured 07-overview')
  await page.evaluate(() => {
    const ex = window.__campusExperience
    const camera = ex.camera
    camera.position.set(113, 16, 21.76)
    camera.fov = 48
    camera.updateProjectionMatrix()
    camera.lookAt(97, -1.5, 21.76)
    ex.renderer.render(ex.scene, camera)
  })
  await page.screenshot({ path: `${out}/10-entry2-ramp-top.png` })
  console.log('captured 10-entry2-ramp-top')
  await page.evaluate(() => {
    const ex = window.__campusExperience
    ex.camera.position.set(139,168,72.42)
    ex.camera.near = 10
    ex.camera.fov = 62
    ex.camera.updateProjectionMatrix()
    ex.camera.lookAt(139,-2,72.419)
    ex.renderer.render(ex.scene,ex.camera)
  })
  await page.screenshot({path:out+'/12-map.png'})
  for (const event of [false,true]) {
    await page.evaluate(event=>{
      const e=window.__campusExperience
      e.setGymAnniversary(event)
      e.camera.position.set(-36.55,15,-.68)
      e.camera.near = .2
      e.camera.lookAt(-36.55,15,-60.52)
      e.camera.fov=38
      e.camera.updateProjectionMatrix()
      e.renderer.render(e.scene,e.camera)
    },event)
    await page.screenshot({path:out+'/gym-'+(event?'event':'day')+'.png'})
  }
  }
} finally {
  await browser.close()
  await server.close()
}
