# 新对话交接：知升专升本（截至 2026-12-25）
>
> **后续更新**：本文件是较早一次交接快照。之后完成“四科技巧按章节整合”、等价无穷小扩充、30 条高数一“直接得出数”速算结论和按 79 集课程目录审计补的 18 条初等预备/证明题，现为 **428 条 / 30 章 / 数学 300 条（函数极限章 132）**，并新增 7 张山东专升本高数公式速查长卡（[46 号文档](46-math-formula-sheets-and-1plus-hints.md)）（见 [22 号文档](22-tips-chaptered-2027.md)、[25 号文档](25-equivalent-infinitesimals-expanded.md)、[28 号文档](28-high-math-quick-results-2027.md)、[29-math-course-79-episode-audit.md](29-math-course-79-episode-audit.md)）；题库已扩到 **5030 题**（每科每章 +100，见 [37 号文档](37-qbank-100-more-per-chapter.md)）；手机版还补了 Word/Excel 批量导入、协作白板客户端、画板增强/50–300%缩放/平移/指针压感/点选/框选多选移动删除/LaTeX公式PNG、桌面→手机 JSON 快照、练习随机顺序、“我的”页直接填写 API Key、真题卷逐题演算板与交卷后逐题 AI 解析（[39 号文档](39-real-paper-scratchpad-and-ai-analysis.md)）、原生 HTTP 启用/超时/错误诊断/测试连接（[40 号文档](40-mobile-api-connectivity-fix.md)）与 AI 整套出卷 JSON 容错/自动重试拆批（[41 号文档](41-ai-paper-json-parser-and-adaptive-retry.md)）、做练习题目旁“小技巧”按钮（[43 号文档](43-question-small-tip-button.md)）、手机题目下方内嵌画板与 Qwen4-Max 适配（[44 号文档](44-mobile-inline-practice-board-and-qwen4max.md)）、极限基础三图进技巧库/提示与 118 题解析补齐（[45 号文档](45-limit-foundation-tips-and-detailed-explanations.md)）、1+□ 配方具体化与 7 章高数公式速查（[46 号文档](46-math-formula-sheets-and-1plus-hints.md)）、手机横屏双栏适配（[47 号文档](47-mobile-landscape-practice-layout.md)）、画板答案保存/不保存 + AI 识图审核与双端识图插件（[48 号文档](48-board-answer-ai-vision-review.md)）、AI 整套卷查重与结果解析显示完整选项（[49 号文档](49-ai-paper-dedupe-and-result-options.md)）、技巧库同类型（考点）技巧装进同一个框/框内虚线 ◆ 分隔（[50 号文档](50-tips-grouped-by-type.md)）、识图修复：qwen4-max / deepseek-v4.1-flash-1214 自动识图与红蓝图实测（[51 号文档](51-vision-models-deepseek-qwen-fix.md)）、题库清理：剔除 2900 道母题变式与数学判断题（→2119，[52 号文档](52-remove-variant-wrapper-and-math-truefalse.md)），随后补 105 道数学入门（难度1）题（→2224，[53 号文档](53-add-math-easy-questions.md)）；多选题按“少选得 1 分、错选 0 分、全对满分”计分（[54 号文档](54-multiple-choice-partial-credit.md)）；设置学习进度（每科自选章节）并把数学“函数/极限/连续”拆成独立章节，练习与组卷只从进度出题（[55 号文档](55-learning-progress-and-math-chapter-split.md)）。最新一轮按用户确认“每章200道题补”：31章各+200=6200道独立原创题，题库 **2238→8438**（数学2413/英语1505/计算机2615/语文1905，bankVersion3.0.0，APK **20052**/SW **r36**），详见 [56 号文档](56-add-200-per-chapter.md)。最新 UI 修复：AI 画板审核正确自动提交本题、填空数学符号键盘、鼠标书写平滑（[57 号文档](57-board-auto-pass-math-symbols-mouse-writing.md)，APK **20053**/SW **r37**）。最新增用户截图极限题+10道同类题（[58 号文档](58-add-user-limit-question-and-10-similar.md)，题库 **8449**、数学2424、极限255，bankVersion 3.1.0，APK **20054**/SW **r38**；再后续 [59 号文档](59-transcribe-dec-mock-chinese-math1-and-math1-only.md) 将2026年12月一模语文/高数一全文抄录为可作答真题卷、数学原卷只保留数一（20套/23份），题库仍8449，APK **20055**/SW **r39**；再后续 [60 号文档](60-transcribe-all-2021-2025-real-exams.md) 把 2021–2025 二十套全部抄录完成（与2026-12两套共22套/845题），题库仍8449，APK **20056**/SW **r40**；再后续 [61 号文档](61-image-import-and-view-switch-performance.md) 新增桌面端图片入库（QQ截图粘贴/文件→AI识别题目/答案/技巧）与懒加载/KeepAlive切换优化，题库仍8449，桌面安装包已更新（APK/PWA 暂未重建））。最新 release（APK versionCode 20051）大小与 hash、最新测试步数以 [20 号文档](20-mobile-feature-parity-progress.md) 第 3 节为准；下文旧数字为历史记录。；后续 [62 号文档](62-mobile-image-import.md) 已把图片入库补到手机版（APK 20057/SW r41，手机 E2E 25 步），APK/PWA 已重建。

