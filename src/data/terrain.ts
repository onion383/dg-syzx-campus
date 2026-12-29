import { dormGround } from './oldDorm'
import { basketballArea, boundary, buildings, MAP, mapToWorld, track, worldToMap } from './campus'

/**
 * 校园地形高差。
 *
 * 2026-12-26：根据 IMG_20260201_100558 的实拍，篮球场明显低于周边道路，
 * 西侧有白瓷砖挡墙、栏杆和一条下行坡道。这里先把篮球场做成下沉场地；
 * 教学楼台地、科学楼大台阶和地基高度将在后续迭代中继续加入同一高度函数。
 */
export const BASKETBALL_DEPTH = 1.2

/**
 * 田径场整体下沉的高度（米）。实拍中从西侧看台和两条入口坡道下到跑道，
 * 看台六级台阶、入口无障碍坡道都与周边校道形成约 2.4m 的高差。
 */
export const TRACK_DEPTH = 2.4
/** 田径场外圈挡墙（看台前挡墙除外）的厚度与高出周边地面的墙帽高度。 */
export const TRACK_WALL_THICKNESS = 0.34
export const TRACK_WALL_TOP = 0.16

/** 西侧看台：6 级看台从跑道面升到周边校道（0m）。 */
export const TRACK_STAND_ROWS = 6
export const TRACK_STAND_DEPTH = 8.4
/** 最下排至跑道外沿的平地，按入口反拍中与分道宽度的比例估算。 */
export const TRACK_APRON_WIDTH = 3.4
export const TRACK_STAND_HALF_LENGTH = 79
// The eight-lane sprint straight continues beyond both tangencies on the west side.
export const TRACK_CHUTE_WIDTH = track.laneCount * track.laneWidth
export const TRACK_STAND_RISE = TRACK_DEPTH / TRACK_STAND_ROWS
export const TRACK_STAND_TREAD = TRACK_STAND_DEPTH / TRACK_STAND_ROWS

/** 两个西侧入口都是斜坡：从校道经小平台、无障碍坡道下到跑道。 */
export const TRACK_ENTRY_WIDTH = 5.6
export const TRACK_ENTRY_CHEEK_THICKNESS = 0.34
export const TRACK_ENTRY_LANDING = 1.4
export const TRACK_ENTRY_RUN = TRACK_STAND_DEPTH - TRACK_ENTRY_LANDING

const trackEdgeX = track.center.x - track.outerHalfWidth
const trackFrontX = trackEdgeX - TRACK_APRON_WIDTH
const trackBackX = trackFrontX - TRACK_STAND_DEPTH

export interface TrackEntrySpec {
  id: 'entry1' | 'entry2'
  label: string
  /** 坡道中心线对应的世界 z。入口1 在主席台南侧，入口2 在主席台北侧。 */
  centerZ: number
  zMin: number
  zMax: number
}

function trackEntry(id: TrackEntrySpec['id'], label: string, centerZ: number): TrackEntrySpec {
  return {
    id,
    label,
    centerZ,
    zMin: centerZ - TRACK_ENTRY_WIDTH / 2,
    zMax: centerZ + TRACK_ENTRY_WIDTH / 2,
  }
}

/** 实拍和平面图上的两个西侧入口；主席台位于二者之间。 */
export const TRACK_ENTRIES: TrackEntrySpec[] = [
  trackEntry('entry1', '入口1', (959 - MAP.originPY) * MAP.metersPerPixel),
  trackEntry('entry2', '入口2', (714 - MAP.originPY) * MAP.metersPerPixel),
]

/** 入口坡道在 x 方向的起止位置（世界坐标；西高东低）。 */
export const TRACK_ENTRY_DIMENSIONS = {
  topX: trackBackX,
  rampStartX: trackBackX + TRACK_ENTRY_LANDING,
  rampEndX: trackFrontX,
  bottomX: trackEdgeX,
} as const

