# 06 技术架构与项目目录

> **v2.0 当前提示（2026-12-23）**：新增主进程 `cloud.ts`（WebDAV 快照）、`collab.ts`（局域网房间 HTTP 服务）；渲染组件 `StatsView`、`ReviewView`、`ExamCenterView`、`ToolsView`、`BatchImportPanel`、`AiGradePanel`、`CloudSyncPanel`、`CollabPanel`、`TipsView` 等；详见 [11 号文档](11-v2.0-features-and-verification.md)。

> **v1.1.0 更新提示（2026-12-23）**：新增主进程 `src/main/ai.ts`（OpenAI 兼容客户端、JSON/字段校验、生成审计与错题精讲）、渲染组件 `AiSettingsPanel.vue`、`AiQuestionModal.vue`，以及 `questions.origin`、`ai_generations`、`ai_explanations`；IPC 新增 `ai:*` 与 `bank:approve-pending`。API Key 经 Electron `safeStorage` 加密。详见 [10 号文档](10-shandong-2027-and-ai-v1.1.md) 与 [09](09-qa-and-verification-report.md)。以下目录／通道清单为 v1.0 历史正文。

## 1. 技术栈与版本（已锁定在 `package.json`）

| 层 | 选型 | 版本 | 说明 |
|---|---|---|---|
| 桌面容器 | Electron | 45.8.2 | 主进程 Node 24；打包 `asar`；Windows x64 NSIS |
| 构建 | electron-vite | 6.0.0 | 主进程/预加载/渲染器三段构建 |
| 构建底层 | Vite | 8.4.5 | 渲染器构建与开发服务器 |
| 界面 | Vue 3 | 3.5.48 | `<script setup>` + TypeScript |
| 类型检查 | TypeScript / vue-tsc | 5.9.3 / 3.4.4 | 主进程与渲染器分开 tsconfig |
| 数据库 | Node 内置 `node:sqlite` | Electron 45 自带 | 直接生成 SQLite WAL 文件，无原生 npm 模块 |
| 公式显示 | KaTeX | 0.19.1 | 题干/解析/选项；字体随包离线 |
| 公式转图片 | html-to-image | 2.3.3 | 画板 LaTeX → PNG |
| PDF | jsPDF | 4.2.1 | 将画板 PNG 放入 A4 |
| 图标 | lucide-vue-next | 0.553.0 | 内联 SVG 图标组件 |
| 测试 | Vitest / Playwright core | 5.1.2 / 1.66.1 | 仓储/几何/判分单测 + 真实 Electron E2E |
| 打包 | electron-builder | 26.18.0 | `pnpm dist`（NSIS 安装包）/ `pnpm dist:dir`（未打包目录） |
| 内容校验 | Ajv 2020-12 / SymPy 1.14 | dev 依赖 / Python | JSON Schema、数值/符号验算 |

**为什么不用 better-sqlite3**：需要按 Electron ABI 重编译原生模块，Windows 新机器常缺 MSVC/Python 工具链；`node:sqlite` 随 Electron 自带且提供同一 SQLite 文件格式，降低安装失败概率。代价：需要较新的 Electron（本项目锁定 45），且使用同步 API；刷题本地单用户规模下足够。如果未来需要复杂并发/超大题库，可在仓储接口后替换驱动，不改上层 IPC 语义。

**为什么暂不引入 ECharts**：统计图表属于第二版。安装一个未使用的 ECharts 依赖会增大包体并制造“已完成统计”的误解。第二版再添加 ECharts 并在 `stats` 路由/面板使用。第一版仅显示 SQL 聚合得到的真实计数（题量、错题、收藏、存疑、草稿）。

## 2. 进程边界与数据流

