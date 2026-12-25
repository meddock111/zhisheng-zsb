# 33 手机草稿画板：点选元素、拖动移动、删除选中（2026-12-24）

> **后续更新**：之后在点选之上补了**矩形框选多选 + 整组移动/删除**（不是自由曲线套索），见 [36 号文档](36-mobile-board-marquee-multiselect.md)。下文“框选多选未做”是当时口径。

> **后续更新**：之后补了 KaTeX LaTeX 公式 → 透明 PNG 插入，见 [34 号文档](34-mobile-board-latex-insert.md)；下文“LaTeX 文字未做”是当时口径。

> 这是手机画板“套索/单项移动删除”缺口的**第一半**：目前是**点选单个元素 + 拖动 + 删除选中**，不是框选/套索多选；LaTeX 文字、截图、按题绑定、矢量 PDF 仍未做。前两轮已完成的缩放/平移与指针压感不受影响。

## 1. 实现

- 工具新增 `select`（“☝️ 选择”，位于坐标轴与平移之间），画板工具共 **11 种**；`board-tool` 白名单加入 `select`，切到其他工具会清空选中。
- 新增 module 状态 `boardSelectedId`、`boardMoving`。
- **命中测试 `findBoardItemAt(x,y)`**（按绘制顺序**从最上层往下**找）：
  - `stroke`：点到每一段线段的距离 ≤ `max(8, size×1.2)`（单点按到点距离）；不是简单用整条笔迹 bbox；
  - `shape` 的 `line`/`arrow`：点到线段距离 ≤ `max(8,size×1.2)`；其他形状（rect/circle/triangle/axes）用带 padding 的 bbox；
  - `text`：用当前 canvas 的 `measureText` 按实际字号算行宽（`boardTextBounds`），行高 `fontSize×1.42×行数`；
  - `image`：`x,y,width,height` bbox。
- **选中反馈**：`paintLocalBoard()` 在 items 之后画蓝色虚线外框（`lineWidth=1.5/zoom`、虚线 5/4 按 zoom 缩放），框用 `boardItemBounds`；`withBoardFullView` 导出 PNG/PDF 时临时把 `boardSelectedId=null` 并在 finally 恢复，所以**导出不含选中框**。
- **拖动移动**：
  - `pointerdown` 在 select 工具下命中元素 → 设 `boardSelectedId`、`boardMoving`；未命中则清空选中并重绘；
  - `pointermove` 位移超过 0.5 世界单位才第一次 `pushBoardHistory()`（只推一次），随后按增量移动：stroke 的全部 points、shape 的 x1/y1/x2/y2、text/image 的 x/y；
  - 拖动期间只 `paintLocalBoard()` 不重建 DOM；`pointerup/pointercancel` 后 `save(); render()` 保存并显示选中状态。
  - 单击（没拖动）只选中，不写历史。
- **删除**：工具条新增 `删除选中` 按钮（没有选中时 disabled）。`deleteBoardSelected()` 找到 id → push 历史 → `items.splice` → 清选中 → save/render；**撤销可恢复**。`undoBoard()/redoBoard()/clearBoard()/restoreStudyBackup()` 都清掉 `boardSelectedId/boardMoving`，避免 stale id。
- 状态条显示 `N 项 · 已选中 stroke` 或提示 `选“☝️ 选择”后点选元素`。

## 2. 测试（2026-12-24）

手机 Edge E2E **23 步通过，0 pageerror / 0 console.error**。承接上一轮压感测试（此时画板 items=6），新增：

- 点“☝️ 选择”，`dragBoard(105,300 → 140,340)` 命中最后的压感 stroke 并移动；
- 断言 id 不变、`points[0]` 的 x 位移≈35、y 位移≈40（容差 4），items 仍 6；
- 断言 `删除选中` 按钮点击前 enabled；点击后 `boardSnapshot().count === 5`；
- 点“撤销” → count 回 6（删除被撤销）；
- 更早的 E2E 断言（缩放 50–300%、平移不产生 items、压感 p 0.8/0.25/0.95、PDF 整板导出）继续通过。

> 只测了最后一条 stroke 的点选/移动/删除，其他类型共享 bbox hitTest 路径但未逐类 E2E；曲线 stroke 的命中是“到线段距离”，文字宽度依赖 measureText，未在真机触摸上人工验收。

## 3. 仍缺

- **框选/套索多选**：未实现，只能逐个点选；不能同时移动多个元素。
- 文本/形状编辑：只能移动/删除，不能改文字内容、改颜色/字号/端点。
- LaTeX 文字渲染、截图插入、按题绑定、矢量 PDF；选区框按 bbox（非轮廓）。
- 缩放/平移视图不写备份；真机手写笔压感/触摸选区未人工验收。

## 4. 本轮产物（仅重打包手机）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20029**，SW r13） | 125,227,925 B | `43BF7B96A579489078B7A9BA48A33EF2D033C4372A99608EF6573C495CA915D6` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r13） | 121,795,280 B | `8C54C0DB2AC63EB015A2D9B449051D4523D79DE0D0128860A46C793DA3E473F9` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改） | 242,568,838 B | `7538E5CE35DDC40CD1274E65E4B9CFA5FEBC0A0DC5DB749ED85B4CF6AB266570` |

日志：`artifacts/build-mobile-board-select.log`、`artifacts/e2e-mobile-board-select.log`、`artifacts/cap-sync-mobile-board-select.log`、`artifacts/gradle-mobile-board-select.log`、`artifacts/apk-verify-mobile-board-select.log`。
