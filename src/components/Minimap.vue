<script setup lang="ts">
import { computed } from 'vue'
import {
  basketballArea,
  boundary,
  buildings,
  gateApproach,
  mapPalette,
  paths,
  pondPolygonPx,
  smallCourtsArea,
  tennisArea,
  track,
  worldToMap,
} from '../data/campus'
import type { PlayerMapPose } from '../three/experience'
import { SENIOR_DECKS, SENIOR_ENTRY, SENIOR_GARDEN, SENIOR_STAIRS, TRACK_ENTRIES, TRACK_STAND_HALF_LENGTH,
  TRACK_CHUTE_WIDTH, TRACK_APRON_WIDTH, TRACK_STAND_DEPTH, TRACK_ENTRY_WIDTH } from '../data/terrain'

const props = defineProps<{
  pose: PlayerMapPose | null
}>()

const VIEW = { x: 62, y: 56, w: 1176, h: gateApproach.end + 42 }
const VIEW_BOX = `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`

const outline = [
  [boundary.x0, boundary.y0], [boundary.dormEast, boundary.y0],
  [boundary.dormEast, boundary.fieldNorth], [boundary.fieldEast, boundary.fieldNorth],
  [boundary.fieldEast, boundary.y1], [gateApproach.east, boundary.y1],
  [gateApproach.east, gateApproach.end], [gateApproach.west, gateApproach.end],
  [gateApproach.west, boundary.y1], [boundary.x0, boundary.y1],
].map(point => point.join(',')).join(' ')

const pathColors: Record<string, string> = {
  pavers: '#b6b1a7',
  brick: '#b18981',
  asphalt: '#70757a',
  concrete: '#c5c1b8',
}

const mapPaths = computed(() => paths.map((path) => ({ ...path, fill: pathColors[path.surface] })))

const mapBuildings = computed(() =>
  buildings.flatMap((building) =>
    building.volumes.map((volume, index) => ({
      key: `${building.id}-${index}`,
      id: building.id,
      ...volume.rect,
      fill: mapPalette[building.material],
    })),
  ),
)

const trackPx = computed(() => {
  const center = worldToMap(track.center.x, track.center.z)
  const halfW = track.outerHalfWidth / 0.34
  const halfL = track.outerHalfLength / 0.34
  const innerHalfW = 34 / .34
  const innerHalfL = 52.5 / .34
  return {
    outer: { x: center.x - halfW, y: center.y - halfL, w: halfW * 2, h: halfL * 2, rx: halfW },
    inner: { x: center.x - innerHalfW, y: center.y - innerHalfL, w: innerHalfW * 2, h: innerHalfL * 2, rx: innerHalfW },
    center,
  }
})

const pondPoints = computed(() => pondPolygonPx.map((p) => `${p.x},${p.y}`).join(' '))

const marker = computed(() => {
  if (!props.pose) return null
  return {
    x: props.pose.px,
    y: props.pose.py,
    rotate: (-props.pose.yaw * 180) / Math.PI,
  }
})
</script>

