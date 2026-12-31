# Blender 资产管线

2026-12-26 开始，校园里的重点建筑改为 **Blender 精细建模 → GLB → Three.js 加载**。
Three.js 不再负责这些建筑的外立面几何；它只保留地图数据、碰撞盒、地面、植被、其余程序化建筑，以及已有的 PBR 材质。

## 已完成的 Blender 资产

| 资产 | 源文件 | 导出 | 建筑 |
| --- | --- | --- | --- |
| 5 号学生宿舍 + 2 号学生饭堂 | `blender/dorm5-canteen2.blend` | `public/models/dorm5-canteen2.glb` | `dorm5`、`canteen2` |
| 高三教学楼 | `blender/teach3.blend` | `public/models/teach3.glb` | `teach3` |
| 高一教学楼（6 个体量） | `blender/teach1.blend` | `public/models/teach1.glb` | `teach1` |
| 教师公寓（教师宿舍楼） | `blender/teacher-dorm.blend` | `public/models/teacher-dorm.glb` | `teacherDorm` |
| 高二教学楼 | `blender/teach2.blend` | `public/models/teach2.glb` | `teach2` |
| 科学楼 | `blender/science.blend` | `public/models/science.glb` | `science` |
| 大阶梯课室 | `blender/bigsteps.blend` | `public/models/bigsteps.glb` | `bigsteps` |
| 教师办公楼 | `blender/teacherOffice.blend` | `public/models/teacherOffice.glb` | `teacherOffice` |
| 探究楼 | `blender/tansuo.blend` | `public/models/tansuo.glb` | `tansuo` |
| 医务室 | `blender/clinic.blend` | `public/models/clinic.glb` | `clinic` |
| 体育馆 | `blender/gym.blend` | `public/models/gym.glb` | `gym` |
| 图书馆 | `blender/library.blend` | `public/models/library.glb` | `library` |
| 行政办公楼 | `blender/admin.blend` | `public/models/admin.glb` | `admin` |
| 艺术楼 | `blender/art.blend` | `public/models/art.glb` | `art` |
| 1 号学生宿舍楼 | `blender/dorm1.blend` | `public/models/dorm1.glb` | `dorm1` |
| 2 号学生宿舍楼 | `blender/dorm2.blend` | `public/models/dorm2.glb` | `dorm2` |
| 3 号学生宿舍楼 | `blender/dorm3.blend` | `public/models/dorm3.glb` | `dorm3` |
| 4 号学生宿舍楼 | `blender/dorm4.blend` | `public/models/dorm4.glb` | `dorm4` |
| 1 号学生饭堂 | `blender/canteen1.blend` | `public/models/canteen1.glb` | `canteen1` |
| 东南门（主校门） | `blender/se-gate.blend` | `public/models/se-gate.glb` | 结构 `seGate` |

当前 20 个 GLB 都启用了 Draco 压缩：5 号宿舍 + 2 号饭堂约 0.9 MB；高一教学楼约 3.93 MB；高三教学楼约 1.8 MB；教师公寓约 0.56 MB；高二教学楼约 1.34 MB；科学楼约 1.21 MB；大阶梯课室约 0.47 MB；教师办公楼约 1.26 MB；探究楼约 0.34 MB；医务室约 0.21 MB；体育馆约 0.21 MB；图书馆约 0.77 MB；行政办公楼约 0.82 MB；艺术楼约 0.43 MB；1/2/3 号宿舍约 2.31/2.43/2.36 MB；4 号宿舍约 3.12 MB；1 号饭堂约 0.51 MB；东南门约 0.35 MB。合计约 24.9 MB。Three.js 端由 `src/three/heroes.ts` 的 DRACOLoader 解码，解码器在 `public/draco/`（从 three 包复制）。

## 重新生成

Blender 5.3.1 已安装在本地 `.tools/`（不提交到仓库）：

