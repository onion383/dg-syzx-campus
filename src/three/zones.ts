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

export class CampusZones {
  private readonly started = new Set<Zone>()
  private readonly loaded = new Set<Zone>()
  private disposed = false
  private readonly builders: Array<() => void> = []

  constructor(
    private readonly world: World,
    private readonly shared: ReturnType<typeof createHeroLoader>,
    private readonly changed: () => void,
  ) {}

  get complete() { return this.loaded.size === zones.length }

  canVisit(x: number, y: number) {
    return this.complete || requiredZones(x, y).every(zone => this.loaded.has(zone))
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

  private start(zone: Zone) {
    if (this.disposed || this.started.has(zone)) return
    this.started.add(zone)
    const manager = new THREE.LoadingManager()
    const staging = new THREE.Group()
    const colliders: THREE.Box3[] = []
    const { root, materials } = this.world
    manager.onError = url => console.warn('[campus] 素材加载失败：', url)
    manager.onLoad = () => {
      if (this.disposed) return
      // Publish geometry and colliders together. Never show partly decoded buildings.
      mergeInstancedMeshes(staging)
      root.add(...staging.children.slice())
      this.world.colliders.push(...colliders)
      this.loaded.add(zone)
      this.changed()
    }
    // Start transfers now, but spread synchronous geometry creation over separate frames.
    manager.itemStart(zone)
    let build: () => void
    if (zone === 'sports') {
      loadSportsTextures(materials, manager)
      build = () => {
        buildSports(staging, colliders, materials)
        mergeStaticMeshes(staging)
      }
    } else {
      const requests = requestHeroAssets(manager, this.shared, zone)
      build = loadBlenderHeroes(requests, staging, materials, manager, colliders)
    }
    this.builders.push(() => {
      build()
      manager.itemEnd(zone)
    })
    if (this.builders.length === 1) requestAnimationFrame(this.buildNext)
  }

  dispose() { this.disposed = true }
}
