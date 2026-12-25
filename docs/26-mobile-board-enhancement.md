# 26 手机草稿画板增强：统一 BoardDocument、形状/文字/图片、重做、PDF 导出（2026-12-24）

> **后续更新**：之后又补了 50–300% 按钮缩放与“✋ 平移”工具、整板导出（视图不影响导出）和真实指针压感笔迹，见 [31 号文档](31-mobile-board-zoom-pan.md)、[32 号文档](32-mobile-board-pressure.md)。下文的“50–300% 缩放未做/压感未做”是当时口径。

> 前几轮手机画板只有笔/橡皮/颜色/粗细/撤销/清空/PNG（`state.boardStrokes` 浮点数组，简版）。本轮把手机本地画板升级为与桌面/collab 同形的 `BoardDocument` 数据，并补齐高亮、形状、纯文字、图片、撤销/重做、PDF 导出和掌托误触启发式过滤。**仍未做到桌面完整画板全部功能**（见第 4 节）。

## 1. 数据模型：`state.boardStrokes` → `state.boardDoc`

- `defaultState()` 新增 `boardDoc: { schemaVersion: 1, background: 'grid', items: [] }`（与桌面 `BoardDocument` 同形，可被 `drawCollabItem()` 共用渲染）。
- 旧数据迁移：`loadState()` / `restoreStudyBackup()` 调用 `normalizeBoardState()`；若发现旧 `state.boardStrokes`（点为 `[x,y]` 数组）且 `boardDoc` 为空，转成 `type:'stroke'` item（points 为 `{x,y,p:0.5}`），迁移后删除 `state.boardStrokes`。旧备份可恢复；新导出/备份包含 `boardDoc`。
- `window.__zhishengMobile.getState().boardDoc.items` 为当前本地画板（E2E 读取）。
- 桌面数据未改；手机只改本机 `localStorage`。

## 2. 已实现：

- **工具**：笔 `pen`、荧光笔 `highlighter`（`opacity=0.35`、线宽放大）、橡皮 `eraser`（destination-out）、直线、箭头、矩形、圆、三角形、坐标轴（6 个形状，拖拽两点生成）。
- **颜色**：5 种；**粗细**：2 / 4 / 8；形状也使用当前颜色和线宽。
- **文字**：`#board-text-input` 输入纯文本 → “添加文字” → `type:'text'` item（字号随粗细档 14/20/32；最多 500 字符）。不解析 `$...$` LaTeX。
- **图片**：`#board-image-input` 选择 `image/*`（≤4 MB）→ FileReader data URL → 解码后按画布宽度缩放（最小 32px）→ `type:'image', kind:'upload'`；与同形渲染器共用图片缓存，异步载入。
- **撤销 / 重做**：`boardHistory = { undo, redo }`，每次变更前保存 `JSON` 快照（最多 20 步）；按钮按栈可用性禁用。清空也会先入历史，因此可撤销清空。
- **导出**：PNG（原 `canvas.toDataURL`）；**PDF**：新增 `exportBoardPdf()`，使用 jsPDF 4.2.1 UMD（`node_modules/jspdf/dist/jspdf.umd.min.js` → `mobile/vendor/jspdf.umd.min.js`，由 `build-mobile-pwa.mjs` 复制；`mobile/index.html` 加载；Service Worker 缓存 r9→**r10**）。PDF 是把画布 PNG 放到 A4 页面（横/纵按比例）的**栅格图片 PDF**，不是矢量导出。
- **掌托误触过滤（启发式）**：`pointerType='touch'` 时，若接触面 `width/height > 48` 或距离最近一次 `pointerType='pen'` < 1.2 秒，则忽略该触点；鼠标/正常触控不受影响（沿用桌面同思路，非硬件级）。
- **背景**：固定 grid（28px 网格），与旧版视觉一致；暂不提供 blank/lines 切换。
- **许可证**：`mobile/vendor/jspdf-LICENSE.txt`（jsPDF MIT）随构建复制。