```
┌──────────────────────── Renderer (Vue 3, sandboxed, no Node) ────────────────────────┐
│ App.vue → TopNav / PracticeView / WrongBookView / FavoritesView / BankView           │
│   PracticeView → QuestionPanel | BoardPanel → WhiteboardCanvas | AnalysisPanel        │
│   状态：refs/computed；只通过 window.studyApi 调用预加载白名单                        │
│   MathContent(KaTeX)  boardRender/boardGeometry/boardPdf  latexImage  imageTools     │
└───────────────────────────────┬──────────────────────────────────────────────────────┘
                                │ contextBridge `window.studyApi`（类型 StudyApi）
┌───────────────────────────────▼──────────────────────────────────────────────────────┐
│ Preload (contextBridge + ipcRenderer.invoke)，无 Node 对象泄漏                        │
└───────────────────────────────┬──────────────────────────────────────────────────────┘
                                │ ipcMain.handle(channel, …)（白名单，逐个参数校验）
┌───────────────────────────────▼──────────────────────────────────────────────────────┐
│ Main process (Node 24)                                                               │
│ index.ts：单实例锁、窗口、CSP/permission、打包版阻断外网、启动与关闭、VACUUM INTO 备份   │
│ ipc.ts：参数基本校验 + 错误转中文消息；捕获屏幕/保存导出对话框                          │
│ repository.ts：业务事务、判分、尝试、错题、收藏、手动录题、统计                       │
│ db.ts + migrations.ts：WAL/FOREIGN_KEYS、事务迁移、VACUUM INTO                       │
└───────────────────────────────┬──────────────────────────────────────────────────────┘
                                ▼
                      <userData>/study.db（SQLite WAL）
                      <userData>/backups/study-*.db（≤14 份）
```

### 2.1 安全设置

- `BrowserWindow.webPreferences`: `contextIsolation:true`, `nodeIntegration:false`, `sandbox:true`, `webSecurity:true`；预加载只暴露 `StudyApi` 方法，不暴露 `ipcRenderer` 本身。
- `webContents.setWindowOpenHandler` 一律 `deny`；`will-navigate` 取消；无远程页面加载；`Menu.setApplicationMenu(null)`；`devTools` 只在未打包开发模式启用。
- 权限请求处理：`session.setPermissionRequestHandler` 默认拒绝所有渲染层权限（不需要摄像头/麦克风/通知）；截图由主进程 `desktopCapturer` 完成。
- CSP（`index.html`）：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://localhost:* ws://127.0.0.1:* http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; frame-src 'none'`。
  - `unsafe-inline` 样式用于 Vue 动态样式与 html-to-image；未开放 `unsafe-eval`。
  - 本地开发需 Vite HMR 的 loopback 连接；打包版在主进程 `webRequest.onBeforeRequest` 取消所有 `http://*/*` 与 `https://*/*`，所以发布版不会访问外网。
  - `base-uri 'self'` 允许 html-to-image 在其克隆文档内设置同源 base URI（这是实测发现的 CSP 兼容调整；`none` 会被 html-to-image 触发控制台报错）。
- 传入主进程的参数均不信任：IPC 检查字符串/布尔/长度；仓储层再次校验题目字段、题型答案、画板限长限型。不把任意 SQL 或路径从渲染层传入：导出文件名只允许过滤后的基名，保存路径由系统对话框返回；打开数据目录固定为 `repo.dataDir`。
- 模型/云相关 API Key 不属于第一版；未来只放主进程安全存储，不经过 `StudyApi` 的渲染层调用。

### 2.2 IPC 通道清单

| 通道（`src/shared/ipc.ts`） | 方法 | 参数 → 返回 |
|---|---|---|
| `app:overview` | getOverview | → AppOverview（四科题量/章节、错题/收藏/草稿/存疑计数、题库版本/声明） |
| `app:info` | getAppInfo | → AppInfo（版本、数据/数据库/备份路径、schema、Electron、平台） |
| `practice:latest-active` | getLatestActiveAttempt | → PracticePayload \| null（含题目、尝试项、画板） |
| `practice:start-chapter` | startChapterAttempt | subject, chapter, restart → PracticePayload |
| `practice:start-pool` | startPoolAttempt | `'wrong'|'favorite'`, restart → PracticePayload |
| `practice:save-answer-draft` | saveAnswerDraft | itemId, answer\|null → AttemptItemRecord |
| `practice:submit-answer` | submitAnswer | itemId, answer\|null → SubmitResult |
| `practice:save-board` | saveBoard | itemId, BoardDocument → `{revision,updatedAt}` |
| `practice:heartbeat` | heartbeat | `{attemptId,itemId,deltaMs}` → `{elapsedMs,durationMs}` |
| `study:toggle-bookmark` / `study:toggle-flag` | toggle… | questionId → boolean |
| `study:get-marks` | getMarks | → `{bookmarkedIds,flaggedIds}` |
| `wrong:list` / `wrong:remove` | list/remove | → WrongQuestionRecord[] / void |
| `favorite:list` | listFavoriteQuestions | → QuestionRecord[] |
| `bank:list` | listBankQuestions | → QuestionRecord[]（含草稿） |
| `bank:create-question` | createQuestion | `{input,publish,reviewNote?}` → QuestionRecord |
| `bank:publish-question` | publishQuestion | questionId → QuestionRecord |
| `bank:delete-draft` | deleteDraftQuestion | questionId → void |
| `app:open-data-dir` | openDataDirectory | → void（`shell.openPath`） |
| `app:backup-now` | backupNow | → `{path}` |
| `app:capture-screen` | captureScreen | → `{dataUrl,width,height}`（JPEG data URL） |
| `app:save-export` | saveExport | suggestedName, dataUrl → `{canceled,path?}`（系统对话框写入 PNG/PDF） |

