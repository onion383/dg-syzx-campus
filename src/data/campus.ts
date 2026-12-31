/**
 * 东莞实验中学校园布局数据（v0）
 *
 * 坐标来源：
 * - 以用户提供的《东莞实验中学2023级高一新生报到指引》平面示意图为主，
 *   所有图元先记录为“地图像素坐标”（1280 × 1345），再统一换算成米。
 * - 比例尺 0.34 m/px 由图中 400 米跑道（外沿约 177m × 92m）与卫星图交叉校准。
 * - 建筑高度/层数多为估算值（见 description / docs），等待回校实拍后修正。
 *
 * 地图坐标系：x 向右（东），y 向下（南）；世界坐标：x 向东，z 向南，y 向上。
 */

import { dormBuildings } from './zones/dorms'
import { publicBuildings } from './zones/public'
import { teachingBuildings } from './zones/teaching'

export interface PixelRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PixelPoint {
  x: number
  y: number
}

export const MAP = {
  width: 1280,
  height: 1345,
  originPX: 640,
  originPY: 650,
  metersPerPixel: 0.34,
} as const

export type FacadeSide = 'n' | 's' | 'e' | 'w'
export type MaterialKind = 'tile' | 'stonePaint'
export type BuildingKind =
  | 'teaching'
  | 'dorm'
  | 'tower'
  | 'gym'
  | 'library'
  | 'admin'
  | 'art'
  | 'canteen'
  | 'medical'
  | 'service'

export interface WorldPoint {
  x: number
  z: number
}

export function mapToWorld(px: number, py: number): WorldPoint {
  return {
    x: (px - MAP.originPX) * MAP.metersPerPixel,
    z: (py - MAP.originPY) * MAP.metersPerPixel,
  }
}

export function worldToMap(x: number, z: number): PixelPoint {
  return {
    x: x / MAP.metersPerPixel + MAP.originPX,
    y: z / MAP.metersPerPixel + MAP.originPY,
  }
}

