# 03 SQLite 核心表结构

> **v2.0 当前提示（2026-12-23）**：当前 schema 为 **v4**：v3 新增 `review_schedules`、`exam_sessions`、`ai_grades`（见第 7 节）；v4 新增 `real_papers`、`real_paper_attempts`（见 [12 号文档](12-authorized-real-papers-and-mobile.md)）。当前口径以 [11](11-v2.0-features-and-verification.md)、[12](12-authorized-real-papers-and-mobile.md) 为准。

> **v1.1.0 更新提示（2026-12-23）**：当前 schema 为 **v2**（v1 + migration 2）。新增 `questions.origin`、`ai_generations`、`ai_explanations` 三处；种子升级逻辑与 AI 字段见文末“v1.1.0 / schema v2 增量”及 [10 号文档](10-shandong-2027-and-ai-v1.1.md)。以下 v1 表结构正文保留为历史基线。

## 1. 存储与迁移策略

- 第一版用 Electron 45 自带的 Node `node:sqlite`（`DatabaseSync`），数据库文件为 `<userData>/study.db`。没有 `better-sqlite3` 原生编译依赖，安装包不需要按 Electron ABI 重建，减少 Windows 上编译失败风险。实际 SQLite 文件格式与标准 SQLite 完全兼容，可用 DB Browser for SQLite 等工具只读查看。
- 每个主进程连接启动时执行：`foreign_keys=ON`、`busy_timeout=5000`、`journal_mode=WAL`、`synchronous=FULL`、`wal_autocheckpoint=200`、`temp_store=MEMORY`。
- `schema_migrations(version, name, applied_at)` 记录已应用迁移；脚本 `src/main/migrations.ts` 当前只有版本 1（v1 核心结构）。迁移在事务中执行，失败回滚并关闭连接。
- 所有 SQL 参数化；没有把用户文本拼接进 SQL。JSON 列用于完整保存题目步骤/标签、作答与画板场景，写入/读取都经主进程校验并 JSON 序列化，不对渲染层暴露原始 SQL 权限。
- 删除策略：`question_options/bookmarks/question_flags/attempts/attempt_items/board_documents/wrong_questions` 对题目的引用有级联/置空策略，但应用 UI **不删除已入库题**；仅 `review_status='draft'` 的草稿可删。尝试、错题与画板是学习历史，不因取消收藏/移出错题本而删除。

## 2. 实际表清单（schema v1）

### 2.1 `schema_migrations`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| version | INTEGER | PRIMARY KEY | 迁移版本号（当前为 1） |
| name | TEXT | NOT NULL | 迁移名称，如 `v1_core_practice_board_wrongbook` |
| applied_at | TEXT | NOT NULL | ISO-8601 UTC 时间 |

### 2.2 `subjects` 科目字典

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY | 自增主键 |
| code | TEXT | NOT NULL UNIQUE | `math`/`english`/`computer`/`chinese` |
| name | TEXT | NOT NULL | 展示名，如“高等数学（数一）” |
| short_name | TEXT | NOT NULL | 导航/标签简称 |
| sort_order | INTEGER | NOT NULL | 固定展示顺序 |

### 2.3 `chapters` 章节

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY | 自增主键 |
| subject_id | INTEGER | NOT NULL, FK→subjects(id) ON DELETE CASCADE | 所属科目 |
| name | TEXT | NOT NULL | 章节名；`UNIQUE(subject_id,name)` 防止同科重复章节 |
| sort_order | INTEGER | NOT NULL | 科目内顺序；新手动章节取 `MAX+1` |

### 2.4 `knowledge_points` 知识点

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PRIMARY KEY | 自增主键 |
| chapter_id | INTEGER | NOT NULL, FK→chapters(id) ON DELETE CASCADE | 所属章节 |
| name | TEXT | NOT NULL | 知识点名；`UNIQUE(chapter_id,name)` |
| sort_order | INTEGER | NOT NULL | 章节内顺序 |

### 2.5 `questions` 题目主表（完整 32 字段）

