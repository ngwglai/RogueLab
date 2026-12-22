# 04 场景氛围接线

- 森林：萤火短浮痕、可旋转的薄叶沿树丛，初始步道亦有少量。洞窟：低亮青灰晶屑沿岩脊。庭院：花瓣沿绿篱与茶座，肥皂泡只取喷泉附近，呈断开的反光弧。城堡：局部灯池附着柱侧，官方钟声警告略亮，实际钟窗更亮，整备/暂停走无能量底色，不调全场曝光。
- 图案均非实心高对比圆弹，尊重地下/实体遮挡和原危险层。动画只看游戏世界时间和视觉种子；没有新碰撞、场景物件、游戏 RNG 或存档字段。24/12 的硬上限只管环境自身；特别拥挤沿现有 `busy` 取低档。一个 Graphics 跨画面复用，活动矩形、遮罩由调用方提供，重绘前清空，地图/回营/销毁可单独收回。
- 六项环境测试与既有钟声共20/20；同种、换种、相同时间表、回营、离屏、遮罩所有权、低档上限和实际钟声阶段均通过。暂无合并后浏览器画面或帧率结论。

整合点（由 Scene 所有人合入）：

```ts
import {createChapterAmbientLayer04} from "./chapterAmbient04";
// GameScene instance
private ambient04?: ReturnType<typeof createChapterAmbientLayer04>;
// draw() after the terrain mask is made and world view bounds are available
if(authoredTerrain) {
  this.ambient04 ??= createChapterAmbientLayer04(this);
  this.ambient04.refresh(s,{x:this.cx-W/2,y:this.cy-H/2,w:W,h:H},this.terrainMask04,busy);
} else this.ambient04?.hide();
// Existing update/leave path when !showWorld and existing SHUTDOWN:
this.ambient04?.hide(); // put in actual !showWorld / leave branch
this.ambient04?.destroy();this.ambient04=undefined; // SHUTDOWN only
```

深度固定为 -0.48（地砖 -1 与城堡底层 -0.5 之后，实体、提示及敌弹之前）；照原游戏 `s.time`，暂停后可复现同一姿态。
