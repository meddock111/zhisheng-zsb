# 57 画板审核正确自动过关 + 填空数学符号键盘 + 鼠标书写优化

> 后续 [58 号文档](58-add-user-limit-question-and-10-similar.md) 新增用户截图极限题+10道同类题（题库8449，bankVersion3.1.0，APK20054/SWr38）。

## 1. 用户反馈（附截图）

> 你这个画板审核完，题没有直接过啊，优化一下；还有填空一些字母键盘打不出来，在旁边放个按钮，什么 derta、阿尔法、ln 什么奇奇怪怪的弄进去；还有电脑鼠标操控画板有点难写字，优化一下。

截图显示：AI 画板答案审核已给出“式子正确 / 置信度 95%”，但题目仍“已完成 0 / 25”，填空答案为空，需要手动再作答提交。

## 2. 本次修改

### 2.1 画板审核判定正确 → 自动提交本题（桌面 + 手机）

**桌面 `PracticeView.vue` + `BoardAnswerModal.vue`**

- 当 AI 审核返回 `verdict === 'correct'` 且 `isCorrectExpression !== false` 时：
  - 把本题标准答案（`question.answer`，按题型 clone）作为作答，走正常 `submitAnswer` 服务端判分/入库流程（不是前端伪造“已完成”）；
  - 自动调用 `submitCurrent()`：保存草稿、提交答案、服务端判分、写入统计/错题本/完成数，并自动切到解析面板；
  - 审核弹窗保持打开，顶部显示绿色提示 **“✅ AI 判定正确，已自动提交本题并计为回答正确”**（`data-testid="board-answer-auto-ok"`），底部主按钮变为“查看解析”；关闭后题目已是“已完成 1/N”、结果条“回答正确”。
  - 画板审核记录仍保存，可再次打开“画板审核”查看。
- `partial / incorrect / unclear`：只保存审核记录、**不自动提交、不改答案与成绩**，仍可“重新提交当前画板”后再次审核。
- 审核弹窗说明增加：“审核判定 correct 会自动把本题提交并计为回答正确，不用再手动输入答案或按提交”。
- 若自动提交过程中服务端保存/校验失败：不把题目标记完成，保留审核弹窗和已填答案，由用户重试或手动提交；不会出现“提示已通过但没入库”的假成功。

**手机 `mobile/app.js`**

- `autoCompleteBoardAnswer(dialog)`：
  - 章节练习（`scope=practice`）：把当前题目的标准答案写入 `state.session.results`，`recordAnswer` 记统计/错题/复习状态，关闭弹窗即显示“回答正确”和解析；
  - 数学真题卷/原创仿真卷的演算板（`scope=paper`）：把该题作答自动设为标准答案（进入 `exam.answers`），后续交卷自动判分；弹窗显示绿色自动提交提示，关闭后按钮变为“查看画板审核”；
  - 主观题或非当前题不自动完成，避免误判。
- 同样只在 `verdict === 'correct' && isCorrectExpression !== false` 时触发。

### 2.2 填空题数学符号键盘（桌面 + 手机）

**桌面 `QuestionPanel.vue`**

- 数学填空题输入框右侧新增 **“Σ 数学符号”** 按钮（`data-testid="fill-symbol-toggle"`）；点开后在输入框下方展开符号面板（`data-testid="fill-symbol-palette"`）。
- 希腊字母（带小字名称）：α alpha、β beta、γ gamma、**δ delta（derta）**、Δ Delta、ε epsilon、θ theta、λ lambda、μ mu、π pi、ρ rho、σ sigma、φ phi、ω omega、Ω Omega、∞ 无穷。
- 函数/运算/集合：ln、log、lim、sin、cos、tan、√、x²、eˣ、π、±、≤、≥、≠、≈、→、⇒、∑、∫、∈、∪、∩、°、1/2。
- 点击符号 **插入到答案输入框当前光标/选区位置**；有选中文本时替换选区；插入后自动聚焦并恢复光标到符号后。可连续点多个符号（如 δ、ln 再键入 x → `δlnx`）。
- 按钮的 `aria-label`/`title` 含中文/英文名称，桌面悬停即可看到“δ（delta，常写作 derta）”“α（阿尔法 alpha）”“ln（自然对数）”等。
- 只在 `fill_blank` 显示；提交锁定后隐藏，不改变原有 Enter 提交/题型规则。

**手机 `mobile/app.js` + `styles.css`**

- 数学填空题输入框右侧新增 **“ƒx 数学符号”** 按钮（`data-action="toggle-fill-symbols"`），点击展开/收起 `#fill-symbol-palette`；不触发整页渲染，因此不会冲掉已输入的答案。
- 同一套希腊字母（含 δ/delta、Δ、α/alpha、β、γ、θ、λ、μ、π、σ、φ、ω、Ω、∞）与 ln/log/lim/sin/cos/tan/√/x²/eˣ/±/≤/≥/≠/≈/→/⇒/∑/∫/∈/∪/∩/°/1/2。
- 手机端按钮的小字名称可见（delta/alpha 等）；点击直接插入到 `#fill-answer` 当前光标/选区，保持焦点和光标位置。
- 章节练习与模拟/真题卷的数学填空题都可用；非数学填空/主观题/已提交锁定不显示。

