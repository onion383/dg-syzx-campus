import * as THREE from 'three'

export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`
}

/**
 * 带超时与重试的贴图加载：网络抖动或慢网时不会让材质永久停在黑色贴图上。
 * 每次加载在 LoadingManager 里只占一个条目，重试完成前不会提前触发 onLoad。
 */
export function loadTextureWithRetry(
  manager: THREE.LoadingManager,
  url: string,
  fallbackColor = '#ffffff',
  timeoutMs = 45000,
  retries = 2,
): THREE.Texture {
  const texture = new THREE.Texture()
  let attempt = 0
  manager.itemStart(url)
  const load = (): void => {
    attempt++
    const image = new Image()
    image.crossOrigin = 'anonymous'
    let settled = false
    let timer = 0
    const cleanup = (): void => {
      window.clearTimeout(timer)
      image.onload = null
      image.onerror = null
    }
    const fail = (reason: string): void => {
      if (settled) return
      settled = true
      cleanup()
      if (attempt <= retries) {
        window.setTimeout(load, 400 * attempt)
        return
      }
      console.warn(`[campus] 贴图加载失败（${reason}，已重试 ${retries} 次），使用纯色兜底：`, url)
      // 兜底成纯色贴图而不是空图，避免最终失败时整片材质发黑。
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d')
      if (context) {
        context.fillStyle = fallbackColor
        context.fillRect(0, 0, 1, 1)
        texture.image = canvas
        texture.needsUpdate = true
      }
      manager.itemError(url)
      manager.itemEnd(url)
    }
    image.onload = (): void => {
      if (settled) return
      settled = true
      cleanup()
      texture.image = image
      texture.needsUpdate = true
      manager.itemEnd(url)
    }
    image.onerror = (): void => fail('网络错误')
    timer = window.setTimeout(() => fail('请求超时'), timeoutMs)
    // 重试时加查询参数，绕开浏览器对失败请求的缓存。
    image.src = attempt === 1 ? url : `${url}${url.includes('?') ? '&' : '?'}retry=${attempt - 1}`
  }
  load()
  return texture
}

/** 可复现的伪随机数 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  return [canvas, ctx]
}

function canvasTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function shade(hex: string, delta: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, delta)
  return `#${c.getHexString()}`
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng()
}

/** 白色小方瓷砖：一张贴图覆盖 1m×1m，20 列 × 10 行（单块约 50×100mm） */
export function createTileTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const cols = 10
  const rows = 10
  const [mapCanvas, m] = makeCanvas(size, size)
  const [bumpCanvas, b] = makeCanvas(size, size)
  const rng = mulberry32(7)
  m.fillStyle = '#b9b6ae'
  m.fillRect(0, 0, size, size)
  b.fillStyle = '#3b3b3b'
  b.fillRect(0, 0, size, size)
  const tw = size / cols
  const th = size / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tw + 1.1
      const y = r * th + 1.4
      const w = tw - 2.2
      const h = th - 2.8
      const tone = randRange(rng, 0.925, 0.985)
      m.fillStyle = `rgb(${Math.round(255 * tone)}, ${Math.round(252 * tone)}, ${Math.round(244 * tone)})`
      m.fillRect(x, y, w, h)
      // 釉面高光
      const grad = m.createLinearGradient(x, y, x + w, y + h)
      grad.addColorStop(0, 'rgba(255,255,255,0.22)')
      grad.addColorStop(0.45, 'rgba(255,255,255,0.02)')
      grad.addColorStop(1, 'rgba(60,60,55,0.08)')
      m.fillStyle = grad
      m.fillRect(x, y, w, h)
      const bh = Math.round(randRange(rng, 215, 255))
      b.fillStyle = `rgb(${bh},${bh},${bh})`
      b.fillRect(x, y, w, h)
    }
  }
  return { map: canvasTexture(mapCanvas, true), bump: canvasTexture(bumpCanvas, false) }
}

/**
 * 田径场下沉挡墙：米白色水泥墙面 + 三道洗绿色腰线 + 竖向分缝。
 * 贴图按「横向 4m × 高度一整段」平铺，正好对应看台下方 2.7m 高的挡墙。
 */
