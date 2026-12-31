import { dormGround } from './oldDorm'
import { boundary, buildings, MAP, mapToWorld, track, worldToMap } from './campus'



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



/**
 * 高三广场、一期和西翼共用高台，穿楼后再上五级到科学楼门厅。
 * 这里把 各体量的实际轮廓向外扩 0.4m 作为可走台地，并给北翼入口加外露台阶。
 */
export const SCIENCE_STEPS = { flights:4, perFlight:14, rise:.14, landing:.68 }
export const SCIENCE_TERRACE_Y = SCIENCE_STEPS.flights*SCIENCE_STEPS.perFlight*SCIENCE_STEPS.rise
export const LINK_STEPS={count:5,rise:.14}
export const TEACH1_PODIUM_Y = SCIENCE_TERRACE_Y - LINK_STEPS.count*LINK_STEPS.rise
// 医务室旁主梯从东向西。地图坐标与踏步标高供模型和漫游共用。
export const SENIOR_Y = TEACH1_PODIUM_Y
export const SENIOR_ENTRY = { x:382,y:1029,w:56,h:14 }
export const SENIOR_GARDEN = {
  path:{x:393,y:1043,w:4,h:9},
  court:{x:386,y:1052,w:17,h:13},
  terrace:{x:394,y:1069,w:33,h:45},
  side:{x:427,y:1083,w:11,h:7},
  terraceLevel:SENIOR_Y/4,
  level:SENIOR_Y*.75,
}
// 连续的种植坡面也用于树木和苏铁落地。
export function seniorBank(x:number,y:number){
  const upper=SENIOR_GARDEN.level-.18,lower=SENIOR_GARDEN.terraceLevel-.105
  if(y<1029) return 7.02-(x-382)*(7.02-.42)/56
  if(y>=1114) return 1.15
  if(y>=1069 && x<394) return lower
  if(x<=403) return y<1052 && x<393 ? upper+(393-x)*(7.02-upper)/11 : upper
  if(x<=427) return upper+(lower-upper)*(x-403)/24
  return lower+(.42-lower)*(x-427)/11
}
// Both approaches start on the plaza. The two pavilions sit at the first and third landing heights.
function stairSections(r:typeof SENIOR_ENTRY,flights:number,landing:number){
  const run=(r.w-landing*(flights-1))/flights
  const sections=[]
  for(let i=0;i<flights;i++){
    const west=r.x+(flights-i-1)*(run+landing)
    const base=i*SENIOR_Y/4,level=(i+1)*SENIOR_Y/4
    sections.push({x:west,y:r.y,w:run,h:r.h,base,level,landing:false})
    if(i<flights-1) sections.push({x:west-landing,y:r.y,w:landing,h:r.h,base:level,level,landing:true})
  }
  return sections
}
export const SENIOR_SECTIONS=[
  ...stairSections(SENIOR_ENTRY,4,4),
  ...stairSections(SENIOR_GARDEN.side,1,0),
]
export const SENIOR_TREADS=SENIOR_SECTIONS.flatMap(section=>{
  if(section.landing) return [section]
  const {x,w,base,level}=section
  return Array.from({length:12},(_,i)=>({
    ...section,x:x+w*(11-i)/12,w:w/12,level:base+(level-base)*(i+1)/12,
  }))
})
export const SENIOR_STAIRS = { x: 221, y: 1123, w: 21, h: 38 }
export const SENIOR_DECKS = [
  { x: 108, y: 874, w: 42, h: 86 },
  { x: 108, y: 960, w: 102, h: 110 },
  { x: 210, y: 960, w: 172, h: 40 },
  { x: 210, y: 1000, w: 172, h: 70 },

  { x: 106, y: 1070, w: 251, h: 53 },
]

