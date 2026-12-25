# 63 选择题逐项辨析：每个选项是什么、为什么选 / 不选

## 1. 用户反馈

> “你像选择题，除了正确选项解析，其他选项也要介绍为什么不选他，他是什么等等。”

此前选择题的解析只有正确项的推导/标准步骤，错误选项只标“不选”，没有逐项说明。本轮给选择题解析新增 **“逐项辨析”**：每个选项单独一条，说明它是什么、是否正确、为什么选或不选；错误选项要点出错因、典型干扰或错误来源。

## 2. 使用效果

在 **章节练习** 提交选择题后，右侧解析面板在“我的作答”之后、AI 错题精讲之前，新增 **02 · OPTION BY OPTION · 逐项辨析**：

- 每个选项显示：选项字母 + 选项内容 + “正确项 / 不选”徽标 + 逐项说明。
- 正确项：为什么符合题干、关键推导/代入/依据。
- 错误项：它是什么、错在哪里、为什么不能选；典型干扰项会指出对应的误算或概念混淆。
- 顶部有总结（正确项 + 主要干扰项）。
- 生成一次后缓存到本机，下次打开同一题不再重复请求；题干/选项/答案修改后 fingerprint 变化，旧缓存自动失效并重新生成。
- 逐项说明由 **知升教研·内置已校对** 或 **AI（当前配置的主模型）** 生成，界面会标注来源、模型和“AI 可能出错，请结合标准步骤核对”。

手机版（APK / PWA）在练习提交后的反馈区同样加入“逐项辨析”卡片，逻辑与桌面一致；缓存存 `localStorage` 的 `state.optionAnalyses`，不进入备份之外的其他数据。

## 3. 内置已校对示例（离线也能看）

本轮已人工校对并内置 **3 道高频题** 的逐项辨析（桌面与手机均内置）：

- `math-01`：$\lim_{x\to0}\frac{1-\cos x}{x\sin3x}$。A 正确；B/C/D 分别指出漏乘分母系数 3、把分母误当成 $x^2$、错误使用 $1-\cos x\sim x^2$ 等典型误算。
- `math-02`：$y=x^2\ln x$ 在 $x=1$ 的导数。B=1 正确；A/C/D 分别指出漏乘积法则项、只对 $x^2$ 求导、把 $2x\ln x$ 在 $x=1$ 处误算成 2 等错误。
- `math-09`（用户截图中的多选题）：A、B、D 与 $x$ 等价；C 的 $1-\cos x\sim\frac{x^2}{2}$ 是比 $x$ 高阶的无穷小，不选；B 用 $\tan x=\frac{\sin x}{\cos x}\to x$ 说明，等等。

用户截图中那道多选题现在直接显示完整逐项辨析，不需要调用 AI。

## 4. 其他选择题如何生成

- 已配置 AI（设置 → AI 接口里有 API Key）时：打开选择题解析会自动调用一次主模型，要求返回 `{summary, items:[{key,content}]}`，**必须覆盖全部选项**；缺少任意选项会报 `AI_RESPONSE_INVALID` 并拒绝缓存；成功后缓存到本机。
- 未配置 AI 时：先显示每个选项的“正确项 / 不选”基础状态，并提示配置 AI；配置后回到该题会再自动尝试，也可点“AI 逐项辨析”按钮。
- 可用“重新生成”强制重试；AI 生成失败会显示错误与重试按钮，不会阻断标准步骤。
- 校验：每题选项数、答案 keys；不改变标准答案；若 AI 发现标准答案可疑，只在 summary 提示“答案可能需核对”，不会自动改答案。
- 桌面后端缓存位置：`app_settings` 的 `choice_option_analysis_v1:<questionId>`，记录含题干指纹 `fingerprint`、items、summary、provider、model、createdAt。
- 手机缓存：`state.optionAnalyses[questionId]`，含同样字段与 fingerprint。
- 新 AI 出题/图片入库题目走同一套机制（按题号在本地题库中读取题干/选项/答案）；无需重新生成题库。

## 5. 实现位置

### 桌面端
- `src/shared/types.ts`：`ChoiceOptionAnalysisItem`、`ChoiceOptionAnalysisRecord`；`StudyApi` 增加 `getChoiceOptionAnalysis` / `generateChoiceOptionAnalysis`。
- `src/main/ai.ts`：`CURATED_CHOICE_ANALYSES`（math-01/02/09 人工校对）；`choiceQuestionFingerprint`；`normalizeChoiceOptionAnalysis`（覆盖全部选项校验）；`getChoiceOptionAnalysis`（读缓存/内置）与 `generateChoiceOptionAnalysis`（AI 逐项辨析 + 缓存）。使用主模型 `requestCompletion`，maxTokens 2400，temperature 0.1。
- `src/main/ipc.ts`、`src/preload/index.ts`、`src/shared/ipc.ts`：新增 `ai:get-choice-option-analysis` / `ai:generate-choice-option-analysis` 通道。
- `src/renderer/src/components/OptionAnalysisPanel.vue`（新）：逐项辨析 UI；加载缓存、已配置 AI 时自动生成、按钮重试、加载/错误态、选项正确/不选徽标、来源说明。
- `src/renderer/src/components/AnalysisPanel.vue`：在“我的作答”后插入逐项辨析，原 02–05 节顺延为 03–06；仅单选/多选显示。

