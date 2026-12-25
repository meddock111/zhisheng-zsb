# 24 手机版协作白板：加入桌面主机房间（2026-12-24）

> 此前手机端只有本地草稿画板，没有协作白板客户端。本轮复用桌面端已有的 `/zhisheng-collab` HTTP 房间协议，让手机作为嘉宾加入桌面主机的房间、查看并续画、发送整板。仍是**可信局域网明文 last-write-wins**，不是账号级协作或实时 CRDT。

## 1. 手机版已实现

入口：手机“我的 → 全部功能 → 协作白板”。

- 填写主机分享的 `http(s)://…/zhisheng-collab` 地址与 6 位房间码，点“加入房间”。
- 加入协议（与桌面 `src/main/collab.ts` 相同）：
  - `GET {url}?code=XXXXXX` → `{ board, revision, title }`
  - `POST {url}?code=XXXXXX` body `{ board, code }` → `{ revision }`
- 请求通道：Android 原生优先 `CapacitorHttp`（避开浏览器 CORS）；PWA 用 `fetch`。所有错误（HTTP 403/405/400、非 JSON、画板不完整、地址/房间码格式）会在页面显示。
- 手机端在内存中保存 `collabState`：`joined / url / code / title / revision / board / busy / error / notice / dirty / lastSyncAt`；`window.__zhishengMobile.getCollab()` 供 E2E 检查（不持久化到 localStorage，刷新后需重新加入）。
- 画布渲染（手机 canvas，按内容包围盒缩放适配手机宽度）：
  - `stroke`：pen / pencil / highlighter / eraser；颜色、尺寸、opacity；支持压力字段存在但手机按统一线宽简化显示；
  - `shape`：line / arrow / rect / circle / triangle / axes（箭头和 x、y、O 标注）；
  - `text`：按纯文本、字号换行绘制（**不重新渲染 LaTeX 文字**）；
  - `image`：data URL（含截图/公式图片）异步载入后按原位置尺寸绘制，载入中显示占位；
  - 背景：blank / grid / lines。
- 手机可在房间画布上用笔/橡皮继续画（复用草稿画板的颜色、粗细设置）：
  - 指针屏幕坐标通过当前视图 scale/bounds 反算到桌面画板坐标，追加为 `stroke` item（`tool: 'pen'|'eraser'`，`points` 带 `{x,y,p}`）；
  - 画后 `dirty` 标记为 true，页面提示“有未发送笔迹”；
  - 点“发送到房间”将整份 `board` POST，成功后 `revision` 已更新、`dirty=false`；
  - 点“拉取最新” GET：若房间 revision 较大则覆盖并显示版本；若本地有未发送笔迹，覆盖前弹确认；版本相同提示“已是最新”；
  - “退出房间”清空内存房间状态；不修改个人草稿画板（`state.boardDoc`，旧版为 `state.boardStrokes`）。
- 桌面端为了让 PWA 跨源 POST JSON：
  - `CollabService.handleHttp` 新增 `OPTIONS` CORS 预检处理：`204` + `Access-Control-Allow-Origin: *` + `Allow-Methods: GET, POST, OPTIONS` + `Allow-Headers: Content-Type, X-Collab-Code` + `Max-Age: 600`。
  - 预检放行不等于取消权限校验：实际 GET/POST 仍检查 6 位房间码；POST 仍做整板校验和大小限制。
  - 新增 Vitest 用例“浏览器跨域预检 OPTIONS 返回允许的方法和请求头”。

## 2. 已做的测试（2026-12-24）

- **手机 E2E（真实 Edge 手机视口）23 步通过**，新增协作步骤（Mock `https://collab-mock.local/**`）：
  1. 进入“协作白板”，填地址 + 房间码 123456，加入成功：标题、版本 1、画板 3 项（笔迹 1 / 形状 1 / 文字 1 / 图片 0），canvas 宽高 >0；截图 `artifacts/screenshots/28-mobile-collab.png`；
  2. Mock 主机版本变为 2（多一个文字项）→ 点“拉取最新”→ 手机版本 2、画板 4 项；
  3. `page.mouse` 在协作 canvas 上画一笔 → 手机本地 item 5 条、最后一条 `type=stroke`、`tool=pen`、points≥2、`dirty=true`；
  4. 点“发送到房间”→ Mock 收到 POST，revision 3，手机 `revision=3`、`dirty=false`，Mock 保存的 board 5 项且最后一条是含多个点的笔迹；
  5. 点“退出房间”→ `joined=false`。
  0 pageerror / 0 console.error。
- **Vitest 47 项通过**（原 46 项 + 新 CORS 预检用例）；原测试继续通过：开房/加入/发送/拉取 revision、错误房间码拒绝。
- 桌面主 E2E 32 步通过；桌面 v2 E2E 12 步通过；`validate-study-tips`（345 条/30 章）通过；打包版冒烟通过（2130 题）。
- Android APK versionCode **20021**，apksigner verify 通过；aapt2 已确认版本。

## 3. 边界 / 尚未完成

- **last-write-wins**：没有版本冲突拒绝、合并、CRDT、操作日志或实时推送；“拉取最新”是手动轮询。并发编辑时后发送者覆盖先发送者（与桌面原协作语义一致）。
- 手机端只支持在房间画板**追加自由笔迹/橡皮**；不能在手机上移动/删除/缩放已有项、画形状、插入文字/图片、套索等。手机桌面端的形状/文字/图片**可以渲染**，但 LaTeX 文本不解析、按纯文本显示。
- 图像按 data URL 重绘；大量图片或超大画板会消耗内存（桌面服务器限制整板 ≤24MB 左右，请勿一次放大量截图）。
- 连接状态不持久化；刷新/重启后需重新输入地址与房间码。
- 仍需同一可信局域网；明文 HTTP；6 位房间码不是强认证；未做跨网络/公网暴露。
- 未做真实手机 + 真实桌面电脑的两机局域网人工验收（自动化是 Mock 路由 + Vitest HTTP 预检/服务测试）；Android WebView 通过 CapacitorHttp 路径未单独自动化验证。
- **仍未对齐**：桌面完整画板高级功能（压感、高亮精确笔触、形状/坐标轴编辑、文字/LaTeX、图片/截图、套索、缩放、PDF 导出、按题绑定、掌托误触过滤）；桌面 SQLite 快照与手机 JSON 快照互操作。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（重打包，含协作服务器 CORS 预检） | 242,553,594 B | `92AAE4B5F9D554183E284C652CDAD51FB0585A3236F98D9EB037851893B7E28D` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20021**） | 125,073,169 B | `ACEBF7DA15D25DA272EBFDA80E7D00222718479F95BD73F18BAE825EFA1C333D` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | 121,635,328 B | `5F12F6C9E36B65636CDC7F2879B2F44CF0C0E6AE35AF663EC825558DA2C16EAD` |

日志：`artifacts/build-mobile-collab.log`、`artifacts/e2e-mobile-collab.log`、`artifacts/vitest-collab-cors.log`、`artifacts/desktop-build-collab.log`、`artifacts/e2e-v2-collab.log`、`artifacts/e2e-collab.log`、`artifacts/desktop-package-collab.log`、`artifacts/gradle-mobile-collab.log`、`artifacts/apk-verify-mobile-collab.log`、`artifacts/smoke-packaged-collab.log`。

> 上一轮 23 号文档里“手机端仍无协作客户端”的说法已被本轮 24 号文档取代。