export function createTrackWallTexture(): THREE.CanvasTexture {
  const size = 512
  const [canvas, c] = makeCanvas(size, size)
  const rng = mulberry32(613)
  c.fillStyle = '#d8d7cd'
  c.fillRect(0, 0, size, size)
  // 水泥墙面的发花、雨水痕和底部泛碱
  for (let i = 0; i < 70; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 18, 85)
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rng() > 0.5 ? 'rgba(86, 90, 80, 0.10)' : 'rgba(255, 255, 248, 0.13)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 26; i++) {
    const x = rng() * size
    const y = randRange(rng, size * 0.22, size * 0.98)
    const len = randRange(rng, 24, 120)
    const g = c.createLinearGradient(0, y, 0, y + len)
    g.addColorStop(0, 'rgba(44, 66, 49, 0.16)')
    g.addColorStop(1, 'rgba(44, 66, 49, 0)')
    c.fillStyle = g
    c.fillRect(x, y, randRange(rng, 1.5, 6), len)
  }
  // 绿色腰线（画布 y 向下，对应墙面由下到上的 v）
  const bands: Array<[number, number]> = [
    [0.245, 0.325],
    [0.56, 0.64],
  ]
  for (const [v0, v1] of bands) {
    const y0 = size * (1 - v1)
    const y1 = size * (1 - v0)
    const g = c.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, '#649788')
    g.addColorStop(0.5, '#548b78')
    g.addColorStop(1, '#4a806f')
    c.fillStyle = g
    c.fillRect(0, y0, size, y1 - y0)
    // 腰线边缘的掉漆与积灰
    for (let i = 0; i < 45; i++) {
      c.fillStyle = rng() > 0.5 ? 'rgba(221, 219, 203, 0.2)' : 'rgba(18, 54, 39, 0.18)'
      c.fillRect(rng() * size, y0 + rng() * (y1 - y0), randRange(rng, 3, 22), randRange(rng, 1, 3))
    }
  }
  // 竖向分缝（4m 贴图内 4 块水泥板）
  c.strokeStyle = 'rgba(91, 93, 84, 0.32)'
  c.lineWidth = 3
  for (let i = 0; i <= 4; i++) {
    const x = (i * size) / 4
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x, size)
    c.stroke()
  }
  // 顶部压顶下的一条阴影
  c.fillStyle = 'rgba(48, 53, 44, 0.22)'
  c.fillRect(0, 0, size, 8)
  const texture = canvasTexture(canvas, true)
  return texture
}

/** 足球门网：透明背景上的白色方格网，避免用整块半透明色片冒充球网。 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const size = 128
  const [canvas, c] = makeCanvas(size, size)
  c.clearRect(0, 0, size, size)
  c.strokeStyle = 'rgba(244, 245, 236, 0.95)'
  c.lineWidth = 2.2
  for (let i = 0; i <= size; i += 16) {
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i, size)
    c.stroke()
    c.beginPath()
    c.moveTo(0, i)
    c.lineTo(size, i)
    c.stroke()
  }
  const texture = canvasTexture(canvas, true)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

/** 米黄色石漆：粗颗粒、暖米黄、表面起伏 */
export function createStonePaintTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [mapCanvas, m] = makeCanvas(size, size)
  const [bumpCanvas, b] = makeCanvas(size, size)
  const rng = mulberry32(23)
  m.fillStyle = '#e2d2b5'
  m.fillRect(0, 0, size, size)
  b.fillStyle = '#7d7d7d'
  b.fillRect(0, 0, size, size)
  // 大块的深浅起伏（模拟喷涂不均匀）
  for (let i = 0; i < 36; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 30, 120)
    const g = m.createRadialGradient(x, y, 0, x, y, r)
    const dark = rng() > 0.5
    g.addColorStop(0, dark ? 'rgba(112, 94, 62, 0.12)' : 'rgba(255, 240, 205, 0.16)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    m.fillStyle = g
    m.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 颗粒
  for (let i = 0; i < 26000; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 0.35, 1.5)
    const dark = rng() > 0.48
    m.fillStyle = dark
      ? `rgba(${Math.round(randRange(rng, 95, 135))}, ${Math.round(randRange(rng, 80, 112))}, ${Math.round(randRange(rng, 55, 85))}, 0.34)`
      : `rgba(${Math.round(randRange(rng, 235, 252))}, ${Math.round(randRange(rng, 221, 240))}, ${Math.round(randRange(rng, 185, 210))}, 0.4)`
    m.beginPath()
    m.arc(x, y, r, 0, Math.PI * 2)
    m.fill()
    const bv = Math.round(dark ? randRange(rng, 55, 95) : randRange(rng, 170, 235))
    b.fillStyle = `rgba(${bv},${bv},${bv},0.45)`
    b.beginPath()
    b.arc(x, y, r * 1.6, 0, Math.PI * 2)
    b.fill()
  }
  return { map: canvasTexture(mapCanvas, true), bump: canvasTexture(bumpCanvas, false) }
}

