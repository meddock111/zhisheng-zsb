# 31 手机草稿画板：50–300% 缩放与平移（2026-12-24）

> **后续更新**：之后补了真实指针压感笔迹（`p=pressure`、可变线宽），见 [32 号文档](32-mobile-board-pressure.md)；下文“真实压感未做”为当时口径。

> 上一轮（26 号文档）手机画板仍有“50–300% 缩放/平移”缺口。本轮补上 **按钮缩放（50–300%）+“✋ 平移”拖动工具**，并把导出固定为整板、不随当前视图裁切。套索/单项移动、LaTeX 文字、截图、压感、按题绑定仍未做。

## 1. 实现

- 新增模块视图状态 `boardViewport = { zoom: 1, panX: 0, panY: 0 }`；`boardPanning` 记录平移拖拽。
- **缩放按钮**：画板工具区新增 `− 缩小`、`当前百分比`、`＋ 放大`、`适应 100%`（`data-action="board-zoom-in|board-zoom-out|board-zoom-reset"`）。
  - 范围严格限制到 **0.5–3.0（50%–300%）**，每次 ×1.25（百分数取整到 2 位）；到边界后按钮禁用。
  - `setBoardZoom()` 以画布中心为缩放锚点（`pan' = center − (center − pan) × newZoom/oldZoom`），所以放大时视线中心不突然跳走。
- **平移工具**：工具列表新增 `pan`（“✋ 平移”），共 10 种工具；选中后拖动画布只改 `boardViewport.panX/panY`，**不创建 item、不写入撤销历史**。`pointerdown` 的掌托误触过滤对平移同样生效。
- **坐标换算**：所有画板指针事件的坐标改为世界坐标 `(clientX − rect.left − panX)/zoom`，笔画/形状/文字/图片仍按世界坐标存储；平移后继续画也落点正确。
- **渲染**：`paintLocalBoard()` 在 `context.setTransform(ratio…)` 后先 `translate(panX,panY)`、`scale(zoom,zoom)`，按可见世界范围画网格（`lineWidth = 1/zoom`）与 items；超出视口的自动裁剪。
- **导出**：`withBoardFullView(fn)` 临时把视图重置为 `{zoom:1,panX:0,panY:0}`，重绘后导出 PNG/PDF，再恢复原视图。因此缩放到 125% 或平移后导出仍是**整板**而不是当前裁切。PDF 仍由 jsPDF 把整板 PNG 放进 A4（栅格 PDF，不是矢量）。
- **状态重置**：`restoreStudyBackup()` 恢复手机备份时把视图重置为 100% 居中；缩放/平移只是当前会话视图，不写入 `state.boardDoc`/备份，刷新页面恢复 100%。恢复备份同时清空 `boardDrawing` 和 `boardPanning`。
- 调试 API 增加 `window.__zhishengMobile.getBoardViewport()`（返回副本），供 E2E 断言；不改变生产数据。
- Service Worker 缓存 `zhisheng-mobile-v2.0.0-r10` → **r11**，确保更新后的 app.js 不被旧 PWA 缓存命中。

## 2. E2E（2026-12-24）

手机 Edge E2E **23 步通过，0 pageerror / 0 console.error**，画板步骤新增：

- 初始 100%，点“＋ 放大” → 显示 125%，`getBoardViewport().zoom === 1.25`，中心缩放使 panX/panY 为负；
- 切“✋ 平移”，在画布拖 40×50px → panX/panY 都增大，zoom 仍 1.25，items 仍 5（没有因平移新增笔画）；
- “适应 100%” → `{zoom:1,panX:0,panY:0}`；
- 再放大到 125% 后点“导出 PDF” → 下载 `.pdf`，导出后仍保留 125% 视图（`withBoardFullView` 恢复生效）；
- 连续放大直到 300%、缩小直到 50%，边界按钮 disabled（断言最终 zoom = 3 与 0.5）。

同一轮 E2E 仍通过：397/415 断言的技巧计数、题目/技巧/批量导入/协作/备份等全部旧步骤。

> 说明：415 条技巧、30 章、数学 287 条的数据本轮未改；Vitest 49 项、桌面 v2 E2E 12 步、主桌面 E2E 32 步仍为上一轮通过结果（本轮只改手机端 app.js/sw.js/e2e）。

## 3. 仍缺

- 无**双指捏合缩放**（只用按钮；平移需选“平移”工具）与滚轮缩放；缩放/平移不随备份保存（桌面端保存 view 状态）。
- 仍无套索/单项选择移动删除、LaTeX 文字渲染、截图插入、真实压感、按题绑定、矢量 PDF。
- 缩放后点“文字/图片”插入仍放在世界坐标 `(24,24)` / `(16,16)`，可能落在当前视口之外（可平移/适应回来）；尚未做“插入到当前视口中心”。

## 4. 本轮产物（仅重打包手机）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20027**，SW r11） | 125,226,132 B | `12CC5902613FDE9F421A9FF2FA4E9BC184FC79BFFD173AC4736D8744D2DB298C` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r11） | 121,793,414 B | `20E037C1CB8FF75F41C88947DB9E7A7D08125A407A90AA099309CB797A54E49B` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，仍 242,568,838 B） | — | `7538E5CE35DDC40CD1274E65E4B9CFA5FEBC0A0DC5DB749ED85B4CF6AB266570` |

日志：`artifacts/build-mobile-board-zoom.log`、`artifacts/e2e-mobile-board-zoom.log`、`artifacts/cap-sync-mobile-board-zoom.log`、`artifacts/gradle-mobile-board-zoom.log`、`artifacts/apk-verify-mobile-board-zoom.log`。
