# 34 手机草稿画板：KaTeX LaTeX 公式 → 透明 PNG 插入（2026-12-24）

> 前几轮手机画板只能插纯文字；本轮补上 **LaTeX 公式插入**：输入 `\frac{1}{2}+\sqrt{x}` → KaTeX 排版 → html-to-image 栅格化 → 以透明 PNG 固定到画板。它和桌面 `latexImage.ts` 的最终形态一致（`image` item, `kind:'latex'`），不是可继续编辑的公式文本。

## 1. 实现

- 新增 `addBoardLatexFormula()`：
  1. 从 `#board-latex-input` 取公式，去空白、去首尾 `$`；空/超过 **1500 字符** 给出提示；
  2. 检查 `window.katex`、`window.htmlToImage.toPng` 已加载；`boardLatexBusy` 防重入（按钮显示“渲染中…”并 disabled）；
  3. `katex.renderToString(expression, { displayMode:true, throwOnError:true, strict:'ignore', trust:false, output:'html' })`，写进屏幕外 host（`left:-100000px`, inline-block, padding 16px 20px, 32px, 颜色=当前画笔色）；等 `document.fonts.ready`；
  4. `htmlToImage.toPng(host, { pixelRatio:2, backgroundColor:'transparent', cacheBust:false, waitForFonts:true, timeout:25000 })` → 载入为 `Image` 验证非空；
  5. `targetHeight = min(150, max(34, (naturalHeight/2)*0.78))`，`targetWidth = naturalWidth/naturalHeight * targetHeight`；
  6. 以**当前视口中心的世界坐标**放 item：`x = centerWorldX − targetWidth/2`，`y = centerWorldY − targetHeight/2`（用 `boardViewGeometry` 和 `boardViewport` 换算，缩放/平移后仍在眼前）；`pushBoardHistory()` 后追加：
     `{ type:'image', kind:'latex', x, y, width, height, src:dataUrl, alt:表达式前160字 }`；
  7. `save(); render()`；失败显示 `公式渲染失败：…`。host 始终 `remove()`。
- 复用已有 `drawCollabImage`（kind='latex' 载入占位文案“公式图片载入中…”和图片缓存）；拖拽/移动/删除选中/撤销/重做/缩放平移/PDF 导出等既有路径自动适用。
- 新增 `#board-latex-input` 输入框（与纯文字输入共用 CSS）与“插入公式”按钮（`data-action="board-add-latex"`）；画板说明更新为“LaTeX 公式（KaTeX→透明PNG）”，不再把 LaTeX 列为缺口。
- 依赖：`mobile/vendor/html-to-image.js`（html-to-image 2.3.3 dist）+ `html-to-image-LICENSE.txt`；`scripts/build-mobile-pwa.mjs` 复制；`mobile/index.html` 在 app.js 前加载；`mobile/sw.js` CORE 加入，**缓存 r13→r14**。
- 安全：`trust:false`，不接受 `\href`/`\htmlClass` 等 trust 扩展；`throwOnError:true` 语法错会在界面显示错误而不是静默变文本。公式渲染仍通过前端纯本地库，不联网（字体在 vendor/fonts）。

## 2. E2E（2026-12-24）

手机 Edge E2E **23 步通过，0 pageerror / 0 console.error**：

- 接在点选/移动/删除/撤销恢复（items=6）之后；
- `#board-latex-input` 填 `\frac{1}{2}+\sqrt{x}`，点“插入公式”；
- 等 `boardDoc.items.length === 7`；断言最后一项 `type:'image', kind:'latex'`、`src` 为 `data:image/png;base64,...`、`width>20, height>=30`、`alt === '\\frac{1}{2}+\\sqrt{x}'`；
- 此时视图 100% 且 pan=0，断言图片中心 x 与画布中心 x 相差 <2px（插在当前视口中心）；
- E2E 仍覆盖画笔/形状/文字/图片/撤销重做/50–300%缩放平移/压感/点选移动删除/PDF 整板导出/离线 SW。

> 只在 Edge 手机视口自动化；未在 Android WebView/真机验证 html-to-image 的字体与耗时（设置 25s 超时），也没有验证打印/高清屏上的细节。它不是矢量公式，放大很多会像素化（PNG 以 2x pixelRatio 生成）。

## 3. 仍缺

- 框选/套索多选；公式可编辑文本（当前是固定 PNG）；截图插入；按题绑定；矢量 PDF。
- 公式 PNG 在画板上与其他图片一样可移动/删除/缩放视图，但还不能改颜色/字号/替换公式；过长/复杂公式受 1500 字符和 25s 限制。

## 4. 本轮产物（仅重打包手机）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20030**，SW r14） | 125,335,393 B | `3D6A69670F28E01BCB04458BEDE0E7F4E9E9D79A6E588304E2B54C845E362336` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r14） | 121,906,577 B | `AD0FE1C95CB7433DAE6CD7C9A6CD991ED84E704AFB12D1653511D1D0189E2550` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改） | 242,568,838 B | `7538E5CE35DDC40CD1274E65E4B9CFA5FEBC0A0DC5DB749ED85B4CF6AB266570` |

日志：`artifacts/build-mobile-board-latex.log`、`artifacts/e2e-mobile-board-latex.log`、`artifacts/cap-sync-mobile-board-latex.log`、`artifacts/gradle-mobile-board-latex.log`、`artifacts/apk-verify-mobile-board-latex.log`。
