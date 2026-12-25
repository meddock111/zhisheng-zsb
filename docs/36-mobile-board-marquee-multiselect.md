# 36 手机草稿画板：矩形框选多选 + 整组移动/删除（2026-12-24）

> 第 33 号只做了单元素点选/移动/删除。本轮在 `select` 工具上增加**矩形框选多选**：在空白处拖一个选择框，命中它的所有 items 一起进入选区，可整组移动/整组删除。不是自由曲线套索，也没有加减选修饰键。

## 1. 实现

- 选中状态从 `boardSelectedId` 改为 **`boardSelectedIds: string[]`**；新增 `boardLasso`（`{startX,startY,x,y}`）。
- **点选**（沿用）：命中 element 时若不在此前的多选里，就把选区重置为它；若命中已在选区内，保持整组选中。拖动任意一个被选元素 → `boardMoving.items` 是所有选中元素，一起移动；每次拖动只在第一次超过0.5世界单位时 push 一次历史。
- **框选多选**：在 `select` 工具下点空白 → 清空旧选区、`boardLasso` 开始；`pointermove` 更新框并 `paintLocalBoard` 画半透明蓝框（`rgba(49,93,138,.12)` + 蓝色虚线）；`pointerup` 计算框的世界坐标矩形，**选择 bbox 与该矩形相交的所有 items**；拖动距离 <4×4 视为点击空白，清空选区。之后 render 会保留这组选区，画每个元素的蓝色虚线框。
- **整组删除**：`删除选中` 按钮按 `boardSelectedIds` 的集合 `filter` 掉所有选中元素，push 一次历史；**撤销可恢复整组**。
- `withBoardFullView` 导出 PNG/PDF 时临时保存并清空 `boardSelectedIds`，导出后恢复，不导出选中框；`undoBoard/redoBoard/clearBoard/restoreStudyBackup/切换工具` 均清空选区与 lasso。
- 画板说明更新为“点选或拖拽框选多选/移动/删除”；状态条显示“已选中 N 项”。调试 API 新增 `getBoardSelection()` 返回 id 数组副本，供 E2E 断言。
- 既有点选/移动/删除、压感、缩放/平移、LaTeX PNG 插入全部保持；`BoardDocument` 数据格式不变，不写任何新字段。

## 2. E2E（2026-12-24）

手机 Edge E2E **23 步通过，0 pageerror / 0 console.error**：

- 在已有 7 项（含 LaTeX PNG）的画板上，点 `☝️ 选择`，`dragBoard(30,205 → 280,375)` 拉出矩形框；
- `getBoardSelection().length >= 2`，items 仍 7；
- 在一个被选中的高亮笔迹内 `dragBoard(160,235 → 180,245)`：选区 id 列表不变，**所有**选中元素的起始坐标都移动约 (+20,+10)（容差 4）；
- 点 `删除选中` → items 数量 = 7 − 选区数量；点 `撤销` → 回到 7；
- 旧的单点选、笔/形状/文字/图片、KaTeX LaTeX 插入、压感 p、缩放50–300%、平移、PDF 整板导出、掌托误触步骤继续通过。

> 注：只验证了“矩形区域与 bbox 相交”的选择；自由曲线套索、Shift 加减选、框选后旋转/缩放仍没有。多选移动只测了鼠标 PointerEvent；触屏真机未人工验收。

## 3. 仍缺

- 自由曲线套索/多边形套索、Shift 加减选、批改选中元素的样式、Resize/旋转；
- 截图插入、按题绑定、矢量 PDF；
- 选区仅按 bbox 判定，复杂曲线/文字 bbox 选择可能包含“空气”区域。

## 4. 本轮产物（仅重打包手机）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20032**，SW r16） | 125,336,515 B | `B69C2931D00771CC3493C67D2C754EA6905DCBE4184FBA38B00CB2D66E167682` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r16） | 121,907,652 B | `413467C3329C8245BB964192E60E4C226D8A08BA88EECA1FD5D039DA7A179BEA` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改） | 242,569,080 B | `CF3E3F87CD902CE60FE3C3A60472CAF7DC90B38D8EE69966030266425413E965` |

日志：`artifacts/build-mobile-board-multiselect.log`、`artifacts/e2e-mobile-board-multiselect.log`、`artifacts/cap-sync-mobile-board-multiselect.log`、`artifacts/gradle-mobile-board-multiselect.log`、`artifacts/apk-verify-mobile-board-multiselect.log`。
