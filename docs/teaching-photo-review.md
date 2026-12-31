# 二期与三期教学楼照片核对

按[校园平面图](../photos/raw/二期教学楼+三期教学楼/平面图.png)上北下南，结合[拍摄位置与方向](../photos/raw/二期教学楼+三期教学楼/图片关系.png)阅读。工程中的 teach2、teach3 代表年级分区，建筑分期以补充标注图为准。

## 建模依据

| 位置 | 照片依据 | 建模要点 |
| --- | --- | --- |
| 二期教学 3 号楼 | [金字和走廊近景](../photos/raw/二期教学楼+三期教学楼/share_0ea43537c9aee75afb8eaba4522b1b12.png)、[广场对面](../photos/raw/二期教学楼+三期教学楼/第四张.jpg) | 单排教室，朝广场侧留外廊。白色小方砖包覆水泥矮墙，墙顶另装短不锈钢栏杆。金字落在栏墙外侧。教室门有上亮，窗有上下分格，门间可见红色立管。 |
| 三期教学楼 | [中间平台](../photos/raw/二期教学楼+三期教学楼/第一张_那个新教学楼中的.jpg)、[反向看连廊](../photos/raw/二期教学楼+三期教学楼/教学楼内景2.jpg) | 一排教室两面都留走廊，楼板上方为通透不锈钢栏杆。白色边梁和竖柱单独建，栏杆下方不加二期那种整片矮墙。 |
| 内院与平台 | [斜俯视](../photos/raw/二期教学楼+三期教学楼/Screenshot_20261229_125712_tv_danmaku_bili_UnitedBizDetailsActivity.jpg)、[平台下方](../photos/raw/二期教学楼+三期教学楼/第一张_那个新教学楼中的.jpg) | 屋顶有开口，保留露天内院。平台底下能看到柱子和通道，平台边有栏杆。转折短梯连接不同高度的走廊。 |
| 两段连廊 | [广场俯视](../photos/raw/二期教学楼+三期教学楼/半俯视新教学楼.jpg)、[广场看向连廊](../photos/raw/二期教学楼+三期教学楼/Camera_XHS_17985374628811040g2sg31gekieha3i6g5odgongk0pl5je9uhd0.jpg)、[斜线范围](../photos/raw/二期教学楼+三期教学楼/图片关系.png) | 两段轴线有错位，地面留出穿行空间。从广场方向能透过柱间看到后方建筑。 |
| 小舞台 | [舞台侧面](../photos/raw/二期教学楼+三期教学楼/第三张_小舞台.jpg) | 位于广场北侧、现平面图高一教学楼南端，抬高台面、深色石材基座、侧边台阶。 |
| 广场 | [地面和树池](../photos/raw/二期教学楼+三期教学楼/IMG_20240803_153849.jpg)、[长廊](../photos/raw/二期教学楼+三期教学楼/Screenshot_20261229_125742_tv_danmaku_bili_UnitedBizDetailsActivity.jpg) | 浅色方砖铺地，深色分隔带，临楼树池。横幅随拍摄时间变化，可单独显示。 |

## 分期与模型预览

- [俯视图](screenshots/teaching/above.png)中，南侧长楼东段为二期教学 3 号楼。西段 A 区与西翼、D 区围合三期内院。保留一期主体，裁掉旧模型伸入三期内院的重叠部分。
- [广场全景](screenshots/teaching/arrival.png)和[二期近景](screenshots/teaching/phase2.png)可核对单侧走廊、矮墙和短栏杆。[三期内院](screenshots/teaching/inner.png)和[俯看平台](screenshots/teaching/phase3.png)可核对双廊、通透栏杆和西南角的异形楼梯。下部的两组短梯经带圆孔的平台换向，上部沿西翼和南翼转角布置。
- [架空连廊](screenshots/teaching/bridge.png)、[反向视角](screenshots/teaching/gallery.png)与[小舞台](screenshots/teaching/stage.png)可核对首层通道。运行 node scripts/capture-teaching.mjs 可复查坡道与首层通行并生成预览，脚本自动启动本地开发服务。

## 估算与待核对项

层高暂取 3.75 米，连廊暂按首层架空、二至六层连接。跨度、错层平台高度和楼梯起落点依据照片估算。竖幅文字为占位内容。当前可在首层穿行，楼上走廊和楼梯仅作外观展示。

补拍优先从中间平台朝两个方向各拍一张，画面同时保留踏步、门槛、楼层牌和对面的栏杆。

