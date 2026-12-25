# 54 多选题计分规则：少选得 1 分、错选 0 分、全对满分

> 最新一轮为 [56 号文档](56-add-200-per-chapter.md)：每章+200独立题（题库→8438，bankVersion3.0.0，APK20052/SWr36）；多选计分规则继续生效。

> 后续 [55 号文档](55-learning-progress-and-math-chapter-split.md) 增加了学习进度与数学章节拆分；最新包/哈希见 55 号与 20 号文档第 3 节。


## 1. 规则

用户要求：“其他科目多选题的规则，选错没分，单选一个且正确一分，全正确满分”。

按山东专升本计算机科目官方指导语“每小题至少有两个选项符合题目要求，少选得1分，错选、多选或未选均不得分”实现：

| 作答情况 | 多选题得分 |
|---|---:|
| 全部选对（与标准答案集合完全一致） | 本题**满分** |
| 少选：只选了部分正确选项，且没有错选（如正确答案 ABC，选 A / AB / AC） | **1 分** |
| 选错：含任一错误选项（如正确答案 ABC，选 ABD / ABCD） | **0 分** |
| 未选 / 未作答 | 0 分 |
| 单选、判断、填空 | 保持原规则：全对得本题满分，否则 0 分 |

- “少选”按**所选选项全部正确且未选全**判定；不要求只选一个，选对 2 个但不全也属于少选，仍得 1 分。
- 适用：**所有科目的多选题**（数学/英语/计算机/语文）的所有考试场景：
  - 桌面“模拟考试”（原创模拟卷 / 智能组卷 / 限时训练），题量等权，满分 100；每题满分 = `100 / 题量`，少选得 `min(1, 每题满分)` 分。
  - 桌面/手机“真题卷 / AI 原创仿真卷”：每题按试卷 `score` 满分，少选得 `min(1, score)` 分（计算机 AI 仿真卷多选为 2 分/题）。
- 章节练习没有分数，仍按“全对”显示正确/错误与维护错题本；本次改的是考试计分。
- 等价说法：少选 = 非空真子集且无错项；全对 = 与标准答案集合相等；其余 0 分。

## 2. 代码改动

1. `src/shared/grading.ts`：新增 `isPartialMultipleChoice(answer, expected)`（非空、无错项、未选全）。
2. `src/main/repository.ts` `examResultFor`：
   - 查询 `q.type / q.answer_json / i.answer_json`，逐题计算全对/少选；
   - `ExamResult` 与 `ExamSubjectResult` 新增 `partial` 计数；总分 = 全对题数 × 每题满分 + 少选题数 × 1（等权封顶）。
   - `is_correct` 仍只表示全对（题库/错题/统计标准不变）；分数不再简单等于“全对题数/总题数”。
3. `src/shared/types.ts`：`ExamResult.partial`、`ExamSubjectResult.partial`、`RealPaperResult.objectivePartial?`。
4. `src/shared/realPaper.ts` `gradeRealPaperObjective`：新增 `objectivePartial`；多选题少选加 `min(1, question.score)`，全对加满分，错选 0。
5. 桌面 UI：
   - `PracticeView.vue` 考试结果增加“少选得分”计数、各科少选题数，说明文字写明多选题规则；
   - `RealPaperView.vue` 结果总分说明显示“另有 N 题少选得 1 分”，逐题判定显示“正确 / 少选得1分 / 错误/未作答”，新增 `.judge.partial` 样式。
   - `ExamCenterView.vue` / `SettingsModal.vue` 文案同步。
6. 手机 `mobile/app.js` + `styles.css`：
   - `multipleChoicePartial()`；AI 仿真卷/真题卷客观题 partial += 1、加 1 分；模拟考试按 `min(1, 100/题量)` 计入少选分；
   - 成绩单显示“少选得1分 N 题”，每题显示“少选得1分”，新增 partial 样式。
7. 测试回归：
   - `tests/board-and-grading.test.ts`：`isPartialMultipleChoice` 边界（只选一个/两个正确、全选、含错项、空选）。
   - `tests/real-paper.test.ts`：授权卷 q2 只选 A → `objectivePartial=1, objectiveScore=1`；含错误选项 → 0；全对 → 3 分。
   - `tests/repository.test.ts`：计算机难度3共34题（其中14道多选）——全对1题、少选1题、错选1题 → `correct=1, partial=1, score=3.9`（100/34 + 1 = 3.941 → 3.9）。
   - 打包版冒烟：直接调用 `startExamAttempt(computer, 难度3, 34题)`，提交全对/少选/错选，`finishExamAttempt` 返回 `correct=1, partial=1, score=3.9`，通过。

## 3. 验证

- Vitest：**12 文件 65 项通过**（`artifacts/vitest-scoring.log`）。
- 桌面主 E2E：**34 步通过**（`artifacts/e2e-desktop-scoring.log`）。
- v2 E2E：**12 步通过**（`artifacts/e2e-v2-scoring.log`）。
- 手机 E2E：**23 步通过**（`artifacts/e2e-mobile-scoring.log`）。
- 打包版冒烟：**通过**（`artifacts/smoke-packaged-scoring.log`，含多选 3.9 分回归）。
- APK **20050** / SW **r34**；APK 内 `sw.js` 为 r34，题库仍 2224 / bankVersion 2.2.0 / 数学0判断。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,605,666 B | `48F6719BB42A173F5D2D0A8741FC19E24CFE51CF5B9B64D80FE2E0FA0E8C2459` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20050**，SW r34） | 125,394,021 B | `C4564772EAB43C20962EDC06D72259CD9EC1E30A7D43FE949FFCB385189F1050` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r34） | 121,965,754 B | `72857689D5A5E0168196A666B5CFC0CF69767524874531CF07826457E9FD6A08` |

日志：`artifacts/vitest-scoring.log`、`artifacts/e2e-desktop-scoring.log`、`artifacts/e2e-v2-scoring.log`、`artifacts/e2e-mobile-scoring.log`、`artifacts/smoke-packaged-scoring.log`。
