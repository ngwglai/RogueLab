# v1.12 星轨远征实验室

[800 局未调参报告](BASELINE.md) · [调整后 800 局对照](ADJUSTED.md) · [卡牌标记](../card-audit/README.md)

当前分支默认启用普通森林四档生命倍率。复现未调参基线请检出 87913a5。

## 接入前核查（main db9f8c7）

- src/main.ts 的普通新局（Pages 的 legacy.html）是 begin(createRun(...), profile)。独立森林样板带 forest-sample-v1 标记，另有私有章节分支，不能混为同一个森林。这里选普通标准局 ranger、fire / ward / storm、空星轨，仅读取内存档案。
- tools/ai/benchmark.ts → runner.ts 直接 createRun，副技能 bloom，走旧 refresh 和 BuildPolicy，缺少 journey、购物、锻体和合成。tests/simulate.ts 和 expedition-check 也不能作为正式星铺基线。build-check 直接 grant / spawn 测试构筑。保留这些历史对照入口。
- 新入口要复用 begin、World.step/choose/revive、星铺 buy/forge/fuse 和 rating。金币、半数落地经验、掉落、进化、契约扣减和净化均交给游戏处理。零天赋没有利息和重抽。普通波 36 秒、首领波 55 秒，跨波保留实例。
- director.spawn 使用基础生命 × 地图 difficulty × (1 + 0.24 × 章节零基序号) × [3 + 0.6 × max(0, 战斗秒数 / 60 − 5)]，非精英首领。四张正式地图 difficulty 均为 1。没有 x·ln(x)。森林顺序为 warden 3000、witch 4400、warden 3000、titan 6500。第 15 波基础生命回落，单看成长倍率会漏掉这个因素。
- 循环预定义为 bossPatterns 中按 phase 连续发起三个槽位，按 BOSS_MOVES 顺序命名。两次 warden 按实例分开。计释放，不保证延迟弹幕全部落地。

## 两个入口的界限

.github/workflows/pages.yml 以 chapters-complete-v1 构建，tools/pages-build.mjs 将首页转到 chapters/chapters-qa.html。该入口的森林按 chapterRules.ts 使用 warden、wolfKing、witch、flora，基础生命 3000、3400、4400、5700。forestRewards.ts 的未装备武器价格为 Infinity，通用武器经抽卡启用。forestBoss.ts 中后两位还有四槽时序。**下方统计仅用于 CAMPAIGN.md 所述星轨远征**。不可据此修改四关远征、森林样板或无尽。

## 如何复现

在仓库根目录，Node 22，使用独立干净检出，保证 lab-output 不含其他批次。

```sh
npm ci
npx vitest run tests/campaign.test.ts tests/campaign-lab.test.ts
npx tsx tools/campaign-lab/run.ts 1
npx tsx tools/campaign-lab/report.ts 1
# 检查八份 JSON 后运行全量，首个种子会原样重跑
npx tsx tools/campaign-lab/run.ts 100
npx tsx tools/campaign-lab/report.ts 100
```

run.ts 接受种子个数、起始偏移、进程编号、进程总数，均从零计偏移和编号。单独复现种子 1120042 可运行 `npx tsx tools/campaign-lab/run.ts 1 41`。汇总要求从 1120001 起配齐每个策略，不混用不同提交。工作流仅在测试分支指定文件改变时做小样本，仅提交信息带 [baseline-800] 时才在小样本通过后分片。GitHub Actions 的 raw-0 到 raw-19 归档保留 14 天。长期留存请按提交重跑。

## 读数

- World 60 Hz，CombatPolicy V3 以 10 Hz 评估 12 个方向。战斗动作、闪避、拾取和技能使用策略固定。每战斗秒、换波及选卡结束后检查星铺，凑齐立即手动合成。非随机策略可存钱等候优先项目。选卡和复活演出不推进战斗时钟。种子仅配对初始条件，购买或重抽次数变化后游戏 RNG 可分流。策略随机另用 LCG，决策日志记录前后 RNG，策略不读取未来结果。
- random 在可负担选项中均匀抽取。balanced 优先补齐武器并权衡高层属性和低血生存。weapon 先升已装备武器。forge 把可用资金投给锻体。economy 前九波偏好收益和拾取，第十波起回归均衡。contract 优先补全契约。burst 重视攻击牌和多武器即时收益。survival 优先生存和净化。所有评分均为可见信息的启发式排序，未穷举最优解。
- waves 的 totalDps 为全体有效伤害除以波长，bossDps 为本波所有 Boss 实际生命损失除以波长，包含追击者。单个实例的击杀期有效 DPS 可用 hp / ttk 计算。bySource 按引擎记账。decisions 保留选择前后属性、累计伤害和候选，暂停时伤害不变。金币收入按余额变化加支出核算。换波帧计入新波。
- bosses 中 time 为出场时钟，firstCast 和 ttk 为相对秒数，未击杀为 null。damage10 为出场起最多十秒累计有效伤害。damageToPlayer 依据接触、子弹及区域的实例编号和 stats.taken 差值，不含独立环境伤害。endHp 按波保存，阵亡截断的末波使用结束时余血。
- summary.json 各分布数组顺序为样本数、P10、P25、P50、P75、P90、P99，采用最近秩。ttk 只统计击杀，分位越低越快。samePct 和 cyclePct 以到达为分母。死亡按事件统计，可含复活后再次死亡。P99 仅用于定位异常。