| 字段 | 类型 | 约束/默认 | 说明 |
|---|---|---|---|
| id | TEXT | PRIMARY KEY | 种子：`math-01` 等；手动：`user-<uuid>` |
| subject_id | INTEGER | NOT NULL, FK→subjects(id) | 科目 |
| chapter_id | INTEGER | NOT NULL, FK→chapters(id) | 章节 |
| knowledge_point_id | INTEGER | NOT NULL, FK→knowledge_points(id) | 知识点 |
| type | TEXT | NOT NULL, CHECK ∈ `single_choice,multiple_choice,true_false,fill_blank` | 题型 |
| difficulty | INTEGER | NOT NULL, CHECK 1–5 | 1 入门 → 5 挑战 |
| stem | TEXT | NOT NULL | 题干；可含 `$...$`/`$$...$$`/行内代码/围栏代码 |
| material | TEXT | NULL | 可选材料（阅读、代码等） |
| answer_json | TEXT | NOT NULL | JSON 编码标准答案：单选字符串；多选字符串数组；判断布尔；填空字符串 |
| answer_aliases_json | TEXT | NOT NULL DEFAULT `'[]'` | 仅填空题可用的完整替代表达式数组 |
| explanation_steps_json | TEXT | NOT NULL | `[{title,content},…]`，至少 1 步 |
| common_mistakes_json | TEXT | NOT NULL | 字符串数组，≥1 条 |
| error_tags_json | TEXT | NOT NULL | 错因标签字符串数组，≥1 个，每个≤40 字 |
| correction_advice | TEXT | NOT NULL DEFAULT `''` | 可执行的订正/修改方法 |
| source_type | TEXT | NOT NULL, CHECK ∈ `original,public_official,open_license,authorized,user_import` | 来源分类 |
| source_title | TEXT | NOT NULL | 来源标题或“用户手动录入 · 原创” |
| source_url | TEXT | NULL | 来源核验 URL；非 `original/user_import` 必填（应用层校验） |
| source_locator | TEXT | NULL | 页码/题号/位置/是否仅用于范围参考 |
| source_accessed_at | TEXT | NULL | 访问/核对日期（ISO 日期） |
| copyright_status | TEXT | NOT NULL, CHECK ∈ `original,public_domain,cc_by,cc_by_sa,cc_by_nc,cc_by_nc_sa,authorized,unknown` | 版权状态；`unknown` 被应用层禁止入库 |
| copyright_license | TEXT | NOT NULL | 许可/授权说明（不是布尔值） |
| copyright_attribution | TEXT | NULL | 署名、引文出处等 |
| copyright_note | TEXT | NOT NULL DEFAULT `''` | 第三方素材例外/改编说明/原创声明 |
| review_status | TEXT | NOT NULL, CHECK ∈ `draft,pending,approved,rejected` | 审核状态；只有 `approved` 进入练习 |
| review_note | TEXT | NOT NULL DEFAULT `''` | 审核说明/证据摘要 |
| reviewed_by | TEXT | NULL | `authoring-qa-pipeline` / `local-user-confirmation` / 后续人工 ID |
| reviewed_at | TEXT | NULL | 审核时间；草稿为空 |
| version | INTEGER | NOT NULL DEFAULT 1, CHECK ≥1 | 题目内容版本；修改题不应原地覆盖历史（扩展设计） |
| status | TEXT | NOT NULL DEFAULT `'active'`, CHECK ∈ `active,archived` | 题目生命周期；归档不进入新组卷 |
| content_hash | TEXT | NOT NULL | 规范化题面字段的 SHA-256，唯一索引 |
| created_at | TEXT | NOT NULL | 创建时间（UTC ISO） |
| updated_at | TEXT | NOT NULL | 最后修改时间（UTC ISO） |

索引：

```sql
CREATE UNIQUE INDEX idx_questions_content_hash ON questions(content_hash);
CREATE INDEX idx_questions_filter
  ON questions(subject_id, chapter_id, status, review_status);
```

`content_hash` 的规范化输入为：科目、章节、知识点、题型、trim 后题干、材料、选项（key/text）、答案、答案别名、标准步骤、常见错误、错因标签、订正建议的 JSON 数组。相同内容第二次录入返回 `DUPLICATE_QUESTION`，不会重复写题。

