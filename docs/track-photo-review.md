# 田径场与体育馆｜实机对照

![从正上方看田径场](screenshots/track/12-map.png)

按标注图的方向，从上往下依次是靠北弯道的入口 2、面向中圈的主席台、与网球场北侧横路相接的入口 1 和南弯道。两条坡道均由西向东下降。入口 1 的终点线与分道号参考「田径场入口」及反向拍摄照片。

| 入口 1 向东 | 从球场看入口 1 |
| --- | --- |
| ![入口 1](screenshots/track/06-stand-looking-east.png) | ![入口 1 反向](screenshots/track/04-entry1-from-field.png) |
| 入口 2 向东 | 从球场看入口 2 |
| ![入口 2](screenshots/track/01-entry2-looking-east.png) | ![入口 2 反向](screenshots/track/02-entry2-from-field.png) |
| 主席台 | 南弯道 |
| ![主席台](screenshots/track/03-rostrum-from-field.png) | ![弯道](screenshots/track/05-south-curve.png) |

位置以校园示意图和照片估算。保留了原场景的 2.4 米下沉高差。看台和主席台是外景，可从两个入口进入场地。东侧民房用于还原视野中的高度、间距和配色，未逐栋实测。

## 体育馆

选择「体育馆正面」可比较下列两种状态。屋顶红字及其钢支架、斜切面、白色立柱和窗框在 Blender 中生成。校庆条幅和电子屏在网页中绘制，部分文字根据画面补写。

![常态](screenshots/track/gym-day.png)
![校庆](screenshots/track/gym-event.png)

运行 `node scripts/check-track.mjs` 校验标高，运行 `node scripts/capture-track.mjs` 检查两个入口的双向行走并更新截图。
