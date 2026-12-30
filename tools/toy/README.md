# 《星夜少女弹幕录》B站 Toy 构建（V1.16.0）
共用四关远征原有的代码和素材，不改变 Windows/Pages 的入口。Toy 不是把 GitHub Pages 放进 iframe，也不从 GitHub 串流图片和配乐。

## 本地
需要 Node 22.12+、npm、Python 3.11+。仓库提供正式的 24 首 OST 时，使用：
```sh
npm ci
npx tsc --noEmit
npm run build:toy
```
输出 `dist-toy/` 和根目录 `RogueLab-V1.16.0-Bilibili-Toy.zip`。唯一入口在 ZIP 根部。所需的原声原件放在 `media/ost/1.mp3…24.mp3`。Toy 不包含早期的 12 首经典曲目；未提供经典曲目时不影响 V1.14 正常游戏。使用官方 v0.9.2 技能的 `scripts/toy_doctor.py --require-root-index` 检查 ZIP。ZIP 不包含 SDK 凭证、用户数据、第三方 SDK 副本、源码或测试。

## 在宿主中的体验
- 手机和桌面使用同一版游戏。首页的「云档与榜单」位于营地操作区，不遮挡战场。支持摇杆、拖拽施法、平台安全边距、横竖屏；只在点击「请求横屏」时请求宿主切换。有些宿主不支持横屏，此时保持竖屏。
- 使用已注入的 `window.toy`，或仅在内嵌/B站上下文异步载入官方 SDK。如果未连接或无法取得稳定用户标识，保留本机游客存档，不向云端写入、不与其他帐号共用存档。
- 初次进入按身份读取自己的云存档。保存/结算/放弃事务完成后才联动；营地也可手动同步。云快照包含四关进行中与备份、结算、森林/洞窟/庭院/城堡续关账本及图鉴记录。配置沿用 V1.14 开发预览的全解锁；个人设备音量与按键设置不跨设备同步。
- 使用 gzip（支持时）及 SHA-256 一致性校验。单个 IndexedDB 事务校验后再替换所有账本，无法解码、平台限流、云服务异常时不覆盖本机旧存档；远端删除或双设备分叉不会被默默覆盖。云 SDK 没有跨设备 CAS，极短窗口内的同时写入不承诺严格的分布式互斥。
- 无尽结算写 1 号总榜；优先按到达波数、同波按击败数（最高 9999）比较。普通战斗不提交。历史最好成绩仅在提高时写；未写成功的成绩在本机等待手动重试。不收集手机号、头像原图或个人凭证；客户端排行榜非服务端防作弊。
- OST、音效按需加载及用户手势解锁，24+200 项声音均使用内容指纹文件名。其余逻辑资源路径沿用既有映射；官方检查器可能报告部分美术文件名缺内容指纹，不是错误。

## 自动化与人工验证
```sh
npm test -- --maxWorkers=3
TOY_CHROMIUM=/absolute/path/to/chrome python3 tools/toy/smoke.py ./test-results/toy
```
浏览器烟测依赖 Python Playwright，使用本机临时服务与假 SDK、不需要实名帐号：访客、触控/横竖屏、真实开局抽卡/战斗/暂停回营、同账号第二台设备恢复、分叉保护、榜单读取。浏览器测验不是 B站审核结果。预览应再测实际帐号、第二台设备同步、无尽榜、移动端内嵌音频/横屏。
发布者在官方 CLI 执行 `toy create <ZIP> --title "星夜少女弹幕录" --slug starfall-barrage --json`，首次不要传 `--yes`；正式提交及绑定视频应另行确认。包体上限以该账号实际平台响应为准。

## B站默认包体 50 MB 的兼容构建
若实际上传返回 307020，使用独立限额构建，原素材及高品质构建不变：
```sh
# Python 另需 Pillow / NumPy，PATH 中需要 FFmpeg 及 FFprobe
npm run build:toy:compact
python3 tools/toy/check_compact.py .toy-compact-assets/manifest.json test-results/toy-compact
TOY_DIST=dist-toy-compact TOY_CHROMIUM=/absolute/path/to/chrome python3 tools/toy/smoke.py test-results/toy-compact
```
此目标创建 `RogueLab-V1.16.0-Bilibili-Toy-50MB.zip`、`dist-toy-compact/`；默认预算 ZIP ≤48,000,000 字节（留平台边际），解压 ≤49,500,000 字节。声音采用真正的 AAC-LC / M4A（24 首 32kHz 双声道、48kbps；200 音效原 24kHz/声道数、32kbps 单声道/44kbps 双声道）。文件名和资源校验表同步更新，WebAudio 使用 24kHz 解码器，避免增加 cue 缓存内存。24首和200项均保留完整时间，无外链。
仅转换节省明显且通过 PSNR ≥34dB、8×8 局部亮度 SSIM ≥.975、原始像素宽高和 alpha 完全匹配的 WebP；GIF/SVG 和 Vite 管理的图标图集不变，4.2 MB 余量优先恢复主人公、首领及立绘原始像素。经过压缩的资源依然会使用真实新内容 SHA-256；代码/玩法没有压缩替代。个别先验原声授权情况与商业发布仍需正式确认。
平台可变限额、安卓/iOS 厂商 WebView、账号云存档和实际榜单行为，仍以真实预览为准；本地 Chromium 和 FFmpeg 解码通过不代表所有手机均已实测。

## 正式版本（earned progression）
```sh
npm run build:toy:release
# 单独目标 dist-toy-release 和 RogueLab-V1.16.0-Bilibili-Toy-Release.zip
TOY_CHROMIUM=/absolute/path/to/chrome python3 tools/toy/release-smoke.py
```
正式 Toy 通过现有 `VITE_PROGRESS_MODE=release` 恢复条件解锁。森林有限模式从空档开放，上一地图1星解锁下一地图，地图3星开放本地图无尽；天赋从0开始，按既有星尘费用及前置节点规则购买。开发预览和 Pages 不受影响。正式 Toy使用独立本机帐号档案命名空间、独立云键、earned 格式标记及独立排行榜2号榜，不能加载旧开发预览存档，也不接管预览已提交的成绩。新档不迁移旧预览数据。
正式版仅保留原创动态配乐；音频由首次可信用户手势开启，曲库切换和开关移除，保留音乐/主音量及其它音效设置。这是单独发布目标，不改变普通版原有曲库选项。
