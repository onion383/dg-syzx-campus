# 校园外景与照片核对

[打开同机位对比](compare.html) · [教学实验楼](screenshots/realism/science-after.png) · [中庭连桥](screenshots/realism/bridge-after.png) · [窗户近景](screenshots/realism/window-after.png)

在首页或暂停菜单选择出发地点。默认仍从东南门开始。按 Esc 更换地点，按 R 回到校门。

## 依据与取舍

| 区域 | 依据 | 模型处理 |
| --- | --- | --- |
| 中心广场 | 本地 084113、173902，与[东莞实验中学校园图文](https://www.sohu.com/a/734909625_121682704)的雕塑图交叉核对 | 按近照估算底座、三根斜切柱、螺旋钢带、圆球的相对尺寸。停车数量和树位为示意。 |
| 教学实验楼 | 本地 172915、正面.jpg、主教学楼正视图.png、侧方位航拍 | 将原有立体楼名、电子屏与校训沿东向视线前移，补中轴入口、竖向玻璃和雨棚。2026-12-29 再按正面照校准高度比例：侧翼改为 5 层（原 6 层），中央塔楼保持 6 层；白门楼宽从 17.2m 收至约 13m、顶从 10.75m 抬到 13.6m，蓝色横窗带上移，LED 屏加高到约 3.8m；台阶宽度从 16.3m 回到 8.16m（仍按 y=820 居中）。新图见 [主楼正面](screenshots/realism/science-after.png) / [台阶与入口](screenshots/realism/science-steps-after.png)。 |
| 教学楼 | 本地 091123、165813、170207、IMG_20240803_153849 | 新增挑梁、密栏杆、连桥、外机格栅和楼脚阴影。高一内院连桥的具体跨度、层数和柱位为推测。 |
| 生活区 | 本地 121303、170012、航拍 01、05 | 按背景塔楼和外廊参考补出挑阳台、隔墙与晾衣。121303 的具体楼号未确认，借用了同类建筑的外廊做法。 |

原照片和网络图片只用于形状与颜色参考。对比图均取自 WebGL 画面，不含后期绘制。广场对比基线取自广场改造前，建筑基线取自广场改造完成后、全校立面改造前。

## 资产更新

原始 .blend 与 GLB 未覆盖。增量数据和反射贴图已放在 public 下，正常启动无需运行 Blender。调整建筑模型后，从项目根目录按顺序执行以下命令。

```powershell
.tools/blender/blender-5.3.1-windows-x64/blender.exe -b --factory-startup --disable-autoexec --python-exit-code 1 --python blender/scripts/export_facades.py
npm install --prefix .tools playwright-core
node scripts/bake-reflections.mjs
Copy-Item .tools/reflections/*.webp public/reflections/
npm run build
```

导出脚本读取生成器创建的独立长方体及其倒角前顶点，生成模型局部坐标索引。若改成手工合并网格，须同步修改导出逻辑。模型的玻璃原件在增量数据加载成功后隐藏，Three.js 用相同位置和尺寸绘制带视差的玻璃。若索引不可用，会保留原始玻璃。

反射烘焙脚本使用本机 Edge 和临时 Vite 服务，逐栋隐藏当前建筑后，从四面各取一个高 5 米的观察点。反射包含附近场景的静态近似，视差来自着色器，无法反映实时人物或精确室内结构。建筑外景可漫游，楼内与连桥上层尚未开放。