## 3. 校验与 E2E（2026-12-24）

- 手机 Edge E2E **23 步通过**（0 pageerror / 0 console.error），画板步骤扩为：
  1. 鼠标在 canvas 画一笔 → `boardDoc.items` 1 条，最后一项 `type:'stroke'`、`tool:'pen'`、points ≥2，undo → 0，redo → 1；
  2. 切 `highlighter` 画 → `tool:'highlighter'`、`opacity:0.35`、points ≥2；
  3. 切 `rect` 拖拽 → `type:'shape'`、`shape:'rect'`、总 3 项；
  4. 输入“E2E 画板文字”并“添加文字” → `type:'text'`、文字一致、总 4 项；
  5. 上传 8×8 合成 PNG → `type:'image'`、显示尺寸 32×32（最小 32 保护）、`src` 为 `data:image/png;base64,...`、总 5 项；
  6. 点击“导出 PDF” → Playwright 捕获下载，文件名以 `.pdf` 结尾。
- 图片/PDF 自动验证是 Edge 手机视口 + Playwright download；Android WebView 上的下载/PDF 行为尚未真机验收。
- 其他回归沿用上轮：`validate-study-tips`（367 条/30 章/0 errors，2102 段 KaTeX）；SymPy 45 checks 0 failed；Vitest 47；桌面主 E2E 32 步；桌面 v2 E2E 12 步；打包版冒烟 2130 题（本轮桌面未改，沿用）。

## 4. 还没对齐的桌面画板功能

- 真实压感（当前 points 固定 `p:0.5`，线宽按档位统一）；
- LaTeX 文本的数学渲染（当前纯文本）与 LaTeX 图片生成；
- 截图插入（只有本地图片文件上传）；
- 套索选择/移动/删除已有项、文字/形状的二次编辑；
- 50–300% 缩放与平移（当前固定视口）；
- 向量 PDF 导出（当前是栅格 PNG 嵌入 PDF）与桌面式“按题绑定”；
- 掌托过滤是启发式，未在 Android 真机手写笔验证。

**仍未对齐**：桌面 SQLite 快照与手机 JSON 快照互操作（手机仍是本机 JSON 快照；WebDAV/本地备份只互换同格式 JSON）；协作白板仍只支持追加笔迹/橡皮，不能编辑形状/文字/图片。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20024**） | 125,213,234 B | `FA9DE3E29672DE357D537BC3802BCA077D85720F4E296C8E2D5855F820C6A0AA` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | 121,780,492 B | `BEFC379D934B375C0EE73B8EE59EFC63448C6D00C6E2F29158D4BFBD1B4C44C2` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（沿用上轮 367 条技巧版本，未改） | 242,556,765 B | `DF1DE96C782534B9D6CCA845DEC741F28940817724F1531BD2FBEB989297A227` |

日志：`artifacts/build-mobile-board2.log`、`artifacts/e2e-mobile-board2.log`、`artifacts/gradle-mobile-board2.log`、`artifacts/cap-sync-mobile-board2.log`、`artifacts/apk-verify-mobile-board2.log`。

## 6. 关键文件

- `mobile/app.js`：`normalizeBoardState()`、`paintLocalBoard()`、`setupBoardCanvas()`、`undoBoard()/redoBoard()/clearBoard()`、`addBoardText()`、`addBoardImageFile()`、`exportBoardPdf()`、新 `boardView()`。
- `mobile/index.html`：加载 `jspdf.umd.min.js`。
- `mobile/sw.js`：CORE 加入 jsPDF，缓存 `zhisheng-mobile-v2.0.0-r10`。
- `mobile/styles.css`：`#board-text-input` 等。
- `scripts/build-mobile-pwa.mjs`：复制 jsPDF 与许可证。
- `scripts/e2e-mobile.mjs`：画板增强断言（`state.boardDoc.items` 等）。
