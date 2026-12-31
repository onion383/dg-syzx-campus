# 东莞实验中学 · 3D 校园漫游（v0 外景）

[校庆航拍对照与实机截图](docs/aerial-review.md) · 在出发地点选择「3 号楼庭院 · 折返楼梯」查看更新。

[高三楼坡道与前庭](docs/terrain.md#从中心广场经医务室上高三教学楼)　·　从“医务室旁 · 高三楼坡口”出发，按 W 上坡。

[下沉田径场与两条坡道入口](docs/terrain.md#已实现下沉田径场24m)　·　从“田径场 · 入口2”出发，沿坡道走入场内。

**外景更新**　[同机位前后对比](docs/compare.html) · [照片依据与更新方法](docs/realism.md)

首页和暂停菜单可切换出发点。Blender 建筑与校门通过增量数据补充玻璃、窗帘、走廊、阳台和入口细节。下方旧版验收记录及截图保留作历史参考。

![教学实验楼与大台阶](docs/screenshots/realism/science-after.png)
![高一中庭](docs/screenshots/realism/bridge-after.png)

一个用 **Vue 3 + Vite + TypeScript + Three.js** 做的、可以在整个校园里自由行走的 3D 校园。
没有官方参与，是校友个人作品；布局依据用户提供的《2023 级高一新生报到指引》示意图、公开地图/卫星资料、以及用户拍的校园照片复原。

> 当前是 **v0 外景骨架 + 还原度修正**：能走、能看、有碰撞、有真实光照天空，但建筑高度/轮廓不少是估算，室内尚未开放；地形已做局部高差（篮球场下沉、白瓷砖挡墙、栏杆与下行坡道；田径场下沉 2.4m、看台、挡墙和两条带绿色矮墙的坡道），教学楼台地、大台阶和更多建筑地基高度还在继续补。不是学校官方信息，也不是测绘成果。

> **本次目标状态**：全校园外景 v0、可行走与主干修正已完成并通过构建/浏览器验证，验收记录见 [`docs/verification.md`](docs/verification.md)。室内、待确认的楼号标识和更细的地形标高属于后续独立阶段。
>
> **2026-12-26 起改为 Blender 建模 + GLB 导入**：现在校园里的所有建筑（教学楼、公共楼、宿舍、饭堂）和东南门都已由 Blender 5.3.1 重新建模，统一通过 GLB 载入（见 `blender/`）。Three.js 只保留地形、道路/广场、运动场地、植被、城市背景和材质光照系统。

![东南门](docs/screenshots/gate.png)
![中心广场（地球仪）](docs/screenshots/plaza.png)
![5号宿舍与2号饭堂（Blender 建模）](docs/screenshots/canteen.png)
![高三教学楼（Blender 建模）](docs/screenshots/teach3.png)
![地理园水池](docs/screenshots/pond.png)
![教学区](docs/screenshots/teaching.png)

## 快速开始

需要 Node.js 20+（开发时使用 24）。

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # 先 vue-tsc 类型检查，再打包到 dist/
npm run preview
npm run typecheck
```

建议使用桌面版 Chrome / Edge，并开启硬件加速。第一次加载会读入约 5 MB 贴图、一张 1k HDR 天空和约 24.9 MB 的 Blender GLB（Draco 压缩）；开始按钮在素材加载完之前是禁用的。

## 操作

| 操作 | 按键 |
| --- | --- |
| 前进/后退/左/右 | `W` `A` `S` `D`（或方向键） |
| 环视 | 鼠标（点击“进入校园”后锁定指针） |
| 奔跑 | `Shift` |
| 回到东南门出生点 | `R` |
| 暂停/释放鼠标 | `Esc` |

第一人称镜头高 1.7m；碰撞半径 0.36m；与建筑、围墙、校门柱、看台、长椅、树干的碰撞盒做 AABB 碰撞，可以沿墙滑动。

## v0 已经包含的内容

- **校门与边界**：东南门（按用户 2026-12-29 新补充的两张实拍图再次精修：薄片式斜边红褐色门楼、1+12 块牌匾、15.4m 净门洞、加厚白色遮雨棚及底部三根横梁、楷体金色校名 + 钢支架 + 小红旗、白瓷砖门卫室（车道侧有玻璃门和服务窗，正面为凹窗与挂牌墙，横梁由门卫室屋顶上方露出的暗红色方柱支撑）和 L 形入口雨棚、竖杆折叠门、红白警示柱 + 黄牌、球形庭院灯、绿篱与球形灌木）；北门、西北门；白色小瓷砖围墙沿四周围合。
- **主轴与中心区**：东南门主路、接送区、中心砖铺广场、原子环 + 螺旋的不锈钢雕塑（地图里的“地球仪”）、草坪树阵。
- **教学与公共建筑**：高一教学楼（6 个体量围合两个内院）、高二教学楼、高三教学楼、科学楼、大阶梯课室、教师办公楼、探究楼、医务室、艺术楼、图书馆、行政办公楼（以上均已由 Blender 精细建模）。
- **生活区**：1/2/3 号学生宿舍（米黄色石漆 U 形楼 + 浅色栏杆）、4 号 12 层宿舍、5 号宿舍 + 2 号学生饭堂裙楼（绿色玻璃幕墙 + 红色标语 + 蓝色屋顶 + 19 层塔楼）、教师宿舍楼（17 层）、1 号学生饭堂（以上均已由 Blender 精细建模）。
- **运动区**：体育馆（已由 Blender 建模）、下沉 2.4m 的 400m 红色塑胶颗粒跑道 + 标准足球场（105×68m 标线、两端球门框/球网、四角角旗）、6 排蓝绿座位、12 级红色踏步、主席台标语、看台前通道和跑道边低栏杆，两条入口坡道两侧仅保留绿色矮墙、4×2 篮球场 + 3 个半场、2 个小半场、1 个网球场（含球网）、分道线/起终点线/1–8 道号码。篮球场区域做成了照片里的下沉球场，共 21 个篮球架（蓝色立柱、白篮板、橙色篮圈和球网，立柱有碰撞）。
- **景观**：地理园水池（浅蓝池沿、景石、桥）、长椅、大榕树/棕榈/南洋杉/红绿灌木、路灯；阔叶树改成由大量 alpha 叶片簇卡片组成（不再是实心多面体），东南门内补了棕榈大道；校园外有城市低模背景。
- **立面窗户**：不再使用等距小方格。按照片/航拍数出的节奏改为「2–4 扇一组 + 宽窄不一的实墙垛 + 楼梯间窄窗」和「5号/教师公寓 = 两侧窗组 + 中间竖向凹槽/挑板」；窗分为深色玻璃、拉窗帘两种，窗框分浅色/深色。详见 [`docs/facades.md`](docs/facades.md)。
- **材质**：程序化白色小方瓷砖（1m 贴图覆盖 20×10 块，约 50×100mm）、米黄色粗颗粒石漆、红色塑胶颗粒、红色油漆水泥、绿色玻璃幕墙、地砖、草地、沥青、砖墙、木条等 PBR / 标准材质。建筑窗户、外廊楼板、浅色/深色栏杆、外廊支撑柱、空调外机和屋顶女儿墙/腰线用 Three.js 几何或 InstancedMesh 生成；建筑和树有静态投影，建筑底部加了接触阴影。Blender 资产的材质按名称映射回同一套材质。
- **光照**：Poly Haven 的 `kloofendal_48d_partly_cloudy_puresky` 1k HDR 做环境光与天空；方向光太阳 + 静态阴影；ACES Filmic 色调映射；轻微地面雾。
- **界面**：加载/进入界面、第一人称 HUD、当前位置、SVG 小地图（显示玩家位置和朝向）、准星、错误 Toast。
- **无头浏览器 QA**：脚本验证过从东南门走到校内、被图书馆外墙挡住、被教学区体量挡住；`npm run build` 通过。

## 文件结构（按区域拆分）

不是一个大 Vue 文件：Vue 只负责界面，3D 都在 `src/three/`；建筑数据按区域拆成独立模块；目前最大的源码模块 `buildings.ts` 约 28KB，其次是程序化贴图 `textures.ts` 约 23KB。Blender 生成的 GLB 在 `public/models/`，源文件在 `blender/`。

```
src/
├─ App.vue                     # 界面壳：加载、HUD、按钮（约 190 行）
├─ styles/app.css              # 界面样式
├─ components/Minimap.vue      # SVG 小地图
├─ data/
│  ├─ campus.ts                # 类型、地图坐标换算、路径、运动区、区域标签
│  └─ zones/                   # 建筑按区域拆分
│     ├─ teaching.ts           # 教学区 8 栋
│     ├─ public.ts             # 体育馆/图书馆/行政/艺术
│     └─ dorms.ts              # 宿舍、教师宿舍、饭堂
└─ three/
   ├─ experience.ts            # 渲染器、相机、加载、HUD 回调、生命周期
   ├─ controls.ts              # 第一人称输入 + 碰撞
   ├─ world.ts                 # 组装场景、灯光、雾
   ├─ heroes.ts                # 加载 Blender GLB，替换已建模建筑
   ├─ buildings.ts             # 建筑体量、门窗/外廊、标识、入口
   ├─ grounds.ts               # 地面（带下沉场地洞口）、铺装、球场、水池
   ├─ track.ts                 # 下沉田径场、看台、入口坡道、挡墙、球门
   ├─ structures.ts            # 围墙、校门、雕塑
   ├─ vegetation.ts            # 树、棕榈、南洋杉、长椅、景石、路灯
   ├─ city.ts                  # 校园外围城市低模背景
   ├─ batchers.ts              # 窗/栏杆/楼板实例化批处理
   ├─ materials.ts             # 材质集合
   ├─ textures.ts              # 程序化 Canvas 贴图与文字贴图
   └─ geometry.ts              # UV / 盒子 / 平面 / 体育场形几何工具
```

其他目录：

- `public/textures/`：Poly Haven CC0 的 PBR 贴图（草地、铺装、沥青、砖墙、花旗松木板；木地板和抹灰备用）。
- `public/hdr/`：Poly Haven CC0 的 HDR 天空。
- `public/models/`：Blender 导出的 GLB（目前为 `dorm5-canteen2.glb`）。
- `blender/`：Blender 源文件 `.blend`、可重复运行的 Python 生成脚本和预览渲染，说明见 [`blender/README.md`](blender/README.md)。
- `docs/materials.md`：用户口述 + 照片核对的材质设定；`docs/facades.md`：逐栋的窗户/开间核对记录。
- `docs/screenshots/`：本机 render 的截图（只含自建 3D 场景）。
- `photos/INDEX.md`：参考照片索引；原图在 `photos/raw/`（本地参考，不参与构建）。
- `research/`：学校示意图、OSM 边界、卫星叠加图、局部坐标标注（本地参考，不参与构建）。

### 怎么加/改一栋楼

1. 在 `src/data/zones/teaching.ts`、`public.ts` 或 `dorms.ts` 里加一个 `BuildingDef`：
   - `volumes[].rect` 是地图像素坐标（x 向右、y 向下）；`height`/`floors` 是米和层数；
   - `material` 选 `tile`（白色小瓷砖）或 `stonePaint`（米黄石漆）；
   - `signs`、`entrance` 用立面像素点定位（`px, py` 必须落在立面上）。
2. 教学楼/宿舍会自动生成外廊楼板、栏杆、支撑柱和窗；不需要在页面里另写代码。
3. 路径/校门/运动区在 `src/data/campus.ts` 的 `paths`、`boundary`、`track` 等常量里改。
4. 新增一个完全不同的区域时，按 `buildGrounds` / `buildBuildings` / `buildStructures` / `buildVegetation` 的顺序在 `src/three/world.ts` 注册，或新建自己的 builder。
5. 要把一栋楼换成 Blender 资产：在 `blender/` 里建模并导出 GLB 到 `public/models/`，在 `src/three/heroes.ts` 的 `BLENDER_BUILDING_IDS` 里加入它的 id，并在加载器里放置到数据坐标；程序化体量会自动让位，碰撞盒仍由 `src/data/` 生成。

## Blender 资产管线（2026-12-26 起）

- **已替换**：`canteen2`（2 号饭堂）+ `dorm5`（5 号宿舍塔楼）；`dorm1`/`dorm2`/`dorm3`（米黄石漆 U 形宿舍）；`dorm4`（4 号 12 层宿舍）；`canteen1`（1 号学生饭堂）；`teach1`（高一教学楼）；`teach2`（高二教学楼）；`teach3`（高三教学楼）；`science`（科学实验楼，侧翼 5 层、中央塔楼 6 层，3D 标识按实拍写作“教学实验楼”）；`bigsteps`（大阶梯课室，东墙有 LED 和“尚学/创新”）；`teacherOffice`（教师办公楼）；`tansuo`（探究楼）；`clinic`（医务室）；`gym`（体育馆）；`library`（图书馆）；`admin`（行政办公楼）；`art`（艺术楼）；`teacherDorm`（教师公寓）；东南门（`seGate`）。源文件在 `blender/`，生成脚本在 `blender/scripts/`，GLB 在 `public/models/`，均启用 Draco 压缩。20 个 GLB 共覆盖 21 个建筑/结构（`dorm5-canteen2` 共用一个 GLB），合计约 24.9 MB。
- **怎么做的**：Blender 端建立真实的窗框/横梃/窗台、外露白色腰线、4 角壁柱、女儿墙、塔楼中间约 1m 深的竖向凹槽、凹槽内每层白色挑板、两侧竖向翼板、蓝色屋面、绿色玻璃幕墙金属竖梃、入口雨棚和台阶；教学楼上按 `CLASSROOM_PATTERN` 做分组窗和楼梯间窄窗、全周外廊楼板/深色金属栏杆/支撑柱、长横幅与顶部金色校名（均为 3D 汉字）。校训“为学生的终身发展奠基”也是拉伸出来的 3D 汉字。
- **材质**：Blender 材质名直接对应 Three.js 材质键（tile / windowGlass / windowGlassCurtain / blueRoof / redFlag …），加载后替换为项目已有 PBR 材质；Blender 里只是近似色，最终效果由 Three.js 光照和贴图决定。
- **加载**：`src/three/heroes.ts` 用 GLTFLoader + DRACOLoader 加载（解码器在 `public/draco/`），按每项的中心地图像素放置；`buildings.ts` 对建筑 id 跳过程序化体量，`structures.ts` 对东南门跳过旧的程序化门体，二者都保留碰撞盒和接触阴影。`BLENDER_BUILDING_IDS` 现已包含数据中的全部建筑 id，`BLENDER_STRUCTURE_IDS` 包含 `seGate`。
- **东南门补充**　从校外看，车行道和人行道都在门卫室左侧。花箱和红柱分隔两条通道，人行道紧贴门卫室，右侧直接接围墙。依据 `photos/raw/大门/` 建模，牌匾刻纹仅作视觉示意。运行 `node scripts/capture-gate.mjs` 可检查两条通道及右侧围墙碰撞并生成截图。
- **工具位置**：Blender 5.3.1 便携版在 `.tools/`（不提交）；重新生成、渲染预览、手动编辑的说明见 [`blender/README.md`](blender/README.md)。GLB 均做了 Draco 压缩，压缩前 11.6 MB 的 5 号宿舍 + 2 号饭堂现在是约 0.9 MB。
- **预览**：![Blender 源文件渲染](blender/previews/dorm5-canteen2.png)
  ![高三教学楼 Blender 源文件渲染](blender/previews/teach3.png)
  ![教师公寓 Blender 源文件渲染](blender/previews/teacher-dorm.png)
  ![东南门 Blender 源文件渲染](blender/previews/se-gate.png)
  ![东南门门卫室转角和左侧人行道](docs/screenshots/gate-guardhouse.png)
![高二教学楼 / 科学实验楼（教学实验楼）/ 大阶梯课室 Blender 预览](blender/previews/teaching-assets.png)
  ![高一教学楼 Blender 源文件渲染](blender/previews/teach1.png)
  ![教师办公楼 / 探究楼 Blender 预览](blender/previews/teaching-assets-2.png)
  ![医务室 / 体育馆 / 图书馆 / 行政楼 / 艺术楼 / 1号饭堂 Blender 预览](blender/previews/public-assets.png)
  ![1/2/3/4号学生宿舍 Blender 预览](blender/previews/dorm-assets.png)

## 坐标与比例

- 世界坐标：`x` 向东、`z` 向南、`y` 向上；**1 单位 = 1 米**。
- 地图：1280×1345 像素；原点 `px=640, py=650`；**1 px = 0.34m**（由图中 400m 跑道外沿约 260×520px → 约 88×177m，以及卫星图对照校准）。
- 校园外接矩形约 **399×389m**（OSM 边界），与示意图的近似方形一致。
- **面积口径不一致**：官方简介写 160 亩（约 106,667㎡），OSM 边界 Way 1311574473 量出来约 87,509㎡（约 131 亩）。我没有用它硬算面积，只用它校对轮廓；真正权威数据需要学校红线图。
- 高度多数是估算：1/2/3 号宿舍约 7 层；4 号约 12 层；5 号 19 层（裙楼 3 层 + 塔楼 16 层估算）；教师宿舍 17 层；主教学楼侧翼按正面照为 5 层、中央塔楼 6 层；图书馆 5 层；行政 8 层；体育馆 1 层、18m；饭堂 2 层。**这些待回校/航拍核实。**
- **地形**：照片显示有明显台地和高差（大台阶、坡道、挡墙，如 `IMG_20260201_172915`、`IMG_20260201_164938`）。现在已经能走多处高差，包括医务室旁通往高三楼前庭的小坡：篮球场比周边道路低 1.2m，四周白瓷砖挡墙 + 不锈钢栏杆，南侧 7.5m 坡道通往跨校道；田径场和足球场比西侧校道低 2.4m，两条 5.6m 宽、约 19° 的入口坡道接西侧步道，看台前沿也有栏杆；高一教学楼整组抬高到 0.9m 石材基座上，6 个体量都有外扩台地，北翼入口有 5.8m 宽、6 级的可走台阶；科学楼/大阶梯课室及其前庭一起抬到 2.4m 台地，四周石墙 + 栏杆，东侧有 8.16m 宽、14 级的宽台阶。玩家有真实高度采样，台地边缘不能直接翻上/跳下，只能走坡道或台阶。实现见 `src/data/terrain.ts`、`src/three/grounds.ts`、`src/three/track.ts`、`src/three/controls.ts`，说明见 [`docs/terrain.md`](docs/terrain.md)。

  ![高一教学楼石材基座与外露台阶](docs/screenshots/teach1-podium.png)

- **公共楼基座**：图书馆、行政楼、艺术楼、体育馆、1 号饭堂也抬高 0.9m，入口外接 6 级外露台阶；这是按 `091331`/`164938` 做的暂定高度，待这些楼的正立面照片校准。科学楼前庭台地台阶两侧还补了石材花池、修剪绿篱、两盏庭院灯和两块草坡。

## 数据与素材来源

- 用户提供的《东莞实验中学 2023 级高一新生报到指引》示意图（`research/campus-map-2023.jpg`）。
- [东莞实验中学官网 · 学校简介](https://dgsyzx.dgjy.net/xxgk/xxjj.htm)：160 亩、90 个班、约 4500 名学生；新建学生食堂 2 层 8016.84㎡、学生宿舍 19 层 255 间、教师公寓 17 层 149 套；科学楼、艺术楼、探究实验楼、体育馆、400 米塑胶跑道等。
- [OpenStreetMap Way 1311574473](https://www.openstreetmap.org/way/1311574473)：校园边界（ODbL；只用于测量和校对，没有把该数据作为产品底图发布）。
- 公开卫星影像：只作比例/方位核对，保存在本地 `research/`，不进入构建。
- 用户拍摄/提供的照片（宿舍、教学楼、饭堂、体育馆、广场、地理园、运动会、航拍、校门实拍）以及 2 张小红书参考截图，索引见 `photos/INDEX.md`；**原图不会被网页加载**。
- 贴图/HDRI：Poly Haven（CC0）——
  `grass_ground`、`concrete_pavers_02`、`asphalt_02`、`brick_wall_001`、`beige_wall_001`、`wood_floor`、`brown_planks_03`，
  HDRI `kloofendal_48d_partly_cloudy_puresky`（1k）。
  其中白瓷砖、石漆、跑道、红色水泥、篮球场/网球场/足球场线、玻璃幕墙、文字标识均为本项目程序化生成。
- Blender（GPL-3.0-or-later）仅作为建模/导出工具使用；5 号宿舍 + 2 号饭堂的模型是本项目自行编写 Blender Python 脚本生成的原创几何，不包含第三方模型。
- 校门、logo、人物等没有复制/使用学校官方标识；东南门造型依据用户提供的校门实拍图做了近似重建，梁顶校名是根据照片做的示意。

## 版权、隐私与发布注意

- 本项目是**非官方校友个人作品**；不要表述成学校官方项目，也不要用校徽做官方身份暗示。公开前最好给学校/指导老师看一遍并取得同意。
- `photos/raw/`（含人物、社交媒体截图）和 `research/`（学校示意图、卫星图）默认在 `.gitignore` 里，公开仓库前请勿直接提交。
- 模型不包含真实人物、学生信息、车牌、监控/门禁等安防细节；照片里的人物未被刻画。
- 上线/公开传播前，确认照片版权与肖像权；如果要增加真实地图/导航/坐标功能，需另行评估测绘与地图合规。
- 建筑名称、校训、标语等只作校园场景复原参考。若学校提出修改/下架要求，请优先尊重学校意见。

## 已知限制与下一步

1. **室内**：v0 所有建筑都是实心体量，只有外立面和入口；下一步优先做用户说过的“走进去”：体育馆 → 图书馆 → 1 号饭堂 → 艺术楼/科学楼 → 教学楼走廊/教室。室内需要继续补平面图与层高。
2. **地形**：篮球场下沉 + 坡道 + 挡墙、高一教学楼/图书馆/行政楼/艺术楼/体育馆/1 号饭堂的 0.9m 石材基座 + 台阶、科学楼/大阶梯前庭 2.4m 台地 + 8.16m 宽台阶 + 两侧草坡、主楼“教学实验楼”红色方块/“尚学·创新”/LED 已完成；已补教学实验楼入口门斗和医务室旁通往高三楼的坡道，仍需核实下广场大台阶（164938）以及宿舍/2 号饭堂/教师公寓的基座高度。
3. **高度/轮廓校正**：等用户一个月后回校实拍，结合航拍核对 4/5 号宿舍、教师宿舍、5 号宿舍裙楼、体育馆与饭堂高度。
4. **细节**：主楼红方块字/尚学创新/LED 已补；框架连廊、走廊红幅；高层白色翼板/竖向凹槽已完成一版；饭堂/体育馆入口与蓝屋顶；空调机、晾衣、树池、花坛等仍缺；东南门已按 2026-12-29 新参考图再次精修（薄门楼/宽雨棚/三根横梁/宽门洞/竖杆折叠门/门卫室门窗方向修正）。
5. **Blender 校准**：按更多正立面照片校准公共建筑/宿舍的窗组、入口与缺失标识；后续再按需要做合批或更省面的窗框。
6. **性能**：静态阴影只生成一次；InstancedMesh 合并杆件；城市背景单个 InstancedMesh。真实 GPU 下应在 60fps 左右（本机 QA 使用 headless SwiftShader，只有约 1fps，不代表实际体验）；Blender GLB 走 Draco，加载后首次 shadow map 会重建一次。

## 调试

开发模式下（`npm run dev`）在浏览器控制台可以用：

```js
__campusExperience.teleportToMap(515, 1090, 0)  // 地图像素坐标 x/y，yaw 弧度
__campusExperience.resetPlayer()
```

生产构建不会暴露该对象。

## License

本项目代码与自建资产：用于学习/展示，公开或商用前请与作者及学校确认。
Poly Haven 素材遵循 CC0（https://polyhaven.com/license）；OpenStreetMap 数据遵循 ODbL。
