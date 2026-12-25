# 61 图片入库（QQ 截图粘贴 / 文件 / 拖入 → AI 识别题目/答案/技巧）+ 功能切换性能优化

> 后续 [63 号文档](63-choice-option-analysis.md) 新增“选择题逐项辨析”并再次打包：桌面 + 手机均已更新（APK 20058 / SW r42）；本文的版本/体积/hash 已按最终包更新。

> 后续补充：[62 号文档](62-mobile-image-import.md) 已把图片入库补到手机版（APK 20058 / SW r42，手机 E2E 25 步）；本文第 2–3 节的“手机端未改”为桌面首轮记录，手机端细节以 62 号文档为准。

## 1. 用户要求

> “再加一个功能，可以上传图片（QQ截图图片直接复制上去）文件也行，AI识别图片题目，答案或者技巧，如果是题目就保存到题库里，答案一样，技巧就放到技巧库里，还有切换功能的时候会卡一下，优化优化。”

本轮新增桌面端 **图片入库** 页面（顶部导航“图片入库”，也可从“题库管理”的“图片 / 截图上岸入库”按钮进入），并把非练习页改成按需加载 + KeepAlive 缓存，解决切换功能卡顿。

## 2. 图片入库：使用方式

1. 微信/QQ 截图后，在“图片入库”页直接 **Ctrl+V**；或点击“选择图片/文件”；或把 PNG/JPG/WebP 拖进虚线区域。
2. 可选填“补充说明”（如“高数极限题 / 只看公式技巧 / 英语阅读答案解析”），帮助 AI 判断科目和类型。
3. 点 “AI 识别并分类”。使用“设置 → AI 接口”的 **识图模型**（主模型支持图片时自动用主模型；没配置或模型不支持时会提示，不会偷偷换文本模型）。
4. AI 返回结构化结果，页面先给 **预览**（题干、材料、选项、答案、解析、常见错误；或答案卡；或技巧卡），**确认后才保存**。
5. 保存：
   - **题目** → 题库。主按钮“保存到题库”按已审核题写入（用户点击即确认；分类/难度/解析齐全后可在章节练习里做到）；次按钮“存为草稿（稍后核对）”写入题库草稿，到题库管理编辑后再确认入库。支持单选、多选、判断、填空；图片里的解答/证明/主观题按“填空题（自评/答案参考）”结构入库，AI 的 `notes` 与解析会注明“主观题按填空题入库”。
   - **答案 / 解析截图**（没有完整题干）→ 题库管理页底部 **“图片答案卡”**。它保存在题库（SQLite `image_answer_cards`），但**不会冒充成一道练习题进入练习/组卷**；可查看、删除，适合答案/答题步骤截图。
   - **技巧 / 口诀 / 公式卡** → 技巧库。保存到 `user_tips`，技巧库合并显示，带“图片入库”徽标；按科目、章节、分类搜索/收藏。
   - **unknown**：看不清/无关图片，不生成假题，提示换图。 
   - 如果图片同时含题目+答案/解析，AI 归为 question，答案与解析写进题目字段；只有“答案/解析”才进答案卡。
6. AI 识别结果来自图片实际可辨认内容；不会编造未出现的题干，缺少答案的题由 AI 求解并在 notes 标注；识别错误可在保存前看到，或存草稿后去题库管理改。原图片不保存；压缩后（最长边≤1800、JPEG 约 0.88）发给已配置的识图模型。

## 3. 实现

### 3.1 数据与主进程