```powershell
# 1) 生成 .blend 并导出 GLB
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_dorm5_canteen2.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_teach3.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_teach1.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_teacher_dorm.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_teaching_assets.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_public_assets.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_dorm_assets.py
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background --factory-startup `
  --python blender\scripts\build_se_gate.py

# 2) 可选：渲染预览图（EEVEE）
.tools\blender\blender-5.3.1-windows-x64\blender.exe --background blender\dorm5-canteen2.blend `
  --python-expr "import bpy; bpy.context.scene.render.filepath=r'D:/code/Webapp/school/blender/previews/dorm5-canteen2.png'; bpy.context.scene.render.image_settings.file_format='PNG'; bpy.context.scene.render.engine='BLENDER_EEVEE'; bpy.ops.render.render(write_still=True)"
```

也可以用自己安装的 Blender 打开 `blender/dorm5-canteen2.blend` 手动改，改完后在 Blender 里按 **File → Export → glTF 2.0** 导出，覆盖 `public/models/dorm5-canteen2.glb`（`glTF Binary (.glb)`，包含材质）。

高三教学楼同理：打开 `blender/teach3.blend`，导出覆盖 `public/models/teach3.glb`；重新生成脚本见 `blender/scripts/build_teach3.py`。两者共用的材质、Builder、窗框 3D 几何和 3D 文字函数放在 `blender/scripts/hero_common.py`。
教师公寓：`blender/teacher-dorm.blend` → `public/models/teacher-dorm.glb`，生成脚本为 `blender/scripts/build_teacher_dorm.py`。
高二教学楼 / 科学楼 / 大阶梯课室 / 教师办公楼 / 探究楼：一个脚本 `blender/scripts/build_teaching_assets.py` 依次生成这五个 `.blend` 和 GLB；入口、3D 校名、外廊、窗组都由配置控制。
高一教学楼：脚本 `blender/scripts/build_teach1.py` 把 6 个体量组合成一个 GLB；共享的 `hero_common.Builder` 支持 `offset`，让以原点为中心的单体构造可以平移到各自位置；出图源文件为 `blender/teach1.blend`。
医务室 / 体育馆 / 图书馆 / 行政办公楼 / 艺术楼 / 1 号学生饭堂：脚本 `blender/scripts/build_public_assets.py` 批量生成；这些建筑没有外廊，按楼层加白色腰线、用成组窗（PUBLIC / ADMIN / GYM 模式）、3D 校名和入口雨棚，体育馆只有一排高位窗。
1/2/3/4 号学生宿舍：脚本 `blender/scripts/build_dorm_assets.py`；1/2/3 号由 3 个体量组成 U 形平面，外墙 `stonePaint`、浅色栏杆、DORM_PATTERN 成组窗；4 号是白色瓷砖 12 层塔楼。
东南门同理：打开 `blender/se-gate.blend`，导出覆盖 `public/models/se-gate.glb`；生成脚本为 `blender/scripts/build_se_gate.py`，参考照片是 `photos/raw/大门/大门微微斜视图.jpg` 和 `photos/raw/大门/大门人工辅助画线.jpg`。

## 坐标和材质约定

- 资产原点：`dorm5-canteen2` 的原点在 5 号宿舍/2 号饭堂组合的中心，即地图像素 `(538, 156)`；Blender 里为 X 向东、Y 向北、Z 向上；导出 glTF 后 Y 向上，南立面朝 +Z。
- 数据来源尺寸（米）：2 号饭堂 58.48 × 17.00 × 11.00（3 层）；5 号塔楼 46.24 × 14.28 × 50.00（16 层，底部 z=11）；合计 61m。与 `src/data/zones/dorms.ts` 一致。
- 立面窗户（对照航拍）：5 号宿舍南立面每层 3 + 凹槽 + 4 扇窗；东西侧每层各 2 扇；北侧每层 2 组 × 3 扇。窗框、横梃、窗台、白墙腰线、竖向凹槽、空调板/阳台板均做成立体几何。
- 材质不烘焙到贴图；Blender 材质名就是 Three.js 材质键（`tile`、`windowGlass`、`windowGlassCurtain`、`blueRoof`、`redFlag` 等）。Three.js 的 `src/three/heroes.ts` 在加载后按材质名换回项目原有的 PBR 材质，所以白瓷砖纹理、玻璃反射、窗帘都继续生效。
- 室外地面的接触阴影不包含在 GLB 里，由 `buildBuildings` 里的贴地软阴影补齐。

