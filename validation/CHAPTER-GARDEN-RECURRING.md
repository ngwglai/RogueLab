# 庭院多轮无尽：私有验收入口

- 只在 `vite build --mode private-qa` 构建的 `chapters-qa.html` 中可选。莉芙 + 庭院 + 无尽，且本关有限取得三星后，可以选「庭院多轮」，从第 1 波开一份新局。原洞窟多轮、庭院只打一轮第 25 波，以及其他角色的边界都保留。
- 记录必须保持同一关卡、莉芙、无尽、专属模式、种子及对局 ID；只写既有隔离四关 IDB。没有旧 Garden25 导入覆盖、普通槽接入、用户存档读写或公开部署。
- 保留庭院本地前四组；第 25 波起每五波按庭院池（森林、洞窟、庭院）确定抽取。真实世界的空间和容量许可后才创建首领；失败不会重抽。生成后的同一组、实体与未消散物按原记录恢复。如果是两位首领，最后一个击败才记一次。
- 第 70 波是这个庭院候选的上限，不代表所有地图的共同规则。末波到期并击破本组后只做一份特殊完成记录，不加星、不能靠同局备份领取第二次、不进入 71 波。保存中保留最近八组和压缩水位；旧模式不新增这类状态。
- 界面在非发布构建提前加载当局确定的候选素材；实际已确认活体（原实体 ID、种类、轮次）才能使用借用图，缺件走本来占位。无新增图、无音画分支合并，不宣称统一候选实测浏览器绘制。

## 复验
```sh
npm ci
npm run build
npx vite build --mode private-qa
npx vitest run --pool threads --maxWorkers 2 tests/chapter-garden-multi.test.ts tests/chapter-garden-multi-art.test.ts tests/chapter-cavern-multi.test.ts tests/chapter-garden25-world.test.ts tests/chapter-campaign.test.ts tests/encounter-receipt-window.test.ts
mkdir -p /tmp/rogue-garden-receipt
node --import tsx tools/qa-chapter-continuous.ts /tmp/rogue-garden-receipt/run --garden-multi 476 4030
```

自然回执是隔离 Node 中实跑同一 `World.step` 的 60Hz 模拟玩家，正常移动、攻击、选卡、强化，只使用正式存档事务重新开回该局。它不是人手通关、设备性能或浏览器操作证据。单测的后波控制夹具则明确提前开到 24 波、加治疗/直接调用真实伤害入口；不能作为自然通关证据。已验证早期 GM1 的 Chromium 是之前独立 QA，不替代本统一入口实际浏览器复验。