### 2.6 `question_options` 选项（关系表）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| question_id | TEXT | NOT NULL, FK→questions(id) ON DELETE CASCADE | 所属题 |
| option_key | TEXT | NOT NULL | 选项字母 A–H |
| content | TEXT | NOT NULL | 选项文本，可含公式 |
| sort_order | INTEGER | NOT NULL | 展示顺序，从 1 开始 |
| — | — | PRIMARY KEY(question_id, option_key) | 同题选项字母唯一 |

判断题/填空题的选项表无行。应用层另外强制选择题 2–8 项、选项字母从 A 连续（运行时校验）。

### 2.7 `bookmarks` 收藏

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| question_id | TEXT | PRIMARY KEY, FK→questions(id) ON DELETE CASCADE | 被收藏题目 |
| created_at | TEXT | NOT NULL | 收藏时间 |

### 2.8 `question_flags` 标记存疑

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| question_id | TEXT | PRIMARY KEY, FK→questions(id) ON DELETE CASCADE | 被标记题目 |
| note | TEXT | NOT NULL DEFAULT `''` | 备注预留；第一版 UI 不填内容 |
| created_at | TEXT | NOT NULL | 首次标记时间 |
| updated_at | TEXT | NOT NULL | 最后更新时间 |

### 2.9 `attempts` 练习尝试

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | TEXT | PRIMARY KEY | UUID |
| mode | TEXT | NOT NULL, CHECK ∈ `chapter,wrong,favorite` | 组卷来源 |
| fingerprint | TEXT | NOT NULL | 恢复键：`chapter:<subject>:<chapter>` / `wrong:all` / `favorite:all` |
| title | TEXT | NOT NULL | 如“高等数学（数一） · 函数、极限与连续” |
| subject_id | INTEGER | NULL, FK→subjects(id) | 章节模式有值，池模式为空 |
| chapter_id | INTEGER | NULL, FK→chapters(id) | 章节模式有值；手动重建了新章节则引用新 ID |
| status | TEXT | NOT NULL, CHECK ∈ `active,completed,abandoned` | 当前代码使用 active / abandoned；completed 预留给第二版“结束练习” |
| elapsed_ms | INTEGER | NOT NULL DEFAULT 0, CHECK ≥0 | 累计计时毫秒（只累计前台可见、练习视图激活的时间） |
| created_at | TEXT | NOT NULL | 创建时间 |
| updated_at | TEXT | NOT NULL | 最近活动/最近保存时间 |
| completed_at | TEXT | NULL | 完成时间（预留给 v2） |

索引：`CREATE INDEX idx_attempts_active_fingerprint ON attempts(fingerprint,status,updated_at);`

### 2.10 `attempt_items` 尝试中的题目与作答

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | TEXT | PRIMARY KEY | UUID；画板文档的键 |
| attempt_id | TEXT | NOT NULL, FK→attempts(id) ON DELETE CASCADE | 所属尝试 |
| question_id | TEXT | NOT NULL, FK→questions(id) | 题目 |
| position | INTEGER | NOT NULL | 题序（从 1 起） |
| answer_json | TEXT | NULL | 草稿或已提交答案 JSON；NULL=未答 |
| is_correct | INTEGER | NULL | NULL=未提交；0/1 判分结果 |
| submitted_at | TEXT | NULL | 提交时间；NULL=可改答案、可改画板 |
| duration_ms | INTEGER | NOT NULL DEFAULT 0, CHECK ≥0 | 该题累计计时（heartbeat 累加） |
| created_at | TEXT | NOT NULL | 创建时间 |
| updated_at | TEXT | NOT NULL | 最后修改时间 |
| — | — | UNIQUE(attempt_id,position), UNIQUE(attempt_id,question_id) | 同尝试不重题/不重位 |

索引：`idx_attempt_items_attempt(attempt_id, position)`。

