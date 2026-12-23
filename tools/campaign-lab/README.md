# v1.12 星轨远征实验室

## 接入前核查（main db9f8c7）

- src/main.ts 的普通新局是 begin(createRun(...), profile)。独立森林样板带 forest-sample-v1 标记，另有私有章节分支，不能混为同一个森林。这里选普通标准局 ranger、fire / ward / storm、空星轨，仅读取内存档案。
- tools/ai/benchmark.ts → runner.ts 直接 createRun，副技能 bloom，走旧 refresh 和 BuildPolicy，缺少 journey、购物、锻体和合成。tests/simulate.ts 和 expedition-check 也不能作为正式星铺基线。build-check 直接 grant / spawn 测试构筑。保留这些历史对照入口。
- 新入口要复用 begin、World.step/choose/revive、星铺 buy/forge/fuse 和 rating。金币、半数落地经验、掉落、进化、契约扣减和净化均交给游戏处理。零天赋没有利息和重抽。普通波 36 秒、首领波 55 秒，跨波保留实例。
- director.spawn 使用基础生命 × 地图 difficulty × (1 + 0.24 × 章节零基序号) × [3 + 0.6 × max(0, 战斗秒数 / 60 − 5)]，非精英首领。四张正式地图 difficulty 均为 1。没有 x·ln(x)。森林顺序为 warden 3000、witch 4400、warden 3000、titan 6500。第 15 波基础生命回落，单看成长倍率会漏掉这个因素。
- 循环预定义为 bossPatterns 中按 phase 连续发起三个槽位，按 BOSS_MOVES 顺序命名。两次 warden 按实例分开。计释放，不保证延迟弹幕全部落地。
