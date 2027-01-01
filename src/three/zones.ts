import * as THREE from 'three'
import { gateApproach } from '../data/campus'
import { buildSports } from './grounds'
import { createHeroLoader, loadBlenderHeroes, requestHeroAssets } from './heroes'
import { loadSportsTextures } from './materials'
import { mergeStaticMeshes } from './staticMeshes'
import { mergeInstancedMeshes } from './instancing'
import type { World } from './world'

const zones = ['south', 'north', 'sports'] as const
type Zone = typeof zones[number]

// At the junctions wait for both adjoining collision sets.
function requiredZones(x: number, y: number): Zone[] {
  if (y >= gateApproach.start) return []
  if (x >= 870) return ['sports']
  const result: Zone[] = []
  if (y >= 700 || (x > 540 && y >= 560)) result.push('south')
  if (y <= 740) result.push('north')
  if (x >= 770 || (x < 430 && y < 620)) result.push('sports')
  return result
}

interface ZoneStage {
  manager: THREE.LoadingManager
  staging: THREE.Group
  colliders: THREE.Box3[]
  /** 启动模型字节流的解码/解析（null 表示该分区不需要） */
  startModels: (() => void) | null
  /** 同步构建程序化几何（需要分散到多帧执行） */
  build: () => void
}

export class CampusZones {
  private readonly prepared = new Map<Zone, ZoneStage>()
  private readonly queued = new Set<Zone>()
  private readonly loaded = new Set<Zone>()
  private disposed = false
  private readonly builders: Array<() => void> = []

  constructor(
    private readonly world: World,
    private readonly shared: ReturnType<typeof createHeroLoader>,
    private readonly changed: () => void,
    /** 发布前预热分组（编译 shader + 预上传纹理），完成后才并入场景 */
    private readonly warmup?: (group: THREE.Group) => Promise<void>,
  ) {}

  get complete() { return this.loaded.size === zones.length }

  canVisit(x: number, y: number) {
    return this.complete || requiredZones(x, y).every(zone => this.loaded.has(zone))
  }

  /** 只发起素材下载（模型/贴图请求），不构建几何，让下载与首屏资源并行。 */
  prefetchAll() {
    for (const zone of zones) this.prepare(zone)
  }

  prioritize(x: number, y: number) {
    for (const zone of requiredZones(x, y)) this.start(zone)
  }

  startRemaining() {
    for (const zone of zones) this.start(zone)
  }

  private buildNext = () => {
    if (this.disposed) return
    this.builders.shift()?.()
    if (this.builders.length) requestAnimationFrame(this.buildNext)
  }

  private prepare(zone: Zone): ZoneStage | null {
    const existing = this.prepared.get(zone)
    if (existing) return existing
    if (this.disposed || this.queued.has(zone) || this.loaded.has(zone)) return null
    const manager = new THREE.LoadingManager()
    const staging = new THREE.Group()
    const colliders: THREE.Box3[] = []
    const { root, materials } = this.world
    let publishing = false
    const warmup = (group: THREE.Group): Promise<void> =>
      this.warmup ? this.warmup(group) : Promise.resolve()
    manager.onError = url => console.warn('[campus] 素材加载失败：', url)
    manager.onLoad = () => {
      if (this.disposed || publishing) return
      publishing = true
      // Publish geometry and colliders together. Never show partly decoded buildings.
      mergeStaticMeshes(staging, { includeTransparent: true })
      mergeInstancedMeshes(staging)
      const publish = () => {
        if (this.disposed) return
        root.add(...staging.children.slice())
        this.world.colliders.push(...colliders)
        this.loaded.add(zone)
        this.changed()
      }
      // 发布前先异步编译 shader、预上传纹理，发布帧不再同步编译造成长帧。
      void warmup(staging).then(publish, publish)
    }
    // 保持分区计数直到构建完成，避免下载完成的素材提前触发 onLoad。
    manager.itemStart(zone)
    let startModels: (() => void) | null = null
    let build: () => void
    if (zone === 'sports') {
      loadSportsTextures(materials, manager)
      build = () => {
        buildSports(staging, colliders, materials)
        mergeStaticMeshes(staging, { includeTransparent: true })
      }
    } else {
      const requests = requestHeroAssets(manager, this.shared, zone)
      let decorate: (() => void) | null = null
      // 预取只下载字节流；解码/解析与程序化建筑构建留到首帧之后的构建阶段。
      startModels = () => {
        if (decorate) return
        decorate = loadBlenderHeroes(requests, staging, materials, manager, colliders)
      }
      build = () => {
        startModels?.()
        decorate?.()
      }
    }
    const stage: ZoneStage = { manager, staging, colliders, startModels, build }
    this.prepared.set(zone, stage)
    return stage
  }

  private start(zone: Zone) {
    if (this.disposed || this.queued.has(zone) || this.loaded.has(zone)) return
    const stage = this.prepare(zone)
    if (!stage) return
    this.queued.add(zone)
    // 模型解码尽早启动，与其它分区的程序化构建错开重叠。
    stage.startModels?.()
    // Start transfers now, but spread synchronous geometry creation over separate frames.
    this.builders.push(() => {
      stage.build()
      stage.manager.itemEnd(zone)
    })
    if (this.builders.length === 1) requestAnimationFrame(this.buildNext)
  }

  dispose() { this.disposed = true }
}
