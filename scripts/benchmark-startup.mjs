// Run from the project root with the same .tools Playwright installation as capture-*.mjs.
// node scripts/benchmark-startup.mjs 3
import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import { createServer } from 'vite'

const runs = Number(process.argv[2] || 3)
if (!Number.isInteger(runs) || runs < 1) throw new Error('Expected a positive run count')
const server = await createServer({ server: { port: 5261, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
  for (let run = 0; run <= runs; run++) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => {
      if (msg.type() === 'error' || msg.text().includes('[campus]')) errors.push(msg.text())
    })
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit' })
    const result = await page.evaluate(async () => {
      const next = () => new Promise(resolve => requestAnimationFrame(resolve))
      async function until(predicate) {
        while (!predicate()) {
          if (performance.now() > 120000) throw new Error('Campus startup timed out')
          await next()
        }
        return Math.round(performance.now())
      }
      const first = await until(() => document.querySelector('.enter-button:enabled')
        && window.__campusExperience?.renderer.info.render.frame > 0)
      const app = window.__campusExperience
      const initialCalls = app.renderer.info.render.calls
      const complete = await until(() => app.ready && !app.dirty)
      const buildings = app.scene.getObjectByName('campus').children.filter(c => c.name.startsWith('blender-')).length
      // Exclude the one-time shadow map pass from the steady draw count.
      app.renderer.render(app.scene, app.camera)
      const calls = app.renderer.info.render.calls
      const colliders = app.controls.colliders.length
      app.teleportToMap(532.5, 590, 0, .29)
      const gym = await until(() => !app.dirty)
      return { first, complete, gym, initialCalls, calls, buildings, colliders }
    })
    console.log(run ? 'run ' + run : 'warmup', result)
    if (errors.length || result.buildings !== 20) throw new Error(JSON.stringify({ result, errors }))
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