/** 红色塑胶颗粒跑道 */
export function createTrackTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [mapCanvas, m] = makeCanvas(size, size)
  const [bumpCanvas, b] = makeCanvas(size, size)
  const rng = mulberry32(41)
  m.fillStyle = '#873a36'
  m.fillRect(0, 0, size, size)
  b.fillStyle = '#7e7e7e'
  b.fillRect(0, 0, size, size)
  for (let i = 0; i < 24000; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 0.4, 1.7)
    const light = rng() > 0.52
    m.fillStyle = light
      ? `rgba(${Math.round(randRange(rng, 196, 232))}, ${Math.round(randRange(rng, 92, 128))}, ${Math.round(randRange(rng, 62, 92))}, 0.5)`
      : `rgba(${Math.round(randRange(rng, 92, 126))}, ${Math.round(randRange(rng, 38, 62))}, ${Math.round(randRange(rng, 23, 40))}, 0.55)`
    m.beginPath()
    m.arc(x, y, r, 0, Math.PI * 2)
    m.fill()
    const bv = Math.round(light ? randRange(rng, 150, 230) : randRange(rng, 25, 90))
    b.fillStyle = `rgba(${bv},${bv},${bv},0.5)`
    b.beginPath()
    b.arc(x, y, r * 1.7, 0, Math.PI * 2)
    b.fill()
  }
  return { map: canvasTexture(mapCanvas, true), bump: canvasTexture(bumpCanvas, false) }
}

/** 看台/主席台：水泥刷红漆，略有磨损 */
export function createRedConcreteTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512
  const [mapCanvas, m] = makeCanvas(size, size)
  const [bumpCanvas, b] = makeCanvas(size, size)
  const rng = mulberry32(53)
  m.fillStyle = '#ad3c33'
  m.fillRect(0, 0, size, size)
  b.fillStyle = '#777777'
  b.fillRect(0, 0, size, size)
  for (let i = 0; i < 90; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 20, 130)
    const g = m.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rng() > 0.5 ? 'rgba(66, 40, 35, 0.16)' : 'rgba(224, 108, 88, 0.16)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    m.fillStyle = g
    m.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 70; i++) {
    const x = rng() * size
    const y = rng() * size
    const len = randRange(rng, 8, 60)
    m.strokeStyle = `rgba(70, 38, 32, ${randRange(rng, 0.08, 0.3)})`
    m.lineWidth = randRange(rng, 0.5, 1.5)
    m.beginPath()
    m.moveTo(x, y)
    m.lineTo(x + randRange(rng, -len, len), y + randRange(rng, -len * 0.5, len * 0.5))
    m.stroke()
    b.strokeStyle = `rgba(20,20,20,0.4)`
    b.beginPath()
    b.moveTo(x, y)
    b.lineTo(x + randRange(rng, -len, len), y + randRange(rng, -len * 0.4, len * 0.4))
    b.stroke()
  }
  for (let i = 0; i < 6000; i++) {
    const x = rng() * size
    const y = rng() * size
    const r = randRange(rng, 0.4, 1.2)
    m.fillStyle = rng() > 0.5 ? 'rgba(60,30,25,0.18)' : 'rgba(236,140,110,0.2)'
    m.beginPath()
    m.arc(x, y, r, 0, Math.PI * 2)
    m.fill()
    b.fillStyle = rng() > 0.5 ? 'rgba(20,20,20,0.25)' : 'rgba(230,230,230,0.25)'
    b.beginPath()
    b.arc(x, y, r, 0, Math.PI * 2)
    b.fill()
  }
  return { map: canvasTexture(mapCanvas, true), bump: canvasTexture(bumpCanvas, false) }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