### 2.11 `board_documents` 分题画板

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| attempt_item_id | TEXT | PRIMARY KEY, FK→attempt_items(id) ON DELETE CASCADE | 一题一画板，一对一 |
| schema_version | INTEGER | NOT NULL DEFAULT 1 | 画板 JSON 版本，当前 1 |
| scene_json | TEXT | NOT NULL | `BoardDocument` JSON：`{schemaVersion:1,background,items}` |
| revision | INTEGER | NOT NULL DEFAULT 0, CHECK ≥0 | 每次成功保存 +1；客户端传入不决定版本 |
| locked_at | TEXT | NULL | 提交答案时同事务写入，之后拒绝任何画板保存 |
| created_at | TEXT | NOT NULL | 创建时间 |
| updated_at | TEXT | NOT NULL | 最后保存时间 |

场景字段不单独拆表的原因：画板是整题原子回放文档，需要顺序、复合/橡皮擦路径与图片 data URL 共存；服务端用 `validateBoardDocument` 对整文档限长限型后再存。单文档上限 24MB、≤4000 元素、总点数≤250000、单笔≤12000 点。

### 2.12 `wrong_questions` 错题本（v1）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| question_id | TEXT | PRIMARY KEY, FK→questions(id) ON DELETE CASCADE | 一题一条累计错题记录 |
| wrong_count | INTEGER | NOT NULL DEFAULT 1, CHECK ≥1 | 累计答错次数（移出后再次答错继续累加） |
| first_wrong_at | TEXT | NOT NULL | 首次答错时间 |
| last_wrong_at | TEXT | NOT NULL | 最近答错时间 |
| last_wrong_attempt_item_id | TEXT | FK→attempt_items(id) ON DELETE SET NULL | 最近一次答错对应的作答项，便于未来跳转原题/原画板 |
| last_wrong_answer_json | TEXT | NULL | 最近一次错误答案 JSON |
| resolved_at | TEXT | NULL | NULL=未解决；用户点“已掌握，移出”或未来算法判定掌握时写入 |
| created_at | TEXT | NOT NULL | 创建时间 |
| updated_at | TEXT | NOT NULL | 最后修改时间 |

索引：`idx_wrong_active(resolved_at,last_wrong_at)`。

### 2.13 `app_settings` 本地设置/元数据

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| key | TEXT | PRIMARY KEY | 如 `seed_bank_version` |
| value | TEXT | NOT NULL | 字符串值 |
| updated_at | TEXT | NOT NULL | 更新时间 |

v1 中实际写入 `seed_bank_version`；用户偏好（上次选中的科目等）由前端临时状态管理，不依赖此表。

## 3. 写入事务与不变量

1. **判分事务**（`submitAnswer`）：读题目与作答项 → 校验答案形状 → 判分 → 更新作答 → 锁定画板 → 更新尝试 → 错则 upsert 错题。任一步抛错整体回滚，不会出现“已判错但没进错题本”或“已提交但仍可改画板”。
2. **画板保存**（`saveBoard`）：先校验文档 → 读 `locked_at` → 已锁抛 `BOARD_LOCKED` → `revision+1` 并更新尝试时间。主进程同一时刻顺序处理 IPC，保存请求由渲染层串行化。
3. **切换尝试**（`startChapterAttempt/startPoolAttempt`）：在同一事务内归档旧 active（若 restart）并建新尝试/项/空画板；任何异常完整回滚。
4. **手动入库**：先校验并算内容哈希，再事务内建章节/知识点、插入题与选项；重复哈希/约束异常回滚。
5. **不变量**：
   - 每题都有唯一 `(subject_id, chapter_id, knowledge_point_id)` 归属；
   - 正式题库查询必须 `q.status='active' AND q.review_status='approved'`；
   - 已提交 attempt_item 一定 `is_correct ∈ {0,1}` 且 `board_documents.locked_at` 非空；
   - 草稿题不能被任何 attempt_item 引用（组卷只选 approved）；
   - 答案项与尝试项不随题目归档而删除（题被归档后仍可读历史关联）。

## 4. 目标版核心扩展表（v2/v3 设计，**尚未迁移**）

下表是后续开发要新增的迁移设计，不是第一版已经存在的表。字段用“名称: 类型/约束”列出，便于直接落成 SQLite DDL。

### 4.1 笔记、反馈、附件