所有通道由 `preload/index.ts` 映射成类型化的 `StudyApi`，渲染层代码里没有原始 channel 字符串。

## 3. 主进程模块

| 文件 | 职责 | 关键点 |
|---|---|---|
| `src/main/index.ts` | 单实例锁、`userData` 隔离（测试用 `ZSB_STUDY_DATA_DIR`）、建库、确保种子、注册 IPC、启动备份、会话安全、窗口 | `requestSingleInstanceLock`；Windows 第二实例聚焦原窗口；`before-quit` 关闭数据库 |
| `src/main/db.ts` | 打开 SQLite、设置 PRAGMA、应用迁移、`VACUUM INTO` | 不在迁移失败时继续；备份目标已存在则拒绝 |
| `src/main/migrations.ts` | schema v1 全部 DDL | 事务里执行并写 `schema_migrations` |
| `src/main/repository.ts` | 所有业务规则的单一事实源 | `StudyRepository`：事务、哈希去重、判分、锁定、错题 upsert、组卷、统计、备份/裁剪；私有的 `tx` helper |
| `src/main/ipc.ts` | IPC 白名单与输入基本校验 | `AppError`→中文 message；不暴露堆栈；`handle` 统一 try/catch |
| `src/preload/index.ts` | contextBridge API | 类型来自 `src/shared/types.ts`；只依赖 `electron` |

### 3.1 为什么把判分放主进程

渲染层可显示“正确/错误”的 UI，但最终 `isCorrect` 只由 `submitAnswer` 在事务中按题库标准答案计算。即使 DevTools 打开或有人改前端，写入 SQLite 的分数和错题记录不会被伪造（除非直接改数据库文件）。同理，重复题检查、锁定画板、草稿/发布状态都以主进程仓储为准。

### 3.2 共享域模块

| 文件 | 职责 |
|---|---|
| `src/shared/types.ts` | 所有跨进程类型：QuestionRecord/CreateInput/SeedBank、BoardDocument、AttemptRecord、AppOverview、StudyApi、IPC payload 等 |
| `src/shared/catalog.ts` | 四科名称、题型/难度/审核/来源/版权标签、显示常量、画板上限、基础类型守卫 |
| `src/shared/grading.ts` | 纯函数判分、答案形状校验、展示格式化、归一化填空 |
| `src/shared/validation.ts` | 题目输入规范化/校验、空白表单、表单选项 |
| `src/shared/board.ts` | 空画板、画板运行时校验、`cloneBoard`（JSON 克隆，兼容 Vue 响应式代理） |
| `src/shared/ipc.ts` | 通道常量，主进程与预加载共用 |

## 4. 渲染层组件与工具

