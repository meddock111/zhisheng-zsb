# 32 手机草稿画板：真实指针压感笔迹（2026-12-24）

> **后续更新**：之后补了点选单个元素、拖动移动、删除选中（不是框选/套索多选），见 [33 号文档](33-mobile-board-select-move-delete.md)。

> 上一轮（31 号文档）补了手机画板的 50–300% 缩放/平移，但笔迹点仍全部写死 `p:0.5`，属于“假压感”。本轮按桌面 `boardRender.ts` 的同一套 pressureWidthFactor 公式，把 pointer 的 `pressure` 存入 `BoardDocument` 的每个点，让手机笔迹随压感变粗细；同时手机协作白板 pen 也带上 `p`。

## 1. 实现

- 新增 `boardPressure(event)`：
  - `pointerType === 'pen'`：`event.pressure > 0 ? event.pressure : 0.5`，夹到 **0.05–1**；
  - `pointerType === 'touch'`：大于 0 就取，否则 0.5，夹到 **0.1–1**；
  - 鼠标/其他：返回 **1**（与桌面 `pointerPressure` 相同）。
- `pointerdown` 的 stroke 首点由 `p:0.5` 改为 `p:boardPressure(event)`；`pointermove` 追加的每个点同样记录 `p`。
- `drawCollabStroke()` 改为可变线宽（对齐桌面 `boardRender.ts`）：
  - 笔/普通 stroke：`widthFactor(p)=0.32+0.88×p`；相邻两点构成线段，线宽为 `size × (factor(prev)+factor(curr))/2`，下限 0.45；
  - 单点：按 `size×factor/2` 半径画圆点；
  - **荧光笔/橡皮保持恒定线宽**（highlighter 为 `size×2`，opacity 0.35；eraser 还是 destination-out），压感不改变它们（与桌面常量宽规则一致）；
  - 缺失/非法 `p` 的点回退 0.5（旧画笔/旧数据仍能显示）。
- 手机协作白板 pen：`toWorld(event)` 返回的点也补 `p = boardPressure(event)`，因此加入桌面房间后 pen 笔迹也带压感数据。
- E2E 新增 `window.__zhishengMobile.getBoardViewport` 已有；本轮不需要新 API，读 `getState().boardDoc.items[last].points[].p` 即可。
- Service Worker 缓存 **r11→r12**。

## 2. 测试（2026-12-24）

手机 Edge E2E **23 步通过，0 pageerror / 0 console.error**：

- 在缩放/平移/PDF 导出断言之后，重置到 100%、切回笔；
- 用 `PointerEvent` 合成 3 段 `pointerType:'pen'`：`pointerdown` pressure **0.8** → `pointermove` **0.25** → `pointermove` **0.95** → `pointerup`；
- 断言 `boardDoc.items.length === 6`、最后一项 `type:'stroke', tool:'pen'`，3 个点的 `p` 长度3、`p[0]>p[1]`、`p[2]>p[1]`，全部 `0<p<=1`；页面无错误；
- 全部旧步骤（画笔/荧光笔/形状/文字/图片/撤销重做/清空/缩放50–300%/平移/PDF/掌托误触）继续通过。

> 说明：手机 E2E 的合成 PointerEvent 验证了“压力值进入数据 + 渲染路径不报错”；**没有在真机手写笔上人工验收**，Android WebView/不同笔的 `pressure` 取值需真机复测。鼠标固定 p=1，不模拟真实压感。Vitest 49、桌面 E2E 不变（本轮只改手机端）。

## 3. 仍缺

- 套索/单项移动删除、LaTeX 文字渲染、截图插入、按题绑定、矢量 PDF；
- 没有 `pencil` 工具（桌面有 pencil 的另一种宽度系数）；触摸/部分设备不报真实压力时只能用 0.5 回退；
- 压感数据在本地画板与手机协作 pen 都写入，但桌面端对手机旧数据/新数据兼容性仍需真机联调；E2E 只覆盖合成 pen 事件。
- 缩放/平移视图仍不写入备份（上一轮既有）。

## 4. 本轮产物（仅重打包手机）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20028**，SW r12） | 125,226,456 B | `1197A010D2529723742C8DFBFEF4E0437A0E7D07D14321046BD48B3BB101B0FD` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r12） | 121,793,754 B | `4C9DE034C0C6BB553CE5ACD898EB788D074DE3355114DAF979F6AC8FAF9B44A0` |
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（未改） | 242,568,838 B | `7538E5CE35DDC40CD1274E65E4B9CFA5FEBC0A0DC5DB749ED85B4CF6AB266570` |

日志：`artifacts/build-mobile-board-pressure.log`、`artifacts/e2e-mobile-board-pressure.log`、`artifacts/cap-sync-mobile-board-pressure.log`、`artifacts/gradle-mobile-board-pressure.log`、`artifacts/apk-verify-mobile-board-pressure.log`。