- 新增 migration **v5**：`user_tips`（id、subject_code、chapter、category、title、content、mnemonic、example、caution、keywords_json、difficulty、source、verified、created_at）与 `image_answer_cards`（id、subject_code、chapter、title、content、explanation、source_title、created_at、updated_at）。
- `StudyRepository` 新增：`listUserTips / saveUserTip / deleteUserTip`、`listImageAnswerCards / saveImageAnswerCard / deleteImageAnswerCard`。已验证真实用户旧库（schema v4）复制件自动升到 v5，0 异常。
- `AiService.analyzeStudyImage(request)`：把图片 data URL（png/jpeg/webp，≤3.5MB）发给识图模型，返回 `kind`（question/answer/tip/unknown）、confidence、summary、transcript、notes，以及 question/answerCard/tip 结构；对题目类型/选项/答案/解析做归一化校验；失败返回明确中文错误。Prompt 带当前题库章节表与技巧章节表，优先归到现有章节。
- IPC/Preload/StudyApi 新增：`analyzeStudyImage`、`listUserTips/saveUserTip/deleteUserTip`、`listImageAnswerCards/saveImageAnswerCard/deleteImageAnswerCard`。
- 图片只从 `ImageImportView` 进入；不保存原图；不会自动发到项目服务器。

### 3.2 界面

- 新增 `src/renderer/src/components/ImageImportView.vue`：粘贴/文件/拖拽、压缩预览、可选补充说明、AI 分类结果（题目/答案/技巧/unknown）、保存按钮、保存后状态与“下一张”；页面激活时挂 paste 监听、离开时移除（KeepAlive 下不重复触发）。
- `TopNav` 第 13 个入口“图片入库”；`BankView` 头部增加“图片 / 截图上岸入库”按钮，底部增加“图片答案卡”区域（显示、删除）；`TipsView` 合并用户技巧、章节额外支持 `user_tips` 新增章节、显示“图片入库”徽标；两页在 `onActivated` 时刷新，保证保存后切回可见。
- 题库/技巧库原有的数据与 8449 题不变；新图片题目/技巧/答案卡是用户本机新增数据，不纳入种子题库（不会随发版被覆盖）。

### 3.3 功能切换性能优化

用户反馈“切换功能的时候会卡一下”。原实现把所有 View 同步 import 且 `v-if` 每次销毁重建；切到技巧库/真题卷/词库等大页面要重新解析/挂载/计算。现改为：

1. **按需加载**：除常驻的 `PracticeView` 外，所有页面（考试/真题/视频/背单词/错题/复习/收藏/技巧/图片入库/统计/工具/题库）改为 `defineAsyncComponent(() => import(...))`，构建时拆成独立 chunk；首次打开某功能才下载/解析对应代码；未访问的功能不会拖慢首屏。
2. **KeepAlive 缓存**：`<KeepAlive :max="12">` 包住动态 `<component :is="currentViewComponent">`；切走再切回不重新挂载组件，大列表（428 条技巧、22 套真题、3786 词）不再重新初始化。
3. **缓存页面激活时刷新数据**：StatsView、BankView、TipsView、WrongBookView、FavoritesView、ReviewView、RealPaperView 增加 `onActivated` 重新拉本机数据（带 `!loading` 防抖），避免“用了缓存但显示旧数据”。修复了 v2 E2E 中“考完试再进统计页看不到新考试历史”的问题。
4. PracticeView 本来就 `v-show` + 独立 ref，点击章节练习仍走原来的章节选择逻辑；切回练习不重建。
5. 之前每次 `v-if` 重建会触发大 JSON/大量计算和 DOM 重建；现在第一次打开可能有一次极短的 chunk 加载，之后切换基本是显示/隐藏与局部刷新。构建产物已拆分出 `WordsView-*.js` 等独立 chunk；v2 E2E 全部旧流程继续通过。

### 3.4 验证

