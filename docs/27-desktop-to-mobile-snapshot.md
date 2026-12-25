# 27 桌面 SQLite → 手机 JSON 学习快照（单向导出，2026-12-24）

> **后续更新**：之后补上了反向合并（手机 JSON → 桌面 SQLite 的收藏/错题/复习计划），见 [30 号文档](30-mobile-to-desktop-snapshot-import.md)。原文“反向导入仍未实现”是当时口径。

> 此前手机是 localStorage JSON 快照，桌面是 SQLite `.db` 备份，两者不能直接互读；文档把这项列为“仍未对齐：SQLite/JSON 快照互操作”。本轮先完成 **桌面 SQLite → 手机 JSON** 的单向导出，手机现有“学习工具 → 从下方 JSON 恢复”即可导入；反向导入（手机 JSON → 桌面 SQLite）仍未实现。

## 1. 实现

### 桌面主进程 / Repository

- `StudyRepository.getMobileSnapshotJson(): string` 从 SQLite 只读查询并生成 `{ app:'zhisheng-mobile', version:1, exportedAt, source:{platform:'desktop-sqlite',schemaVersion}, study:{...} }`。
- 映射字段：
  - `wrong`：`wrong_questions` 中 `resolved_at IS NULL` 的题目 id（按创建时间）
  - `favorites`：`bookmarks` 的题目 id
  - `stats`：`getStudyStats()` 的累计 `totalAnswered/totalCorrect`
  - `subjectStats`：四科 `{answered,correct}`（由 `getStudyStats().subjects` 映射）
  - `review`：`review_schedules` → `{[questionId]:{level: min(4, step_index), interval: interval_days, dueAt: Date.parse(due_at)}}`（与手机 review 记录结构一致）
  - `daily`：`getStudyStats().daily`（近 14 天）→ `{date:{answered,correct}}`
  - `examHistory`：`recentExams`（最近 10 场）→ 手机 examHistory 形状（`id:'desktop-'+attemptId`、`at`、`title`、`total/answered/correct/score` 等）
  - `examSetup` 默认 `{subject:'all',count:10,minutes:30}`；`session/exam:null`
  - `aiGrades/aiPapers/userQuestions:[]`；`boardDoc:emptyBoard('grid')`（空画板）
- **不包含**：API Key、AI 批改/试卷、自定义题、单词进度、画板内容。
- 安全：读取只生成 JSON 字符串；不含 `apiKey/sk-`；新测试断言 `JSON.stringify(snapshot)` 不含 `apiKey|deepseek|sk-`。

### IPC / Preload / Renderer

- `src/shared/ipc.ts` 新增 `mobileSnapshot: 'app:mobile-snapshot-json'`。
- `src/main/ipc.ts` 注册 `handle(C.mobileSnapshot, () => repo.getMobileSnapshotJson())`。
- `src/preload/index.ts` 暴露 `getMobileSnapshotJson()`。
- `src/shared/types.ts` 的 `StudyApi` 增加 `getMobileSnapshotJson(): Promise<string>`。
- 桌面“学习工具 → 云同步”面板新增 **“生成手机 JSON 快照”** 按钮：
  - 调 `window.studyApi.getMobileSnapshotJson()` → 浏览器 Blob 下载 `zhisheng-mobile-study-latest.json`；
  - 成功后显示提示（错题/收藏/统计/复习/近期考试历史）；
  - 新增“手机端快照（SQLite → JSON）”提示块：说明“手机用学习工具 → 从下方 JSON 恢复导入（会覆盖手机这些基础数据）”，并注明不含 API Key/单词进度/AI/自定义题/画板，反向导入尚未实现。

## 2. 导入手机时的行为

- 把下载的 `zhisheng-mobile-study-latest.json` 全文粘贴到手机“学习工具 → 本地备份/恢复”的文本框 → 点“从下方 JSON 恢复” → 确认覆盖 → 手机 `normalizeBoardState` 后重建题库。
- 手机 `restoreStudyBackup()` 读取 `data.study`；有 `study` 字段时会把 `wrong/favorites/stats/subjectStats/review/daily/examHistory` 等按快照覆盖。`data.words` 不存在时**不覆盖**手机已有的单词进度（`wordState` 保持不变）。
- 本快照不含 API Key，也不会改动手机已保存的 AI Key。
- 手机端恢复前的 confirm 弹窗仍会出现；本次未改手机代码（只复用既有恢复入口）。

## 3. 本轮测试

| 检查 | 结果 |
|---|---|
| 新 `tests/mobile-snapshot.test.ts` | **1 项通过**：建库→开章节→答对 1 题、答错 1 题、收藏 1 题 → 导出解析：`app/version`、wrong 含错题、favorites 含收藏、`stats={answered:2,correct:1}`、`subjectStats.math`、`daily` 合计 2/1、review 对错题含 `level 0/interval 1/dueAt number`、examHistory []、无 API Key |
| Vitest | **10 文件 48 项通过**（之前 47 + 新 1） |
| 桌面 v2 E2E | **12 步（日志步数不变）通过**：新增断言在“AI 批改”之后切到云同步，等待按钮可用，`window.studyApi.getMobileSnapshotJson()` 返回 `app=zhisheng-mobile`、version 1、wrong/favorites 数组、数字 stats、subjectStats、daily、`boardDoc.schemaVersion=1`、无 `apiKey/sk-e2e`；点按钮等待 `.cloud-message` “已生成手机 JSON 快照” |
| 桌面主 E2E | **32 步通过** |
| 桌面构建 / 打包冒烟 | electron-vite build 成功；打包版冒烟通过（2130 题） |
| 技巧校验 | 本轮未改技巧数据，仍 367 条 / 30 章 / 0 errors（上轮通过） |
| 手机 E2E | 本轮未改手机代码，上一轮 23 步通过（画板增强）仍为当前手机包 |

## 4. 仍缺 / 边界

- **反向导入（手机 JSON → 桌面 SQLite）未做**；桌面 SQLite 快照仍不能直接由手机读取，手机 JSON 也仍不能直接覆盖桌面库。
- 导出是**单程、覆盖式**：手机恢复会覆盖手机现有错题/收藏/统计/复习/近期考试，不合并冲突；不是实时同步。
- 不导出：AI 批改记录、AI 试卷、自定义题、单词进度、画板、真实答题明细；因此不是完整桌面备份。
- 考试历史只有最近 10 场，`elapsedSeconds` 记为 0；复习 `level` 由桌面 `step_index` 截断到 0–4，与手机 2/4/7/15/30 步映射为近似。
- 桌面其他画板高级功能（压感、LaTeX、套索、缩放等）仍是手机端未对齐项。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（重打包，含手机 JSON 快照导出） | 242,557,855 B | `CABA55845C6907B165690EC259683D63D9DF7811EF016527D18594D0AF242AF2` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（未改，沿用画板增强版 20024） | 125,213,234 B | `FA9DE3E29672DE357D537BC3802BCA077D85720F4E296C8E2D5855F820C6A0AA` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（未改） | 121,780,492 B | `BEFC379D934B375C0EE73B8EE59EFC63448C6D00C6E2F29158D4BFBD1B4C44C2` |

日志：`artifacts/vitest-mobile-snapshot.log`、`artifacts/e2e-v2-snapshot.log`、`artifacts/e2e-snapshot.log`、`artifacts/desktop-build-snapshot.log`、`artifacts/desktop-package-snapshot.log`、`artifacts/smoke-packaged-snapshot.log`。