/** 跑道外的草带和弯道四角与跑道同标高。西侧沿看台背面接校园。 */
export const fieldBounds = {
  west: trackBackX,
  east: mapToWorld(boundary.fieldEast, 0).x,
  streetEdge: mapToWorld(boundary.fieldEast, 0).x + 8,
  north: mapToWorld(0, boundary.fieldNorth).z,
  south: mapToWorld(0, boundary.y1).z,
}

/** 入口坡道的标高：西端平台 0m，沿 7m 坡道连续下降到跑道 -2.4m（约 19°）。 */
function trackEntryHeight(x: number): number {
  if (x <= TRACK_ENTRY_DIMENSIONS.rampStartX) return 0
  if (x >= TRACK_ENTRY_DIMENSIONS.rampEndX) return -TRACK_DEPTH
  const t = (x - TRACK_ENTRY_DIMENSIONS.rampStartX) / TRACK_ENTRY_RUN
  return -TRACK_DEPTH * t
}

function trackGroundHeightAtWorld(x: number, z: number): number | null {
  // 两个入口的坡道都从西侧看台背后（0m）下到跑道（-2.4m）。
  for (const entry of TRACK_ENTRIES) {
    if (
      z >= entry.zMin &&
      z <= entry.zMax &&
      x >= TRACK_ENTRY_DIMENSIONS.topX &&
      x <= TRACK_ENTRY_DIMENSIONS.bottomX
    ) {
      return trackEntryHeight(x)
    }
  }
  const { west, north, south } = fieldBounds
  return x >= west && x <= fieldBounds.streetEdge && z >= north && z <= south ? -TRACK_DEPTH : null
}

/** 从跨校道下到篮球场的坡道（地图像素）；y1 是南侧高端，y0 是北侧低端。 */
export const BASKETBALL_RAMP_PX = { x0: 255, x1: 277, y0: 455, y1: 486 }

/**
 * 高一教学楼（teach1）在照片 IMG_20260201_091331 里坐在约 1m 高的灰色石材基座上。
 * 这里把 各体量的实际轮廓向外扩 0.4m 作为可走台地，并给北翼入口加外露台阶。
 */
export const TEACH1_PODIUM_Y = 0.9
// 从广场向西经医务室上坡。坡度根据照片估算，顶端接高一南翼的台地。
export const SENIOR_Y = TEACH1_PODIUM_Y
export const SENIOR_RAMP = { x: 382, y: 1029, w: 56, h: 14 }
export const SENIOR_STAIRS = { x: 221, y: 1123, w: 21, h: 9 }
export const SENIOR_DECKS = [
  { x: 108, y: 874, w: 42, h: 86 },
  { x: 108, y: 960, w: 102, h: 110 },
  { x: 210, y: 960, w: 140, h: 40 },
  { x: 210, y: 1000, w: 145, h: 70 },
  { x: 355, y: 1019, w: 27, h: 34 },
  { x: 106, y: 1070, w: 251, h: 53 },
]

export function seniorHeight(px: number, py: number) {
  const r = SENIOR_RAMP,
    s = SENIOR_STAIRS
  if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
    return (SENIOR_Y * (r.x + r.w - px)) / r.w
  }
  if (px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h) {
    return (SENIOR_Y * (s.y + s.h - py)) / s.h
  }
  for (const d of SENIOR_DECKS) {
    if (px >= d.x && px <= d.x + d.w && py >= d.y && py <= d.y + d.h) return SENIOR_Y
  }
  return 0
}
const TEACH1_PODIUM_MARGIN_PX = 0.4 / MAP.metersPerPixel
const teach1 = buildings.find((b) => b.id === 'teach1')

export const TEACH1_PODIUM_RECTS = (teach1?.volumes ?? []).map((v) => ({
  x: v.rect.x - TEACH1_PODIUM_MARGIN_PX,
  y: v.rect.y - TEACH1_PODIUM_MARGIN_PX,
  w: v.rect.w + TEACH1_PODIUM_MARGIN_PX * 2,
  h: v.rect.h + TEACH1_PODIUM_MARGIN_PX * 2,
}))