## 0. 可直接复制到新对话的开场提示

> 请接手工作区 `C:\AAAzsb` 的“知升专升本”项目。先读 `docs/20-mobile-feature-parity-progress.md`、`docs/21-handoff-summary.md` 和 `README.md`，再检查代码与 release 文件，不要只信旧叙述。
> 最初的要求是：扩充并整理数学解题技巧并可靠校验；随后把手机版（PWA/Android APK）功能对齐电脑版，并完成测试、文档与打包。上一轮目标状态是 active，12/12 轮已用满，但严格意义上的电脑版功能对齐还没有全部完成，因此不能把目标标为 complete。
> 请先确认当前状态，再继续补齐未完成项；每轮要做真实改动、自动化验证、更新文档与 release，并诚实说明平台差异。

## 1. 总目标与当前状态

- 工作目录：`C:\AAAzsb`，Windows。
- 持续目标：扩充并整理数学解题技巧并可靠校验；把手机版（PWA/Android APK）功能补齐到与桌面版一致；完成测试、文档和打包交付。
- 最近一次 `get_goal`：`goal-579e8f24-a214-4278-895e-5a10fe8f62af`，phase **active**，roundsStarted **12**，maxGoalRounds **12**，**未完成，不要调用 complete**。
- 最关键的原则：手机版现在功能很多，但仍有未对齐项（见第 6 节）；最终话术不能写“手机版已经和电脑版完全一致”。

## 2. 全局成果（题库、技巧、词库、桌面题库）

- 题库总数 **2130**：数学 505、英语 505、计算机 615、语文 505。
- 数学技巧扩充：**301 条总技巧 / 数学 202 条**，按 9 章分类；新增 60 条 `tip-math-143`…`tip-math-202`。
  - 9 章计数：学习与应试 15、函数 38、极限与连续 46、一元函数微分学 42、一元函数积分学 23、向量代数与空间解析几何 8、多元函数微积分学 11、无穷级数 10、常微分方程 9。
  - 文件：`data/study-tips.json`、`scripts/add-math-tips-2027.py`、`scripts/validate-study-tips.mjs`、`docs/19-math-tips-reorganized-2027.md`。
  - KaTeX 渲染抽检 1753 段通过，validator 通过，schema maxItems 400。
- 背单词 **3786 词**：核心 2903 / 小学基础 883；PDF 新增 474 词 + 12 个基础变形补充。文件 `data/english-vocabulary.json`，文档 `docs/18-...`。
- 桌面真题原卷库：**30 套 / 35 份 PDF** 已内置（`data/real-exam-pdfs/`、`data/real-exam-sources.json`），系统阅读器打开，授权 JSON 导入，AI 整套出卷。
- 桌面 AI 出卷蓝图：`src/shared/aiPaperBlueprints.ts`，4 套模板：21/33/65/40 题，100 分 / 120 分钟。
- 视频课堂：4 门课 407 集。

## 3. 手机版已经完成的功能

基础：章节客观题练习、分步解析、错题本、收藏、301 技巧、3786 词分层背词、视频、我的统计、本地进度。

后续各轮补齐（详细描述见 `docs/20-mobile-feature-parity-progress.md` 第 1 节）：

