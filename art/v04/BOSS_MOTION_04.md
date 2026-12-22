# 第04册 · 权威首领姿势接线与素材规格

实际参考：`qa/assets/v04-bosses/<role>.webp` 原本角色。输出：同目录 `<role>-release.webp`，透明 RGBA WebP，可交 768×512 或384×256，经相同画布与脚点校准；姿势朝画面右、足点 y242/256，同原头身与透视，完整轮廓、无地面指示/魔法弹/发光底色，不添加原角色不存在的装备。脚点优先于填满画布，避免在攻击时身体跳位。演员正侧向动作镜像只在真实方向反过来；镜像前核对标志性单手配饰。

| 真实资产基础 ID | 输出文件与释放图指令 | 实际绑定，不扩大到其他招式 |
|---|---|---|
| forest.enemy.witch | witch-release.webp；蒂娜抬臂侧旋外扫，尾巴逆向甩 | 实际延迟弹开始移动，非起手构建弹 |
| forest.enemy.flora | flora-release.webp；芙萝拉悬浮前倾、双手主动召根 | 真有一株被成功生成 |
| forest.enemy.warden | warden-release.webp；古木沉身锤地，树冠惯性偏右，前臂轮廓有下击路径 | 真锤击条带进入生效区 |
| forest.enemy.wolfKing | wolfKing-release.webp；狼王低头前冲、前爪向前抓地、后腿蹬伸，不画随行狼 | 真冲且已离开 wait |
| cavern.enemy.titan | titan-release.webp；星骸巨像半蹲推进，肩晶及拳覆盖正向冲锋且保原配色 | 实际 strike 且 skill 为 charge |
| garden.enemy.mimi | mimi-release.webp；蜜蜜前胯向前、同原工具或同手抛送糖，不画飞行糖 | 实体糖滚真正入列 |
| garden.enemy.pudding | pudding-release.webp；布丁双手收近、张口吸食，不画吸力线 | 只在 active vacuum，非奶油、跃击或休息态 |
| garden.enemy.nicole | nicole-release.webp；妮可弯膝重按起爆、发条兔耳保持，禁止画爆炸 | 真实盒爆，非摆好箱子或开钥 |
| garden.enemy.aili | aili-release.webp；爱莉一高一低收拢手腕用力扯线，不画人偶或其攻击范围 | 实际牵引导致玩家移动 |
| castle.enemy.eina | eina-release.webp；艾娜踏步挥同原调色工具，举向右前送出颜料，不画白色扩圈 | 实际刷势并生成新颜料，不是分身画框自动攻击 |
| castle.enemy.shion | shion-release.webp；诗音使用原装备奏击/指挥落拍，手肘姿势明确，不画音符 | 真实 beat，不是提前出现谱面/酝酿 |
| castle.enemy.mia | mia-release.webp；米娅右臂向右前伸掌/原道具推出，躯干侧转，不画镜像激光 | 自身真实释放了新弹或有效区，非镜像复刻、等待命令或治疗动作 |

双生灵原有序列帧不重复。Alice、Queen、Selena 现有四阶段图不重新登记，也不将阶段图当作招式起手或出招帧。每张确实验过后才在 `src/data/v04BossPoseAssets.ts` 的批准列表加入 `{role,stage:"release"}`；文件名即上表，构建时会检查已登记内容是否确实存在。无图时不请求缺图资源、不展示替身。出场、前摇、击败拥有分列的 cue 及文件角色契约，渲染缺图均不声称有新动作。

Scene 所有者接线，不改碰撞、时间、角色数据：

```ts
const bossAction=v04BossAction(s,e,standardBossArt,v04EnemyArt,artReady);
const newBoss=bossAction??v04BossNeutral(s,e,standardBossArt,v04EnemyArt,artReady);
// 既有 !twin&&newBoss 的 sprite()，把 frame 后 flip 参数替成 bossAction?.flip。
// 只有后续真实登记 defeat 图片才需单独遍历 v04BossRetirees；不要用离场残影替代 e，也不能挡掉现有真终结碎片。
```

表现收据独立 WeakMap，不进正式档，不决定命中、奖励或出场时机；接受真实生成和真实世界离场之后才接动画。已验证的收据不代表实际图已生成。

已准入释放图：芙萝拉、蜜蜜、布丁、爱莉、艾娜、诗音、米娅、妮可。爱莉母图的低位牵引手向左，导出时镜像一次后再与既有脚点对齐；绘制仍由真正的牵引方向决定。诗音的指挥棒、艾娜的握持画笔与调色盘、妮可搭在身侧的钟表和发条钥匙是角色装备，不画弹道、爆炸或额外空中道具。所有新增前摇、出场及击败贴图都未准入。

第三批新增古木锤地、狼王低身扑击、星骸巨像压肩突进及蒂娜摊掌外扫。蒂娜仅采用无月牙、无弹道特效的修正版母图。总计十二个角色各有一张真实释放主姿；其余招式和三类非释放阶段保留既有画面。

蓄势第一批：蜜蜜仅真实糖滚计时，布丁仅真空吞吸的 tell（非奶油、跃击），蒂娜仅同一演员的待启动延迟弹。芙萝拉母图仅保留候选：现有产株招式是即时释放，花瓣和引爆是另一组机制，不套这张图、不增添准备时长。

蓄势第二批：古木仅本体锤击条带，狼王仅真实疾冲等待，巨像仅冲锋 tell，妮可仅仍存在且激活的真实炸弹盒最后 0.46 秒；布盒、修发条、舞台道具与提前破坏的盒不会套这张姿态。粒子计时和伤害逻辑未改。

出退场派生画面不需要额外画。Scene 在通用 04 首领身体渲染时用 `arrivalBodyProgress04` 在最多 0.30 秒内做轻微展示变化（建议 alpha .82→1、中心不变），若真实出招已经开始则立即恢复完整辨识。原粒子仍画在原层。`sprite()` 可返回成功绘制的 Sprite，只有该结果才 `rememberBossPose04`（图 ID、可选镜像/帧、原锚及Y偏置）；退场从现有 `visualEvents04` 获取真死亡位置，用 `washedBossPoseTexture04(this.textures,r.pose,document)` 派生已加载帧，不创建演员，用 `this.sprite(key,r.p,r.pose.size,0,r.alpha,undefined,undefined,r.pose.flip,r.pose.foot)?.setDepth(1.72)` 在危险/HUD层下绘纯图形。不要接管双生灵动作逻辑；若接其留影只是记录原已绘图/帧。退场 0.60 秒；不读战斗计时、不改粒子事件的 0.95 秒、不延迟掉落或结算、不增伤。没有已看见帧则保留粒子而跳过留影。

蓄势第三批：爱莉仅第3类真牵引读秒且有有效非医生偶，不冒充换魂或召唤；米娅仅本人即将放出的实际攻击，非护盾治疗和镜中回声；艾娜仅现有笔势伤害类（泼涂、笔刷或洪流），无绘画实体的空队列、展览画框不套用；诗音仅有危险元素的实际下一拍末段，不套休止。共11位可真实对齐前摇；芙萝拉只有真释放贴图。所有新图不承载碰撞或预警范围，实际伤害/控制效果仍由已有几何和战斗计时处理。