### 手机端
- `mobile/app.js`：`MOBILE_CURATED_OPTION_ANALYSES`（同 3 题）；`choiceOptionFingerprint`、`getStoredOptionAnalysis`、`normalizeMobileOptionAnalysis`、`choiceOptionAnalysisPrompt`、`generateChoiceOptionAnalysis`、`scheduleAutoOptionAnalysis`、`choiceOptionAnalysisHtml`；练习反馈中 `choiceOptionAnalysisHtml(question)`；点击 `option-analysis-generate`。
- `mobile/styles.css`：手机端逐项辨析样式。
- `state.optionAnalyses` 加入默认状态与备份恢复兼容；`loadState` 兼容旧 localStorage；`reset` 清空。

## 6. 验证

- Vitest：**15 文件 78 项通过**（`artifacts/vitest-option-analysis.log`）。新增 `tests/choice-option-analysis.test.ts` 4 项：
  1. math-09 内置逐项辨析：A/B/C/D 全覆盖，C 说明高阶无穷小与 $\frac{x^2}{2}$，不发起网络请求；
  2. 非内置题 math-add-1460：请求 AI，提示包含逐项辨析要求，校验四选项覆盖并缓存；
  3. AI 漏选项：拒绝缓存并报 `AI_RESPONSE_INVALID`；
  4. 非选择题：拒绝并报 `VALIDATION_ERROR`。
- 主桌面 E2E：**35 步通过**（原 34 步 + 新增逐项辨析断言；`artifacts/e2e-desktop-option-analysis.log`）：math-01 作答后 `.option-analysis-row` 数量=4，含“正确项/不选/漏掉分母/典型误算”等，0 pageerror/console.error。
- v2 E2E：**13 步通过**（`artifacts/e2e-v2-option-analysis.log`）；图片入库、真题、AI 出卷等旧流程不受影响；mock 对“逐项辨析”请求返回合法覆盖率结果。
- 手机 PWA E2E：**27 步通过**（原 25 步 + 2 个逐项辨析步骤；`artifacts/e2e-mobile-option-analysis.log`）：
  - math-01（内置已校对）提交后显示 4 个选项逐项说明；
  - 非内置题 `math-add-1460` 提交后自动请求 AI，四选项全部生成并写入 `state.optionAnalyses` 缓存；
  - 原有图片入库、AI、真题、画板、协作、备份等全部继续通过，0 pageerror/console.error。
- 打包冒烟 **PASS**（`artifacts/smoke-packaged-option-analysis.log`，approved 8449、DB real_papers=22）。
- Typecheck 通过（`artifacts/typecheck-option-analysis-wip.log`）。

## 7. 范围说明

- 本轮逐项辨析接入 **章节练习的解析面板**（错题重练/收藏/间隔复习使用同一练习解析，亦覆盖）。真题卷/模拟考的交卷结果页、AI 整套卷结果页有独立的选项标色/标准答案展示，暂未接入“逐项辨析”；如需，可复用同一后端接口按真题题目生成（需另配真题题号/缓存）。
- 内置已校对仅 3 题（math-01/02/09）；其余 5644 道选择题不预先批量调用 AI，避免大量 token 费用；在已配置 AI 的机器上首次打开自动生成并缓存；未配置时仍展示每个选项的正确/不选基础状态与按钮。

## 8. 产物（本轮重新打包）

| 产物 | 版本 | 大小 | SHA-256 |
|---|---|---|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 桌面端（图片入库 + 切页优化 + 技巧库描述修复 + 选择题逐项辨析） | 227,262,265 B | `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk` | APK **20058 / 2.0.0**（图片入库 + 逐项辨析） | 110,630,447 B | `B6F83CF2E27456E7A9899BB2065E9FD758449D1D08777AE5EFB6193B38070C9E` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | SW **r42**（图片入库 + 逐项辨析） | 107,201,993 B | `55F1CF683863FF2AD55EB1451521D675AB2C5DB84B4495C80FD6AF6D404D4721` |

- Android：aapt2 确认 `versionCode='20058'`；apksigner v1/v2 通过；APK 内 `assets/public/app.js` 含 `option-analysis-mobile` / `逐项辨析`；`assets/public/sw.js` 为 r42。
- PWA zip 内 `sw.js` 为 r42、`app.js` 含 `option-analysis-mobile`。
- 截图：`artifacts/screenshots/03-analysis-correct.png`（桌面逐项辨析）、`35-mobile-option-analysis.png`（手机逐项辨析）。