/** 绿色篮球场地面（含白线） */
export function createBasketballCourtTexture(half: boolean): THREE.CanvasTexture {
  const W = 512
  const H = half ? 512 : 956
  const [canvas, c] = makeCanvas(W, H)
  const g = c.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, half?'#549977':'#91a395')
  g.addColorStop(1, half?'#387c61':'#76897f')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  // 轻微色斑
  const rng = mulberry32(77)
  for (let i = 0; i < 80; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.035)'
    c.beginPath()
    c.arc(rng() * W, rng() * H, randRange(rng, 10, 60), 0, Math.PI * 2)
    c.fill()
  }
  c.strokeStyle = 'rgba(245,245,235,0.81)'
  c.lineWidth = 3
  c.lineJoin = 'round'
  const inset = 20
  c.strokeRect(inset, inset, W - inset * 2, H - inset * 2)
  if (!half) {
    // 中线 + 中圈
    c.beginPath()
    c.moveTo(inset, H / 2)
    c.lineTo(W - inset, H / 2)
    c.stroke()
    c.beginPath()
    c.arc(W / 2, H / 2, 58, 0, Math.PI * 2)
    c.fillStyle='#b3645d'
    c.fill()
    c.stroke()
  } else {
    // 半场：底线在下方，中线在上边
    c.beginPath()
    c.moveTo(inset, 16)
    c.lineTo(W - inset, 16)
    c.stroke()
    c.beginPath()
    c.arc(W / 2, 16, 58, 0, Math.PI, false)
    c.stroke()
  }
  // 两端篮下区域：顶、底
  const hoops: Array<{ y: number; dir: 1 | -1 }> = half ? [{ y: H - inset, dir: -1 }] : [{ y: inset, dir: 1 }, { y: H - inset, dir: -1 }]
  for (const h of hoops) {
    const keyW = 150
    const keyH = 180
    const keyY = h.y
    c.fillStyle='#b3645d'
    c.fillRect(W / 2 - keyW / 2, h.dir === 1 ? keyY : keyY - keyH, keyW, keyH)
    c.strokeRect(W / 2 - keyW / 2, h.dir === 1 ? keyY : keyY - keyH, keyW, keyH)
    // 罚球圈
    c.beginPath()
    c.arc(W / 2, h.dir === 1 ? keyY + keyH : keyY - keyH, 58, 0, Math.PI * 2)
    c.stroke()
    // 三分弧
    const hoopY = h.dir === 1 ? keyY + 52 : keyY - 52
    c.beginPath()
    if (h.dir === 1) c.arc(W / 2, hoopY, 222, 0.08 * Math.PI, 0.92 * Math.PI)
    else c.arc(W / 2, hoopY, 222, Math.PI * 1.08, Math.PI * 1.92)
    c.stroke()
    // 篮板 + 篮筐
    c.fillStyle = 'rgba(245,245,235,0.95)'
    const boardY = h.dir === 1 ? keyY + 22 : keyY - 30
    c.fillRect(W / 2 - 42, boardY, 84, 7)
    c.strokeStyle = 'rgba(245,120,70,0.95)'
    c.lineWidth = 4
    c.beginPath()
    c.arc(W / 2, h.dir === 1 ? boardY + 21 : boardY - 14, 14, 0, Math.PI * 2)
    c.stroke()
    c.strokeStyle = 'rgba(245,245,235,0.92)'
    c.lineWidth = 5
  }
  return canvasTexture(canvas, true)
}

/** 网球场（含红褐色缓冲区） */
export function createTennisCourtTexture(): THREE.CanvasTexture {
  const W = 512
  const H = 896
  const [canvas, c] = makeCanvas(W, H)
  c.fillStyle = '#a64435'
  c.fillRect(0, 0, W, H)
  const rng = mulberry32(91)
  for (let i = 0; i < 70; i++) {
    c.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)'
    c.beginPath()
    c.arc(rng() * W, rng() * H, randRange(rng, 12, 70), 0, Math.PI * 2)
    c.fill()
  }
  // 绿色比赛区
  const greenX = 52
  const greenY = 60
  const greenW = W - greenX * 2
  const greenH = H - greenY * 2
  const g = c.createLinearGradient(0, greenY, 0, greenY + greenH)
  g.addColorStop(0, '#2c8050')
  g.addColorStop(1, '#236a43')
  c.fillStyle = g
  c.fillRect(greenX, greenY, greenW, greenH)
  c.strokeStyle = 'rgba(246,246,238,0.92)'
  c.lineWidth = 4
  // 双打边线（在内侧 38px），单打线再内收 26px
  const dblX = greenX + 22
  const dblTop = greenY + 30
  const dblW = greenW - 44
  const dblH = greenH - 60
  c.strokeRect(dblX, dblTop, dblW, dblH)
  const sglX = dblX + 27
  const sglW = dblW - 54
  c.beginPath()
  c.moveTo(sglX, dblTop)
  c.lineTo(sglX, dblTop + dblH)
  c.moveTo(sglX + sglW, dblTop)
  c.lineTo(sglX + sglW, dblTop + dblH)
  c.stroke()
  // 发球线：距网 6.4m
  const netY = dblTop + dblH / 2
  const serviceY = netY - dblH * 0.27
  c.beginPath()
  c.moveTo(dblX, serviceY)
  c.lineTo(dblX + dblW, serviceY)
  c.moveTo(dblX, netY + (netY - serviceY))
  c.lineTo(dblX + dblW, netY + (netY - serviceY))
  c.moveTo(W / 2, serviceY)
  c.lineTo(W / 2, netY + (netY - serviceY))
  c.stroke()
  // 球网
  c.fillStyle = 'rgba(38, 46, 52, 0.92)'
  c.fillRect(greenX - 10, netY - 5, greenW + 20, 10)
  c.fillStyle = 'rgba(235,235,230,0.9)'
  c.fillRect(greenX - 10, netY - 10, greenW + 20, 5)
  return canvasTexture(canvas, true)
}