- **notes**：`id TEXT PK`，`question_id TEXT NOT NULL FK→questions`，`attempt_item_id TEXT NULL FK→attempt_items`，`content TEXT NOT NULL`，`created_at TEXT NOT NULL`，`updated_at TEXT NOT NULL`；索引 `(question_id,updated_at)`。
- **question_feedback**：`id TEXT PK`，`question_id TEXT NOT NULL`，`attempt_item_id TEXT NULL`，`category TEXT NOT NULL CHECK(category IN ('content','answer','source','copyright','other'))`，`content TEXT NOT NULL`，`status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','rejected'))`，`resolution_note TEXT NULL`，`created_at TEXT NOT NULL`，`updated_at TEXT NOT NULL`，`resolved_at TEXT NULL`。
- **attachments**：`id TEXT PK`，`sha256 TEXT NOT NULL UNIQUE`，`mime TEXT NOT NULL`，`byte_size INTEGER NOT NULL`，`original_name TEXT NULL`，`storage_path TEXT NOT NULL`，`width INTEGER NULL`，`height INTEGER NULL`，`license_json TEXT NOT NULL`，`created_at TEXT NOT NULL`。
- **question_attachments**：`question_id TEXT NOT NULL`，`attachment_id TEXT NOT NULL`，`role TEXT NOT NULL CHECK(role IN ('stem','option','solution','diagnosis'))`，`sort_order INTEGER NOT NULL DEFAULT 0`，`PRIMARY KEY(question_id,attachment_id,role)`。

### 4.2 题目版本、诊断与规则

- **question_versions**：`id TEXT PK`，`question_id TEXT NOT NULL`，`version INTEGER NOT NULL`，`snapshot_json TEXT NOT NULL`，`content_hash TEXT NOT NULL`，`source TEXT NOT NULL CHECK(source IN ('manual','import','variant','ai_draft','migration'))`，`change_note TEXT NULL`，`created_by TEXT NULL`，`created_at TEXT NOT NULL`，`UNIQUE(question_id,version)`。发布新版本时复制旧版本快照；`attempt_items` 记录 `question_version`，历史解析不改写。
- **diagnosis_templates**：`id TEXT PK`，`question_id TEXT NOT NULL`，`question_version INTEGER NOT NULL`，`subject TEXT NOT NULL`，`schema_version INTEGER NOT NULL`，`template_json TEXT NOT NULL`（数学步骤图/英语评分锚点/计算机检查器/语文评分细则），`review_status TEXT NOT NULL DEFAULT 'pending'`，`reviewed_at TEXT NULL`，`created_at TEXT NOT NULL`，`updated_at TEXT NOT NULL`。
- **diagnosis_runs**：`id TEXT PK`，`attempt_item_id TEXT NOT NULL`，`question_version INTEGER NOT NULL`，`engine TEXT NOT NULL CHECK(engine IN ('rule','ai','hybrid','manual'))`，`provider TEXT NULL`，`model TEXT NULL`，`prompt_version TEXT NULL`，`status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','needs_review'))`，`input_hash TEXT NOT NULL`，`error TEXT NULL`，`created_at TEXT NOT NULL`，`completed_at TEXT NULL`。
- **diagnosis_findings**：`id TEXT PK`，`run_id TEXT NOT NULL FK→diagnosis_runs ON DELETE CASCADE`，`subject TEXT NOT NULL`，`category TEXT NOT NULL`（数学 step/等价替换/通分/符号/…；英语 sentence/option/grammar/translation_clause；计算机 concept/operation_order/shortcut/formula/code/config；语文 prompt_reading/text_understanding/technique/summary_gap/classical_translation/essay_structure），`anchor_type TEXT NOT NULL`（step/sentence/option/token/span/code_line/clause/paragraph），`anchor_start INTEGER NULL`，`anchor_end INTEGER NULL`，`anchor_text TEXT NULL`，`error_tag TEXT NOT NULL`，`evidence TEXT NOT NULL`，`reason TEXT NOT NULL`，`correction TEXT NOT NULL`，`confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1)`，`source TEXT NOT NULL CHECK(source IN ('deterministic','ai','teacher'))`，`human_verdict TEXT NULL CHECK(human_verdict IN ('accepted','edited','rejected'))`，`created_at TEXT NOT NULL`。
- **variant_families**：`id TEXT PK`，`root_question_id TEXT NOT NULL`，`subject TEXT NOT NULL`，`knowledge_point_id INTEGER NOT NULL`，`generator_version TEXT NOT NULL`，`rule_json TEXT NOT NULL`（可复现的参数/约束/答案校验命令），`created_at TEXT NOT NULL`。
- **question_variants**：`id TEXT PK`，`family_id TEXT NOT NULL`，`root_question_id TEXT NOT NULL`，`question_id TEXT NOT NULL`（生成后作为待审核题进入 `questions`），`parameter_json TEXT NOT NULL`，`verification_hash TEXT NOT NULL`，`verification_status TEXT NOT NULL CHECK(verification_status IN ('unverified','passed','failed'))`，`created_at TEXT NOT NULL`。只有 `passed + approved` 的变式可以被推送。

