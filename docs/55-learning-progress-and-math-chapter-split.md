# 55 学习进度（每科自选章节）+ 拆分数学“函数 / 极限 / 连续”

> 后续 [56 号文档](56-add-200-per-chapter.md) 已按用户确认给 31 章各 +200 道独立原创题（+6200，题库 2238→8438，bankVersion 3.0.0，APK 20052/SW r36）。本文件保留当时的 2238/bankVersion2.3.0/20051/r35 构建记录为历史。

## 1. 用户要求

> 设置每个科目的学习进度，把函数、极限、连续这几个分开，然后自己选择学习的进度，练习、试卷的题从进度里面出。

已实现：

- 设置 → **学习进度**：四科分别勾选要学的章节；四科至少保留一个章节才能保存。
- 数学原合并章节 **“函数、极限与连续”** 拆成三个独立章节：**函数 / 极限 / 连续**。
- **章节练习**只显示/只允许进度勾选的章节；**原创模拟卷 / 智能组卷 / 限时训练**只从各科进度勾选章节中抽题。
- 进度持久化（桌面 SQLite `app_settings.learning_progress`；手机 `localStorage`），重开保留。
- 真题原卷、AI 整套仿真卷、错题重练、收藏练习、间隔复习是固定卷/专项池，不按进度过滤；本次口径是“章节练习 + 组卷考试”。

## 2. 数学章节拆分

旧章节 80 道（清洗后、补题前）按知识点拆分：

| 新章节 | 原 80 道中的题数 | 补题 | 现有题数 |
|---|---:|---:|---:|
| 函数 | 16（斜渐近线 12 + 函数值 4） | +9（定义域/函数值/复合/奇偶/反函数） | **25** |
| 极限 | 44（等价无穷小/重要极限/约分/有理分式等） | 0 | **44** |
| 连续 | 20（连续性待定常数/间断点类型/连续定义） | +5（连续条件/可去/跳跃/无穷间断点/连续定义） | **25** |

- 新补 14 道均为难度1独立原创题（`math-split-001…014`，7 单选+2 填空给函数，4 单选+1 填空给连续），题干不出现“母题/原题”，数学仍 0 判断题。
- 题库总量 **2224 → 2238**：数学 **599 → 613**、英语 505、计算机 615、语文 505；题型：单选 1438、多选 204、判断 207、填空 389；数学难度1 **127 → 141**；数学章节 7 → 9；章节总数 29 → 31。
- `bankVersion 2.2.0 → 2.3.0`；`removedQuestionIds` 仍 2911。
- 旧合并章节名在所有 math 种子文件中改写；新补题写回 `data/seed/math.json`；脚本 `scripts/split-math-chapters.py`、`scripts/add-math-split-questions.py` 保留。
- 技巧库 428 条/30 章的既有分组不变（数学仍按“函数、极限与连续”归类）；题目小技巧映射将新章节视为旧合并章节的别名，原 math-01/math-26/math-36/math-46/math-48 映射与公式速查 `tip-math-294` 保留。
- `getOverview` 数学章节按“函数、极限、连续、导数与微分、积分学… ”顺序展示；手机章节列表同样按此顺序。

## 3. 学习进度实现

### 3.1 数据与后端

- `src/shared/types.ts`：`LearningProgress = Record<SubjectCode, string[]>`；`AppOverview.learningProgress`；`StudyApi.saveLearningProgress`。
- `src/main/repository.ts`：
  - `getLearningProgress()`：默认本科目全部有 approved 题的章节；保存值按当前有效章节过滤；兼容旧“函数、极限与连续” → 自动展开为函数/极限/连续。
  - `saveLearningProgress(input)`：校验每科章节必须存在且有 approved 题；至少保留一科一个章节；写入 `app_settings('learning_progress')`；**把不在新进度里的进行中章节 attempt 置为 abandoned**（保留历史），下次进入重新抽题。
  - `startChapterAttempt`：有 approved 题的章节若不在进度内，抛 `CHAPTER_NOT_IN_PROGRESS`（空草稿章节仍按原逻辑 `NO_QUESTIONS`）。
  - `startExamAttempt`：在 subject/difficulty 过滤后再按 `getLearningProgress()` 的章节过滤；不足题时错误信息为“当前学习进度与筛选条件下只有 N 道已审核题…”；四科综合按各科自己的进度过滤。
  - `getOverview` 带出 `learningProgress`，并按新顺序展示数学章节。
- IPC：新增 `app:save-learning-progress`，preload 暴露 `window.studyApi.saveLearningProgress(progress)`。
- 进度保存后前端重新拉取 overview，并让当前练习重新加载；已被后端放弃的旧章节练习不再显示。

### 3.2 桌面 UI