/** 足球场（105×68m，含修剪条纹 + 白线） */
export function createFootballFieldTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 1581
  const [canvas, c] = makeCanvas(W, H)
  // 草坪修剪条纹
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i % 2 === 0 ? '#958c60' : '#92895f'
    c.fillRect(0, (i * H) / 12, W, H / 12 + 1)
  }
  const pxPerM = W / 68
  const xOf = (metres: number) => ((metres + 34) / 68) * W
  const yOf = (metres: number) => ((metres + 52.5) / 105) * H
  // 草坪磨损、踩踏和草色不匀
  const rng = mulberry32(17)
  for (let i = 0; i < 700; i++) {
    const x = rng() * W
    const y = rng() * H
    c.fillStyle = rng() > 0.52 ? 'rgba(30, 60, 25, 0.07)' : 'rgba(160, 186, 118, 0.055)'
    c.beginPath()
    c.ellipse(x, y, randRange(rng, 4, 36), randRange(rng, 3, 16), rng() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }

  // Patchy grass in the anniversary footage, including the more worn goal mouths.
  const pixels = c.getImageData(0, 0, W, H)
  const rgb = pixels.data
  // 按行列拆分指数和正弦和角公式，避免对 160 万个像素反复求三角函数。
  const column = (fn: (x: number) => number) => Float64Array.from({ length: W }, (_, x) => fn(x))
  const wearX = column(x => Math.exp(-((x - W * .5) ** 2) / 15000))
  const sinX = column(x => Math.sin(x * .022))
  const cosX = column(x => Math.cos(x * .022))
  const grainSin = column(x => Math.sin(x * .23))
  const grainCos = column(x => Math.cos(x * .23))
  const diagonal = Float64Array.from({ length: W + H }, (_, i) => .35 * Math.sin(i * .061))
  for (let y = 0; y < H; y++) {
    const wearY = Math.exp(-(Math.min(y, H - y) ** 2) / 6500)
    const phase = Math.sin(y * .031)
    const sinY = Math.sin(phase) * Math.sin(y * .014)
    const cosY = Math.cos(phase) * Math.sin(y * .014)
    const grainA = Math.sin(y * .15) * 5
    const grainB = Math.cos(y * .15) * 5
    for (let x = 0, p = y * W * 4; x < W; x++, p += 4) {
      const wear = wearX[x] * wearY
      const mottle = sinX[x] * cosY + cosX[x] * sinY + diagonal[x + y]
      const grain = (rng() - .5) * 44 + grainA * grainCos[x] + grainB * grainSin[x]
      rgb[p] += grain + 16 * mottle + wear * 37
      rgb[p + 1] += grain + 4 * mottle + 5
      rgb[p + 2] += grain * .74 + 6 * mottle + wear * 14
    }
  }
  c.putImageData(pixels,0,0)
  // 标志线：0.12m 宽，尽量落在真实 105×68m 边线位置。
  const inset = 0.16
  const x0 = xOf(-34 + inset)
  const x1 = xOf(34 - inset)
  const y0 = yOf(-52.5 + inset)
  const y1 = yOf(52.5 - inset)
  c.strokeStyle = 'rgba(246,246,238,0.49)'
  c.lineWidth = Math.max(1.6, 0.12 * pxPerM)
  c.lineJoin = 'round'
  c.strokeRect(x0, y0, x1 - x0, y1 - y0)

  // 中线 + 中圈
  c.beginPath()
  c.moveTo(x0, yOf(0))
  c.lineTo(x1, yOf(0))
  c.stroke()
  c.beginPath()
  c.arc(xOf(0), yOf(0), 9.15 * pxPerM, 0, Math.PI * 2)
  c.stroke()
  c.beginPath()
  c.arc(xOf(0), yOf(0), 0.16 * pxPerM, 0, Math.PI * 2)
  c.fillStyle = 'rgba(246,246,238,0.92)'
  c.fill()

  // 两端禁区
  for (const top of [true, false]) {
    const goalY = top ? yOf(-52.5 + inset) : yOf(52.5 - inset)
    const dir = top ? 1 : -1
    const paH = 16.5 * pxPerM
    const paW = 40.32 * pxPerM
    const paY = top ? goalY : goalY - paH
    c.strokeRect(xOf(0) - paW / 2, paY, paW, paH)
    const gaH = 5.5 * pxPerM
    const gaW = 18.32 * pxPerM
    const gaY = top ? goalY : goalY - gaH
    c.strokeRect(xOf(0) - gaW / 2, gaY, gaW, gaH)

    // 点球点
    c.beginPath()
    c.arc(xOf(0), goalY + dir * 11 * pxPerM, 0.16 * pxPerM, 0, Math.PI * 2)
    c.fill()

    // 禁区弧（半径 9.15m，圆心在点球点，只画禁区线外的部分）
    const spotY = goalY + dir * 11 * pxPerM
    const arcR = 9.15 * pxPerM
    const theta = Math.asin(5.5 / 9.15)
    c.beginPath()
    if (top) c.arc(xOf(0), spotY, arcR, theta, Math.PI - theta)
    else c.arc(xOf(0), spotY, arcR, Math.PI + theta, Math.PI * 2 - theta)
    c.stroke()
  }

  // 四个角球弧（半径 1m）
  const cornerR = 1 * pxPerM
  const corners: Array<[number, number, number, number]> = [
    [x0, y0, 0, Math.PI / 2],
    [x1, y0, Math.PI / 2, Math.PI],
    [x1, y1, Math.PI, Math.PI * 1.5],
    [x0, y1, Math.PI * 1.5, Math.PI * 2],
  ]
  for (const [cx, cy, start, end] of corners) {
    c.beginPath()
    c.arc(cx, cy, cornerR, start, end)
    c.stroke()
  }

  // 白线被踩脏后的细小缺口
  for (let i = 0; i < 160; i++) {
    c.fillStyle = 'rgba(63, 104, 52, 0.24)'
    c.beginPath()
    c.ellipse(rng() * W, rng() * H, randRange(rng, 1, 4), randRange(rng, 1, 3), rng() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }
  return canvasTexture(canvas, true)
}

/** 绿色玻璃幕墙（4m×4m 覆盖 2×2 格） */
export function createGlassCurtainTexture(): THREE.CanvasTexture {
  const size = 512
  const [canvas, c] = makeCanvas(size, size)
  c.fillStyle = '#dfe3df'
  c.fillRect(0, 0, size, size)
  const rng = mulberry32(131)
  const cols = 2
  const rows = 2
  const cw = size / cols
  const ch = size / rows
  const mullion = 12
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + mullion / 2
      const y = r * ch + mullion / 2
      const g = c.createLinearGradient(x, y, x + cw, y + ch)
      const t = randRange(rng, 0.85, 1.15)
      g.addColorStop(0, `rgb(${Math.round(28 * t)}, ${Math.round(86 * t)}, ${Math.round(66 * t)})`)
      g.addColorStop(0.5, `rgb(${Math.round(44 * t)}, ${Math.round(112 * t)}, ${Math.round(86 * t)})`)
      g.addColorStop(1, `rgb(${Math.round(24 * t)}, ${Math.round(72 * t)}, ${Math.round(58 * t)})`)
      c.fillStyle = g
      c.fillRect(x, y, cw - mullion, ch - mullion)
      // 斜向反光
      c.save()
      c.beginPath()
      c.rect(x, y, cw - mullion, ch - mullion)
      c.clip()
      c.strokeStyle = 'rgba(215, 240, 228, 0.16)'
      c.lineWidth = 26
      c.beginPath()
      c.moveTo(x - 20, y + ch)
      c.lineTo(x + cw, y - 20)
      c.stroke()
      c.restore()
    }
  }
  return canvasTexture(canvas, true)
}

