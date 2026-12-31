import * as THREE from 'three'

export interface WalkBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface WalkControlsOptions {
  camera: THREE.PerspectiveCamera
  domElement: HTMLElement
  colliders: THREE.Box3[]
  spawn: { x: number; z: number; yaw: number }
  canVisit?: (x: number, z: number) => boolean
  bounds: WalkBounds
  /** 地面高度（世界坐标），不传则按 0 处理 */
  heightAt?: (x: number, z: number, previous?: number) => number
  onLockChange?: (locked: boolean) => void
  onError?: (message: string) => void
}

const WALK_SPEED = 4.8
const SPRINT_SPEED = 9.6
const EYE_HEIGHT = 1.7
const PLAYER_RADIUS = 0.36
const PLAYER_HEIGHT = 1.8
const MAX_STEP_UP = 0.45
const MAX_DROP = 0.55
const LOOK_SENSITIVITY = 0.0022
const TOUCH_LOOK_SENSITIVITY = 0.0042

/**
 * 第一人称漫游：指针锁定看、WASD/方向键走、Shift 跑、R 回出生点。
 * 碰撞使用 AABB 盒子 + 轴分离（先 X 后 Z），可以在墙边滑动。
 */
export class WalkControls {
  private readonly camera: THREE.PerspectiveCamera
  private readonly domElement: HTMLElement
  private readonly colliders: THREE.Box3[]
  private readonly spawn: { x: number; z: number; yaw: number }
  private readonly canVisit?: WalkControlsOptions['canVisit']
  private readonly bounds: WalkBounds
  private readonly heightAt?: WalkControlsOptions["heightAt"]
  private readonly onLockChange?: (locked: boolean) => void
  private readonly onError?: (message: string) => void
  private readonly keys = new Set<string>()
  private readonly velocity = new THREE.Vector2()
  private readonly playerBox = new THREE.Box3()
  private locked = false
  private active = false
  private virtualForward = 0
  private virtualStrafe = 0
  private virtualSprint = false
  private disposed = false
  private yaw = 0
  private pitch = 0

