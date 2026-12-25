# 39 真题卷：逐题演算板 + 交卷后逐题 AI 解析（2026-12-24）

> 用户要求：“真题卷这个板块也要有画板蝎子演算使用,并且交完卷的答案解析要有AI解析,为什么这么做,能用什么公式快速解答”。（“蝎子演算”按“写字/打草稿演算”理解。）

## 1. 桌面版（RealPaperView）

### 1.1 每题内嵌演算板

- 真题卷考试页每道题的题头新增 `✍️ 演算板` 开关（抽屉式，不占固定侧栏；一次只展开当前题）。
- 演算板直接复用桌面 `WhiteboardCanvas`：笔/荧光笔/橡皮/套索、直线/箭头/矩形/圆/三角形/坐标轴、文字、LaTeX、图片、撤销/重做、清空、PNG/PDF 导出等原有画板工具全部可用。
- `RealPaperView` 内用 `scratchBoards: Record<questionId, BoardDocument>` 按题保存；`WhiteboardCanvas` 的 `saveHandler` 指向 `saveScratch()`，不调用 `saveBoard()`、不产生 attempt item、不写 SQLite 画板表。`startPaper()`/`backToList()` 清空；交卷时关闭当前展开项。**仅本场考试内存有效**（同“本页不保存未交卷作答及草稿”口径）；不是题库练习的锁定画板。
- 题目提示补充：“每题可点 ✍️ 演算板打开草稿画板写字/打草稿（仅本场有效）”。

### 1.2 交卷后逐题 AI 解析

- 新增 IPC `ai:real-paper-explain`、preload `explainRealPaperQuestion()`、共享类型 `RealPaperAiAnalysisRequest / Content / Record`。
- `AiService.explainRealPaperQuestion(request)`：主进程只信 `paperId/questionId`，从本地真题卷库取原题，不信任渲染进程送来的题干/答案。Prompt 要求严格 JSON：
  - `why`：**为什么用这个思路/为什么这么做**（关键概念、依据、适用条件）；
  - `formulas`：字符串数组 2–6 条，**能用什么公式/结论/二级结论快速解答**（含成立条件、速算要点，数学 `$...$`）；
  - `steps`：2–8 条快速解答步骤。
  - 要求不能为了快而乱套公式，原解析缺失/矛盾须说明不确定；不是官方答案、不重新阅卷/不改分。
- 结果页每道题（含客观题和主观题）下方有 “AI 解析 · 为什么这样做 / 用什么公式快解” 区块：
  - 按需点击 `生成 AI 解析（为什么 / 快速公式）`；生成后显示 为什么这么做 / 可用的快速公式·结论 / 快速解答步骤 / provider·model；再点可重新生成；错误（如未配置 Key）显示圆点提示；
  - 只发送**本题**题干、选项、参考答案、原解析和你的作答，不发送整张卷；结果仅保存在组件当前会话，不写档案（重新打分会重新请求 AI）。
- 原有的“原解析/参考答案/自评分/保存成绩到档案”全部保留。

## 2. 手机版（mobile/app.js）

### 2.1 真题卷演算板

- 真题卷/AI 仿真卷的答题页每题下方新增 `✍️ 演算板 · 第 N 题`（`#exam-scratch-canvas`，canvas 300px，触控/鼠标/压感笔指针绘制，按 `pointerType==='pen'` 压力取 p，否则 0.5）。
- `state.exam.scratch[questionId]` 按题存笔画（与章节画板相同的 stroke 结构，`drawCollabStroke` 绘制）；翻题再回来仍在、可点“清空本题演算”；交卷后不显示，不进入章节画板，不进入备份（它在 `state.exam` 中随本场考试保存）。仅 `exam.kind==='paper'`（授权导入真题卷 / AI 原创仿真卷）显示；普通模拟考试不显示。
- 这是轻量演算板（笔迹 + 清空），不是桌面 `WhiteboardCanvas` 的全套形状/文字/图片/撤销；需要更多工具可用“我的→手绘画板”。

### 2.2 交卷后所有题的解析 + AI 解析