export interface TextTextureOptions {
  color?: string
  background?: string
  stroke?: string
  fontFamily?: string
  weight?: number
  maxWidth?: number
  height?: number
  border?: string
  padding?: number
}

const textTextureCache = new Map<string, THREE.CanvasTexture>()
let textProbe: CanvasRenderingContext2D | null = null

/** 生成横向文字贴图（透明背景或纯色背景）。相同文字和样式复用同一张贴图。 */
export function createTextTexture(text: string, options: TextTextureOptions = {}): THREE.CanvasTexture {
  const height = options.height ?? 256
  const fontFamily = options.fontFamily ?? '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "SimHei", sans-serif'
  const weight = options.weight ?? 800
  const padding = options.padding ?? 24
  const color = options.color ?? '#ffffff'
  const cacheKey = [text, height, fontFamily, weight, padding, color,
    options.background ?? '', options.stroke ?? '', options.border ?? '', options.maxWidth ?? ''].join('\u0001')
  const cached = textTextureCache.get(cacheKey)
  if (cached) return cached
  // 先测量文字宽度，决定画布宽度
  if (!textProbe) {
    const canvas = document.createElement('canvas')
    textProbe = canvas.getContext('2d')
    if (!textProbe) throw new Error('2D canvas unavailable')
  }
  const probe = textProbe
  const probeFont = `${weight} ${Math.round(height * 0.7)}px ${fontFamily}`
  probe.font = probeFont
  const textWidth = Math.ceil(probe.measureText(text).width)
  const width = Math.min(4096, Math.max(256, textWidth + padding * 2))
  const [canvas, c] = makeCanvas(width, height)
  if (options.background) {
    c.fillStyle = options.background
    c.fillRect(0, 0, width, height)
  }
  if (options.border) {
    c.strokeStyle = options.border
    c.lineWidth = Math.max(4, height * 0.03)
    c.strokeRect(c.lineWidth / 2 + 4, c.lineWidth / 2 + 4, width - c.lineWidth - 8, height - c.lineWidth - 8)
  }
  let fontSize = Math.round(height * 0.68)
  let font = `${weight} ${fontSize}px ${fontFamily}`
  c.font = font
  // 自适应宽度
  const maxInner = width - padding * 2
  while (c.measureText(text).width > maxInner && fontSize > 18) {
    fontSize -= 2
    font = `${weight} ${fontSize}px ${fontFamily}`
    c.font = font
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (options.stroke) {
    c.strokeStyle = options.stroke
    c.lineWidth = Math.max(3, fontSize * 0.07)
    c.strokeText(text, width / 2, height / 2 + fontSize * 0.04)
  }
  c.fillStyle = color
  c.fillText(text, width / 2, height / 2 + fontSize * 0.04)
  const texture = canvasTexture(canvas, true)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  textTextureCache.set(cacheKey, texture)
  return texture
}

/** 简易绿篱/草地噪声（用于广场花坛等小面积） */
export function createHedgeTexture(): THREE.CanvasTexture {
  const size = 256
  const [canvas, c] = makeCanvas(size, size)
  const rng = mulberry32(211)
  c.fillStyle = '#3f6b30'
  c.fillRect(0, 0, size, size)
  for (let i = 0; i < 5000; i++) {
    const g = Math.round(randRange(rng, 80, 145))
    const r = Math.round(randRange(rng, 20, 55))
    const b = Math.round(randRange(rng, 20, 50))
    c.fillStyle = `rgba(${r}, ${g}, ${b}, 0.5)`
    c.beginPath()
    c.arc(rng() * size, rng() * size, randRange(rng, 1, 4), 0, Math.PI * 2)
    c.fill()
  }
  return canvasTexture(canvas, true)
}

/** 窗帘/百叶：给部分窗户增加室内有人、窗帘拉上的变化 */
export function createCurtainTexture(): THREE.CanvasTexture {
  const size = 256
  const [canvas, c] = makeCanvas(size, size)
  const rng = mulberry32(307)
  const base = c.createLinearGradient(0, 0, 0, size)
  base.addColorStop(0, '#d8d3c6')
  base.addColorStop(0.5, '#c9c3b5')
  base.addColorStop(1, '#b9b3a6')
  c.fillStyle = base
  c.fillRect(0, 0, size, size)
  // 竖向褶皱
  for (let x = 0; x < size; x += 7) {
    const alpha = randRange(rng, 0.04, 0.2)
    const light = rng() > 0.5
    c.fillStyle = light ? `rgba(255, 250, 235, ${alpha})` : `rgba(70, 62, 50, ${alpha})`
    c.fillRect(x, 0, randRange(rng, 2, 5), size)
  }
  // 横向拼缝（百叶 / 窗帘叠层）
  for (let y = 24; y < size; y += 42) {
    c.fillStyle = 'rgba(66, 58, 46, 0.16)'
    c.fillRect(0, y + randRange(rng, -2, 2), size, 2)
  }
  // 少量深色窗框阴影
  c.fillStyle = 'rgba(40, 36, 30, 0.28)'
  c.fillRect(0, 0, 10, size)
  c.fillRect(size - 10, 0, 10, size)
  const texture = canvasTexture(canvas, true)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

/**
 * 用于行道树/榕树的叶片簇（alpha cutout 面片）。
 * 透明背景上用大量小叶片画出一团带空隙的树冠，替代实心多面体。
 */
export function createLeafClusterTexture(variant = 0): THREE.CanvasTexture {
  const size = 512
  const [canvas, c] = makeCanvas(size, size)
  const rng = mulberry32(variant === 0 ? 5001 : 7331)
  // 预乘一点绿色底，避免 mipmap 边缘发黑
  c.fillStyle = 'rgba(62, 98, 44, 0.002)'
  c.fillRect(0, 0, size, size)
  // 枝条
  c.lineCap = 'round'
  for (let i = 0; i < 22; i++) {
    const angle = rng() * Math.PI * 2
    const length = randRange(rng, 60, 215)
    c.strokeStyle = 'rgba(58, 42, 27, 0.82)'
    c.lineWidth = randRange(rng, 1.2, 3.6)
    c.beginPath()
    c.moveTo(size / 2, size / 2 + randRange(rng, -20, 20))
    c.quadraticCurveTo(
      size / 2 + Math.cos(angle + 0.3) * length * 0.5,
      size / 2 + Math.sin(angle + 0.3) * length * 0.5,
      size / 2 + Math.cos(angle) * length,
      size / 2 + Math.sin(angle) * length,
    )
    c.stroke()
  }
  const palette =
    variant === 0
      ? ['#2c5526', '#38652d', '#467636', '#558540', '#64934c', '#3c6c30', '#739f59', '#4f7c37']
      : ['#305a27', '#3f6c2d', '#4d7c38', '#5c8a43', '#6b9650', '#365f2a', '#7ea45b', '#456f30']
  for (let i = 0; i < 760; i++) {
    const radius = Math.sqrt(rng()) * size * 0.44
    const angle = rng() * Math.PI * 2
    const cx = size / 2 + Math.cos(angle) * radius
    const cy = size / 2 + Math.sin(angle) * radius
    const leafLength = randRange(rng, 9, 22) * (variant === 0 ? 1 : 1.08)
    const leafWidth = leafLength * randRange(rng, 0.3, 0.46)
    const rotation = angle + randRange(rng, -1.25, 1.25) + (rng() > 0.72 ? Math.PI / 2 : 0)
    c.save()
    c.translate(cx, cy)
    c.rotate(rotation)
    c.globalAlpha = randRange(rng, 0.72, 0.98)
    c.fillStyle = palette[Math.floor(rng() * palette.length)]
    c.beginPath()
    c.ellipse(0, 0, leafLength, leafWidth, 0, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = 'rgba(20, 38, 14, 0.22)'
    c.lineWidth = 0.8
    c.beginPath()
    c.moveTo(-leafLength * 0.82, 0)
    c.lineTo(leafLength * 0.82, 0)
    c.stroke()
    c.restore()
  }
  const texture = canvasTexture(canvas, true)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

/** 建筑底部的接触阴影（软边黑斑），用于补足室内/檐下接触处的层次 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256
  const [canvas, c] = makeCanvas(size, size)
  c.clearRect(0, 0, size, size)
  c.save()
  c.translate(size / 2, size / 2)
  c.scale(1, 1)
  const g = c.createRadialGradient(0, 0, size * 0.12, 0, 0, size * 0.5)
  g.addColorStop(0, 'rgba(0, 0, 0, 0.7)')
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)')
  g.addColorStop(0.85, 'rgba(0, 0, 0, 0.1)')
  g.addColorStop(1, 'rgba(0, 0, 0, 0)')
  c.fillStyle = g
  c.fillRect(-size / 2, -size / 2, size, size)
  c.restore()
  const texture = canvasTexture(canvas, true)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

/** 纯数据纹理占位（不依赖 canvas 时备用） */
export function whiteTexture(): THREE.DataTexture {
  const data = new Uint8Array([255, 255, 255, 255])
  const t = new THREE.DataTexture(data, 1, 1)
  t.needsUpdate = true
  return t
}
