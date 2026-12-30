# 星夜少女弹幕录 · RogueLab v1.15

[网页试玩](https://ngwglai.github.io/RogueLab/) · [历史版本](docs/history/) · [验证记录](validation/) · [B 站适配](tools/toy/README.md)

五名角色可在森林、洞窟、庭院和城堡挑战标准远征及无尽模式。支持键鼠和触屏摇杆。正式档从森林起步，上一图至少一星解锁下一图，本图三星解锁无尽。通过结算获得星尘，在营地购买天赋。

## 开发和打包

使用 Node 24 和 npm ci。以下命令都在仓库根目录执行。各构建顺序运行，Pages 和 Windows 共享临时 dist 目录。

| 命令 | 结果 |
|---|---|
| npm run dev | 本地完整预览，首页进入 expedition.html |
| npm run build | 本地双入口回归包，保留旧 AI 对照和本地曲库 |
| npm run build:pages | dist 全解锁预览，检查入口、版权说明、素材和历史音频过滤 |
| npm run build:windows | dist-windows/RogueLab.exe，正式解锁，需 Go 1.20+，运行时使用本机浏览器和固定端口 47816 |
| npm run build:toy:release | B 站正式 ZIP，需 Python 3.11+、Pillow、NumPy、ffmpeg 和 ffprobe。压缩后检查两项体积上限 |
| npm run test:fast | PR 快速回归，跳过长流程 |
| npm run test:full | 完整常规回归，每晚及手动执行。重型实验另行启动 |
| npm run test:e2e | Playwright 浏览器回归，需相应浏览器 |

## 维护约定

- 正式界面从 expedition.html 和 src/expeditionMain.ts 启动，src/services/expeditionStorage.ts 负责持久化。旧地址 chapters/chapters-qa.html 只做跳转。不要变更序列化字段 chapterQa、数据库名或云键。Pages 预览档与正式解锁档相互独立。
- .env.chapter-complete 是远征资源配置。缺少必选项会中止构建。media/ost 和 media/sfx 存放原声及音效，qa/assets 中已参与存档或资源校验的历史美术路径保留。实验 HTML 仅供开发，发布构建只允许首页、远征页和兼容跳转。
- 旧 ai.html、tools/campaign-lab 和 tools/card-audit 保留历史对照。历史文档中的路径和数值以当时提交为准，不能直接判断现行难度。
- Windows 版本为本地只读 HTTP 服务器，启动后保留控制台，结束时按 Ctrl+C。请使用同一浏览器配置文件保留存档。