- **设置 → 学习进度**（`SettingsModal.vue` 顶部卡片）：四科标签页；每题章节复选框（显示题数）；“全选本章 / 清空本章 / 保存学习进度”；显示四科已选总题数；保存成功提示。
- **章节选择**（`ChapterPickerModal.vue`）：只列当前进度勾选章节；无进度章节时提示去“设置 → 学习进度”；显示“进度内 X 题”。
- **章节练习**（`PracticeView.vue`）：默认自动开始优先“极限”（若在进度内，否则函数/连续），只从进度内章节开始。
- **模拟考试**（`ExamCenterView.vue`）：页面显示“当前抽题范围：高数 X章/Y题 · …”，带“修改学习进度”按钮直接打开设置；文案说明只从进度抽题。

### 3.3 手机 UI

- `mobile/app.js`：`state.progress`（localStorage）；`currentProgress()/progressChaptersFor()`；旧合并章节自动迁移。
- **我的 → 学习进度**：四科标签（显示已选/总章数）；章节复选框（题数）；全选/清空/保存；已选总题数与保存提示；保存时清理不在进度内的 `state.session`。
- 首页章节下拉只列进度章节；`startExam` 只从进度章节抽题（进度为空时提示去“我的 → 学习进度”）。
- 手机章节顺序同样按“函数/极限/连续/导数与微分…”展示。

## 4. 验证

- Vitest：**12 文件 66 项通过**（`artifacts/vitest-progress.log`）：
  - 新增“学习进度：按科目勾选章节；章节练习/模拟卷只从进度出题，重开后仍保留”：
    - 默认数学进度=9章（函数/极限/连续/…）；
    - 保存 math=['函数'] 后，进行中的“极限”attempt 被 abandoned，`startChapterAttempt('math','极限')` → `CHAPTER_NOT_IN_PROGRESS`；
    - “函数”章节练习 25 题；“函数”模拟卷 25 题全部属于函数；26 题报 `EXAM_NOT_ENOUGH_QUESTIONS`；
    - 保存数学=['极限']、英语=['词汇与语法'] 后重开 DB 仍保留；四科综合 10 题只含这两章；不存在章节拒绝。
  - 之前 65 项（含多选计分、25题数学入门、旧库迁移、清洗/数学无判断题）全部继续通过。
- 桌面主 E2E：**34 步通过**（`artifacts/e2e-desktop-progress.log`）：初始 2238 → 最终 2241；首题从“极限”math-01 开始（44 题）；错题/收藏改为同章的 math-12（替代拆到“连续”的 math-08）；其余画板/识图/录题/重启等通过。
- v2 E2E：**12 步通过**（`artifacts/e2e-v2-progress.log`）。
- 手机 E2E：**23 步通过**（`artifacts/e2e-mobile-progress.log`）：总题 2238；数学“极限”章节 44 题全题集；技巧库仍选“函数、极限与连续”132 条并按类型两框展示。
- 额外 UI 检查：
  - 桌面：`artifacts/check-progress-ui.mjs` → `PROGRESS_UI_PASS`（`artifacts/progress-ui-check.log`）：设置页把数学只留“函数”→ 保存 → API 进度 `["函数"]` → 当前练习 25 题且章节只有函数 → 章节选择器只显示“函数”。
  - 手机：`artifacts/check-mobile-progress.mjs` → `MOBILE_PROGRESS_UI_PASS`（`artifacts/mobile-progress-ui-check.log`）：我的页只留“函数”保存 → 首页章节下拉只有“函数（25 题）” → 章节练习 25 题纯函数 → 模拟考试 20 题纯函数。
- 打包版冒烟：**通过**（`artifacts/smoke-packaged-progress.log`）：approved 2238、数学难度1 141、数学入门 25题可组卷、计算机难度3 34题多选计分 score=3.9。
- APK **20051** / SW **r35** 签名与内容验证通过。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,608,871 B | `E4535084741045A550F85D7F29D99211E72C090D2FD3A569E2BBB616562A8499` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20051**，SW r35） | 125,398,121 B | `11E24D2A9734434F1C65BD3FC83A5A27F9D55669363CE450E62D2DC213BF19EF` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r35） | 121,970,193 B | `31826CE101BAE1DE2F23260D961D27CD3E9FCE68E79CD838880222234013772C` |

日志：`artifacts/vitest-progress.log`、`artifacts/e2e-desktop-progress.log`、`artifacts/e2e-v2-progress.log`、`artifacts/e2e-mobile-progress.log`、`artifacts/smoke-packaged-progress.log`、`artifacts/qbank-validation-progress.log`、`artifacts/progress-ui-check.log`、`artifacts/mobile-progress-ui-check.log`。
