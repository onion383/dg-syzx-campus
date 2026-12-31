// Run from the repo root after changing the procedural surfaces in textures.ts.
import { chromium } from '../.tools/node_modules/playwright-core/index.mjs'
import { createServer } from 'vite'
import fs from 'node:fs'

const server = await createServer({ server: { port: 5256, hmr: false } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'msedge' })
  const page = await browser.newPage()
  await page.route('**/bake.html', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }))
  await page.goto(server.resolvedUrls.local[0] + 'bake.html')
  const files = await page.evaluate(async () => {
    const t = await import('/src/three/textures.ts')
    const maps = {
      football: t.createFootballFieldTexture(),
      basketball: t.createBasketballCourtTexture(false),
      half: t.createBasketballCourtTexture(true),
      tennis: t.createTennisCourtTexture(),
    }
    for (const [key, pair] of Object.entries({
      stone: t.createStonePaintTextures(),
      track: t.createTrackTextures(),
      red: t.createRedConcreteTextures(),
      tile: t.createTileTextures(),
    })) {
      maps[key] = pair.map
      maps[key + '-bump'] = pair.bump
    }
    return Object.entries(maps).map(([key, texture]) => [key, texture.image.toDataURL('image/png').split(',')[1]])
  })
  fs.mkdirSync('public/textures/baked', { recursive: true })
  for (const [name, data] of files) {
    const png = Buffer.from(data, 'base64')
    fs.writeFileSync(`public/textures/baked/${name}.png`, png)
    console.log(name, png.length)
  }
} finally {
  await browser?.close()
  await server.close()
}
