# 47 手机版横屏适配（练习页“题目左 + 画板右”双栏，2026-12-25）

> 用户：“手机版横屏做一个适配”。

## 1. 设计

生效条件：`@media (orientation: landscape) and (max-height: 560px) and (max-width: 1100px)`（覆盖常见 844×390、915×412、740×360 等手机横屏；不改变竖屏和桌面端）。

### 1.1 全局横屏压缩

- 顶栏：上下 padding 压到 4px，品牌图标 28px，隐藏副标题 `山东专升本 2027`，版本胶囊缩小；实测高度 ≤46px（约 36px）。
- 底部导航：按钮 `min-height:32px`、字号 10px、padding 2px；实测高度 ≤46px（约 37px）。
- `.app-shell` 底部留白压到 `42px + safe-area-inset-bottom`；`#main` 宽度上限从 760px 放宽到 1180px，减少横向空旷；保留左右安全区。
- 非练习页：技巧卡片列表横屏自动 2 列；统计卡片 4 列；真题卷演算板 canvas 高度 220px。

### 1.2 练习页：题目列 + 画板列双栏

- `render()` 在 `tab==='practice' && state.session` 时给 `<main>` 加 `practice-main`；`practiceView()` 增加：
  - `.practice-layout` 双栏 grid：`grid-template-columns: minmax(0,1.08fr) minmax(0,.92fr)`，gap 12px；
  - `.practice-question-column`：进度条 + 题目卡片 + 上一题/下一题；横屏时隐藏页面大标题 `PRACTICE…` 节省高度，并压缩题卡内边距、选项行高、字号；
  - `.practice-board-section` 留在 `.practice-layout` 第二列：`position:sticky; top: calc(38px + safe-top)`；`max-height: calc(100dvh - 86px - safe-area)`；内部 `overflow-y:auto`；`overscroll-behavior:contain`。
- 画板列内部用 flex `order` 重排：**标题（📘/✏️ 本题演算画板）→ 画布 → 工具栏**。画布在首屏立即可见可落笔；工具/颜色/文字/LaTeX/导出等放在下方，用户可在右侧列内部上下滚动找到。
- **关键布局修复**：画板列是 flex 列且限 `max-height` 时，子项默认 `flex-shrink:1` 会把 `.board-wrap` 压成 0 高，canvas 溢出被工具栏盖住（E2E 最初抓到点击命中按钮）。已给 `.practice-board-head`、`.board-wrap`、`.practice-board-card` 加 `flex:0 0 auto`，画布重新成为点击命中目标。
- 画板 canvas 高度：`setupBoardCanvas()` 检测到内嵌练习画板且横屏时，高度取 `clamp(180, round(innerHeight*0.54), 320)`（390 高 → 211px；360 高 → 194px），宽度仍由列宽决定（min 280px）；竖屏/完整画板页仍用原 `max(360, width*1.18)`。
- 转屏处理：新增 `resize` / `orientationchange` 监听（仅横竖方向变化时，防抖 150ms）：清掉未完成的 `boardDrawing/boardPanning/boardMoving/boardLasso` 瞬时状态，重新 `setupBoardCanvas()`；协作白板/真题演算板有 canvas 时也重新初始化，避免竖屏的 inline 宽高/坐标滞留在横屏。

## 2. 验证

- 手机 Edge E2E（原 23 步框架内新增横屏断言，步数仍 23）：
  - 在章节练习首题竖屏画板落笔/撤销后，`page.setViewportSize({width:844,height:390})`，等 350ms，回顶。
  - 断言：`.practice-main` class 存在；`question.right <= board.left`（不重叠）；topbar / bottom-nav 高度均 ≤46；board `position:sticky` 且 `max-height != none`；`pageHead display:none`；canvas 重新初始化、CSS 宽 >200、高 180–330；canvas 底边 ≤ `390 - navHeight + 2`（首屏不被底部导航遮挡）；`documentElement.scrollWidth <= innerWidth+1` 无横向溢出。
  - 截图：`artifacts/screenshots/24-mobile-landscape-practice.png`（844×390，题目左、画板右）。
  - 横屏 canvas 落笔 → `boardDoc.items = 1`；点内嵌画板撤销 → 0（`elementFromPoint` 命中 canvas）。
  - 转回 390×844：断言恢复“题目在上、画板在下”，canvas 高度 >300，后续答题/技巧/My 画板/真题卷/备份/Word 导入/协作等原 22 步全通；0 pageerror / 0 console.error。
- 另：`node --check mobile/app.js`、`node --check scripts/e2e-mobile.mjs` 通过；`validate-study-tips` / `validate-qbank` 数据未改（428 技巧 / 5030 题）；APK 20043 / SW r27 apksigner verify 通过；APK/PWA 内 `orientation: landscape`、`practice-layout`、`flex: 0 0 auto`、`orientationchange`、r27 已确认。
- 竖屏视觉/流程未改；桌面端本轮未改，exe 仍为 46 号文档 `EF6BEDE1…`。

## 3. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改，同 46 号） | 243,088,705 B | `EF6BEDE1F073D6F23C4E47D060D37DD992AF0A1FB5655680717D869DF9EF7C02` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20043**，SW r27） | 126,294,964 B | `C695836FB0B106F93AEC975ADC08158E3D12C4F7A2187046EFDE8CFA41B6A344` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r27） | 122,875,507 B | `07F59D08A4252A62DF7B5AEC867B5FC1AAB643C06332B7E047207EAFB54323C0` |

日志：`artifacts/e2e-mobile-landscape.log`、`artifacts/build-mobile-landscape.log`、`artifacts/apk-verify-landscape.log`、`artifacts/screenshots/24-mobile-landscape-practice.png`。
改动文件：`mobile/app.js`、`mobile/styles.css`、`mobile/sw.js`、`scripts/e2e-mobile.mjs`、`android-app/android/app/build.gradle`。
