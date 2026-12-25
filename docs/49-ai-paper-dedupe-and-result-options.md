# 49 AI 整套卷查重 + 真题卷解析显示全部选项（2026-12-25）

> 用户：“AI出的真题卷很多题会重复,记得加个判断.出完题后检查有无重复,然后卷子的解析要把选项带上,不要只显示答案和我的 答案”。

## 1. AI 整套卷查重（桌面 + 手机）

### 1.1 查重算法（`src/shared/paperDedupe.ts` + 手机同名 JS 函数）

- `normalizePaperStem`：`NFKC` + 小写 + 去 `\left/\right`、去 `\, \; \!`、去空白/中英文标点/括号/美元符、统一 `−–—` 为 `-`；只改排版（空格、全半角、括号、标点）不会绕过查重。
- 相似度：规范化题干的**字符二元组 Dice 系数** `2×交集/(|A|+|B|)`；短题干（<12 字）只做规范化后完全相同判断；长度比 <0.7 视为不同。
- 重复阈值：`PAPER_DUPLICATE_SIMILARITY = 0.95`（Dice ≥ 95% 视为重复/高度相似）。`isDuplicatePaperStem`、`findDuplicatePaperStem` 用于逐题判断和最终全卷检查。
- **生成时就判**（不会等全卷写完才发现）：
  1. 新题同时与**当前卷已接受题目**、**同科已生成的 AI 仿真卷**（相似度 ≥0.95）比较；
  2. 与**题库已有题干**做规范化后**完全相同**判断（不误杀只是数值不同的题）；
  3. 重复候选直接丢弃并记数；随后把“还缺的题数 + 禁用题干清单（最近 18 道已接受 + 8 道被拒）”再次请求 AI，要求换题/换数字/换表述；
  4. 每块最多自动重出 6 轮；仍不够则抛 `AI_PAPER_DUPLICATE`，提示“查重后仍缺 X 题，请重试或降低难度/换模板”；
  5. 按原分值和题号顺序填入补出的题（重复候选不占分、不占题号）。
- **出完题后再做最终检查**：`findDuplicatePaperStem` 扫描整卷所有题干；若仍有重复/高度相似题，拒绝入库并抛出 `AI_PAPER_DUPLICATE`，不会显示“生成成功”。
- 生成的 AI 仿真卷 `sourceTitle` 会写明“（已自动查重）”或“（已自动查重，跳过重复候选 N 道并重出）”，卡片“来源”处可见；桌面生成成功 toast 也提示“已自动查重并重出重复题”；手机 AI 出卷页有“出题后会自动查重…”提示。
- 手机新增调试方法 `paperDuplicateForTest(stems)` 供 E2E 复查生成结果。
- 注意：这是**防 AI 生成重复/高度类似题**的检查，不会自动改写此前已经保存在本地的旧 AI 卷；旧卷仍可在真题卷档案中手动删除。

### 1.2 E2E 实测（故意让 Mock 返回重复题）

- **桌面 v2 E2E**：Mock AI 整卷接口在第一轮故意把第二题题干改成与第一题相同。生成仍得到 **65 题 / 6 大题 / 100 分**；`sourceTitle` 显示“已自动查重，跳过重复候选 N 道并重出”（该 Mock 的通用题干模板本身也会触发几条相似判断）；若查重失败会直接抛错，不会生成卡片。
- **手机 E2E**：Mock 在首个成功批次故意注入 1 道重复题；最终仍为 **21 题**，`paperDuplicateForTest(stems) === null`，`sourceTitle` 含“已自动查重，跳过重复候选 N 道并重出”；Mock 请求数由 11 → 13（自动补题），最终 21 题完整。
- 新增 `tests/paper-dedupe.test.ts`（3 项）：排版差异仍判同题；不同考点不误判；最终检查返回重复索引/正常卷返回 null。

## 2. 卷子解析显示完整选项

### 2.1 桌面（`RealPaperView.vue` 结果页）

- 结果页每道题在题干下方新增 `data-testid="real-result-options"` 选项块：
  - 单选题/多选题：列出 A/B/C/D **完整选项文本**；
  - 判断题：列出“正确 / 错误”；
  - 正确选项高亮绿色并带“正确答案”标签；当前选择的选项带蓝色左边线与“你的选择”标签（同一项可同时有两个标签）；
  - 下方仍保留“你的答案 / 参考答案 / 对错”，再下面是原解析、参考答案折叠、AI 解析。
- 填空题/主观题无选项，仍按原方式显示答案/参考答案/解析。
- 桌面 v2 E2E 断言：结果页第一题 `.result-option` 4 个；`.is-correct` 1 个且文本包含选项“2”、“正确答案”、“你的选择”。

### 2.2 手机（`paperExamResultView`）

- 新增 `examResultOptionsHtml(question, answer)`，在每道客观题题干下渲染完整选项（`data-testid="exam-result-options"`，`.exam-result-option`，正确项 `is-correct`，已选项 `is-selected`），同样带“正确答案/你的选择”角标；
- 单选题/多选题列 A-D，判断题列“正确/错误”；填空/主观题无选项；原“你的答案/参考答案/对错/解析/AI解析/自评”全部保留。
- 手机 E2E 断言：数学 AI 卷第一题结果带 4 个选项；选项 B 文本“正确项 B”，并同时带“正确答案/你的选择”标签。

## 3. 验证

- Vitest：**12 文件 57 项通过**（原 54 + `paper-dedupe.test.ts` 3 项）。
- 桌面主 E2E：**34 步通过**（含画板答案/识图插件等旧流程）。
- 桌面 v2 E2E：**12 步通过**（新增：AI 整卷故意注入重复 → 自动查重补齐 65 题；结果选项 4 项/正确/我的选择）。
- 手机 Edge E2E：**23 步通过**（新增：故意注入重复 → 21 题无重复；结果选项显示断言）。
- 打包版冒烟通过（5030 题）；APK **20045** / SW **r29** 签名验证通过；APK 内包含 `isDuplicatePaperStem`、`paperDuplicateForTest`、`exam-result-options`、`已自动查重` 等代码；`mobile/sw.js` r29。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,097,913 B | `D44BD8079736175F8F7249E7B2F7ED0BE81C56BF7B0B3211DD17436DD3E65594` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20045**，SW r29） | 126,304,193 B | `2922CA378C9DCDF7303DD61DC9E4019B801C9E93D0BB0BE614262F83AAAE1984` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r29） | 122,884,794 B | `3D148FA181DF24B6F771A125306C26D160007B1119A7522676CA5A8412D16F8D` |

日志：`artifacts/e2e-desktop-dedupe-options.log`、`artifacts/e2e-v2-dedupe-options.log`、`artifacts/e2e-mobile-dedupe-options.log`、`artifacts/vitest-dedupe-options-full.log`、`artifacts/apk-verify-dedupe-options.log`、`artifacts/smoke-packaged-dedupe-options.log`。
