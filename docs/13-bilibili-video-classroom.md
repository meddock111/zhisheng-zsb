# 13 B 站视频课堂（内置官方嵌入播放器）

> 日期：2026-12-24（Asia/Shanghai）。桌面版顶栏新增“视频课堂”，面向山东专升本 2027 四科提供免费公开全程课导航与 B 站官方播放器。

## 1. 交付内容

- 新页面：桌面版顶部“视频课堂”（`VideoView.vue`）；手机 PWA 底部“视频”页签提供同一课程快照的手机布局（点“加载 B 站官方播放器”后 iframe 播放，另附 B 站外部链接）。
- 课程快照：`data/bilibili-courses.json`（4 门课，407 个分集；`verifiedAt=2026-12-23T16:05:01.944Z`）。
- 刷新脚本：`scripts/update-bilibili-courses.mjs`（用 Microsoft Edge 读取公开视频页的目录和免费标记；不下载视频）。
- 安全边界：只允许加载 `player.bilibili.com` 的 iframe；打包版的网络放行仅限 B 站及其播放 CDN 域名；外部浏览器跳转只允许 `bilibili.com`/`b23.tv`。
- 仅“点击加载 B 站官方播放器”后才请求播放器；首次进入页面不会自动加载远程 iframe。播放器内可能显示 B 站的弹幕、广告、登录/客户端引导，这些都由 B 站页面决定。

## 2. 四门免费课程（核验快照）

核验方式：Edge 打开公开视频页，读取 `__INITIAL_STATE__.videoData`。四门课均 `is_upower_exclusive=false`，`rights.pay=0`，`rights.ugc_pay=0`；列表/合集目录数以页面当前数据为准。