### 4.3 间隔复习与组卷

- **review_schedules**：`question_id TEXT PRIMARY KEY`，`wrong_question_id` 可外键到 `wrong_questions`；`stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 4)`，`anchor_date TEXT NOT NULL`（首次/最近一次重置日期，YYYY-MM-DD），`due_date TEXT NOT NULL`，`next_offset_days INTEGER NOT NULL`，`consecutive_independent_correct INTEGER NOT NULL DEFAULT 0`，`lapses INTEGER NOT NULL DEFAULT 0`，`stubborn INTEGER NOT NULL DEFAULT 0 CHECK(stubborn IN (0,1))`，`last_reviewed_at TEXT NULL`，`updated_at TEXT NOT NULL`；索引 `(stubborn,due_date)`。
- **review_logs**：`id TEXT PK`，`question_id TEXT NOT NULL`，`attempt_item_id TEXT NOT NULL`，`stage_before INTEGER NOT NULL`，`anchor_date TEXT NOT NULL`，`due_date TEXT NOT NULL`，`reviewed_at TEXT NOT NULL`，`outcome TEXT NOT NULL CHECK(outcome IN ('independent_correct','wrong','viewed_only','skipped'))`，`next_due_date TEXT NULL`，`note TEXT NULL`。
- **papers**：`id TEXT PK`，`kind TEXT NOT NULL CHECK(kind IN ('random','custom','wrong_similar','weak','mock'))`，`title TEXT NOT NULL`，`scope_json TEXT NOT NULL`，`config_json TEXT NOT NULL`，`status TEXT NOT NULL CHECK(status IN ('draft','ready','running','submitted','abandoned'))`，`duration_minutes INTEGER NULL`，`total_score REAL NULL`，`created_at TEXT NOT NULL`，`updated_at TEXT NOT NULL`，`submitted_at TEXT NULL`。
- **paper_items**：`paper_id TEXT NOT NULL`，`question_id TEXT NOT NULL`，`position INTEGER NOT NULL`，`score REAL NOT NULL`，`variant_id TEXT NULL`，`PRIMARY KEY(paper_id,position)`，`UNIQUE(paper_id,question_id)`。第二版给 `attempts` 增加 `paper_id TEXT NULL`、`deadline_at TEXT NULL`、`submitted_at TEXT NULL`。

### 4.4 AI 草稿、作业与同步

