import type { BuildingDef } from '../campus'

// 北朝上。两翼沿东西向，西侧入口指向主干道。尺寸取自 1 号楼俯视图比例。
function oldDorm(n:number,cx:number,cy:number):BuildingDef {
  const name=n+'号学生宿舍楼'
  const volume=(x:number,y:number,w:number,h:number)=>({
    rect:{x:cx+x,y:cy+y,w,h},height:25.6,floors:8,
  })
  return {
    id:'dorm'+n,name,shortName:n+'号宿舍',kind:'dorm',material:'stonePaint',
    description:'工字形老宿舍。西侧门厅内退，中间楼梯间连接南北两翼，入口雨棚上方露天。',
    volumes:[volume(-40,-53,80,36),volume(-6,-17,12,34),volume(-40,17,80,36)],
    signs:[{text:name,px:cx-43,py:cy,side:'w',y:3.17,width:2.38,height:.33}],
    entrance:{px:cx-36,py:cy,side:'w',width:2.2,height:2.5,canopy:true,steps:false},
  }
}

/** 生活区：1—5 号学生宿舍、教师宿舍、1/2 号学生饭堂（地图像素坐标，见 data/campus.ts 的说明） */
export const dormBuildings: BuildingDef[] = [
  {
    id: 'dorm4',
    name: '4号学生宿舍楼',
    shortName: '4号宿舍',
    kind: 'tower',
    material: 'tile',
    description: '西北侧长条形高层宿舍；照片 IMG_20260201_121303 疑似此楼。约 12 层（待确认）。',
    volumes: [{ rect: { x: 160, y: 118, w: 260, h: 67 }, height: 38, floors: 12 }],
    signs: [{ text: '4号学生宿舍楼', px: 290, py: 185, side: 's', y: 35.2, width: 8, height: 1.8 }],
    entrance: { px: 290, py: 185, side: 's', width: 5, height: 3.0, canopy: true, steps: true },
  },
  oldDorm(3,705,314),
  oldDorm(2,709.5,471),
  oldDorm(1,708.5,646),
  {
    id: 'canteen2',
    name: '2号学生饭堂',
    shortName: '2号饭堂',
    kind: 'canteen',
    material: 'tile',
    description: '5 号学生宿舍楼底部 1–3 层裙楼，2–3 楼为 2 号学生饭堂；南立面为绿色玻璃 + 红色标语。',
    volumes: [{ rect: { x: 452, y: 131, w: 172, h: 50 }, height: 11, floors: 3 }],
    entrance: { px: 538, py: 181, side: 's', width: 7, height: 4.2, canopy: true, steps: true },
  },
  {
    id: 'dorm5',
    name: '5号学生宿舍楼',
    shortName: '5号宿舍',
    kind: 'tower',
    material: 'tile',
    description: '坐落在 2 号饭堂裙楼之上；官网称学生宿舍 19 层、255 间。塔楼 16 层 + 裙楼 3 层为估算。',
    volumes: [{ rect: { x: 470, y: 135, w: 136, h: 42 }, height: 50, floors: 16, baseY: 11 }],
    window: { width: 1.25, height: 1.45, spacing: 3.0 },
    signs: [{ text: '5号学生宿舍楼', px: 538, py: 177, side: 's', y: 58.5, width: 9, height: 2.0 }],
  },
  {
    id: 'teacherDorm',
    name: '教师宿舍楼',
    shortName: '教师公寓',
    kind: 'tower',
    material: 'tile',
    description: '官网称教师公寓 17 层、149 套；按 17 层估算，约 54m。',
    volumes: [{ rect: { x: 636, y: 131, w: 148, h: 48 }, height: 54, floors: 17 }],
    window: { width: 1.25, height: 1.45, spacing: 3.0 },
    signs: [{ text: '教师宿舍楼', px: 710, py: 179, side: 's', y: 51.5, width: 8, height: 1.8 }],
  },
  {
    id: 'canteen1',
    name: '1号学生饭堂',
    shortName: '1号饭堂',
    kind: 'canteen',
    material: 'tile',
    description: '西向双入口，三层外立面，南侧突出楼梯间，东侧为后勤区。尺寸按正面与航拍照片估算。',
    volumes: [
      { rect: { x: 625, y: 760, w: 138, h: 120 }, height: 15.6, floors: 3 },
      { rect: { x: 649, y: 880, w: 17, h: 16 }, height: 11.4, floors: 2 },
      { rect: { x: 718, y: 880, w: 47, h: 26 }, height: 4.4, floors: 1 },
    ],
    signs: [{ text: '学生食堂', px: 625, py: 820, side: 'w', y: 10, width: 11, height: 1.5 }],
    entrance: { px: 625, py: 820, side: 'w', width: 13.6, height: 4.6, canopy: true, steps: true },
  },
]