const teach1Entrance = teach1?.entrance
const teach1StairsTopY = (teach1Entrance?.py ?? 686) - TEACH1_PODIUM_MARGIN_PX
const teach1StairsHalfWidth = ((teach1Entrance?.width ?? 5) + 0.8) / 2
const teach1StairsRun = 2.6
export const TEACH1_STAIRS_PX = {
  x0: (teach1Entrance?.px ?? 265) - teach1StairsHalfWidth / MAP.metersPerPixel,
  x1: (teach1Entrance?.px ?? 265) + teach1StairsHalfWidth / MAP.metersPerPixel,
  y0: teach1StairsTopY - teach1StairsRun / MAP.metersPerPixel,
  y1: teach1StairsTopY,
}

/**
 * 科学楼 / 大阶梯课室前的台地与宽台阶。
 * 照片 IMG_20260201_172915 里主楼入口在高台上，前方是大台阶；地图上教学区东侧也有一圈弧形台地/坡道。
 * 正面照分四段，每段 14 级由用户确认。级高、平台进深和车道走向按照片估算。
 */
export const SCIENCE_STEPS = { flights:4, perFlight:14, rise:.14, landing:.68 }
export const SCIENCE_TERRACE_Y = SCIENCE_STEPS.flights*SCIENCE_STEPS.perFlight*SCIENCE_STEPS.rise
export const SCIENCE_TERRACE_PX = { x: 286, y: 730, w: 152, h: 200 }
export const SCIENCE_TERRACE_STAIRS_PX = { x0: 438, x1: 486, y0: 808, y1: 832 }

// 车道横穿两排柱之间，越过外柱后向两侧展开。d 为距门廊中轴的图上像素数。
export function scienceSection(d: number) {
  if (d <= 43) {
    const t=Math.max(0,(d-17)/26)
    const ease=t*t*(3-2*t)
    const center=418+29*ease+20*t*t*(t-1)
    const half=5.7+3.3*ease+4*Math.sin(Math.PI*t)**2
    return {inner:center-half,outer:center+half,height:SCIENCE_TERRACE_Y}
  }
  const t=Math.min(1,(d-43)/44)
  return {inner:438+35*t,outer:456+30*t,height:SCIENCE_TERRACE_Y*(1-t)}
}

export const SCIENCE_LOBBY={foot:10.7, run:5.6, rise:3, steps:20, halfWidth:2.65, rear:2.6}

export function scienceBank(px:number, d:number) {
  const {inner,outer,height} = scienceSection(d)
  if(px<=438) return SCIENCE_TERRACE_Y
  if (px < inner && inner > 438) return height+(SCIENCE_TERRACE_Y-height)*Math.min(1,(inner-px)/(inner-438))
  const shoulder = Math.max(438,outer)
  const end=SCIENCE_TERRACE_STAIRS_PX.x1
  return height*Math.max(0, Math.min(1,(end-px)/Math.max(.001,end-shoulder)))
}

/**
 * 图书馆 / 行政楼 / 艺术楼 / 体育馆 / 1号饭堂同样坐在石材基座上。
 * 目前没有这几栋的基座特写，按 091331 里教学楼基座（约 0.9m）和 164938 的台阶关系先做成 0.9m，
 * 基座外扩 0.4m，入口外接外露台阶；有新的正立面照片后再校准高度。
 */
export const CENTRAL_PODIUM_Y = 0.9
export const CANTEEN_BASE = .45
export const CANTEEN_PLATFORM = 3.25
export interface PodiumStairs {
  x0: number
  x1: number
  y0: number
  y1: number
  axis: 'x' | 'y'
  /** 高端在 x0/y0 一侧 */
  topAtMin: boolean
}
export interface CentralPodiumSpec {
  id: string
  height: number
  rects: Array<{ x: number; y: number; w: number; h: number }>
  stairs?: PodiumStairs
}

