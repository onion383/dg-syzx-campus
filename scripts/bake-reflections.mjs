import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false } })
await server.listen()
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
try {
  const page = await browser.newPage({ viewport: { width: 384, height: 384 } })
  page.on('pageerror', console.log)
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  await page.goto('http://127.0.0.1:5199')
  await page.waitForFunction(() => window.__campusExperience?.ready, null, { timeout: 90000 })
  await page.waitForFunction(
    () =>
      window.__campusExperience.scene
        .getObjectByName('campus')
        .children.filter((c) => c.name.startsWith('blender-')).length === 20,
    null,
    { timeout: 120000 },
  )

  const data = JSON.parse(fs.readFileSync('public/models/facades.json', 'utf-8'))
  const out = '.tools/reflections'
  fs.mkdirSync(out, { recursive: true })
  await page.evaluate(() => window.__campusExperience.renderer.setAnimationLoop(null))
  for (const [id, { blocks }] of Object.entries(data)) {
    const image = await page.evaluate(
      ({ id, blocks }) => {
        const { renderer: r, scene: s, camera: c } = window.__campusExperience
        const name =
          { 'dorm5-canteen2': 'canteen2-dorm5', 'teacher-dorm': 'teacherDorm', 'se-gate': 'seGate' }[id] || id
        const model = s.getObjectByName('blender-' + name)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 768
        const ctx = canvas.getContext('2d')
        const cam = c.clone()
        cam.aspect = 1
        cam.fov = 118
        cam.far = 450
        cam.updateProjectionMatrix()
        model.visible = false
        for (let i = 0; i < 4; i++) {
          const slot = i % 2 === 0 ? 2 : 0
          const sign = i < 2 ? 1 : -1
          const edge = Math.max(...blocks.map((b) => sign * b[slot] + b[slot + 3] / 2))
          cam.position.copy(model.position)
          cam.position.y += 5
          cam.position.setComponent(slot, cam.position.getComponent(slot) + sign * (edge + 0.28))
          cam.rotation.set(0, Math.PI + (i * Math.PI) / 2, 0)
          r.render(s, cam)
          ctx.drawImage(r.domElement, (i % 2) * 384, Math.floor(i / 2) * 384, 384, 384)
        }
        model.visible = true
        return canvas.toDataURL('image/webp', 0.86)
      },
      { id, blocks },
    )
    fs.writeFileSync(out + '/' + id + '.webp', Buffer.from(image.split(',')[1], 'base64'))
    console.log('Baked ' + id)
  }
} finally {
  await browser.close()
  await server.close()
}