- `paperExamResultView` 原来只显示主观题；本轮改为按 `exam.ids` 列出**全部题**（21 题模板全部显示）：
  - 客观题：你的答案、参考答案、正确/错误/未作答、原解析（若有）；
  - 主观题：你的作答、参考答案与评分要点、原自评输入；保留 `data-self-score` 与自评分计算、总分 8/100 的原有逻辑；
  - 每题下方加 “✨ AI 解析 · 为什么这样做 / 用什么公式快解” 按钮。
- `runExamAiAnalysis(questionId)` 使用 `aiChat()`（支持 PWA fetch / Android CapacitorHttp；Key 来自“我的”页保存的配置）发送本题上下文；Prompt 与桌面一致（`why / formulas / steps`）；结果存 `state.exam.aiAnalyses[questionId]`，错误存 `state.exam.aiErrors[questionId]`，busy 存 `state.exam.aiBusy`；按钮变“重新生成 AI 解析”。未配置 Key 时按钮下方给出“请先保存 API Key”错误（可去“我的”页填写）。
- AI 内容渲染用 `math()` 支持 KaTeX；`exam.aiAnalyses` 随当前 `state.exam` 存在 localStorage，重新开始另一场考试会重置。旧答案/自评/总分逻辑不变。

## 3. 测试

- Vitest：**10 文件 51 项通过**（新增 2 项：真题卷 AI 解析成功生成并核对 prompt 包含本题上下文/学生答案/参考答案、缺失字段与不存在题目被拒）。
- 桌面 v2 E2E：**12 步通过**（新增：点开第 1 题演算板并鼠标拖画，检查 canvas 深色像素 >20；交卷后点第一题“生成 AI 解析”，断言出现“为什么这么做／可用的快速公式 / 结论／快速解答步骤”和 mock 关键词；`mockRealPaperExplainCalls===1`）。0 pageerror/console.error。
- 手机 Edge E2E：**23 步通过**（在 AI 整套出卷第 1 题：`#exam-scratch-canvas` 拖画，`state.exam.scratch[qid].length>=1` 且 points>=3；交卷后 `.exam-result-question` 21 张、11 个自评输入仍对；第一题 AI 解析生成成功、`mockRealPaperExplainRequests===1`）。0 errors。
- 桌面主 E2E 32 步通过；打包冒烟 `approved:5030` 通过；APK apksigner verify 通过（20035、SW r19）。题库仍 5030 题、技巧 416 条。

## 4. 局限与注意

- AI 解析是**按需生成**，不会在交卷瞬间自动烧掉多次 API 请求；需要用户有已保存的 AI Key。未配置时会明确报错。
- 桌面 AI 解析不落库缓存（再次点“重新生成”会重新请求）；手机版当前 `state.exam.aiAnalyses` 随本场考试保存，重开考试清空。
- 手机演算板只是轻量笔迹画布（无形状/文字/撤销）；桌面演算板完整复用 WhiteboardCanvas。两者都只服务于当前考试，不写入题库练习的画板备份。
- Mock AI 仅用本地固定 JSON 验证界面/流程；真实 AI 输出可能出错，界面上已标注“AI 参考，不是官方答案，请对照原解析核对”。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,068,947 B | `74CC01269D30BE530E696AECBF42FAA6BCC491D686B7A62FB3E56E53B9F4F41D` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20035**，SW r19） | 126,258,177 B | `78E602829F1A7A443BA1E3F8252803C878C1FE55D0D7DC01F89BD08BB3006AC9` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r19） | 122,838,264 B | `999D45C5215743CFFBE4ACC74B5ECE3299F1D22EDF45BB3177021E21ABC47D0C` |

日志：`artifacts/vitest-realpaper-board-ai.log`、`artifacts/e2e-v2-realpaper-board-ai.log`、`artifacts/e2e-mobile-realpaper-board-ai.log`、`artifacts/e2e-realpaper-board-ai.log`、`artifacts/desktop-package-realpaper-board-ai.log`、`artifacts/gradle-mobile-realpaper-board-ai.log`、`artifacts/apk-verify-mobile-realpaper-board-ai.log`、`artifacts/smoke-packaged-realpaper-board-ai.log`。