1. **模拟考试**：随机组卷，5/10/20/30/50 题，10/20/30/60/120 分钟，倒计时自动交卷，翻题、成绩、考试历史。
2. **间隔复习**：答错次日，答对 2→4→7→15→30 天；`state.review`；到期最多 80 题。
3. **完整统计**：四科正确率、考试历史、近 14 天作答柱状图（`state.daily`）。
4. **AI 设置 + AI 批改/作文批改**：本地保存 baseUrl/model/apiKey；`state.aiGrades`；Android 优先 CapacitorHttp。
5. **AI 错题精讲**：why/how/mistake/fix、steps、逐步骤误因推断。
6. **AI 整套出卷**：4 套桌面模板，点一次分批 AI 生成整卷（Mock 验收为数学 21 题 / 8 个请求），可查看试卷与参考答案。
7. **AI 整套卷作答**：开始整套作答 → 120 分钟倒计时、前后翻题、保存本题、提前/自动交卷；客观题自动判分，主观题提交后按题自评；数学卷实测客观题 30 分（单选 15 + 填空 15）、主观题 70 分（计算 48 + 应用 14 + 证明 8）。E2E：答对首道单选 → 客观 3/30；一道 6 分主观自评 5 → 主观 5/70、总分 8/100。
8. **AI 单题出题 + 题库管理（草稿）**：科目/章节/知识点/题型/难度/数量；先存草稿，确认入库 / 撤回草稿 / 删除；草稿不入练习，入练习后总数 2130→2131，撤回 2130。`state.userQuestions` 最多 200 条。
9. **授权真题 JSON 导入**：粘贴电脑版 `RealPaperInput` JSON，必须勾选授权声明；导入标记 `origin:'authorized'`，显示“授权导入”，可查看和整套作答；`state.aiPapers` 最近 20 套。
10. **学习工具**：本地备份/恢复全部学习数据 JSON（不含 API Key）；WebDAV 手动快照 PUT/GET `zhisheng-mobile-study-latest.json`；下载后不会自动覆盖本机，需确认恢复。手机快速快照是 JSON，与桌面 SQLite 快照格式不同。
11. **真题原卷 PDF 库**：30 套/35 份 PDF 打进 PWA/APK；内置 PDF.js 4.10.38 canvas 阅读器，支持上一页/下一页、页码；首次打开后 Service Worker 可缓存；APK 现在约 125 MB。
12. **手绘画板（简版）**：canvas 指针绘制，笔/橡皮/5 色/3 粗细/撤销/清空/PNG 导出；笔画存 `state.boardStrokes`，刷新重绘。**不是桌面完整画板**。
13. **文本模板批量导入**：题库管理里粘贴 `@字段:` + `---` 分隔的多题模板，解析为草稿；支持 `@科目/@章节/@题型/@难度/@题干/@材料/@选项A-D/@答案/@解析1-2/@常见错误/@错因标签/@修改方法`；也可选择 `.md/.markdown/.txt/.tex` 文本文件（≤2 MB）读入。仅文本模板，**不支持 Word/Excel**。
14. **题库人工编辑**：改题干、知识点、难度、选项 A-D、答案、解析、常见错误、错因标签、修改方法；按题型校验；保存后 `rebuildQuestions()`。已入库题修改会立即影响题库。
15. 首页/练习页旧文案已纠正为当前能力和动态技巧数 301；我的页功能入口补充了题库管理、学习工具、手绘画板。

## 4. 当前 release 文件（已核对 hash）

- 桌面安装包 `release/ZhiSheng-ZSB-Setup-2.0.0.exe`：242,541,485 B，SHA-256 `9E385FC9C0406D4D55FC67F4A88E0C3B741A1D5361556F0D1F6C84902153D50D`。桌面代码后续未改（主要改移动端），最后一次桌面构建之后移动端新增功能不在此 exe 内。
- Android APK `release/ZhiSheng-ZSB-2.0.0-Android.apk`：**125,026,034 B，versionCode 20017**，SHA-256 `B0F8A355BD2A68CEB179436BBF29EA9E1A2C6F3468E0C582F49582C99A56A36D`；已用 aapt2 确认 versionCode、apksigner verify 通过；APK 内含 35 个 PDF、PDF.js、manifest。
- 手机 PWA zip `release/ZhiSheng-Mobile-PWA-2.0.0.zip`：121,587,785 B，SHA-256 `B2096D4230E3189FBF332A85BCE5EC1304B79FC5CDB1A4BB8651CC2FD8B2E677`。

## 5. 自动化验证基线