export function seniorHeight(px: number, py: number) {
  const s=SENIOR_STAIRS
  if(px>=SENIOR_ENTRY.x && py>=SENIOR_ENTRY.y && py<=SENIOR_GARDEN.terrace.y+SENIOR_GARDEN.terrace.h){
    for(const t of SENIOR_TREADS)
      if(px>=t.x && px<=t.x+t.w+1e-8 && py>=t.y && py<=t.y+t.h) return t.level
    const {path,court,level,terrace,terraceLevel}=SENIOR_GARDEN
    if(px>=terrace.x && px<=terrace.x+terrace.w && py>=terrace.y && py<=terrace.y+terrace.h) return terraceLevel
    for(const t of [path,court])
      if(px>=t.x && px<=t.x+t.w && py>=t.y && py<=t.y+t.h) return level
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

// Both atria have level paving continuous with the classroom galleries.
TEACH1_PODIUM_RECTS.push({x:214,y:760,w:72,h:55},{x:214,y:830,w:72,h:50})
TEACH1_PODIUM_RECTS.push({x:150,y:730,w:64,h:230},{x:350,y:950,w:105,h:50},{x:286,y:930,w:152,h:20},{x:382,y:1000,w:73,h:17})
const teach1Entrance = teach1?.entrance
const teach1StairsTopY = (teach1Entrance?.py ?? 686) - TEACH1_PODIUM_MARGIN_PX
const teach1StairsHalfWidth = ((teach1Entrance?.width ?? 5) + 0.8) / 2
const teach1StairsRun = 12.75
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
export const ADMIN_BASE = .22
export const ADMIN_FIRST_STOREY = 3.7
// 体育馆侧为低地。后廊与图书馆前坪同高，暂按正面一层楼高估算。
export const LIBRARY_TERRACE = ADMIN_BASE + ADMIN_FIRST_STOREY
export function westRoadY(py:number){
  return LIBRARY_TERRACE+(TEACH1_PODIUM_Y-LIBRARY_TERRACE)*Math.min(1,Math.max(0,(py-645)/85))
}
// 西北门内先上短坡，再沿球场向南缓升，末段在球场西南角收平。
export const westGrades = [[142,0],[205,2.12],[402,2.55],[486,LIBRARY_TERRACE],[505,LIBRARY_TERRACE]] as const
export function gateRoadY(y:number){
  for(let i=1;i<westGrades.length;i++){
    const [a,h]=westGrades[i-1],[b,k]=westGrades[i]
    if(y<=b) return h+(k-h)*Math.max(0,(y-a)/(b-a))
  }
  return LIBRARY_TERRACE
}
export const courtPads = [
  // 体育馆西边的平台经器材区接通图书馆。
  [174,440,108,142], [140,440,142,470], [140,383,470,505],
  [105,217,505,645], [217,360,505,670], [360,383,505,516], [360,383,530,540], [360,394,540,650],
] as const
export const courtRamps = [
  {x0:360,x1:430,y0:516,y1:530,axis:'x'},
] as const
export function courtRampY(x:number,y:number,r:typeof courtRamps[number]){
  return LIBRARY_TERRACE*(r.axis==='x'?(r.x1-x)/(r.x1-r.x0):(r.y1-y)/(r.y1-r.y0))
}
// 每段十个踏面，段间平台长三个图上单位。
export const courtSteps = Array.from({length:32},(_,i)=>{
  const landing=i===10 || i===21
  const flight=Math.floor(i/11)
  const x1=419-i-flight*2
  return {x1,x0:x1-(landing?3:1),height:LIBRARY_TERRACE*(i-flight+(landing?0:1))/30}
})
// 4号宿舍西侧直行钢梯。两段之间保留 1.53 米水平休息平台。
export const gateStairs = {
  west:165.5, east:170, south:142, count:12,
  flights:[
    {start:113,end:123,base:0},
    {start:127.5,end:137.5,base:LIBRARY_TERRACE/2},
  ],
} as const
export const gateRise=LIBRARY_TERRACE/(2*gateStairs.count)
function gateStairHeight(x:number,y:number){
  const s=gateStairs
  if(x<s.west || x>s.east || y<s.flights[0].start) return 0
  for(const {start,end,base} of s.flights){
    if(y<start) return base
    if(y<end) return base+gateRise*(1+Math.floor((y-start)*s.count/(end-start)))
  }
  return LIBRARY_TERRACE
}
export function courtGround(x:number,y:number){
  if(y<gateStairs.south && x<174) return gateStairHeight(x,y)
  if(x>=103 && x<140 && y>=142 && y<=505) return gateRoadY(y)
  for(const [x0,x1,y0,y1] of courtPads)
    if(x>=x0 && x<=x1 && y>=y0 && y<=y1) return LIBRARY_TERRACE
  for(const r of courtRamps)
    if(x>=r.x0 && x<=r.x1 && y>=r.y0 && y<=r.y1) return courtRampY(x,y,r)
  if(((y>=505 && y<=516) || (y>=530 && y<=540)) && x>=383 && x<=419)
    return courtSteps.find(s=>x>=s.x0)!.height
  return 0
}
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
// 入口近照下沿裁切，踏步数和平台进深暂按门高推算。
export const LIBRARY_ENTRY = {
  height: 1.8, steps: 12, run: 4.2, width: 17, landing: 4.6,
  galleryEnd: 24, northDepth: 4.25, southDepth: 8.65,
}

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
  if (id === 'admin') return {id,height:ADMIN_BASE,rects}
  if (id === 'library' && entrance) {
    const {height,run,width,landing}=LIBRARY_ENTRY
    const scale=MAP.metersPerPixel
    const x0=entrance.px+landing/scale
    const half=width/(2*scale)
    rects.push({x:entrance.px+CENTRAL_PODIUM_MARGIN_PX,y:entrance.py-half,
      w:landing/scale-CENTRAL_PODIUM_MARGIN_PX,h:2*half})
    const stairs:PodiumStairs={x0,x1:x0+run/scale,y0:entrance.py-half,y1:entrance.py+half,axis:'x',topAtMin:true}
    return {id,height,rects,stairs}
  }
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

const libraryDoor=buildings.find(b=>b.id==='library')!.entrance!
// 南廊架空，楼板和柱网由图书馆模型绘制，不生成实心石材基座。
const southDeck={
  x0:libraryDoor.px, x1:libraryDoor.px+LIBRARY_ENTRY.southDepth/MAP.metersPerPixel,
  y0:libraryDoor.py+LIBRARY_ENTRY.width/2/MAP.metersPerPixel,
  y1:libraryDoor.py+LIBRARY_ENTRY.galleryEnd/MAP.metersPerPixel,
}
const northRamp={
  x0:libraryDoor.px, x1:libraryDoor.px+LIBRARY_ENTRY.northDepth/MAP.metersPerPixel,
  y0:libraryDoor.py-LIBRARY_ENTRY.galleryEnd/MAP.metersPerPixel,
  y1:libraryDoor.py-LIBRARY_ENTRY.width/2/MAP.metersPerPixel,
}

// 南侧后勤入口位于楼梯间与蓝顶厨房之间，平台与主楼基座相接。
export const canteenSideDoor = {px: 678, py: 880, width: 6.7}
const landing = {x: canteenSideDoor.px-10, y: canteenSideDoor.py + CENTRAL_PODIUM_MARGIN_PX, w: 20, h: 5}
CENTRAL_PODIUM_SPECS.push({
  id: 'canteen1', height: CANTEEN_BASE, rects: [landing],
  stairs: {x0: landing.x, x1: landing.x+landing.w, y0: landing.y+landing.h,
    y1: landing.y+landing.h+3.6, axis: 'y', topAtMin: true},
})

export function groundHeightAtMap(px: number, py: number): number {
  if(px>=105 && px<164 && py>=645 && py<=730) return TEACH1_PODIUM_Y
  if(px>=105 && px<=179 && py>=645 && py<=874) return westRoadY(py)
  if(px>=281 && px<=286 && py>=815 && py<=830) return SENIOR_Y+(px-281)*LINK_STEPS.rise
  if (py >= SENIOR_DECKS[0].y && px <= SENIOR_ENTRY.x + SENIOR_ENTRY.w) {
    const height = seniorHeight(px, py)
    if (height > 0) return height
  }
  if(px>=379 && px<=397 && py>=930 && py<=935) return SENIOR_Y+(935-py)*LINK_STEPS.rise
  const trackX = (px - MAP.originPX) * MAP.metersPerPixel
  const trackZ = (py - MAP.originPY) * MAP.metersPerPixel
  const trackHeight = trackGroundHeightAtWorld(trackX, trackZ)
  if (trackHeight !== null) return trackHeight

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
  if(py<=820 && localX>=lobby.rear && localX<=lobby.foot && lateral*MAP.metersPerPixel<lobby.halfWidth){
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
  if(px>=northRamp.x0 && px<=northRamp.x1 && py>=northRamp.y0 && py<=northRamp.y1)
    return LIBRARY_TERRACE+LIBRARY_ENTRY.height*(py-northRamp.y0)/(northRamp.y1-northRamp.y0)
  if(px>=southDeck.x0 && px<=southDeck.x1 && py>=southDeck.y0 && py<=southDeck.y1)
    return LIBRARY_TERRACE+LIBRARY_ENTRY.height
  for (const podium of CENTRAL_PODIUM_SPECS) {
    if(podium.id==='admin' && px<=394 && py>=540 && py<=650) return LIBRARY_TERRACE
    const offset=podium.id==='library'?LIBRARY_TERRACE:0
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
      return offset + podium.height * t
    }
    for (const rect of podium.rects) {
      if (px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h) {
        return offset + podium.height
      }
    }
  }
  const court=courtGround(px,py)
  if(court>0) return court
  for (const podium of TEACH1_PODIUM_RECTS) {
    if (px >= podium.x && px <= podium.x + podium.w && py >= podium.y && py <= podium.y + podium.h) {
      return TEACH1_PODIUM_Y
    }
  }

  return 0
}

export function groundHeightAtWorld(x: number, z: number, previous=0): number {
  const p = worldToMap(x, z)
  const base=courtGround(p.x,p.y)
  const dorm=dormGround(x,z,previous-base)
  if(dorm!==undefined) return base+dorm
  return groundHeightAtMap(p.x, p.y)
}