| 科目 | 课程 | UP 主 | 公开视频 / 合集 | 分集 |
|---|---|---|---|---:|
| 高等数学（一） | [山东省统招专升本高等数学（一）零基础全程班（更新中）](https://www.bilibili.com/video/BV1Me516mExt/) | 渔夫数学 | `BV1Me516mExt`（79 个分P）；合集《山东省统招专升本高等数学基础课程》 | 79 |
| 英语 | [2027年山东专升本英语全程班｜适配山东新考纲…](https://www.bilibili.com/video/BV1FD786aE5M/) | 之了专升本 | `BV1FD786aE5M`（62 个分P） | 62 |
| 计算机 | [2027山东专升本计算机200+集｜核心考点浓缩30页·真题精讲](https://www.bilibili.com/video/BV1Hx4y167LR/) | 计算机之光 | 合集 `seasonId=2820449`，起始展示 `BV1Hx4y167LR` | 217（合集） |
| 大学语文 | [26/27专升本大学语文｜最新考纲录制·基础精讲全程…覆盖山东等](https://www.bilibili.com/video/BV1joWqzVEDr/) | 专升本语文_小杨姐 | `BV1joWqzVEDr`（49 个分P） | 49 |

说明：

- 高数课标题写“更新中”，合集同时包含高数（二）（三）的其它 BV；本应用课程目录只取了高数（一）的 79 个分P。
- 计算机课程使用 UP 主公开的 217 集合集目录；第 1 集是课程合集说明/导入，具体标题以页面为准。
- 英语课程是“山东考生适用版”；中文课程是各省通用版（标题与简介明确包含山东）。它们不是山东省教育招生考试院官方课程。
- “免费”只表示**核验时公开可看、非充电专属、无付费字段**；UP 主以后可能改标题、加收费资料/群/讲义或删除视频；`freeVerified` 是快照，不保证永久。B 站页面上的“领资料/加微信/买讲义”等第三方信息与应用无关，本应用不参与、不收费。不保证课程内容按 2027 新大纲更新完整，也不保证考试适用性，仅供视频学习参考。
- 页面中的“上一集/下一集”、分集搜索、记住上次分集（localStorage）、在本应用加载 embed 播放器、在系统浏览器打开本集/课程原页均可使用。

## 3. 网络、隐私与合规

- `src/renderer/index.html` CSP：`frame-src https://player.bilibili.com`。
- `src/main/index.ts` 打包版网络策略：`*.bilibili.com`、`*.hdslb.com`、`*.bilivideo.com`、`*.biliapi.net`、`*.biliapi.com`、`*.akamaized.net`、`*.akamaihd.net` 放行；其它 HTTP(S) 请求仍被阻断。开发版不启用该正式打包策略，直接使用浏览器 CSP。
- 外部跳转 IPC `app:open-external` 只接受 Bilibili / b23.tv 的 http(s) 地址。
- 全屏权限只在播放器来源为 B 站域名时允许；其它权限仍拒绝。
- **不下载视频、不解析/抓取视频直链、不缓存视频、不绕过登录/付费/地区限制。** 如果内嵌播放器加载失败，用“在 B 站打开”按钮跳到系统浏览器。
- 播放时 B 站 iframe 是独立第三方页面，可能按 B 站自己的隐私政策设置 Cookie/本地存储并请求它们的统计；本应用不向其发送你的题库、作答或 API Key。开启播放前不会发起 B 站请求。

## 4. 验证

- `scripts/e2e-v2.mjs` 增加视频课堂步骤（E2E 中 mock `player.bilibili.com` 响应）：4 个课程页签、79/62/217/49 集目录、默认不加载 iframe、点击后 iframe src 正确、分集搜索、`page.route` 捕获到官方 embed 请求；0 pageerror/0 console.error。
- **真实联网 smoke**（Electron 开发版，非 mock）：点击加载后，iframe URL 为 `https://player.bilibili.com/player.html?bvid=BV1Me516mExt&page=1...`；读取 iframe body 得到“山东省统招专升本高等数学（一）零基础全程班（更新中） 渔夫数学 … 一起去哔哩哔哩发送弹幕吧 自动 倍速 进入哔哩哔哩，观看更高清”等页面文字，说明官方播放器真实加载成功；截图 `artifacts/screenshots/23-bilibili-live-check.png`。B 站自己产生一条 `@bilibili/bili-user-fingerprint(report): report is not found` 控制台信息（第三方页面内），不是应用错误。
- **打包版真实联网 smoke**：用 `release/win-unpacked/知升专升本.exe`（app.isPackaged=true）打开视频课堂并点击加载第一个高数视频；iframe 加载为 `https://player.bilibili.com/player.html?bvid=BV1Me516mExt&page=1&...`，iframe body 读到课程标题、UP 主、播放时间 `00:01 / 07:15` 与播放器控件文字，证明打包版 B 站网络白名单与嵌入播放器可用；截图 `artifacts/screenshots/24-bilibili-packaged-live.png`。同样出现 B 站自己的 console 信息 `@bilibili/bili-user-fingerprint(report): report is not found`。
- 手机版视频课堂：`scripts/e2e-mobile.mjs` 在真实 Edge 390×844 手机视口验证 4 门课、英语 62 集、点击后 iframe src 为 B 站官方 embed URL（E2E 中 route mock 响应），截图 `22-mobile-videos.png`；断网 reload 的阶段只验证练习页与技巧库可开，视频需要联网。
- 未测试：未逐集点播验证 407 集、清晰度切换、登录、投屏、画中画和长时间完整播放；未保证每个视频在任何时刻都允许嵌入；没有逐个点开 407 集。
- 快照更新是联网操作：“视频课堂”数据可被 UP 主修改；使用 `node scripts/update-bilibili-courses.mjs` 重新核验并覆盖 data 文件（需 Microsoft Edge 和网络）。

## 5. 明确边界

- 本功能是**导航 + 官方嵌入播放器**，不是“把视频内置下载到应用”，也不是一个可输入任意 URL 的通用浏览器。用户要求“内置浏览器直接播放”，本实现用 B 站允许的官方 embed iframe 在应用内播放；若某视频禁止嵌入，会加载失败，需用外部打开。
- 视频版权归 UP 主/权利人；本应用不复制视频内容、不提供付费资料、不保证课程质量或时效。若未来 UP 主设置收费/下架，列表可能失效，需更新数据。