### 2.3 电脑鼠标在画板上写字优化

**`WhiteboardCanvas.vue`**

- 新增 **“鼠标平滑·开/关”** 按钮（`data-testid="mouse-smoothing-toggle"`，默认开启；`aria-pressed` 同步）：
  - 鼠标书写时对采样点做**速度自适应指数防抖**：慢写时平滑系数小、重点消除手抖；快速移动时系数增大、保持跟手；只作用于 `pointerType === 'mouse'`，笔/触屏原采样不变。
  - 鼠标抬起时补入最后一个真实点，笔画收尾不“悬空”；鼠标笔迹采样间距从 0.55px 降到 0.34px，点数更密。
  - 按钮可一键关闭为“完全跟手”，满足不同鼠标/习惯；空画板提示会显示“鼠标平滑已开启/已关闭”。
- **`lib/boardRender.ts`**：
  - 高亮/橡皮的 `tracePath` 改为经过中点的二次曲线；
  - 钢笔/铅笔的变宽笔画从逐段直线改为逐段二次曲线（控制点为采样点，端点为相邻中点），鼠标/触屏稀疏采样下也减少折线感；
  - 预览与落库后的最终笔迹使用同一套渲染，所见即所得。
- 原有的笔/高亮/橡皮、压感、撤销/重做、提交锁定、导出、画板答案审核等能力不变；画板数据格式/旧笔迹兼容（仍是 points 数组）。

## 3. 验证

- Vitest：**12 文件 66 项通过**（`artifacts/vitest-ui-fix.log`）；原有 8438 题题库/学习进度/多选计分/题序等回归全部通过。
- 主桌面 E2E：**34 步通过**（`artifacts/e2e-desktop-ui-fix.log`）：
  - 画板“保存并 AI 审核”→ Mock 返回“式子正确”→ 断言 `board-answer-auto-ok` 出现、math-01 `submittedAt` 非空且 `isCorrect=true`、解析面板自动打开“回答正确”；关闭后“查看画板答案审核”仍可见；不再需要手选 A/按 Enter；
  - 其余画板/撤销重做/录题/备份/重启/学习进度等通过。
- v2 E2E：**12 步通过**（`artifacts/e2e-v2-ui-fix.log`）。
- 手机 E2E：**23 步通过**（`artifacts/e2e-mobile-ui-fix.log`）：真题卷画板审核 correct 后断言 `exam.answers[id]` 自动填入标准答案并显示自动过关提示；原有 21 题仿真卷分数/解析/其他功能不变。
- 桌面专项 UI 检查：`artifacts/ui-fix-check.log` → `DESKTOP_UI_FIX_PASS`：
  - 鼠标平滑默认开启、可开关；真实鼠标拖动画笔一次，落库 **1 条 stroke / 26 个采样点**；
  - 数学填空题符号键盘：点 δ、ln、键入 x → `δlnx`；选区 `a|b` 点 α → `αb`（替换选区）。
- 手机专项 UI 检查：`artifacts/mobile-ui-fix-check.log` → `MOBILE_UI_FIX_PASS`：
  - 填空题符号键盘点 δ、ln、键入 x → `δlnx`；
  - Mock AI 返回画板 `verdict=correct` → 当前题 `state.session.results['math-easy-007'] = {answer:'6', isCorrect:true}`，统计 answered=1/correct=1，关闭后显示“回答正确”反馈。
- 打包版冒烟：**PASS**（`artifacts/smoke-packaged-ui-fix.log`）：approved 8438、数学难度1 141、25题入门卷、多选 score=3.9。
- APK：`versionCode 20053`、SW `r37`、bankVersion 3.0.0/8438；`apksigner verify` 通过；APK/PWA 内 `app.js` 均含 `autoCompleteBoardAnswer`、`board-answer-auto-ok`、`fill-symbol-palette`、`toggle-fill-symbols`；APK 与 PWA zip 均含 r37。

## 4. 本轮产物（覆盖 release 三包）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,464,539 B | `B693B89E0214A5A17A6ADFCED94E1D64A0A52633B4101CDD5507C35269870257` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20053**，SW r37） | 126,851,443 B | `4C3F354BE8675C9E316706EECD25EA3F7D8BF0EA4994CD4E9BE4A83BBBA33111` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r37） | 123,426,219 B | `F1E7BEF389D4A6F26C40E47850177AEBCEF1FB8CEBE560415C9827F3687FB2EB` |

日志：`artifacts/vitest-ui-fix.log`、`artifacts/e2e-desktop-ui-fix.log`、`artifacts/e2e-v2-ui-fix.log`、`artifacts/e2e-mobile-ui-fix.log`、`artifacts/smoke-packaged-ui-fix.log`、`artifacts/ui-fix-check.log`、`artifacts/mobile-ui-fix-check.log`、`artifacts/apk-verify-ui-fix.log`。
