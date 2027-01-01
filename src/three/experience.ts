import * as THREE from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import {
  areas,
  buildings,
  mapToWorld,
  MAP,
  playerLimitPx,
  pointInRect,
  spawn,
  worldToMap,
} from '../data/campus'
import { WalkControls } from './controls'
import { assetUrl } from './textures'
import { buildWorld } from './world'
import { CampusZones } from './zones'
import { mergeStaticMeshes } from './staticMeshes'
import { mergeInstancedMeshes } from './instancing'
import { createHeroLoader, loadBlenderHeroes, requestHeroAssets } from './heroes'
import { groundHeightAtWorld } from '../data/terrain'

export interface PlayerMapPose {
  px: number
  py: number
  yaw: number
}

export type LoadingStage = 'download' | 'compile' | 'first-frame'

export interface ExperienceCallbacks {
  onZoneLoaded?: () => void
  onReady?: () => void
  onProgress?: (loaded: number, total: number) => void
  onStage?: (stage: LoadingStage) => void
  onLockChange?: (locked: boolean) => void
  onLocationChange?: (label: string) => void
  onPlayerUpdate?: (pose: PlayerMapPose) => void
  onError?: (message: string) => void
}

const HDR_PATH = 'hdr/kloofendal_48d_partly_cloudy_puresky_1k.hdr'

/**
 * 整个 3D 应用：渲染器、场景、镜头、加载、第一人称控制、HUD 数据回调。
 * 负责 Three.js 生命周期，不包含 Vue 逻辑。
 */
export class CampusExperience {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  private readonly container: HTMLElement
  private readonly callbacks: ExperienceCallbacks
  private readonly controls: WalkControls
  private readonly manager: THREE.LoadingManager
  private readonly resizeObserver: ResizeObserver
  private hdrTexture: THREE.Texture | null = null
  private readonly disposables: Array<{ dispose: () => void }> = []
  private readonly zones: CampusZones
  private gateReady = false
  private gateLoaded = false
  private firstFrame = true
  // Existing capture scripts wait for the entire campus.
  get ready() { return this.gateLoaded && this.zones.complete }
  private hdrLoaded = false
  private disposed = false
  private hudTimer = 0
  private lastLocation = ''
  private poseAccumulator = 0
  private readyTimer = 0
  private readyPending = false
  private envReady = false
  private readonly compileJobs = new Set<Promise<void>>()
  private progressLoaded = 0
  private lastStallLoaded = -1
  private readonly preuploaded = new WeakSet<THREE.Texture>()
  /** 已经真正上传到 GPU 的纹理（含放弃等待的），分区预编译用它判断预热是否完成。 */
  private readonly uploaded = new WeakSet<THREE.Texture>()
  private readonly preuploadQueue: THREE.Texture[] = []
  private readonly preuploadMisses = new Map<THREE.Texture, number>()
  private preuploadTimer = 0
  private lastTime = 0
  private dirty = true
  private frameDrawn = false