| 文件/目录 | 职责 |
|---|---|
| `src/renderer/src/App.vue` | 启动载入、全局视图切换、总览刷新、弹窗/Toast 挂载；保持 PracticeView 挂载（v-show）以免切视图丢练习状态 |
| `components/TopNav.vue` | 顶栏导航、V2 占位提示、计数徽标、设置入口 |
| `components/PracticeView.vue` | 练习状态机：尝试、草稿/画板/计时 flush、提交、切题、组卷、全屏/收起、进度条、答题卡 |
| `components/QuestionPanel.vue` | 左栏题型渲染与交互；单选/多选/判断/填空；结果条；选项/收藏/存疑/切章 |
| `components/BoardPanel.vue` | 右栏“画板/解析”标签、全屏/收起控件；切换标签前 flush 画板；向白板传 locked |
| `components/WhiteboardCanvas.vue` | 全部画板交互、工具与保存队列、文件上传/截图插入/LaTeX、导出、撤销/选择/缩放 |
| `components/AnalysisPanel.vue` | 提交后“我的作答—标准步骤—错误定位—修改方法—同类变式（第二版占位）”；来源审核折叠块；未提交占位 |
| `components/AnswerSheetModal.vue` | 答题卡统计与题号网格，状态色与跳转 |
| `components/ChapterPickerModal.vue` | 四科章节目录、开始/继续、重新开始二次确认、空状态 |
| `components/WrongBookView.vue` | 错题本读取、统计、重练入口、移出操作 |
| `components/FavoritesView.vue` | 收藏列表、收藏练习、取消收藏 |
| `components/BankView.vue` | 题库统计、科目/状态/搜索筛选、题表、发布/删除确认、录题入口 |
| `components/QuestionFormModal.vue` | 手动录题完整表单（动态题型、选项、步骤、错因、来源版权、确认声明、草稿/发布） |
| `components/SettingsModal.vue` | 本地路径/版本、备份按钮、保存策略、已实现/未实现清单 |
| `components/BaseModal.vue` / `ToastStack.vue` / `MathContent.vue` / `StatusBar.vue` | 通用弹窗、提示、公式/代码渲染、底部状态条 |
| `lib/boardRender.ts` | 画板底层绘制、网格背景、各元素、预览/选区、导出布局、PNG 导出 |
| `lib/boardGeometry.ts` | 元素包围盒、点选/套索相交、平移、Shift 约束（纯函数，有单测） |
| `lib/boardPdf.ts` | PNG→A4 PDF data URL（jsPDF） |
| `lib/latexImage.ts` | KaTeX→HTML→html-to-image PNG；透明背景、最大 1500 字 |
| `lib/imageTools.ts` | 文件转 data URL、图片解码、最长边 1600 的 JPEG 规范化 |
| `lib/format.ts` | 错误消息清理、时间/时长格式化、截断、ID 生成 |
| `styles/base.css` | 全局 CSS 变量、重置、按钮/输入/空状态/滚动条/弹窗动画等 |

## 5. 项目目录

```text
zhisheng-zsb/
├─ package.json                     # 依赖、脚本、electron-builder 配置
├─ pnpm-lock.yaml / pnpm-workspace.yaml
├─ electron.vite.config.ts          # main/preload/renderer 三段构建与别名
├─ tsconfig*.json / vitest.config.mts
├─ requirements-dev.txt             # SymPy（验算脚本可选安装）
├─ README.md
├─ data/
│  ├─ seed/{math,english,computer,chinese}.json  # 自编题核心内容
│  └─ question-bank.json            # 生成后的完整 38 题（原始数据）
├─ schemas/
│  ├─ question.schema.json
│  └─ question-bank.schema.json
├─ src/
│  ├─ shared/                       # types/catalog/grading/validation/board/ipc
│  ├─ preload/index.ts
│  ├─ main/
│  │  ├─ index.ts                   # Electron 入口/窗口/安全
│  │  ├─ db.ts / migrations.ts      # SQLite 与 schema v1
│  │  ├─ repository.ts              # 业务事务
│  │  └─ ipc.ts                     # 白名单 IPC
│  └─ renderer/
│     ├─ index.html                 # CSP
│     └─ src/
│        ├─ main.ts / App.vue
│        ├─ components/             # 17 个 Vue 组件
│        ├─ lib/                    # 画板/几何/导出/图片/LaTeX/format
│        ├─ styles/base.css
│        └─ env.d.ts / global.d.ts
├─ scripts/
│  ├─ build-qbank.mjs               # 核心题 → 完整题库 JSON
│  ├─ validate-qbank.mjs            # JSON Schema + 业务校验 + 报告
│  ├─ verify_math.py                # SymPy/API/实际 Python 程序验算
│  ├─ e2e.mjs                       # Playwright Electron 全流程验收
│  ├─ smoke-packaged.mjs            # 打包后的 release/win-unpacked 冒烟
│  └─ make_icon.py                  # 离线生成图标
├─ tests/
│  ├─ board-and-grading.test.ts     # 几何/画板校验/判分 8 项
│  ├─ qbank.test.ts                 # Schema/种子完整性 4 项
│  ├─ repository.test.ts            # SQLite/事务/组卷/错题/手动题/备份 11 项
│  └─ helpers.ts
├─ docs/                            # 本套设计/验收/调研/QA 文档
├─ research/source-research.md      # 联网来源逐项核验原始报告
├─ build/icon.{png,ico}             # 应用/安装包图标
├─ artifacts/                       # 生成的真实报告/截图/导出（非手写假数据）
├─ out/                             # electron-vite build 输出
└─ release/                         # electron-builder 输出（若已执行）
```