  constructor(options: WalkControlsOptions) {
    this.camera = options.camera
    this.domElement = options.domElement
    this.colliders = options.colliders
    this.spawn = { ...options.spawn }
    this.canVisit = options.canVisit
    this.bounds = options.bounds
    this.heightAt = options.heightAt
    this.onLockChange = options.onLockChange
    this.onError = options.onError

    this.camera.rotation.order = 'YXZ'
    this.reset()
    document.addEventListener('pointerlockchange', this.handlePointerLockChange)
    document.addEventListener('pointerlockerror', this.handlePointerLockError)
    document.addEventListener('mousemove', this.handleMouseMove)
    document.addEventListener('keydown', this.handleKeyDown)
    document.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleBlur)
  }

  get isLocked(): boolean {
    return this.locked
  }

  /** 是否处于漫游输入态（桌面指针锁定，或移动端虚拟手柄激活） */
  get isActive(): boolean {
    return this.locked || this.active
  }

  /** 移动端进入虚拟手柄漫游：不请求指针锁定 */
  enterVirtual(): void {
    if (this.disposed) return
    this.active = true
    this.onLockChange?.(true)
  }

  /** 移动端退出虚拟手柄漫游 */
  exitVirtual(): void {
    if (!this.active) return
    this.active = false
    this.clearVirtualInput()
    this.onLockChange?.(false)
  }

  /** 摇杆归一化输入：forward 前后(-1..1)，strafe 左右(-1..1) */
  setVirtualMove(forward: number, strafe: number): void {
    this.virtualForward = THREE.MathUtils.clamp(forward, -1, 1)
    this.virtualStrafe = THREE.MathUtils.clamp(strafe, -1, 1)
  }

  setVirtualSprint(sprint: boolean): void {
    this.virtualSprint = sprint
  }

  /** 触摸拖动环视，dx/dy 为屏幕像素增量 */
  addLookDelta(dx: number, dy: number): void {
    if (!this.isActive) return
    this.yaw -= dx * TOUCH_LOOK_SENSITIVITY
    this.pitch -= dy * TOUCH_LOOK_SENSITIVITY
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45)
    this.applyLook()
  }

  private clearVirtualInput(): void {
    this.virtualForward = 0
    this.virtualStrafe = 0
    this.virtualSprint = false
    this.keys.clear()
    this.velocity.set(0, 0)
  }

  /** 要求浏览器锁定鼠标；必须由用户手势（点击按钮）触发 */
  enter(): void {
    if (this.disposed) return
    const element = this.domElement as HTMLElement & {
      requestPointerLock?: () => Promise<void> | void
    }
    if (!element.requestPointerLock) {
      this.onError?.('当前浏览器不支持鼠标锁定，请使用桌面版 Chrome / Edge。')
      return
    }
    try {
      const result = element.requestPointerLock()
      if (result && typeof (result as Promise<void>).catch === 'function') {
        ;(result as Promise<void>).catch(() => {
          this.onError?.('鼠标锁定没有成功，请再点击一次“进入校园”。')
        })
      }
    } catch {
      this.onError?.('鼠标锁定没有成功，请再点击一次“进入校园”。')
    }
  }

  reset(): void {
    this.teleport(this.spawn.x, this.spawn.z, this.spawn.yaw)
  }

  /** 调试/验证用：直接把人放到世界坐标 */
  teleport(x: number, z: number, yaw = this.yaw, pitch = 0): void {
    this.yaw = yaw
    this.pitch = pitch
    this.velocity.set(0, 0)
    this.camera.position.set(x, this.groundAt(x, z, 0) + EYE_HEIGHT, z)
    this.applyLook()
  }

  /** 由 Experience 每帧调用 */
  update(deltaSeconds: number): void {
    const dt = Math.min(deltaSeconds, 0.05)
    let targetVX = 0
    let targetVZ = 0
    if (this.isActive) {
      const forward =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
        this.virtualForward
      const strafe =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
        this.virtualStrafe
      if (forward !== 0 || strafe !== 0) {
        const length = Math.max(1, Math.hypot(forward, strafe))
        const speed =
          this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint
            ? SPRINT_SPEED
            : WALK_SPEED
        const f = forward / length
        const s = strafe / length
        // yaw = 0 时镜头看向 -Z
        targetVX = (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * speed
        targetVZ = (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * speed
      }
    }

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVX, 12, dt)
    this.velocity.y = THREE.MathUtils.damp(this.velocity.y, targetVZ, 12, dt)
    if (Math.abs(this.velocity.x) < 0.002) this.velocity.x = 0
    if (Math.abs(this.velocity.y) < 0.002) this.velocity.y = 0

    if (this.velocity.x !== 0 || this.velocity.y !== 0) {
      const dx = this.velocity.x * dt
      const dz = this.velocity.y * dt
      const position = this.camera.position
      const currentGround = this.groundAt(position.x, position.z)

      const nextX = position.x + dx
      if (dx !== 0 && this.canOccupy(nextX, position.z, currentGround)) {
        position.x = nextX
      } else {
        this.velocity.x = 0
      }
      const nextZ = position.z + dz
      if (dz !== 0 && this.canOccupy(position.x, nextZ, currentGround)) {
        position.z = nextZ
      } else {
        this.velocity.y = 0
      }
    }
    this.camera.position.y = this.groundAt(this.camera.position.x, this.camera.position.z) + EYE_HEIGHT
  }

  get pose(): { x: number; z: number; yaw: number } {
    return { x: this.camera.position.x, z: this.camera.position.z, yaw: this.yaw }
  }

  private applyLook(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
  }

  private groundAt(x: number, z: number, previous=this.camera.position.y-EYE_HEIGHT): number {
    return this.heightAt ? this.heightAt(x, z, previous) : 0
  }

  private canOccupy(x: number, z: number, currentGround: number): boolean {
    if (x < this.bounds.minX || x > this.bounds.maxX || z < this.bounds.minZ || z > this.bounds.maxZ) {
      return false
    }
    if (this.canVisit && !this.canVisit(x, z)) return false
    const nextGround = this.groundAt(x, z, currentGround)
    if (nextGround - currentGround > MAX_STEP_UP) return false
    if (currentGround - nextGround > MAX_DROP) return false
    this.playerBox.min.set(x - PLAYER_RADIUS, currentGround + 0.18, z - PLAYER_RADIUS)
    this.playerBox.max.set(x + PLAYER_RADIUS, currentGround + PLAYER_HEIGHT, z + PLAYER_RADIUS)
    for (const collider of this.colliders) {
      if (collider.intersectsBox(this.playerBox)) return false
    }
    return true
  }

  private readonly handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.domElement
    if (locked === this.locked) return
    this.locked = locked
    if (!locked && !this.active) {
      this.keys.clear()
      this.velocity.set(0, 0)
    }
    this.onLockChange?.(this.isActive)
  }

  private readonly handlePointerLockError = (): void => {
    this.onError?.('鼠标锁定没有成功，请再点击一次“进入校园”。')
  }

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (!this.locked || this.active) return
    this.yaw -= event.movementX * LOOK_SENSITIVITY
    this.pitch -= event.movementY * LOOK_SENSITIVITY
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45)
    this.applyLook()
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.locked || this.active) return
    if (
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight' ||
      event.code === 'Space'
    ) {
      event.preventDefault()
    }
    if (event.code === 'KeyR') {
      this.reset()
      return
    }
    this.keys.add(event.code)
  }

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code)
  }

  private readonly handleBlur = (): void => {
    this.keys.clear()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.active = false
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange)
    document.removeEventListener('pointerlockerror', this.handlePointerLockError)
    document.removeEventListener('mousemove', this.handleMouseMove)
    document.removeEventListener('keydown', this.handleKeyDown)
    document.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock()
    }
  }
}