## 高三教学楼补充约定

- 原点：地图像素 `(231.5, 1092.5)`；尺寸 83.98 × 15.30 × 22.00m（6 层），与 `teach3` 数据一致。
- 立面对照：`CLASSROOM_PATTERN`（2–4 扇窗组 + 楼梯间窄窗），全周四侧外廊楼板/深色栏杆/支撑柱；南立面有“社会主义核心价值观…”长横幅和顶部金色“高三教学楼”3D 字。入口雨棚与玻璃门在南立面中央。
- 窗户仍为近似计数（参见 `docs/facades.md`）；横幅、校名在 Blender 里是独立网格，可在 `.blend` 里方便地改字。

## 高二教学楼 / 科学楼 / 大阶梯课室补充约定

| 资产 | 尺寸（米） | 层数 | 原点（地图像素） | 入口/校名 |
| --- | --- | --- | --- | --- |
| 高二教学楼 `teach2` | 24.48 × 57.80 × 22.00 | 6 | (144, 985) | 入口与“高二教学楼”3D 字在北立面 |
| 科学楼 `science` | 21.76 × 68.00 × 18.60 | 5 | (318, 830) | 侧翼按正面照改为 5 层；中央 6 层塔楼由 `facades.ts` 增量叠加；东立面五个红色方块金字仍由增量系统前移显示；数据里没有入口字段，所以未加入口 |
| 大阶梯课室 `bigsteps` | 18.70 × 20.40 × 11.00 | 2 | (377.5, 820) | 入口与“大阶梯课室”3D 字在南立面 |
| 教师办公楼 `teacherOffice` | 11.56 × 68.00 × 21.00 | 6 | (197, 830) | “教师办公楼”3D 字在西立面；数据无入口 |
| 探究楼 `tansuo` | 10.20 × 17.00 × 18.00 | 5 | (365, 975) | “探究楼”3D 字在南立面；数据无入口 |

三者共用 `CLASSROOM_PATTERN` 成组窗、外廊楼板/深色栏杆/支撑柱（入口正前方的支撑柱自动跳过）、女儿墙和屋顶设备；外墙都是白色小瓷砖。科学楼按 172915 实拍补了红色方块金字“教学实验楼”；大阶梯课室东墙补了蓝色 LED“社会主义核心价值观”和两侧金色“尚学”“创新”。这组标识的楼号对应关系来自照片和学校公开资料，仍建议用户指认确认。
科学楼（`science`）与大阶梯课室（`bigsteps`）在 Three.js 中会整体抬高 **2.4m**，坐落在 2026-12-26 新增的前庭台地上（`baseY: SCIENCE_TERRACE_Y`），台地、挡墙、栏杆和东侧 14 级宽台阶由 `src/three/grounds.ts` 生成；GLB 本身仍从 y=0 生成。

## 当前替换范围

`src/three/heroes.ts` 的 `HERO_ASSETS` 目前包含：

