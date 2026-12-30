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
import { loadBlenderHeroes } from './heroes'
import { groundHeightAtWorld } from '../data/terrain'

export interface PlayerMapPose {
  px: number
  py: number
  yaw: number
}

export interface ExperienceCallbacks {
  onReady?: () => void
  onProgress?: (loaded: number, total: number) => void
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
  private ready = false
  private hdrLoaded = false
  private disposed = false
  private hudTimer = 0
  private lastLocation = ''
  private poseAccumulator = 0
  private readyTimer = 0
  private lastTime = 0
  private dirty = true

  constructor(container: HTMLElement, callbacks: ExperienceCallbacks) {
    this.container = container
    this.callbacks = callbacks

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    })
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
      this.callbacks.onProgress?.(loaded, total)
    }
    this.manager.onLoad = () => {
      this.dirty = true
      this.markReady()
    }
    this.manager.onError = (url) => {
      console.warn('[campus] 素材加载失败：', url)
    }

    const world = buildWorld(this.scene, this.manager, this.renderer.capabilities.getMaxAnisotropy())
    loadBlenderHeroes(world.root, world.materials, this.manager, this.renderer, world.colliders)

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
        this.disposables.push(texture)
      },
      undefined,
      () => {
        console.warn('[campus] 天空 HDR 加载失败，使用纯色天空。')
        this.applyFallbackSky()
      },
    )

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

    // markReady 会在素材加载完成（或 7 秒兜底）后触发
    this.readyTimer = window.setTimeout(() => this.markReady(), 7000)
    this.lastTime = performance.now()

    this.renderer.setAnimationLoop(this.tick)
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

  private markReady(): void {
    if (this.ready || this.disposed) return
    this.ready = true
    this.dirty = true
    if (!this.hdrLoaded) this.applyFallbackSky()
    this.callbacks.onReady?.()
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
    // A static campus needs no redraw behind the pause screen. Batch the
    // initial Draco loads into a single shadow pass when the scene is ready.
    if (this.ready && (this.dirty || this.controls.isActive || this.renderer.shadowMap.needsUpdate)) {
      this.renderer.render(this.scene, this.camera)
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