const CENTRAL_PODIUM_MARGIN_PX = 0.4 / MAP.metersPerPixel
const CENTRAL_PODIUM_STAIR_RUN_PX = 2.2 / MAP.metersPerPixel
const CENTRAL_PODIUM_IDS = ['library', 'admin', 'art', 'gym', 'canteen1'] as const

export const CENTRAL_PODIUM_SPECS: CentralPodiumSpec[] = CENTRAL_PODIUM_IDS.map((id) => {
  const building = buildings.find((b) => b.id === id)
  if (!building) throw new Error(`missing podium building ${id}`)
  const rects = building.volumes.map((v) => ({
    x: v.rect.x - CENTRAL_PODIUM_MARGIN_PX,
    y: v.rect.y - CENTRAL_PODIUM_MARGIN_PX,
    w: v.rect.w + CENTRAL_PODIUM_MARGIN_PX * 2,
    h: v.rect.h + CENTRAL_PODIUM_MARGIN_PX * 2,
  }))
  if (id === 'canteen1') {
    const extension = CANTEEN_PLATFORM / MAP.metersPerPixel - CENTRAL_PODIUM_MARGIN_PX
    rects[0].x -= extension
    rects[0].w += extension
  }
  let stairs: PodiumStairs | undefined
  const entrance = building.entrance
  if (entrance) {
    const side = entrance.side
    const halfWidthPx = (entrance.width + 0.8) / MAP.metersPerPixel / 2
    if (side === 'e') {
      const topX = entrance.px + CENTRAL_PODIUM_MARGIN_PX
      stairs = {
        x0: topX,
        x1: topX + CENTRAL_PODIUM_STAIR_RUN_PX,
        y0: entrance.py - halfWidthPx,
        y1: entrance.py + halfWidthPx,
        axis: 'x',
        topAtMin: true,
      }
    } else if (side === 'w') {
      const topX = id === 'canteen1' ? rects[0].x : entrance.px - CENTRAL_PODIUM_MARGIN_PX
      stairs = {
        x0: topX - (id === 'canteen1' ? 1.2 / MAP.metersPerPixel : CENTRAL_PODIUM_STAIR_RUN_PX),
        x1: topX,
        y0: entrance.py - halfWidthPx,
        y1: entrance.py + halfWidthPx,
        axis: 'x',
        topAtMin: false,
      }
    } else if (side === 's') {
      const topY = entrance.py + CENTRAL_PODIUM_MARGIN_PX
      stairs = {
        x0: entrance.px - halfWidthPx,
        x1: entrance.px + halfWidthPx,
        y0: topY,
        y1: topY + CENTRAL_PODIUM_STAIR_RUN_PX,
        axis: 'y',
        topAtMin: true,
      }
    } else {
      const topY = entrance.py - CENTRAL_PODIUM_MARGIN_PX
      stairs = {
        x0: entrance.px - halfWidthPx,
        x1: entrance.px + halfWidthPx,
        y0: topY - CENTRAL_PODIUM_STAIR_RUN_PX,
        y1: topY,
        axis: 'y',
        topAtMin: false,
      }
    }
  }
  return { id, height: id === 'canteen1' ? CANTEEN_BASE : CENTRAL_PODIUM_Y, rects, stairs }
})

// 南侧后勤入口位于楼梯间与蓝顶厨房之间，平台与主楼基座相接。
export const canteenSideDoor = {px: 678, py: 880, width: 6.7}
const landing = {x: canteenSideDoor.px-10, y: canteenSideDoor.py + CENTRAL_PODIUM_MARGIN_PX, w: 20, h: 5}
CENTRAL_PODIUM_SPECS.push({
  id: 'canteen1', height: CANTEEN_BASE, rects: [landing],
  stairs: {x0: landing.x, x1: landing.x+landing.w, y0: landing.y+landing.h,
    y1: landing.y+landing.h+3.6, axis: 'y', topAtMin: true},
})