  constructor(container: HTMLElement, callbacks: ExperienceCallbacks) {
    this.container = container
    this.callbacks = callbacks

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    })
    // 生产环境关闭同步 shader 诊断：默认开启时 three 会在每个 program 首次使用时
    // 同步读取编译/链接日志，导致 D3D11/ANGLE 下几十上百个材质逐个阻塞编译。
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // 场景里的建筑/树木都是静态的，阴影只需要生成一次
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.domElement.className = 'campus-canvas'
    this.renderer.domElement.setAttribute('aria-label', '东莞实验中学 3D 校园场景')
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(72, this.aspect(), 0.08, 1600)
    this.manager = new THREE.LoadingManager()
    this.manager.onProgress = (_url, loaded, total) => {
      this.progressLoaded = loaded
      this.callbacks.onProgress?.(loaded, total)
      // 兜底进入场景后仍有素材陆续到达时，触发一次重绘让新贴图立即显示。
      if (this.gateReady) this.dirty = true
    }
    this.manager.onLoad = () => {
      if (this.disposed) return
      performance.mark('exp:gate:loaded')
      this.gateLoaded = true
      if (this.zones.complete) shared.draco.dispose()
      this.renderer.shadowMap.needsUpdate = true
      this.dirty = true
      this.collectTextures()
      this.markReady()
      this.callbacks.onZoneLoaded?.()
    }
    performance.mark('exp:renderer')
    this.manager.onError = (url) => {
      console.warn('[campus] 素材加载失败：', url)
    }

    const shared = createHeroLoader(this.manager)
    const requests = requestHeroAssets(this.manager, shared, 'gate')
    // 天空：Kloofendal 的 Partly Cloudy 天空（Poly Haven，CC0）
    const hdrLoader = new HDRLoader(this.manager)
    hdrLoader.load(
      assetUrl(HDR_PATH),
      (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping
        this.scene.background = texture
        this.scene.environment = texture
        this.scene.backgroundIntensity = 1.0
        this.scene.environmentIntensity = 0.58
        this.hdrTexture = texture
        this.hdrLoaded = true
        this.envReady = true
        performance.mark('exp:hdr:loaded')
        this.disposables.push(texture)
        this.collectTextures()
        this.schedulePrecompile()
      },
      undefined,
      () => {
        console.warn('[campus] 天空 HDR 加载失败，使用纯色天空。')
        this.applyFallbackSky()
        this.envReady = true
        this.schedulePrecompile()
      },
    )

    performance.mark('exp:world:start')
    const world = buildWorld(this.scene, this.manager, this.renderer.capabilities.getMaxAnisotropy())
    performance.mark('exp:world:end')
    mergeStaticMeshes(world.root, { includeTransparent: true })
    // 跨父级合并同类实例批次并分块开启视锥剔除，减少 draw call。
    mergeInstancedMeshes(world.root)
    loadBlenderHeroes(requests, world.root, world.materials, this.manager, world.colliders, () => {
      // 模型解码完成就立刻发起一轮编译，与仍在下载的其余素材重叠。
      this.schedulePrecompile()
    })
    performance.mark('exp:heroes:end')
    this.zones = new CampusZones(world, shared, () => {
      if (this.zones.complete) {
        this.renderer.shadowMap.needsUpdate = true
        this.dirty = true
        if (this.gateLoaded) shared.draco.dispose()
      }
      // 分区在发布前已由 warmupGroup 预编译 shader、预上传纹理，这里不再重复触发全场景编译。
      this.callbacks.onZoneLoaded?.()
    }, this.warmupGroup)
    this.disposables.push(this.zones, shared.draco)
    // 基础场景（程序化建筑/地面/绿化）的 shader 与纹理在素材下载期间就开始异步准备。
    this.collectTextures()
    this.schedulePrecompile()

    const spawnWorld = mapToWorld(spawn.px, spawn.py)
    const limit = {
      minX: (playerLimitPx.x0 - MAP.originPX) * MAP.metersPerPixel,
      maxX: (playerLimitPx.x1 - MAP.originPX) * MAP.metersPerPixel,
      minZ: (playerLimitPx.y0 - MAP.originPY) * MAP.metersPerPixel,
      maxZ: (playerLimitPx.y1 - MAP.originPY) * MAP.metersPerPixel,
    }
    this.controls = new WalkControls({
      camera: this.camera,
      domElement: this.renderer.domElement,
      colliders: world.colliders,
      spawn: { x: spawnWorld.x, z: spawnWorld.z, yaw: spawn.yaw },
      bounds: limit,
      canVisit: (x, z) => {
        if (this.zones.complete) return true
        const point = worldToMap(x, z)
        return this.zones.canVisit(point.x, point.y)
      },
      heightAt: groundHeightAtWorld,
      onLockChange: (active) => {
        this.callbacks.onLockChange?.(active)
        if (active) {
          this.lastTime = performance.now()
          this.hudTimer = 1
          this.dirty = true
        } else {
          this.dirty = true
        }
      },
      onError: (message) => this.callbacks.onError?.(message),
    })

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(this.container)
    this.handleResize()

    // 正常情况下由 manager.onLoad 触发；超时兜底会检查进度，避免慢网时提前进入场景。
    this.readyTimer = window.setTimeout(this.checkLoadStall, 60000)
    this.lastTime = performance.now()

    this.renderer.setAnimationLoop(this.tick)
  }

  prepareDestination(x: number, y: number) {
    this.zones.prioritize(x, y)
  }

  /** 进入前场景是否已经全部就绪：分区发布、着色器编译、纹理预上传、阴影贴图更新都已完成。 */
  get preparedForEntry(): boolean {
    return (
      this.zones.complete &&
      this.compileJobs.size === 0 &&
      this.preuploadQueue.length === 0 &&
      !this.renderer.shadowMap.needsUpdate
    )
  }

  /**
   * 等待场景资源全部就绪后再进入，避免进入后行走途中因分区发布、shader 编译、纹理上传发生长帧卡顿。
   * 超时后放行（宁可进入后偶发卡顿，也不无限等待）。
   */
  async waitForEntry(timeoutMs = 30000): Promise<void> {
    if (this.disposed || !this.gateReady) return
    const deadline = performance.now() + timeoutMs
    while (!this.disposed && !this.preparedForEntry && performance.now() < deadline) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 30))
    }
  }

  canVisit(x: number, y: number) {
    return this.zones.canVisit(x, y)
  }

  enter(): void {
    if (this.virtualEnabled) {
      this.controls.enterVirtual()
    } else {
      this.controls.enter()
    }
  }

  /** 是否使用虚拟手柄（移动端默认为 true，可在界面切换） */
  private virtualEnabled = false

  setVirtualMode(enabled: boolean): void {
    if (enabled === this.virtualEnabled) return
    this.virtualEnabled = enabled
    if (this.controls.isLocked) document.exitPointerLock()
    this.controls.exitVirtual()
  }

  get isVirtualMode(): boolean {
    return this.virtualEnabled
  }

  exitVirtual(): void {
    this.controls.exitVirtual()
  }

  setVirtualMove(forward: number, strafe: number): void {
    this.controls.setVirtualMove(forward, strafe)
  }

  setVirtualSprint(sprint: boolean): void {
    this.controls.setVirtualSprint(sprint)
  }

  addLookDelta(dx: number, dy: number): void {
    this.controls.addLookDelta(dx, dy)
  }

  resetPlayer(): void {
    this.controls.reset()
    this.dirty = true
  }

  /** 调试/验证用：传地图像素坐标，把镜头放到指定位置 */
  teleportToMap(px: number, py: number, yaw = 0, pitch = 0): void {
    const p = mapToWorld(px, py)
    this.controls.teleport(p.x, p.z, yaw, pitch)
    this.dirty = true
    this.lastTime = performance.now()
  }

  private aspect(): number {
    const width = this.container.clientWidth || 1
    const height = this.container.clientHeight || 1
    return Math.max(0.2, width / height)
  }

  private handleResize(): void {
    if (this.disposed) return
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    if (width === 0 || height === 0) return
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private applyFallbackSky(): void {
    if (this.hdrLoaded) return
    this.scene.background = new THREE.Color(0x9fc4e8)
    this.scene.fog = new THREE.Fog(0xc9d8e8, 260, 1000)
  }

  private readonly checkLoadStall = (): void => {
    if (this.disposed || this.gateLoaded) return
    if (this.progressLoaded > this.lastStallLoaded) {
      // 仍有素材在陆续到达，继续等待，不提前展示缺贴图的场景。
      this.lastStallLoaded = this.progressLoaded
      this.readyTimer = window.setTimeout(this.checkLoadStall, 60000)
      return
    }
    console.warn('[campus] 素材加载长时间无进展，先进入场景并继续等待剩余素材。')
    void this.markReady()
  }

  private async markReady(): Promise<void> {
    if (this.gateReady || this.disposed || this.readyPending) return
    this.readyPending = true
    // 校门口素材已到齐，立刻并行下载各分区模型（只发请求、不改场景，不拖慢首帧）。
    this.zones.prefetchAll()
    this.callbacks.onStage?.('compile')
    if (!this.hdrLoaded) {
      this.applyFallbackSky()
      // 兜底时 HDR 可能仍在路上：先按纯色天空编译，HDR 到达后会再触发一轮。
      this.envReady = true
    }
    // 等 shader 全部异步编译完成再放行「进入校园」，否则首帧会同步卡住数秒。
    // 素材到达时已各自触发过编译；这里只在没有任何编译任务时补一轮。
    if (!this.compileJobs.size) this.schedulePrecompile()
    while (this.compileJobs.size && !this.disposed) {
      await Promise.all([...this.compileJobs])
    }
    performance.mark('exp:compiled')
    if (this.disposed) return
    this.gateReady = true
    this.dirty = true
    this.callbacks.onStage?.('first-frame')
    performance.mark('exp:gate:ready')
  }

  /** 触发一轮异步 shader 预编译；新素材到达时可与上一轮并行，编译完成后自动清理。 */
  private schedulePrecompile(): void {
    if (this.disposed || !this.envReady) return
    const job = this.renderer
      .compileAsync(this.scene, this.camera)
      .catch((error) => console.warn('[campus] shader 预编译失败：', error))
      .then(() => {
        performance.mark('exp:compile:pass')
        this.compileJobs.delete(job)
      })
    this.compileJobs.add(job)
  }

  /** 收集材质用到的纹理，在加载等待窗口分批上传到 GPU；返回本次新收集到的纹理。 */
  private collectTextures(root: THREE.Object3D = this.scene): THREE.Texture[] {
    if (this.disposed) return []
    const added: THREE.Texture[] = []
    const add = (value: unknown): void => {
      if (!(value instanceof THREE.Texture) || this.preuploaded.has(value)) return
      this.preuploaded.add(value)
      this.preuploadQueue.push(value)
      added.push(value)
    }
    add(this.scene.background)
    add(this.scene.environment)
    root.traverse((object) => {
      const value = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
      if (!value) return
      const materials = Array.isArray(value) ? value : [value]
      for (const material of materials) {
        for (const entry of Object.values(material as unknown as Record<string, unknown>)) add(entry)
      }
    })
    this.schedulePreupload()
    return added
  }

  /**
   * 分区发布前预热：对尚未进入场景的分组异步编译 shader，并把它用到的纹理交给预上传泵，
   * 等这些都准备好后再发布。这样分区加入场景的那一帧不会再同步编译/上传造成长帧。
   */
  private readonly warmupGroup = async (group: THREE.Group): Promise<void> => {
    if (this.disposed) return
    const textures = this.collectTextures(group)
    const job = this.renderer
      .compileAsync(group, this.camera, this.scene)
      .catch((error) => console.warn('[campus] 分区 shader 预编译失败：', error))
      .then(() => {
        this.compileJobs.delete(job)
      })
    this.compileJobs.add(job)
    await job
    if (this.disposed) return
    // 纹理由预上传泵分帧上传；超时或队列清空则放行，交给首帧按需上传。
    const deadline = performance.now() + 15000
    while (
      !this.disposed &&
      performance.now() < deadline &&
      textures.some((texture) => !this.uploaded.has(texture)) &&
      this.preuploadQueue.length > 0
    ) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 16))
    }
  }

  private schedulePreupload(): void {
    if (this.disposed || this.preuploadTimer || !this.preuploadQueue.length) return
    this.preuploadTimer = window.setTimeout(this.pumpPreupload, 0)
  }

  private readonly pumpPreupload = (): void => {
    this.preuploadTimer = 0
    if (this.disposed) return
    let uploaded = 0
    const retry: THREE.Texture[] = []
    while (this.preuploadQueue.length && uploaded < 2) {
      const texture = this.preuploadQueue.shift()!
      const image = texture.image as { complete?: boolean } | null | undefined
      if (!image || image.complete === false) {
        // 图片尚未下载/解码完成，稍后重试；超时后交给首帧按需上传。
        const misses = (this.preuploadMisses.get(texture) ?? 0) + 1
        if (misses < 150) {
          this.preuploadMisses.set(texture, misses)
          retry.push(texture)
        } else {
          this.uploaded.add(texture)
        }
        continue
      }
      this.renderer.initTexture(texture)
      this.uploaded.add(texture)
      uploaded++
    }
    this.preuploadQueue.push(...retry)
    if (!this.disposed && this.preuploadQueue.length) {
      this.preuploadTimer = window.setTimeout(this.pumpPreupload, uploaded > 0 ? 0 : 20)
    } else if (uploaded > 0) {
      performance.mark('exp:preupload:done')
    }
  }

  private resolveLocation(): string {
    const mapPoint = worldToMap(this.camera.position.x, this.camera.position.z)
    // 先看是否在建筑旁边（2.3m 内），优先显示建筑名
    let nearestBuilding: string | null = null
    let nearestDistance = Infinity
    for (const building of buildings) {
      for (const volume of building.volumes) {
        const r = volume.rect
        const dx = Math.max(r.x - mapPoint.x, 0, mapPoint.x - (r.x + r.w))
        const dy = Math.max(r.y - mapPoint.y, 0, mapPoint.y - (r.y + r.h))
        const distance = Math.hypot(dx, dy) * MAP.metersPerPixel
        if (distance <= 2.3 && distance < nearestDistance) {
          nearestDistance = distance
          nearestBuilding = building.name
        }
      }
    }
    if (nearestBuilding) return nearestBuilding

    // 再看区域（数字越小优先级越高）
    const sorted = [...areas].sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50))
    for (const area of sorted) {
      if (pointInRect(mapPoint.x, mapPoint.y, area.rect)) return area.name
    }
    return '校园主干道'
  }

  private readonly tick = (): void => {
    if (this.disposed) return
    const now = performance.now()
    const dt = Math.min((now - this.lastTime) / 1000, 0.1)
    this.lastTime = now
    this.controls.update(dt)
    if (this.gateReady && (this.dirty || this.controls.isActive || this.renderer.shadowMap.needsUpdate)) {
      if (this.firstFrame) {
        this.firstFrame = false
        this.zones.startRemaining()
      }
      const first = !this.frameDrawn
      if (first) performance.mark('exp:frame:start')
      this.renderer.render(this.scene, this.camera)
      if (first) {
        performance.mark('exp:frame:end')
        this.frameDrawn = true
        // 首帧真正画完后再切换到「进入校园」，避免按钮可用但画布仍是空/黑的瞬间。
        this.callbacks.onReady?.()
      }
      this.dirty = false
    }

    this.hudTimer += dt
    if (this.hudTimer >= 0.15) {
      this.hudTimer = 0
      const location = this.resolveLocation()
      if (location !== this.lastLocation) {
        this.lastLocation = location
        this.callbacks.onLocationChange?.(location)
      }
    }
    this.poseAccumulator += dt
    if (this.poseAccumulator >= 0.08) {
      this.poseAccumulator = 0
      const pose = this.controls.pose
      const mapPoint = worldToMap(pose.x, pose.z)
      this.callbacks.onPlayerUpdate?.({ px: mapPoint.x, py: mapPoint.y, yaw: pose.yaw })
    }
  }

  setGymAnniversary(enabled: boolean) {
    const day = this.scene.getObjectByName('gym-day')
    const event = this.scene.getObjectByName('gym-anniversary')
    if (day && event) {
      day.visible = !enabled
      event.visible = enabled
      this.renderer.shadowMap.needsUpdate = true
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    window.clearTimeout(this.readyTimer)
    window.clearTimeout(this.preuploadTimer)
    this.preuploadQueue.length = 0
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    this.controls.dispose()
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const materialValue = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material
      const materials = Array.isArray(materialValue) ? materialValue : materialValue ? [materialValue] : []
      for (const material of materials) {
        const record = material as unknown as Record<string, unknown>
        for (const value of Object.values(record)) {
          if (value instanceof THREE.Texture) value.dispose()
        }
        material.dispose()
      }
    })
    for (const disposable of this.disposables) disposable.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

