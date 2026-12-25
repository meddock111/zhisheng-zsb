# 48 画板答案：保存/不保存 + AI 识图审核 + 双端识图插件（2026-12-25）

> 用户：“真题卷还有练习题等等的数学计算题可以在画板上提交答案，选择保存或者不保存，保存的画板由 AI 审核看看是不是正确的式子，如果该模型没有识图能力就在双端添加插件让他可以识图。”

## 1. 交互（桌面 + 手机，练习 + 真题卷）

### 1.1 数学题才出现“画板答案”入口

- **桌面练习页**：`BoardPanel` 题头控件（画板/解析 tab 旁）新增“📤 提交画板”按钮（`question.subject === 'math'` 时显示）；已有保存审核时变成“画板审核”。
- **桌面真题卷**：每题草稿画板（`real-scratch-head`）右侧新增“📤 画板答案”按钮（仅数学科试卷）。
- **手机练习页**：内嵌“本题演算画板”标题栏新增“📤 提交画板答案”。
- **手机真题卷**：演算板（`exam.kind === 'paper'` 且 `exam.subject === 'math'`）标题行新增“📤 提交画板答案”。
- 题目还是按原方式作答/判分；画板答案只作额外过程审核，**不改变原答案/成绩**。

### 1.2 保存或不保存

1. 点“提交画板答案”→ 先把当前画板导出为 **≤1400px 的 JPEG**（白底，约 100KB–数百 KB），打开确认弹窗，显示本题题干 + 画板预览。
2. 弹窗提供：
   - **保存并 AI 审核**：把图作为本题/本卷的“画板答案”保存，并调用识图模型；审核后弹窗显示结果。若失败显示具体错误，可重试。
   - **不保存**：关闭并保留当前草稿，不写审核记录、不发起任何 AI 请求。
3. 审核成功后再点按钮 → 直接查看上次保存的画板答案与结果；结果弹窗有“重新提交当前画板”，可重新捕捉最新画板再走保存/不保存流程。
4. 失败/重试/关闭时保留画板草稿（原画板自动保存机制不变）。

### 1.3 审核结果内容

`BoardAnswerReviewContent`：
- `verdict`: `correct`（核心式子和关键步骤正确）/ `partial`（部分正确/不完整）/ `incorrect`（核心式子错误）/ `unclear`（看不清/没有数学式子）。
- `recognizedExpression`: AI 从手写图片转写出的关键式子/步骤（LaTeX `$...$`）。
- `isCorrectExpression`: `true` / `false` / `null`。
- `summary`: 简短结论；`issues`: 具体错误（符号、系数、等号方向、定义域/适用条件等）。
- `suggestions`: 修改建议；`confidence`: 0–100。
- 弹窗同时展示保存的图片、题干、识别到的式子、问题与建议；提示“AI 可能辨认错误，以标准答案/原解析为准”。

### 1.4 持久化

- **桌面**：不新增 SQLite 表，使用现有 `app_settings`，key 为 `board_answer_review_v1:<contextKey>`；记录含上下文键、题目 ID、图片 data URL、审核内容、provider/model、createdAt。`getBoardAnswerReview` 读回，重启仍可看。
  - 练习：`practice:<questionId>`；真题卷：`paper:<paperId>:<questionId>`。
- **手机**：`localStorage['zhisheng.mobile.boardReviews.v1']`；同样以 `practice:<questionId>` / `paper:<paperId>:<questionId>` 为键；最多保留最近 12 条（过旧淘汰），写入前捕获存储空间不足并提示。
- 图片在发送/保存前统一压成白底 JPEG（max side 1400）；桌面单图不超过约 3.5MB data URL；手机最多 12 条。备份不包含画板审核记录（和画板草稿同一策略，避免备份体积暴涨）。

## 2. 识图插件（双端）

### 2.1 为什么需要

- 画板是手写图片，文本模型（如 DeepSeek `deepseek-chat`）不能直接看；即使某些模型名带视觉能力，也需要 `image_url` 多模态请求。
- 因此新增“识图插件”：独立配置一套 **OpenAI 兼容视觉模型**；主模型支持识图时也可留空自动用主模型。

### 2.2 桌面设置（`AiSettingsPanel` / `AiService`）

- `AiConfigInput/View` 增加 `visionBaseUrl`、`visionModel`、`visionApiKey`、`clearVisionApiKey`、`hasVisionApiKey`、`visionKeyHint`。
- AI 设置页新增“识图插件（画板答案审核）”区域：Base URL、识图模型、识图 API Key、保存识图插件、测试识图连接、清除识图 Key。
- Key 用同一 safeStorage 加密；不回显。识图 Key 留空且识图 Base URL 与主模型相同时，自动沿用主模型 Key。
- `looksVisionModel` 自动识别：`qwen4-max`、`qwen3-vl`、`qwen-vl`、`gpt-4o`、`gpt-4.1/4.5/5`、`claude-3/4`、`gemini`、`glm-4v`、`doubao*vision` 等；不在列表且未配插件 → `AI_VISION_NOT_CONFIGURED` 并给明确提示。
- 新增 `AiService.reviewBoardAnswer`、`getBoardAnswerReview`、`testVisionConnection`；IPC `ai:review-board-answer`、`ai:get-board-answer-review`、`ai:test-vision`。
- 多模态消息格式：`messages[1].content = [{type:'text', text: prompt}, {type:'image_url', image_url:{url: dataUrl}}]`。
- 顺便把桌面 AI 的地址规范化/Bearer 请求对齐手机：`aliyuncs.com` 自动补 `/compatible-mode/v1`；qwen/qwq 或阿里地址自动加 `enable_thinking:false`（文本与视觉请求都生效）。