export interface WorldRect {
  cx: number
  cz: number
  w: number
  d: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export function rectToWorld(rect: PixelRect): WorldRect {
  const s = MAP.metersPerPixel
  const minX = (rect.x - MAP.originPX) * s
  const minZ = (rect.y - MAP.originPY) * s
  const w = rect.w * s
  const d = rect.h * s
  return { cx: minX + w / 2, cz: minZ + d / 2, w, d, minX, maxX: minX + w, minZ, maxZ: minZ + d }
}

export function pointInRect(px: number, py: number, rect: PixelRect, padPx = 0): boolean {
  return (
    px >= rect.x - padPx &&
    px <= rect.x + rect.w + padPx &&
    py >= rect.y - padPx &&
    py <= rect.y + rect.h + padPx
  )
}

export interface BuildingVolume {
  rect: PixelRect
  /** 世界高度（米），不含 baseY */
  height: number
  /** 地上层数 */
  floors: number
  /** 起始高度（米），用于 5 号宿舍塔楼这种从裙楼顶升起的体量 */
  baseY?: number
  openCorridor?: boolean
  windows?: boolean
}

export interface BuildingSign {
  text: string
  /** 立面所在的像素坐标（必须在立面上） */
  px: number
  py: number
  side: FacadeSide
  /** 字牌中心的世界高度 */
  y: number
  width: number
  height: number
  color?: string
  glow?: boolean
}

export interface BuildingEntrance {
  px: number
  py: number
  side: FacadeSide
  width: number
  height: number
  canopy?: boolean
  steps?: boolean
}

export interface WindowConfig {
  width: number
  height: number
  /** 立面窗间中心距（米） */
  spacing: number
}

export interface BuildingDef {
  id: string
  name: string
  shortName?: string
  kind: BuildingKind
  material: MaterialKind
  description: string
  volumes: BuildingVolume[]
  /** 是否做外廊/阳台（上层栏杆 + 楼板）；默认值按 kind 决定 */
  openCorridor?: boolean
  window?: Partial<WindowConfig>
  signs?: BuildingSign[]
  entrance?: BuildingEntrance
}

/**
 * 建筑体量（地图像素坐标）。所有体积都是示意近似，
 * 不是测绘成果；层数与高度按照片/官网与常识估算。
 */
export const buildings: BuildingDef[] = [
  ...teachingBuildings,
  ...publicBuildings,
  ...dormBuildings,
]

/** 地面铺装（地图像素矩形）；y 高度由世界构建器按类型分层处理 */
export type SurfaceKind = 'pavers' | 'brick' | 'asphalt' | 'concrete'

export interface PathDef {
  id: string
  rect: PixelRect
  surface: SurfaceKind
  /** 说明文字，不参与渲染 */
  note?: string
}

// 南墙在入口处折向南，两条短墙在门楼和门卫处收口。
// 标注图约 320:200，航拍广场端的铺装约占墙距六成。门卫侧保留独立人行道。
export const gateApproach = {
  center: 515, west: 486, east: 544, start: 1160, end: 1256,
  roadWest: 497, divider: 528, roadEast: 535.5,
}
export const paths: PathDef[] = [
  { id: 'mainAvenue', rect: { x: 486, y: 520, w: 58, h: gateApproach.start - 520 }, surface: 'pavers', note: '东南门—中心区主路' },
  { id: 'gateDrive', rect: { x: gateApproach.roadWest, y: gateApproach.start, w: gateApproach.divider - gateApproach.roadWest, h: gateApproach.end - gateApproach.start - 4 }, surface: 'concrete', note: '东南门车行道' },
  { id: 'gateWalk', rect: { x: gateApproach.divider, y: gateApproach.start, w: gateApproach.roadEast - gateApproach.divider, h: gateApproach.end - gateApproach.start + 7 }, surface: 'pavers', note: '门卫室左侧人行道' },
  { id: 'gateForecourt', rect: { x: 452, y: gateApproach.end - 4, w: 126, h: 84 }, surface: 'concrete', note: '东南门外小广场（黄色网格水泥地）' },
  { id: 'dropOffPlaza', rect: { x: 430, y: 476, w: 204, h: 92 }, surface: 'pavers', note: '学生下车/家长接送区' },
  { id: 'crossDrive', rect: { x: 100, y: 486, w: 706, h: 34 }, surface: 'asphalt', note: '体育馆南侧横向车道' },
  { id: 'courtTurn', rect: { x: 306, y: 453, w: 98, h: 33 }, surface: 'asphalt', note: '绕过连廊支坡的横向通路' },
  { id: 'adminLanding', rect: { x: 384, y: 520, w: 48, h: 20 }, surface: 'asphalt', note: '行政楼北梯下平台' },
  { id: 'westDrive', rect: { x: 106, y: 100, w: 34, h: 420 }, surface: 'asphalt', note: '西北门—篮球场西侧车道' },
  { id: 'northDrive', rect: { x: 612, y: 100, w: 42, h: 402 }, surface: 'asphalt', note: '北门—体育馆东侧车道' },
  { id: 'libraryWalk', rect: { x: 330, y: 520, w: 54, h: 160 }, surface: 'pavers', note: '图书馆与行政楼之间' },
  { id: 'adminCourt', rect: { x: 432, y: 520, w: 54, h: 132 }, surface: 'asphalt', note: '行政楼前场' },
  { id: 'artForecourt', rect: { x: 336, y: 696, w: 150, h: 32 }, surface: 'pavers', note: '艺术楼南侧' },
  { id: 'eastWalk', rect: { x: 438, y: 696, w: 46, h: 464 }, surface: 'pavers', note: '教学区东侧人行道' },
  { id: 'westGardenWalk', rect: { x: 560, y: 932, w: 45, h: 228 }, surface: 'pavers', note: '地理园西侧' },
  { id: 'canteenPlaza', rect: { x: 544, y: 747, w: 81, h: 160 }, surface: 'pavers', note: '学生食堂前广场' },
  { id: 'canteenService', rect: { x: 625, y: 880, w: 153, h: 32 }, surface: 'brick', note: '食堂南侧后勤院' },
  { id: 'kitchenLane', rect: {x: 622, y: 912, w: 156, h: 16}, surface: 'concrete', note: '后厨外侧通道' },
  { id: 'canteenSouth', rect: { x: 598, y: 928, w: 242, h: 42 }, surface: 'pavers', note: '1号饭堂南侧' },
  { id: 'dormCross1', rect: { x: 642, y: 384, w: 162, h: 22 }, surface: 'pavers', note: '3号—2号宿舍之间' },
  { id: 'dormCross2', rect: { x: 642, y: 538, w: 162, h: 22 }, surface: 'pavers', note: '2号—1号宿舍之间' },
  { id: 'dormCross3', rect: { x: 642, y: 706, w: 162, h: 20 }, surface: 'pavers', note: '1号宿舍南侧' },
  { id: 'northGatePlaza', rect: { x: 600, y: 100, w: 78, h: 30 }, surface: 'pavers', note: '北门内' },
  { id: 'nwGatePlaza', rect: { x: 96, y: 96, w: 60, h: 30 }, surface: 'pavers', note: '西北门内' },
  { id: 'gateApron', rect: { x: 484, y: 1136, w: 76, h: 24 }, surface: 'pavers', note: '入口接广场' },
  { id: 'brickPlaza', rect: { x: 452, y: 932, w: 230, h: 138 }, surface: 'brick', note: '地球仪/雕塑广场' },
]

/** 校园边界与三个门（地图像素） */
export const boundary = {
  x0: 102,
  dormEast: 814,
  fieldEast: 1204,
  fieldNorth: 581,
  y0: 103,
  y1: gateApproach.start,
  gates: [
    { id: 'nw', name: '西北门', side: 'n' as FacadeSide, cx: 122, half: 20, main: false },
    { id: 'north', name: '北门', side: 'n' as FacadeSide, cx: 636, half: 25, main: false },
    { id: 'se', name: '东南门', side: 's' as FacadeSide, cx: 515, half: 29, main: true },
  ],
}

/** 东南门正前方的出生点（地图像素） */
export const spawn = { px: 515, py: gateApproach.end + 50, yaw: 0 }

/** 玩家可活动范围，防止走出世界（地图像素） */
export const playerLimitPx = { x0: 58, y0: 48, x1: 1236, y1: gateApproach.end + 84 }

export interface AreaDef {
  id: string
  name: string
  rect: PixelRect
  priority?: number
}

/** HUD 区域名称（世界构建器之外，仅用于位置显示） */
export const areas: AreaDef[] = [
  { id:'pavilionSteps',name:'低平台小阶梯',rect:{x:427,y:1083,w:11,h:7},priority:5 },
  { id:'lowerGarden',name:'高三 · 大平台与角亭',rect:{x:394,y:1069,w:33,h:45},priority:5 },
  { id:'seniorPavilion',name:'思远亭',rect:{x:386,y:1043,w:17,h:22},priority:5 },
  { id:'seniorApproach',name:'医务室旁 · 高三入口阶梯',rect:{x:382,y:1029,w:56,h:14},priority:5 },
  { id:'seniorCourt',name:'高三教学楼前庭',rect:{x:210,y:960,w:145,h:110},priority:15 },
  { id: 'seGate', name: '东南门', rect: { x: 470, y: gateApproach.start, w: 110, h: gateApproach.end - gateApproach.start + 84 }, priority: 10 },
  { id: 'northGate', name: '北门', rect: { x: 590, y: 90, w: 100, h: 40 }, priority: 10 },
  { id: 'nwGate', name: '西北门', rect: { x: 90, y: 88, w: 76, h: 40 }, priority: 10 },
  { id: 'plaza', name: '中心广场（地球仪）', rect: { x: 438, y: 922, w: 270, h: 160 }, priority: 20 },
  { id: 'track', name: '运动场', rect: { x: 893, y: boundary.fieldNorth, w: boundary.fieldEast - 893, h: boundary.y1 - boundary.fieldNorth }, priority: 30 },
  { id: 'basketball', name: '篮球场', rect: { x: 145, y: 190, w: 292, h: 265 }, priority: 30 },
  { id:'westBadminton',name:'图书馆旁羽毛球场',rect:{x:107,y:599,w:57,h:46},priority:30 },
  { id:'tankGarden',name:'蓄水池草坪',rect:{x:105,y:645,w:59,h:98},priority:30 },
  { id:'upperBadminton',name:'办公楼旁羽毛球场',rect:{x:107,y:743,w:57,h:62},priority:30 },
  { id: 'smallCourts', name: '图书馆旁篮球场', rect: { x: 109, y: 509, w: 52, h: 89 }, priority: 30 },
  { id: 'tennis', name: '网球场', rect: { x: 790, y: 970, w: 110, h: 160 }, priority: 30 },
  { id: 'garden', name: '地理园', rect: { x: 580, y: 950, w: 310, h: 210 }, priority: 40 },
  { id: 'eastDorms', name: '学生宿舍区', rect: { x: 635, y: 240, w: 160, h: 470 }, priority: 50 },
  { id: 'northDorms', name: '北侧宿舍区', rect: { x: 445, y: 120, w: 340, h: 70 }, priority: 50 },
  { id: 'teaching', name: '教学区', rect: { x: 100, y: 650, w: 380, h: 530 }, priority: 60 },
]

/** 400 米跑道（世界坐标、米） */
export const track = {
  center: mapToWorld(1058, 863),
  outerHalfWidth: 44.2,
  outerHalfLength: 88.3,
  laneWidth: 1.22,
  laneCount: 8,
}

/** 西北篮球场区域（地图像素） */
export const basketballArea = { x: 150, y: 201, w: 266, h: 245 }
export const smallCourtsArea = { x: 109, y: 509, w: 52, h: 89 }

/** 网球场（地图像素中心与尺寸） */
export const tennisArea = { x: 792, y: 978, w: 96, h: 132 }

/** 地理园水池（地图像素多边形，东南向有一条小尾巴） */
export const pondPolygonPx: PixelPoint[] = [
  { x: 656, y: 1002 },
  { x: 666, y: 983 },
  { x: 694, y: 974 },
  { x: 724, y: 983 },
  { x: 740, y: 1008 },
  { x: 738, y: 1034 },
  { x: 718, y: 1052 },
  { x: 690, y: 1058 },
  { x: 670, y: 1070 },
  { x: 650, y: 1092 },
  { x: 632, y: 1094 },
  { x: 624, y: 1078 },
  { x: 636, y: 1058 },
  { x: 646, y: 1036 },
]

/** 中心不锈钢雕塑（地球仪/原子 + 螺旋）位置 */
export const sculpturePx = { x: 518, y: 1000 }

/** 东南门外的大字校名与门卫室 */
export const gateDetails = {
  se: { px: 515, py: gateApproach.end, half: 29, guardLeft: { x: 452, y: gateApproach.end - 8, w: 28, h: 22 }, guardRight: { x: 552, y: gateApproach.end - 8, w: 26, h: 22 } },
}

/** 用于地图/小地图的简单调色板 */
export const mapPalette = {
  tile: '#e6e3dc',
  stonePaint: '#d8c59d',
  water: '#37a8d8',
  track: '#b5462f',
  lawn: '#4d7c39',
  court: '#2e7d4f',
  path: '#b8b5ae',
  brick: '#b98a80',
  asphalt: '#6f7275',
} as const
