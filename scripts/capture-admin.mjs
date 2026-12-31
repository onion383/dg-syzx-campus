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
    const platform=walk(354.5,510,0,491)
    const gallery=walk(433,455,0,1100)
    const dorm3=walk(654,413,0,405)
    const north=walk(290,335,0,668)
    const routes={ramp,stairs,covered,back,branch,platform,gallery,north}
    if(platform[1]>404 || gallery[1]>212 || north[1]>188)
      throw Error('Court access blocked: '+JSON.stringify(routes))
    // 3 号宿舍楼回到地面：西侧步道可直达楼下，不再有抬高平台。
    if(dorm3[1]>328 || Math.abs(dorm3[2]-1.7)>.01)
      throw Error('Dorm 3 ground blocked: '+dorm3)
    const edge=walk(433,305,-Math.PI/2,55)
    if(edge[0]>440 || edge[0]<437) throw Error('Gallery railing: '+edge)
    for(const [x,z] of [[445,305],[529,193],[717,201],[509,491]]){
      if(Math.abs(walk(x,z,0,0)[2]-1.7)>.01) throw Error('Low ground raised: '+[x,z])
    }
    if(ramp[0]>346 || covered[0]>346 || down[0]<429 || Math.abs(down[2]-1.7)>.01 ||
      stairs[0]>381 || back[1]<628 || branch[1]<519 ||
      Object.values(routes).some(p=>Math.abs(p[2]-5.62)>.01))
      throw Error('Upper court blocked: '+JSON.stringify({...routes,down}))
    return {...routes,down}
  }))
  for (const [name, pos, target, fov] of [
    ['gymWest',[140,32,354],[450,10.6,354],28],
    ['gymEast',[925,32,354],[615,10.6,354],28],
    ['gymDrive',[640,21,472],[615,11,389],57],
    ['gymCorner',[363,24,509],[450,11,391],49],
    ['gymRoof',[358,85,324],[529,12,350],50],
    ['four',[290,10,343],[290,14,182],50],
    ['entry4',[290,5.62,231],[290,10,184],62],
    ['wall',[448,1.7,481],[439,4,393],61],
    ['sideline',[165,36,312],[420,5,317],46],
    ['edge',[365,21,498],[435,5,386],51],
    ['equipment',[211,5.66,479],[279,6.9,413],61],
    ['gallery',[433,5.62,422],[433,5.72,317],65],
    ['platform',[272,81,541],[290,5,294],56],
    ['dorm3',[601,34,434],[698,5,304],55],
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
      // 东侧仅作立面校对，裁掉前景的 3 号宿舍。
      c.near = pos[0]===925 ? 98 : .16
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