- Vitest **14 文件 74 项通过**（`artifacts/vitest-image-import.log`）：新增 `tests/image-import.test.ts` 4 项（图片题→已审核题、答案→图片答案卡、技巧→user_tips、非图片/unknown 拒绝/不编造）；`tests/repository.test.ts` schemaVersion 4→5 断言更新。
- v2 E2E **13 步通过**（`artifacts/e2e-v2-image-import.log`）：新增“图片入库：QQ 截图 Ctrl+V 粘贴 / 文件上传 → AI 识别并分类 → 题目保存到题库（已审核）→ 答案/解析保存为题库图片答案卡 → 技巧保存到技巧库并可搜索”；同时旧 12 步全部通过（含 KeepAlive 后统计页刷新修复、22 套抄录卷等）。
- 主桌面 E2E **34 步通过**（`artifacts/e2e-desktop-image-import.log`）：原有练习/画板/复习/题库/重启恢复等全通过。
- 打包版冒烟 **PASS**（`artifacts/smoke-packaged-image-import.log`；approved 8449）。
- `pnpm typecheck` 通过（`artifacts/typecheck-image-import.log`）。
- 迁移检查：复制用户真实旧库（schema v4 / approved 8438）→ 用新代码打开自动升至 v5，新增表正常（未修改用户原库）。
- 说明：本轮图片入库为 **桌面端** 功能；手机端未改，仍为上一版 20056/r40（APK/PWA 未重新打包）。手机 E2E 24 步仍为上一轮记录，未在本轮重跑。

## 4. 本轮产物

- **Windows 安装包** `release/ZhiSheng-ZSB-Setup-2.0.0.exe`：**227,262,265 B**，SHA-256 `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`（新增图片入库 + 懒加载/KeepAlive 切换优化；题库 8449；22 套真题抄录卷仍在）。
- Android APK / 手机 PWA zip **未变**（仍是上一版：APK 20056 / SW r40；大小/hash 见 [60 号文档](60-transcribe-all-2021-2025-real-exams.md) 与 20 号文档第 3 节）。如后续要把图片入库同步到手机端，需要另加移动端页面与本地存储结构。

## 4.1 后续修复：技巧库描述里的原始 LaTeX 文本（“乱码”）

用户反馈技巧库标题下方一段显示为 `$x\to0$ 时 $1-\cos x\sim\frac{x^2}{2}$…` 的原始 LaTeX。原因：`TipsView.vue` 的 `page-desc` 与 `tip-callout` 是普通文本节点，没有经过 `MathContent` 渲染。已将两处改为可读的 Unicode 数学文本（如 `1−cos x`、`x²/2`、`−x³/6`），不再出现 `$...$` / `\frac` / `\sim` 原文；卡片内公式仍由 `MathContent` 正常渲染。

- 验证：`pnpm typecheck` 通过（`artifacts/typecheck-tips-raw-latex.log`）；`pnpm run build` 通过（`artifacts/build-tips-raw-latex.log`）；v2 E2E **13 步通过**（`artifacts/e2e-v2-tips-raw-latex.log`）；打包冒烟 **PASS**（`artifacts/smoke-packaged-tips-raw-latex.log`）。
- 桌面安装包重新打包：**227,262,265 B**，SHA-256 `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`。APK 20058 / PWA r42（含手机图片入库）本轮未改。

## 5. 相关文件

- `src/main/migrations.ts`（v5）、`src/main/repository.ts`（用户技巧/答案卡）、`src/main/ai.ts`（`analyzeStudyImage` + prompt/归一化）、`src/main/ipc.ts`、`src/preload/index.ts`、`src/shared/ipc.ts`、`src/shared/types.ts`。
- `src/renderer/src/components/ImageImportView.vue`（新）、`BankView.vue`、`TipsView.vue`、`TopNav.vue`、`App.vue`（异步组件 + KeepAlive）。
- `tests/image-import.test.ts`（新）、`tests/repository.test.ts`、`scripts/e2e-v2.mjs`（新增图片入库步骤）、`scripts/e2e-image-import*` 日志。
- 日志：`artifacts/build-image-import.log`、`artifacts/typecheck-image-import.log`、`artifacts/vitest-image-import.log`、`artifacts/e2e-v2-image-import.log`、`artifacts/e2e-desktop-image-import.log`、`artifacts/smoke-packaged-image-import.log`、`artifacts/desktop-package-image-import.log`。