export function groundHeightAtMap(px: number, py: number): number {
  if (py >= SENIOR_DECKS[0].y && px <= SENIOR_RAMP.x + SENIOR_RAMP.w) {
    const height = seniorHeight(px, py)
    if (height > 0) return height
  }
  const trackX = (px - MAP.originPX) * MAP.metersPerPixel
  const trackZ = (py - MAP.originPY) * MAP.metersPerPixel
  const trackHeight = trackGroundHeightAtWorld(trackX, trackZ)
  if (trackHeight !== null) return trackHeight
  const ramp = BASKETBALL_RAMP_PX
  if (px >= ramp.x0 && px <= ramp.x1 && py >= ramp.y0 && py <= ramp.y1) {
    const t = (py - ramp.y0) / (ramp.y1 - ramp.y0)
    return -BASKETBALL_DEPTH * (1 - t)
  }
  const stairs = TEACH1_STAIRS_PX
  if (px >= stairs.x0 && px <= stairs.x1 && py >= stairs.y0 && py <= stairs.y1) {
    const t = (py - stairs.y0) / (stairs.y1 - stairs.y0)
    return TEACH1_PODIUM_Y * t
  }
  const terraceStairs = SCIENCE_TERRACE_STAIRS_PX
  if (px >= terraceStairs.x0 && px <= terraceStairs.x1 && py >= terraceStairs.y0 && py <= terraceStairs.y1) {
    const {flights,perFlight,rise,landing}=SCIENCE_STEPS
    const distance=(terraceStairs.x1-px)*MAP.metersPerPixel
    const run=((terraceStairs.x1-terraceStairs.x0)*MAP.metersPerPixel-(flights-1)*landing)/flights
    const flight=Math.min(flights-1,Math.floor(distance/(run+landing)))
    const progress=Math.min(1,(distance-flight*(run+landing))/run)
    return (flight+progress)*perFlight*rise
  }
  const lateral = Math.abs(py-820)
  if(px>438 && px<=terraceStairs.x1 && lateral>12 && py>=730 && py<=930) return scienceBank(px,lateral)
  const localX=(px-377.5)*MAP.metersPerPixel
  const lobby=SCIENCE_LOBBY
  if(localX>=lobby.rear && localX<=lobby.foot && lateral*MAP.metersPerPixel<lobby.halfWidth){
    return SCIENCE_TERRACE_Y+lobby.rise*Math.min(1,(lobby.foot-localX)/lobby.run)
  }
  const terraceAbove = SCIENCE_TERRACE_PX
  if (
    px >= terraceAbove.x &&
    px <= terraceAbove.x + terraceAbove.w &&
    py >= terraceAbove.y &&
    py <= terraceAbove.y + terraceAbove.h
  ) {
    return SCIENCE_TERRACE_Y
  }
  for (const podium of CENTRAL_PODIUM_SPECS) {
    const stair = podium.stairs
    if (stair && px >= stair.x0 && px <= stair.x1 && py >= stair.y0 && py <= stair.y1) {
      const t =
        stair.axis === 'x'
          ? stair.topAtMin
            ? (stair.x1 - px) / (stair.x1 - stair.x0)
            : (px - stair.x0) / (stair.x1 - stair.x0)
          : stair.topAtMin
            ? (stair.y1 - py) / (stair.y1 - stair.y0)
            : (py - stair.y0) / (stair.y1 - stair.y0)
      return podium.height * t
    }
    for (const rect of podium.rects) {
      if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
        return podium.height
      }
    }
  }
  for (const podium of TEACH1_PODIUM_RECTS) {
    if (px >= podium.x && px <= podium.x + podium.w && py >= podium.y && py <= podium.y + podium.h) {
      return TEACH1_PODIUM_Y
    }
  }
  const area = basketballArea
  if (px >= area.x && px <= area.x + area.w && py >= area.y && py <= area.y + area.h) {
    return -BASKETBALL_DEPTH
  }
  return 0
}

export function groundHeightAtWorld(x: number, z: number, previous=0): number {
  const dorm=dormGround(x,z,previous)
  if(dorm!==undefined) return dorm
  const p = worldToMap(x, z)
  return groundHeightAtMap(p.x, p.y)
}