### 2.3 手机设置（`mobile/app.js`）

- AI 配置对象新增 `visionBaseUrl/visionModel/visionApiKey`；`loadAiConfig` 兼容旧配置；`ai-save-config` / `saveMeAiFields` 保留 vision 字段不被覆盖。
- “我的”页新增“识图插件（画板答案审核）”card：`#me-vision-base-url`、`#me-vision-model`、`#me-vision-api-key`，`data-action="me-vision-save"` / `me-vision-test`；`visionTestNotice` 展示结果。
- `aiChat(messages,maxTokens,temperature,configOverride)` 支持第 4 参数用识图配置；请求体仍走原 `aiChat` 的 CapacitorHttp → fetch fallback、retry；请求体支持数组 content。
- `boardVisionConfig()`：优先用插件配置；否则主模型满足 `aiModelSupportsVision()` 时自动用主模型；两者都不行给出可操作错误。
- 新增 `getBoardReviews` 调试方法供 E2E 验证持久化。

## 3. 主要代码点

- 新增：`src/renderer/src/components/BoardAnswerReviewCard.vue`、`BoardAnswerModal.vue`、`tests/board-review.test.ts`。
- 修改：`WhiteboardCanvas.vue`（`captureAnswerImage`）、`BoardPanel.vue`（“提交画板/画板审核”+ `captureAnswerImage`）、`PracticeView.vue`、`RealPaperView.vue`、`AiSettingsPanel.vue`、`src/main/ai.ts`、`src/main/ipc.ts`、`src/preload/index.ts`、`src/shared/types.ts`、`src/shared/ipc.ts`；`mobile/app.js`、`mobile/styles.css`。
- `mobile/sw.js` r27→r28、`android-app/android/app/build.gradle` versionCode 20043→20044。
- E2E：`scripts/e2e.mjs`（34 步，新增练习画板答案 保存/不保存+审核+设置识图插件）、`scripts/e2e-v2.mjs`（12 步，新增真题卷草稿→画板答案保存+审核+重开不重复请求）、`scripts/e2e-mobile.mjs`（仍 23 步，练习画板答案“不保存”分支 + AI 整套卷演算板“保存并审核”+ 识图插件设置）。
- Mock 服务器：支持 `image_url` content 数组和画板审核 prompt 的 JSON 回复；断言请求里包含 `data:image/jpeg;base64,`。

## 4. 验证

- **Vitest：11 文件 54 项通过**（新增 3 项：未配置识图插件拒绝、插件请求携带 image data URL 并持久化/读取、阿里 qwen 地址规范化后 `enable_thinking:false`）。
- **桌面主 E2E 34 步通过**（原 33 + 新“画板答案”一步）：设置页保存识图插件并测试连接；首次点“不保存”后 `getBoardAnswerReview` 仍 null 且 mock board review 请求数 0；再点保存并 AI 审核 → 返回“式子正确/等价无穷小替换/式子成立”，记录含 `verdict=correct/isCorrectExpression=true` 和 JPEG 图片；关闭后按钮变为“查看画板答案审核”。0 pageerror/console.error。
- **桌面 v2 E2E 12 步通过**：真题卷授权导入 → 演算板写字 → “📤 画板答案” → 保存并 AI 审核 → 显示“式子正确/等式成立” → 关闭后重新打开仍显示结果且 `mockBoardReviewCalls` 仍为 1（不重复请求）→ 继续原交卷/AI解析/存档流程。
- **手机 Edge E2E 23 步通过**：
  - 练习首题画板落笔后点“提交画板答案” → 看到保存/不保存弹窗 → 点“不保存” → `getBoardReviews()` 无记录、`mockBoardReviewRequests === 0`；
  - 配置识图插件（Base URL mock-ai、model mock-vision，留空 Key 沿用主模型 Key）并测试连接成功；
  - AI 整套卷数学卷演算板写字 → “提交画板答案” → 保存并审核 → 显示“式子正确/等式成立”，记录 `verdict=correct/isCorrectExpression=true`、JPEG 图片非空；关闭后按钮显示“查看画板审核”；截图 `artifacts/screenshots/29-mobile-board-answer-review.png`；
  - 旧 22 个流程全部通过，0 pageerror/console.error。
- 打包版冒烟通过（5030 题）；APK **20044** / SW **r28** apksigner verify 通过；APK/PWA 内确认含 `boardVisionConfig`、`practice-board-answer`、`exam-board-answer`、`boardAnswerDialogHtml`、`getBoardReviews`、`practice-tip-formula`、横屏 CSS 与 r28。
- 未使用真实视觉 Key 实测：E2E 与单测均为本地 Mock；真实模型可能识别错误/返回格式不同，UI 会给出错误与重试。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,096,389 B | `9BB64655ABD52216FC38B44537D64DF7AC2B8073E02FCDDE19A6E65329EF1F6A` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20044**，SW r28） | 126,301,736 B | `3B8CEEBE7574121B58F6AC3692DBA6DAB18135E00880D36C7A0EF58338A0B6B8` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r28） | 122,882,258 B | `C259FFCCA7E27EF660FB24DCA10037EA3214A17C762F2F44D6E841C9295444DF` |

日志：`artifacts/e2e-desktop-board-ai.log`、`artifacts/e2e-v2-board-ai.log`、`artifacts/e2e-mobile-board-ai.log`、`artifacts/vitest-board-ai-full.log`、`artifacts/apk-verify-board-ai.log`、`artifacts/smoke-packaged-board-ai.log`。
