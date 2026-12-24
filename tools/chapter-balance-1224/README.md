# 四关远征：12 月 24 日玩家成长调整
本次从公开 Pages 的 2650253 和用户试玩反馈出发，仅调整锻体贡献、购买曲线，以及 Q/E/R 的购买时机和价格。普通敌人、首领、卡池、地图、美术和音频不变。旧独立 AI 实验室不作为正式四关远征的调参依据。

- 前五层每层永久属性贡献约为旧值的 70%–80%；从第六层起使用 5+5×ln(1+(层数−5)/5) 的有效层数。保留原有额外软上限和溢出规则。
- 锻体基础报价 70+13×已购次数+1.35×max(0,已购次数−8)²，仍应用天赋折扣。取消标准/无尽的 420/220 金固定上限。无尽额外伤害倍率改为 1+ln(1+已购次数/25)。
- Q/E 从开局可逐级强化，价格 100、180、300、420 金；R 价格 180、300 金。职业进阶仍要求第三个首领奖励。
- 公开 Pages 继续运行全解锁开发预览，音乐发布过滤保持原样。

## 验证
日常 CI 运行（包含合法报价、扣费、存档验证、同预算真实引擎命中对照）：
```sh
npx vitest run tests/chapter-balance-1224.test.ts
```
完整自然对局较慢，默认跳过，按案例单独运行：
```sh
RUN_CHAPTER_BALANCE_LAB=1 LAB_CASE=0 LAB_LABEL=candidate2 npx vitest run tests/local-balance-natural.test.ts
RUN_CHAPTER_BALANCE_LAB=1 LAB_CASE=0 LAB_LABEL=baseline npx vitest run tests/local-balance-natural.test.ts
```
LAB_CASE 为 0–5；LAB_REPORT_DIR 可指定已有输出目录，否则使用系统临时目录。PowerShell 可用 `$env:RUN_CHAPTER_BALANCE_LAB='1'` 等设置。固定预算测试中，弓手投 3 万金的平均单次普攻有效伤害从约 17.6 万降到约 6200；自然对局的强度受选卡、技能、过波策略影响。这不是人类通关率或全构筑保证。仍需玩家验证真实难度。