- `node scripts/validate-study-tips.mjs` 通过。
- Vitest 46 项通过。
- 主桌面 E2E 32 步通过；v2 桌面 E2E 12 步通过（301 技巧）。
- 手机 Edge E2E **19 步通过**：首屏 2130 → 章节答对 → 答错/错题/收藏 → AI 错题精讲 Mock → 视频课堂 → 背单词 3786 → 技巧/错题 → 模拟考试/复习/统计 → AI 批改 82 → AI 整套出卷 21 题 + 作答判分自评 → AI 单题草稿/入库/撤回 → 授权真题 JSON 导入 → PDF 1/2 页 canvas → 备份恢复 + WebDAV 快照 Mock → 画板笔画/撤销 → 文本模板批量导入 → 人工编辑 → 文本文件选择导入 → SW 离线刷新。
- 手机 E2E 报告：`artifacts/mobile-pwa-e2e-report.json`；截图 `artifacts/screenshots/20-...` 等。
- 打包版冒烟通过（2130 题）。PDF.js/画板只在 Edge 手机视口 E2E，不是 Android 真机人工验收。

## 6. 仍未完成 / 不能宣称已对齐

- **Word/Excel 文件解析**没有；手机批量导入只有文本模板和 .md/.txt/.tex。
- **局域网协作白板**没有实现：连接桌面 `http://.../zhisheng-collab` 的 GET/POST 房间协议、加入/轮询/发送未移植。
- **桌面完整画板高级功能**未对齐：压感、高亮、形状/坐标轴、文字/LaTeX、图片/截图、套索、50–300% 缩放、PDF 导出、按题绑定、掌托误触过滤。手机目前只有简版草稿画板。
- **桌面 SQLite 快照与手机 JSON 快照互操作**没有；桌面/手机数据仍是两套（桌面 SQLite、手机 localStorage）。WebDAV 是手动快照，不是实时双向合并。
- 手机端 **API Key、WebDAV 密码明文存 localStorage**（桌面用 safeStorage）；PWA WebDAV 可能被 CORS 阻止，Android 走 CapacitorHttp。
- 桌面级“智能组卷按章节/考点分布”等细节仍待对齐；手机端云/协作类只做了快照/工具入口。
- 原卷 PDF 的大文件首次打开需要同源加载；Android WebView 的 PDF.js 仍需真机人工验收。
- 因此 goal 保持 active；要完成目标还需继续这些项并重新打包/验证。

## 7. 关键文件与环境备注

- 进度总文档：`docs/20-mobile-feature-parity-progress.md`；README 手机行也有功能清单。
- 手机端：`mobile/app.js`（约 2100+ 行）、`mobile/styles.css`、`mobile/sw.js`（cache `zhisheng-mobile-v2.0.0-r6`）、`mobile/serve.mjs`、`mobile/data/`、`mobile/vendor/`。
- 手机构建：`node scripts/build-mobile-pwa.mjs`；E2E：`node scripts/e2e-mobile.mjs`。
- 手机构建依赖 `artifacts/pdfjs-dist/package/build/pdf.min.mjs` / `pdf.worker.min.mjs`（PDF.js 4.10.38，从 npmmirror tar 手动解包，**没有**成功加入 package.json；`build-mobile-pwa.mjs` 会把它们复制成 `mobile/vendor/pdf.min.js` / `pdf.worker.min.js`，`.js` 是为了 MIME）。若 artifacts 被清掉，需重新准备 PDF.js。PDFs/manifest 从 `data/real-exam-pdfs/`、`data/real-exam-sources.json` 复制进手机包。
- Android：`android-app/android/app/build.gradle` 当前 versionCode **20017**；先创建临时 `.tools/pnpm.cmd` 再 `pnpm exec cap sync android`，然后 `gradlew.bat assembleRelease --console=plain --no-daemon`，复制到 release；构建完删除 `.tools`。JDK22 `C:\Program Files\Java\jdk-22`，SDK `C:\AAAzsb\.android-build\sdk`。
- Node：`<用户目录>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`；Python：`...\dependencies\python\python.exe`。
- `.tools/pnpm.cmd` 内容：
  ```
  @echo off
  "<用户目录>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" "<用户目录>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs" %*
  ```
- 建议新对话每轮：改代码 → `node --check` → 构建手机/桌面 → 跑对应 E2E → 更新 docs20/README → 递增 versionCode → 记录新大小/SHA-256 → 清理 `.tools`。




> 后续 [63 号文档](63-choice-option-analysis.md) 新增选择题逐项辨析（内置 math-01/02/09 + AI 自动生成缓存），桌面与手机均再次打包：桌面 227,262,265 B `345793...`，APK 20058 / SW r42，手机 E2E 27 步、主桌面 E2E 35 步、Vitest 15 文件 78 项。