`node_modules/`、`.venv/`、`release/`、`out/` 等生成目录不进入源码交付/版本控制（本工作区为可直接运行保留了安装后的目录）。

## 6. 构建与运行

```powershell
# Node 24.x + pnpm 11.x；首次安装若 Electron 二进制下载超时：
# $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
pnpm install
pnpm dev                 # 开发：electron-vite dev
pnpm build               # 构建 out/main、out/preload、out/renderer
pnpm start               # electron-vite preview（加载构建产物）
pnpm typecheck
pnpm test
pnpm validate:qbank
pnpm verify:math         # 需要 Python + SymPy（见 requirements-dev.txt）
pnpm test:e2e            # 要求已 pnpm build；真实 Electron + 独立 userData
pnpm dist:dir            # 产出 release/win-unpacked（无需 NSIS）
pnpm dist                # NSIS 安装包（首次需下载 builder 工具）
```

- 测试隔离：设置 `ZSB_STUDY_DATA_DIR` 后，`app.setPath('userData', …)` 把 SQLite、Chromium 缓存、备份都放到临时目录；E2E 不碰真实用户数据。
- 环境里若存在 `ELECTRON_RUN_AS_NODE=1` 会让 `electron.exe` 以 Node 方式运行，脚本会自动在子进程环境删除该变量。
- 打包主入口为 `out/main/index.js`；预加载为 `out/preload/index.cjs`；渲染器为 `out/renderer/index.html`；`build/icon.png` 通过 extraResources 复制到安装包 resources 并在窗口图标中使用。

## 7. 可扩展点与第二次/第三次开发落点

1. **AI**：新增 `src/main/ai/`（provider/queue/key 管理）与 `src/shared/diagnosis.ts|draft.ts` 类型；不修改现有 `StudyApi` 语义，添加新通道 `ai:*`；渲染层只新增面板/按钮；数据库用 [03](03-database-design.md) 的 ai_jobs/ai_drafts/diagnosis_* 表。
2. **统计**：新增 `src/main/analytics.ts` 只读 SQL 查询 + `src/renderer/src/views/StatsView.vue`，按需引入 ECharts。统计读取 `attempt_items/attempts/wrong_questions/review_logs`，不改练习主流程。
3. **多省/年度考纲**：当前题库来源字符串写“参考重庆 2026”，二期可在题目/题库批次增加 `province,year,exam_category,syllabus_version` 字段与多选框；不要用一套“通用”题掩盖范围差异。
4. **批量导入**：新增 `src/main/importers/{docx,xlsx,md,tex}.ts`，统一产出 `QuestionCreatePayload`，一律先草稿/待审核并调用现有 `validateQuestionInput` + 哈希去重；导入器不绕过审核直接入库。
5. **云同步**：新增独立 `sync` 模块与 `sync_outbox`，只同步领域快照；v1 的 `attempt_items/board_documents/wrong_questions` 不变，冲突合并按 revision/时间戳和策略解决；本地仍是可离线运行的 primary store。
6. **性能/替换驱动**：`StudyRepository` 的公共方法不暴露 `DatabaseSync` 细节；若换 SQLite 驱动/worker，只需改 db/repository 实现并保持 IPC 契约与测试。