<template>
  <div class="minimap" aria-label="校园小地图">
    <div class="minimap-head">
      <span>校园平面</span>
      <span class="minimap-north">N ↑</span>
    </div>
    <svg :viewBox="VIEW_BOX" role="img" aria-label="校园平面示意图">
      <rect
        :x="VIEW.x"
        :y="VIEW.y"
        :width="VIEW.w"
        :height="VIEW.h"
        fill="#16241a"
      />
      <polygon
        :points="outline"
        fill="#3b6234"
        stroke="#98ad8e"
        stroke-width="4"
      />
      <rect
        v-for="path in mapPaths"
        :key="path.id"
        :x="path.rect.x"
        :y="path.rect.y"
        :width="path.rect.w"
        :height="path.rect.h"
        :fill="path.fill"
      />
      <!-- 跑道与内场 -->
      <rect v-for="rect in [...SENIOR_DECKS, SENIOR_STAIRS]" :key="rect.y" :x="rect.x" :y="rect.y" :width="rect.w" :height="rect.h" fill="#bbb7aa"/>
      <rect v-for="r in [SENIOR_GARDEN.path,SENIOR_GARDEN.court,SENIOR_GARDEN.terrace,SENIOR_GARDEN.side]" :key="r.x" :x="r.x" :y="r.y" :width="r.w" :height="r.h" fill="#c6bdae"/>
      <rect x="414" y="1072" width="10" height="10" fill="#b04c35"/>
      <rect x="390" y="1053" width="10" height="10" fill="#b04c35"/>
      <rect :x="SENIOR_ENTRY.x" :y="SENIOR_ENTRY.y" :width="SENIOR_ENTRY.w" :height="SENIOR_ENTRY.h" fill="#ebcd87"/>
      <rect
        :x="trackPx.outer.x"
        :y="trackPx.outer.y"
        :width="trackPx.outer.w"
        :height="trackPx.outer.h"
        :rx="trackPx.outer.rx"
        :ry="trackPx.outer.rx"
        fill="#b34b33"
      />
        <rect :x="trackPx.outer.x" :y="trackPx.center.y-TRACK_STAND_HALF_LENGTH/.34"
          :width="TRACK_CHUTE_WIDTH/.34" :height="2*TRACK_STAND_HALF_LENGTH/.34" fill="#b34b33" />
        <rect :x="trackPx.outer.x-TRACK_APRON_WIDTH/.34" :y="trackPx.center.y-TRACK_STAND_HALF_LENGTH/.34"
          :width="TRACK_APRON_WIDTH/.34" :height="2*TRACK_STAND_HALF_LENGTH/.34" fill="#226451"/>
        <rect :x="trackPx.outer.x-(TRACK_STAND_DEPTH+TRACK_APRON_WIDTH)/.34" :y="trackPx.center.y-TRACK_STAND_HALF_LENGTH/.34"
          :width="TRACK_STAND_DEPTH/.34" :height="2*TRACK_STAND_HALF_LENGTH/.34" fill="#299990"/>
        <rect v-for="entry in TRACK_ENTRIES" :key="entry.id" :x="trackPx.outer.x-(TRACK_STAND_DEPTH+TRACK_APRON_WIDTH)/.34-24"
          :y="worldToMap(0,entry.zMin).y" :width="(TRACK_STAND_DEPTH+TRACK_APRON_WIDTH)/.34+24" :height="TRACK_ENTRY_WIDTH/.34" fill="#f6cb78"/>
        <rect :x="trackPx.outer.x-(TRACK_STAND_DEPTH+TRACK_APRON_WIDTH)/.34" :y="trackPx.center.y-21"
          :width="TRACK_STAND_DEPTH/.34" height="42" fill="#9f392a"/>
        <rect
          :x="trackPx.inner.x"
        :y="trackPx.inner.y"
        :width="trackPx.inner.w"
        :height="trackPx.inner.h"
        fill="#3d793b"
      />
      <line
        :x1="trackPx.center.x - 96"
        :x2="trackPx.center.x + 96"
        :y1="trackPx.center.y"
        :y2="trackPx.center.y"
        stroke="rgba(255,255,255,.45)"
        stroke-width="2"
      />
      <!-- 篮球场 -->
      <rect
        :x="basketballArea.x"
        :y="basketballArea.y"
        :width="basketballArea.w"
        :height="basketballArea.h"
        fill="#8f4033"
        stroke="#2f7a4c"
        stroke-width="14"
      />
      <rect
        :x="smallCourtsArea.x"
        :y="smallCourtsArea.y"
        :width="smallCourtsArea.w"
        :height="smallCourtsArea.h"
        fill="#8f4033"
        stroke="#2f7a4c"
        stroke-width="10"
      />
      <rect x="164.5" y="505" width="14" height="369" fill="#bbb7aa"/>
      <path d="M141 451L159 473M107 505H162" stroke="#203c36" stroke-width="4"/>
      <rect x="108" y="599" width="55" height="45" fill="#329e89"/>
      <circle cx="142" cy="682" r="19" fill="#779745" stroke="#c0c5ae" stroke-width="3"/>
      <rect x="107" y="743" width="57" height="62" fill="#329e89"/>
      <path d="M135.5 599V644M107 774H164" stroke="#e3ebd9" stroke-width="3"/>
      <!-- 网球场 -->
      <rect
        :x="tennisArea.x"
        :y="tennisArea.y"
        :width="tennisArea.w"
        :height="tennisArea.h"
        rx="10"
        fill="#2f7a4c"
        stroke="#8f4033"
        stroke-width="12"
      />
      <!-- 水池 -->
      <polygon :points="pondPoints" fill="#3aa6d6" stroke="#d8e9ea" stroke-width="3" />
      <!-- 建筑 -->
      <rect
        v-for="building in mapBuildings"
        :key="building.key"
        :x="building.x"
        :y="building.y"
        :width="building.w"
        :height="building.h"
        :fill="building.fill"
        stroke="#4b4a43"
        stroke-width="1.6"
      />
      <!-- 东南门主入口标记 -->
      <circle cx="515" :cy="gateApproach.end" r="8" fill="#e8c56a" stroke="#4a3a18" stroke-width="2" />
      <!-- 玩家 -->
      <g v-if="marker" :transform="`translate(${marker.x} ${marker.y}) rotate(${marker.rotate})`">
        <path
          d="M 0 -36 L 22 24 L 0 12 L -22 24 Z"
          fill="#ffd86b"
          stroke="#20180a"
          stroke-width="3"
          stroke-linejoin="round"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.minimap {
  width: 196px;
  padding: 8px 8px 6px;
  border-radius: 16px;
  background: rgba(10, 17, 22, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  user-select: none;
}

.minimap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1px 4px 6px;
  color: rgba(245, 240, 225, 0.9);
  font-size: 11px;
  letter-spacing: 0.12em;
  font-weight: 600;
}

.minimap-north {
  color: #f0cd7c;
  letter-spacing: 0.02em;
}

svg {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 10px;
  background: #16241a;
}
</style>