- **ai_jobs**：`id TEXT PK`，`kind TEXT NOT NULL CHECK(kind IN ('question_draft','distractor','solution','diagnosis','essay_grade','embedding'))`，`subject TEXT NULL`，`provider TEXT NULL`，`model TEXT NULL`，`prompt_version TEXT NOT NULL`，`request_json TEXT NOT NULL`，`status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','cancelled'))`，`response_json TEXT NULL`，`token_usage_json TEXT NULL`，`cost_estimate REAL NULL`，`error TEXT NULL`，`created_at TEXT NOT NULL`，`finished_at TEXT NULL`。API Key 不入此表、不入渲染层；由主进程安全存储/环境读取。
- **ai_drafts**：`id TEXT PK`，`job_id TEXT NOT NULL`，`content_json TEXT NOT NULL`，`review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','approved','rejected'))`，`verification_report_json TEXT NOT NULL`，`human_reviewer TEXT NULL`，`created_at TEXT NOT NULL`，`reviewed_at TEXT NULL`。AI 输出永远先 pending；本题库种子/手动题不走此表。
- **sync_outbox**：`id TEXT PK`，`entity_type TEXT NOT NULL`，`entity_id TEXT NOT NULL`，`operation TEXT NOT NULL CHECK(operation IN ('upsert','delete'))`，`payload_json TEXT NOT NULL`，`client_revision INTEGER NOT NULL`，`state TEXT NOT NULL DEFAULT 'pending'`，`attempts INTEGER NOT NULL DEFAULT 0`，`last_error TEXT NULL`，`created_at TEXT NOT NULL`，`synced_at TEXT NULL`；`UNIQUE(entity_type,entity_id,client_revision)`。
- **sync_state**：`key TEXT PK`，`value TEXT NOT NULL`，`updated_at TEXT NOT NULL`（保存 cursor/device_id/last_sync_at；设备密钥不进普通表）。
- **backup_records**：`id TEXT PK`，`file_path TEXT NOT NULL`，`reason TEXT NOT NULL CHECK(reason IN ('startup','manual','pre_restore','pre_migration'))`，`schema_version INTEGER NOT NULL`，`byte_size INTEGER NOT NULL`，`created_at TEXT NOT NULL`。v1 仅通过文件系统 `backups/` 目录管理，不建此表。

## 5. 索引与性能边界

- 第一版 38–数百题规模下，`questions` 的筛选/排序通过科目顺序与索引 `(subject_id,chapter_id,status,review_status)` 足够；没有引入全文索引。题库扩至 1 万题后应加 FTS5 虚表（题干/知识点/标签）并保留主表为唯一事实源。
- 读取尝试时一次取 attempt + items（按 position）再按 id 取题（含一次 `IN` 批量取选项），避免 N+1 选项查询。当前代码此路径已实现并在 E2E 中重复使用。
- 画板 JSON 可能带 data URL，数据库增长主要在 `board_documents.scene_json`；v1 上限 24MB/题。后续应把图片内容移到附件表/文件系统，以 SHA-256 去重，场景 JSON 只存附件引用；需要同步迁移脚本，不能直接把 24MB 文档提交到云。
- 备份 `VACUUM INTO` 为同步操作，启动时执行；题量增大后应移到后台线程/空闲时执行，避免阻塞窗口首屏。当前 38 题 + 少量画板下耗时可忽略。
- 时区：数据库存 UTC ISO 字符串；展示用本机时区。第二版 `anchor_date/due_date` 明确定义为 `Asia/Shanghai` 的日历日，所有日期换算以业务时区为准，避免跨时区重复/漏复习。

## 6. v1.1.0 / schema v2 实际增量（2026-12-23）

migration 2 名称：`v2_ai_generation_explanations_and_question_origin`。仅加列和建表，不删除 v1 字段。

### 6.1 `questions.origin`

- `origin TEXT NOT NULL DEFAULT 'human' CHECK(origin IN ('human','ai','import','variant'))`。
- 种子题与手动题默认 human；AI 题由主进程写入 `ai`（题号 `ai-<uuid>`）；用户手录题号 `user-<uuid>`。`origin` 用于审核门禁、UI 标识与统计，不替代 `review_status`。
- 种子 JSON 没有 `origin` 字段；入库时默认值生效，生成后的 `question-bank.json` 仍不写 origin、schema 校验规则不变。

### 6.2 `ai_generations`（生成审计）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT PK | `gen-<uuid>` |
| kind | TEXT | 当前仅 `'questions'` |
| provider / model | TEXT | 生成时配置的显示名与模型（不含 Key） |
| subject / chapter | TEXT | 出题请求 |
| request_json | TEXT | 参数与请求元数据（不存 API Key） |
| response_json | TEXT | 模型文本响应，最长 50000 字符，用于审计 |
| status | TEXT | `'pending_review'` 或 `'failed'` |
| question_ids_json / rejected_json | TEXT | 通过并入库的题号数组 / 未通过结构校验的 `{index,reason}` 数组 |
| error | TEXT | 失败或全部被驳回的原因 |
| created_at / completed_at | TEXT | UTC ISO |

