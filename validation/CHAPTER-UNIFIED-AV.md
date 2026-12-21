# 合并版私有四关：原创新音画
以 M4 `806c1db33d2b6f08cf7313034d369350f74508c4` 为游戏权威，导入以 `1223322c` 分岔且独立验证过的音画 `2c2c99b8bbeb4b447e9957e68764d365120da00d`。未合并 C22、Flora 尝试、普通入口、存档 schema 或任何已发布包。

- 只通过 Vite `--mode chapter-audio-qa` 的 `chapters-qa.html` 选用 8 个原创新音效、4 首地图原创新曲及 3 个原创新贴图。它不包含普通/AI 首页、旧音频或缓存 Worker。
- 营地原有全部角色与地图、有限/无尽、洞窟与庭院各 70 波及城堡 35 波多轮模式、原只打一轮 25 波和其他角色停点不变。第三、第四章须原规则解锁；附加音画不授予资格。
- 音效和音乐有各自偏好键；音乐默认关，显式用户操作后只用已进入关卡的一首。暂停、回营、切关、隐藏页面依旧会停播或暂停，不改变游戏时钟。
- 封顶也是成功完成；收到真实已提交、同 ID、同地图、官方支持的 `supportedStop` 才播完成音。保留原 0 星、原非 `victory` 状态，不多结算、不改变奖励。未提交或重复记录无成功声；真正失败仍失败音。
- 透明图按已审计静态路径替换，只在新私有构建写入。普通版本继续用原贴图；生产旧包不重制不替换。

隔离验证命令（不要用发布目录做 outDir）：
```sh
npx tsc --noEmit
npx vitest run --pool threads --maxWorkers 3 tests/*.test.ts
npx vite build --mode chapter-audio-qa --outDir /tmp/rogue-unified-original-av
npx vite build --mode private-qa --outDir /tmp/rogue-unified-private-silent
```

这次验收为 TypeScript、离线 World、存读、原架构隔离和构建。实际四关音量/每调音轨/换图、DOM 与客户端完成提示声须在合并后浏览器另验；此前 2c2 和 M4 各自证据不替代合并版测量。
