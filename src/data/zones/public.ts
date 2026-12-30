import type { BuildingDef } from '../campus'

// 以行政楼屋檐为参照估算。体育馆原始 GLB 的主体高 23 m，南侧檐口高 24.17 m。
export const GYM_HEIGHT_SCALE = .74
export const GYM_SIGN_CENTER = 27.72

/** 公共区：体育馆、图书馆、行政办公楼、艺术楼（地图像素坐标，见 data/campus.ts 的说明） */
export const publicBuildings: BuildingDef[] = [
  {
    id: 'gym',
    name: '体育馆',
    shortName: '体育馆',
    kind: 'gym',
    material: 'tile',
    description: '中大跨室内体育馆，南侧入口；室内为钢桁架屋盖 + 蓝色运动地面（照片 30 周年庆典）。',
    volumes: [{ rect: { x: 450, y: 236, w: 165, h: 236 }, height: 23*GYM_HEIGHT_SCALE, floors: 1 }],
    window: { width: 2.4, height: 3.2, spacing: 7 },
    signs: [{ text: '为每一个学生的终身发展夯实基础', px: 532.5, py: 472, side: 's', y: GYM_SIGN_CENTER*GYM_HEIGHT_SCALE, width: 59, height: 3.64 }],
    entrance: { px: 532.5, py: 472, side: 's', width: 7.4, height: 3.8, canopy: true, steps: true },
  },
  {
    id: 'library',
    name: '图书馆',
    shortName: '图书馆',
    kind: 'library',
    material: 'tile',
    description: '图书馆三层为报告厅（地图/公众号信息）；东侧为入口。',
    volumes: [{ rect: { x: 218, y: 540, w: 110, h: 115 }, height: 19.5, floors: 5 }],
    signs: [{ text: '图书馆', px: 328, py: 597.5, side: 'e', y: 4.55, width: 3.5, height: .75 }],
    entrance: { px: 328, py: 597.5, side: 'e', width: 4.2, height: 3.8, canopy: true, steps: true },
  },
  {
    id: 'admin',
    name: '行政办公楼',
    shortName: '行政办公楼',
    kind: 'admin',
    material: 'tile',
    description: '五层办公楼，第六层为天台。主干道侧设两处入口，图书馆侧为外廊。',
    volumes: [{ rect: { x: 386, y: 540, w: 46, h: 110 }, height: 21.3, floors: 5 }],
    signs: [{ text: '行政办公楼', px: 432, py: 596, side: 'e', y: 11, width: .82, height: 7.7 }],
    entrance: { px: 432, py: 603, side: 'e', width: 2.65, height: 2.8, canopy: true, steps: true },
  },
  {
    id: 'art',
    name: '艺术楼',
    shortName: '艺术楼',
    kind: 'art',
    material: 'tile',
    description: '行政办公楼南侧、教学区东北角；照片 172915 右侧可见“艺”字。',
    volumes: [{ rect: { x: 355, y: 652, w: 104, h: 48 }, height: 15, floors: 4 }],
    signs: [{ text: '艺术楼', px: 407, py: 700, side: 's', y: 13.2, width: 5, height: 1.4 }],
    entrance: { px: 407, py: 700, side: 's', width: 4.2, height: 3.4, canopy: true, steps: true },
  },
]
