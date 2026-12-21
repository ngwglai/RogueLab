# 私有综合验收 (R6 + 洞窟 + 露娜)

- 固定发布基线 5d6a13d；洞窟来自 56566f4 的12个提交；露娜来自 da31c42 的两个提交。没有绯夜、莓露、庭院、城堡、精通开放或公开部署。本候选不能用作发布审批。
- 用普通 "npm run build" 产生 index/AI，不打包私有页面或私有原画；普通预载、资源工坊、图鉴不混入两个 QA。只有明确指定 "npx vite build --mode private-qa --outDir ../qa-dist" 才包含双入口。露娜只从 luna-qa.html 正常新建；洞窟 cavern-qa.html 显式显示从哪一波之前的夹具出发，不是连续过关，也不是正式关卡选择。原洞窟单独 mode 仍用于单 lane。
- 普通与森林样板保留原 starfall-survivor 的两个槽对。露娜和洞窟各用独立数据库，写当前/备份用单个 IndexedDB 事务，只在该入口解码接受匹配角色/规则/地图。都不写普通进度、成就、星尘。不得把旧验收夹具放进用户真实浏览器。旧私有洞窟临时键不自动搬迁。
- "npm test" 验机制、混档拒绝与美术登记；"node --import tsx validation/private-qa/released-parity.mjs <untouched-R6-dir> ." 比只读基线和候选的真实 World、特效与存档。旧洞窟应仍是真古木。
- 浏览器脚本使用确切 checkout/build、环回 Vite 和一次性 Chromium profile，真实公开入口的导航、按键、保存、渲染。它不改生产状态，无加速、不抢存档、不跑20波；只证明当前指定断言。提供 QA_CHROMIUM 和相邻 ../reports/dist-sha.json，调用 "node validation/private-qa/browser.mjs ../qa-dist ../reports/<new-prefix>"。测试和旧历史证据都须按其具体 Git SHA 阅读。

## 莓露、绯夜（仅私有）

- 1b62d10 先前合成保持可还原。后续只接 5f726b1、dc060bc、85bb0a8、8a485e2，保留原职业和森林两样板。
- 专用 "roles-qa.html" 必须先显式选角色；莓露和绯夜各从真实第1波新局开始、各用不同数据库与严格角色解码。换角色保持各自当前内存局，只有该角色的保存按钮才写当前/备份。露娜与洞窟入口不变。
- 普通 HUD 源未变；绯夜额外 Q 使用真正引擎计数且只在私有 HUD 显示。私有角色图不在普通清单、离线预取或发行输出中。普通旧骑士与 Ember 原出生值和普通动作继续保留。
- 在私有构建使用同一份 hash lock，串行跑 "QA_CHROMIUM=<browser> node validation/private-qa/roles-browser.mjs ../qa-dist ../reports/<new-prefix>"。默认只打开新两角 QA；真实近场动作取实际地图与新生成敌人，不伪造时钟、HP、位置或额外施法次数。短烟测不足以代表完整攻略、人类体验或移动端认证。