| id | 资产 | 原点（地图像素） |
| --- | --- | --- |
| `canteen2`, `dorm5` | `models/dorm5-canteen2.glb` | (538, 156) |
| `teach3` | `models/teach3.glb` | (231.5, 1092.5) |
| `teach1` | `models/teach1.glb` | (265, 878) |
| `teacherDorm` | `models/teacher-dorm.glb` | (700, 155) |
| `teach2` | `models/teach2.glb` | (144, 985) |
| `science` | `models/science.glb` | (318, 830) |
| `bigsteps` | `models/bigsteps.glb` | (377.5, 820) |
| `teacherOffice` | `models/teacherOffice.glb` | (197, 830) |
| `tansuo` | `models/tansuo.glb` | (365, 975) |
| `clinic` | `models/clinic.glb` | (417.5, 975) |
| `gym` | `models/gym.glb` | (532.5, 354) |
| `library` | `models/library.glb` | (273, 597.5) |
| `admin` | `models/admin.glb` | (409, 595) |
| `art` | `models/art.glb` | (407, 676) |
| `dorm1` | `models/dorm1.glb` | (708.5, 646) |
| `dorm2` | `models/dorm2.glb` | (709.5, 471) |
| `dorm3` | `models/dorm3.glb` | (705, 314) |
| `dorm4` | `models/dorm4.glb` | (290, 151.5) |
| `canteen1` | `models/canteen1.glb` | (707.5, 820) |
| `seGate`（结构） | `models/se-gate.glb` | (515, 1160) |

`src/three/buildings.ts` 遇到上面列出的建筑 id 时跳过程序化体量/窗户/入口，只保留碰撞盒和接触阴影；数据里的所有建筑 id 现在都已进入 `BLENDER_BUILDING_IDS`。`src/three/structures.ts` 遇到 `seGate` 时跳过旧的程序化门体，黄色网格线、3D 校名、门卫室等都来自 GLB，碰撞盒单独保留。

## 宿舍和 1 号饭堂补充约定

| 资产 | 尺寸（米） | 层数 | 原点（地图像素） | 说明 |
| --- | --- | --- | --- | --- |
| 1 号宿舍 `dorm1` | U 形 3 体量，高 22.5 | 7 | (708.5, 646) | 开口朝南；南翼有南入口，校名在南翼南立面 |
| 2 号宿舍 `dorm2` | U 形 3 体量，高 22.5 | 7 | (709.5, 471) | 开口朝北；校名在南翼南立面；数据中的北入口落在 U 形开口内，暂未建入口 |
| 3 号宿舍 `dorm3` | U 形 3 体量，高 22.5 | 7 | (705, 314) | 开口朝南；校名在西翼南端；数据中的南入口落在 U 形开口内，暂未建入口 |
| 4 号宿舍 `dorm4` | 88.4 × 22.78 × 38.0 | 12 | (290, 151.5) | 白色瓷砖、浅色栏杆；屋顶机房 + 天线 |
| 1 号饭堂 `canteen1` | 56.1 × 54.4 × 11.0 | 2 | (707.5, 820) | 西立面校名 + 西侧主入口雨棚 |

1/2/3 号宿舍的米黄色用的是项目原有的 `stonePaint` 材质；窗组是 `DORM_PATTERN`，约 32% 的普通窗带窗帘。U 形开口处的入口数据不合常理，已在脚本文档中注明，等更多照片确认后再补。

## 公共建筑补充约定

| 资产 | 尺寸（米） | 层数 | 原点（地图像素） | 校名 / 入口 |
| --- | --- | --- | --- | --- |
| 医务室 `clinic` | 25.50 × 17.00 × 8.00 | 2 | (417.5, 975) | 南立面校名 + 入口雨棚 |
| 体育馆 `gym` | 56.10 × 80.24 × 18.00 | 1 | (532.5, 354) | 南立面校名 + 入口；高位成组窗 |
| 图书馆 `library` | 37.40 × 39.10 × 19.50 | 5 | (273, 597.5) | 东立面校名 + 东侧入口 |
| 行政办公楼 `admin` | 15.64 × 37.40 × 29.00 | 8 | (409, 595) | 东立面校名 + 东侧入口；窄窗 ADMIN 模式 |
| 艺术楼 `art` | 35.36 × 16.32 × 15.00 | 4 | (407, 676) | 南立面校名 + 南侧入口 |