### 6.3 `ai_explanations`（错题精讲缓存）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | TEXT PK | `exp-<uuid>` |
| attempt_item_id | TEXT NOT NULL UNIQUE FK→attempt_items ON DELETE CASCADE | 一次具体错题作答对应一条讲解 |
| question_id | TEXT NOT NULL FK→questions | 冗余题号便于查询 |
| content_json | TEXT | `{why,how,mistake,fix,steps[]}`，五字段经服务校验 |
| provider / model | TEXT | 生成来源，不含 Key |
| created_at / updated_at | TEXT | 首次与最近更新 |

### 6.4 AI 配置存储

`app_settings` 的键 `ai_config` 保存 JSON：`providerName`、`baseUrl`、`model`、`encryptedApiKey`（`safeStorage.encryptString` 的 base64，Windows 为 DPAPI 保护）、`updatedAt`。API Key 不出现在 `ai_generations`、日志或 IPC 返回值；渲染层只得到是否已配置与提示语。删除／更换 Key 可清空或覆盖该字段。

### 6.5 种子升级

`ensureSeed` 对已存在 id 的种子题，若内容哈希、`source_url`、`source_title`、`source_locator` 或审核状态与随包种子不同，则更新该种子题及选项；AI/manual 其他 id 不受影响。若同 id 的既有题 `origin != 'human'` 则拒绝覆盖。返回 `{inserted, updated, skipped}`，重复执行相同种子时 100 题 skip。注意：本版没有给尝试记录保存旧题面快照；升级后历史尝试若引用被改写题，会显示新版题面。

## 7. v2.0 / schema v3 实际增量（2026-12-23）

migration 3：`v3_review_exams_stats_and_ai_grades`。仅增表，不改 v1/v2 字段。

- **review_schedules**：`question_id TEXT PRIMARY KEY FK→questions`、`interval_days INTEGER ≥0`、`step_index INTEGER ≥0`、`ease REAL DEFAULT 2.5`、`due_at TEXT NOT NULL`、`last_reviewed_at TEXT NULL`、`last_result TEXT CHECK(correct|wrong)`、`created_at`、`updated_at`；索引 `(due_at)`。答错：`interval_days=1, step_index=0, due_at=now+1天`；答对：步进 `1,2,4,7,15,30` 天。`removeWrongQuestion` 会删除对应计划。
- **exam_sessions**：`id TEXT PK`、`attempt_id TEXT NOT NULL UNIQUE FK→attempts ON DELETE CASCADE`、`kind CHECK(mock|smart|timed)`、`title`、`subject_code NULL`、`difficulty NULL`、`duration_minutes 1–600`、`started_at`、`deadline_at`、`finished_at NULL`、`auto_submitted 0|1`、`config_json`、`created_at`。考试仍复用 `attempts` / `attempt_items` / `board_documents`，`attempts.mode` 保持旧 CHECK 值（chapter），通过 `exam_sessions` 识别考试；不存“官方真题”。
- **ai_grades**：`id TEXT PK`、`kind CHECK(solution|essay)`、`subject_code NULL`、`prompt`、`answer`、`rubric NULL`、`content_json`（score/level/summary/strengths/issues/nextSteps/revisedExcerpt）、`provider`、`model`、`created_at`；记录用户提交的批改文本与 AI 批改 JSON。
- 其他配置仍在 `app_settings`：`ai_config`（v1.1）、`cloud_config`（WebDAV endpoint/username/加密后的应用密码）；两者密码都用 `safeStorage` 加密，不进入 IPC 返回。
- 协作白板是内存会话（不写库）；已保存的练习画板不会改变。批量导入仍写 `questions`（`origin=human`，来源 `user_import`，草稿 `review_status=draft`）。
- 统计是读取查询（无新表）：对 `attempt_items`、`exam_sessions`、`review_schedules` 聚合；14 天按 UTC 日期截取。
