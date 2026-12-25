# 30 手机 JSON → 桌面 SQLite 反向合并（2026-12-24）

> 上一轮（27 号文档）只做了桌面 SQLite → 手机 JSON 的单向导出，桌面上还写着“反向导入未实现”。本轮补上手机 JSON 快照 → 桌面 SQLite 的**部分字段反向合并**：收藏、未解决错题、复习计划。仍不是完整双向同步，也不导入手机统计/考试历史/AI 记录/自定义题/画板/单词。

## 1. 新增入口

- 桌面“学习工具 → 云同步”新增 **“导入手机 JSON 快照（手机 → 桌面，反向合并）”** 区块：
  - `<input type="file" accept=".json,application/json" aria-label="选择手机 JSON 快照文件">`；
  - 选择手机“本地备份”导出的 `json` 文件后，渲染进程读文本 → `window.studyApi.importMobileSnapshotJson(text)`；
  - 成功显示 `已合并：收藏 +N（已有 M），错题 +N（已有 M），复习计划 N 条；未知题号跳过 N，无效记录 N。未导入：…`；
  - 导入后 `emit('changed')` 刷新应用外壳数据；CloudSyncPanel 也在此轮获得 `changed` 事件（ToolsView 转发给 App）。
- IPC：`app:mobile-snapshot-import` → `StudyRepository.importMobileSnapshotJson(json)`。
- Preload / 类型：`StudyApi.importMobileSnapshotJson(json): Promise<MobileSnapshotImportSummary>`。

## 2. 合并语义（严格边界）

- 仅接受 `app === 'zhisheng-mobile'` 且含 `study` 对象的 JSON；其他 JSON / 非法 JSON 抛 `INVALID_SNAPSHOT`。主进程限制文本 ≤ 20,000,000 字符。
- 在一个 SQLite transaction 中逐项合并（任何异常整体回滚）：
  - **收藏** `study.favorites`：存在题目 → `INSERT OR IGNORE bookmarks`；报告新增/已有；重复导入幂等。
  - **错题** `study.wrong`：存在题目 → `wrong_questions` upsert，清零 `resolved_at`（重新打开错误状态）、更新 `last_wrong_at`；不伪造次数、不覆盖已有记录；报告新增/已有。
  - **复习计划** `study.review`：存在题目且有有限正的 `interval` / `dueAt` → `review_schedules` upsert。`dueAt` 毫秒转 ISO；`interval_days` 取整数 1–3650；`step_index` 按 interval 落到桌面 6 档（1→0，2→1，4→2，7→3，15→4，≥30→5），因为手机 level 0–4 与桌面 6 档不完全同构；ease 新插入默认 2.5，已有记录不覆盖；已有 `last_reviewed_at/last_result` 保留。
  - 未知题号跳过并计入 `skippedUnknownQuestions`；坏 review 记录计入 `skippedInvalid`。
- **明确不导入**（`ignoredFields` 会列出当前手机快照里存在的）：`stats`、`subjectStats`、`daily`、`examHistory`、`aiGrades`、`aiPapers`、`userQuestions`、`tipFavorites`、`boardDoc`、`session`、`exam`、`examSetup`。原因：没有对应答题明细/AI 记录/题目实体，不能凭空造统计或考试；桌面单词进度在 localStorage，也不在室内。
- **不删除**桌面已有收藏/错题/复习；**不覆盖**已有题目或答题明细；不是实时同步，也没有冲突合并策略（手机错题导入会把已解决错题重新打开，复习计划以手机为准，收藏取并集）。

## 3. 测试

- `tests/mobile-snapshot.test.ts` 从 1 项扩到 **2 项**：
  - 原有导出测试（含无 API Key）保持通过；
  - 新增反向测试：源库答题/错题/收藏/复习 → 导出 → 新空桌面库导入 → 断言 1 收藏新增、1 错题新增、1 复习 upsert、跳过 0，`listFavoriteQuestions`/`listWrongQuestions`/`getReviewSummary` 可见；再次导入时 favoritesAdded=0、favoritesExisting=1、wrongAdded=0、wrongExisting=1；坏 JSON 与非 `zhisheng-mobile` JSON 抛错。
- **Vitest：10 文件 49 项通过**（原 48 + 新 1）。
- 桌面 v2 E2E **12 步通过**：在“云同步”导出后，写一个合成手机快照文件（favorites=`math-01`、wrong=`math-02`、review math-02、stats=987/654），通过文件 input 导入，等待“已合并：收藏 +1”消息；再用 `getMobileSnapshotJson()` 断言 favorites/wrong/review 已出现，`stats.answered < 987`（手机统计未导入）。日志步数仍 12。
- 主桌面 E2E **32 步通过**；打包版冒烟通过（2130 题）。
- validator 仍 415 条 / 30 章 / 0 errors（本轮未改技巧数据）。

## 4. 仍缺 / 后续

- 桌面 SQLite → 手机 JSON 导出仍只含基础字段；现在两个方向都可走，但仍是**部分字段、手动、单向合并**，不是 SQLite/JSON 全量双向同步。
- 手机统计、每日记录、考试历史没有导入桌面（桌面统计基于 attempt_items，不可从聚合数字重建）；AI 批改/试卷、自定义题、画板、单词未导入。
- 反向导入的复习 `step_index` 是按 interval 的近似重排；导入后复习时间表以手机 `dueAt` 为准。
- 桌面完整画板高级功能（压感、LaTeX 文字、截图、套索、50–300% 缩放、矢量 PDF、按题绑定）仍未补齐。

## 5. 本轮产物（重打包桌面）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（含反向导入） | 242,568,838 B | `7538E5CE35DDC40CD1274E65E4B9CFA5FEBC0A0DC5DB749ED85B4CF6AB266570` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（未改，20026 / 415 条） | 125,225,352 B | `38E0BBA76F731D91843A4701166E3819B509B8BEC4184738F6A7C2FB34FE83D6` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（未改） | 121,792,621 B | `11E2BA9CDADBA204FF4583A9CD841A29ECA1516A3D4F771A7080830551F3324E` |

日志：`artifacts/vitest-mobile-snapshot-reverse-all.log`、`artifacts/e2e-v2-snapshot-reverse.log`、`artifacts/desktop-build-snapshot-reverse.log`、`artifacts/desktop-package-snapshot-reverse.log`、`artifacts/smoke-packaged-snapshot-reverse.log`、`artifacts/e2e-snapshot-reverse.log`。