没有拿到这些楼的正立面照片，因此窗组数量/间距仍沿用项目的 PUBLIC/ADMIN/GYM 模式，属于近似复原；有正立面后应再校准。
图书馆、行政办公楼、艺术楼、体育馆、1 号饭堂在 Three.js 中整体抬高 **0.9m**（`baseY: CENTRAL_PODIUM_Y`），GLB 里的入口台阶已关闭（`steps: False`），由 `src/three/grounds.ts` 的 6 级石材台阶替代；医务室入口也按数据中的 `steps: false` 关闭了 GLB 台阶。

## 高一教学楼补充约定

- 原点：整体 bounding box 中心，地图像素 `(265, 878)`；总范围约 57.8 × 130.6m，高 22.5m（6 层）。
- 6 个体量完全按 `teaching.ts` 的 rect 组合：北翼 `(180,686,170,44)`、三段连廊体量、南翼 `(180,930,170,30)`、西翼 `(180,960,30,110)`；每个体量分别生成白色瓷砖外墙、外廊、栏杆、支撑柱、窗组、女儿墙，最后合并导出。
- 北翼北立面有入口雨棚/玻璃门 + 3D“高一教学楼”；南翼南立面有另一个 3D 校名。窗组仍使用 `CLASSROOM_PATTERN`。入口台阶在 GLB 里关闭（`steps: False`），由 JS 的地形台阶替代，因为整栋楼在 Three.js 中要抬高 0.9m 放到石材基座上。

## 教师公寓补充约定

- 原点：地图像素 `(700, 155)`；尺寸 50.32 × 16.32 × 54.00m（17 层）；与 `dorms.ts` 的 `teacherDorm` 一致。
- 南立面按 `aerial-05` 的计数：每层左 3 + 中央竖向凹槽 + 右 3；其余三面按成组窗处理。窗框深色，约 18% 为窗帘；底层中央加暗色玻璃入口。

## 东南门补充约定

- 原点：地图像素 `(515, 1160)`，即门洞中心地面。2026-12-29 按新参考修正为：净门洞半宽 7.7m（净宽 15.4m）、红色门楼为薄楔形体（底宽 7.8m / 顶宽 4.7m / 高 10.2m / 厚 1.4m）、白色雨棚厚 1.45m / 进深 4.4m / 底部三根横梁、门卫室 5.8×4.6×5.35m（门、白框竖窗在南端门槛附近的**朝车道西面**；南面不设门窗）、梁顶校名 6 个楷体 3D 汉字。
- 门楼铜牌（1 白牌 + 3 排共 12 块）、门前绿篱/球形灌木、门卫室门/窗/雨棚/牌匾、球形庭院灯、竖杆折叠门、红白警示柱和黄色警示牌、前广场黄色网格都在 GLB 里；旧版误加的抬杆道闸已删除。横梁由门卫室屋顶上方露出的**暗红色方柱**支撑（位于门卫室内侧），不再有立在车道前方的白色独立柱。
- `src/three/structures.ts` 的 `addSouthGateColliders` 已按新尺寸同步（门洞 15.4m、薄门楼、门卫室、折叠门、花箱和红色门柱）；中间车道保持可通行。`src/three/heroes.ts` 不再对 `se-gate` 套用增量立面数据（旧数据会额外叠出旧窗和空调）。参考照片不随仓库发布。

## 下一步

1. 全校区建筑 GLB 化已完成；东南门依据 2026-12-29 的新实拍再次精修（薄楔形门楼、宽雨棚、三根横梁、宽门洞、门卫室门窗方向修正、竖杆折叠门）；主楼侧翼按正面照改为 5 层、塔楼 6 层，并校准入口白楼/台阶比例；当前 GLB 总计约 24.9 MB。
2. 还需用户确认这组标识在地图上的楼号对应（科学实验楼 / 教学实验楼 / 大阶梯课室），以及继续校准台地、入口和草坡。
3. 体育馆等公共建筑、宿舍的正立面资料，用来校准窗组和入口位置。
4. 需要时烘焙 AO/贴图；Poly Haven 树模型用 Blender 减面后作为重点树。

> 注意：参考照片不随仓库发布；不要把 `photos/raw/`、`research/` 放进公开仓库。
