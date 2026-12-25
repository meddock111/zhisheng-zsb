# 09 实际验证记录（v1.1.0 · 2026-12-23｜历史阶段）

> **v2.0 最新结果见 [11 号文档](11-v2.0-features-and-verification.md)、[12 号文档](12-authorized-real-papers-and-mobile.md)、[13 号文档](13-bilibili-video-classroom.md)、[14 号文档](14-android-app-package.md)、[16 号文档](16-math-tips-and-english-vocabulary.md)、[17 号文档](17-user-real-papers-and-whole-paper-ai.md)、[18 号文档](18-english-vocabulary-3000-merge.md) 与 README**：题库 **2130/2130**（数学/英语/语文各 505，计算机 615）；技巧库 241 条（数学 142）；背单词 3786 词（核心 2903 / 小学基础 883，合并用户 PDF 去重新增 474 词）；用户提供的 30 套/35 份真题原卷 PDF；AI 整套出卷；测试 46 项；主 E2E 32 步 + v2 功能 E2E 12 步 + 手机 PWA E2E 7 步；桌面/Android 打包冒烟通过。以下正文是 v1.1.0（100 题、30 项测试）历史记录，不代表当前题库与功能状态。

本文件只记录**实际执行过**的检查与结果；规划中或未执行的项目单独标明。时间为本机时间（Asia/Shanghai），日期 2026-12-23。v1.0.0 的历史记录已被本次结果取代；历史设计文档见 01–08 顶部说明。

## 1. 环境

| 项 | 值 |
|---|---|
| 操作系统 | Windows 10.0.26100（x64） |
| Node.js / pnpm | 24.22.3 / 11.28.5 |
| Electron | 45.8.2（内置 Node 24） |
| Vue / TypeScript / Vite | 3.5.48 / 5.9.3 / 8.4.5 |
| electron-vite / electron-builder | 6.0.0 / 26.18.0 |
| Vitest / playwright-core | 5.1.2 / 1.66.1 |
| 测试用 Python / SymPy | 3.12.14 / 1.14.0（项目内 `.venv`，不在安装包中） |
| 数据隔离 | E2E 每次重建 `artifacts/e2e-user-data/acceptance/`；未触碰真实用户数据 |

环境注意：本机 shell 默认设置了 `ELECTRON_RUN_AS_NODE=1`，会让 Electron 以纯 Node 方式启动；E2E、打包版冒烟与打包命令的子进程环境撤掉该变量。打包时设置了 `ELECTRON_MIRROR`、`ELECTRON_BUILDER_BINARIES_MIRROR`、`CSC_IDENTITY_AUTO_DISCOVERY=false`，并使用临时 `.tools/pnpm.cmd` 供 electron-builder 查找 pnpm；该临时目录打包后已删除。

## 2. 实际执行与结果

### 2.1 题库生成与结构校验

```powershell
node scripts/build-qbank.mjs
node scripts/validate-qbank.mjs
```

结果：

- 生成 `data/question-bank.json`：**100 题**，四科 `{"math":25,"english":25,"computer":25,"chinese":25}`。
- `artifacts/qbank-validation-report.json`：`schemaValid=true`、`errors=[]`、`total=100`；题型 **单选 69 / 多选 12 / 判断 7 / 填空 12**；28 个章节；`allApproved=true`、`originalOnly=true`、`allHaveSourceUrl=true`、`idsUnique=true`、`contentNoDuplicates=true`。
- `bankVersion=1.1.0`；`scopeNote` 指向山东省 2027 年公共基础课考试要求（2026-12-23 访问），不是官方真题。
- 四科 100 题全部为 `original`；所有题目的范围来源从 v1.0 的重庆 URL 切换为山东 2027 URL；旧 38 题中改变范围的 5 题已替换（见 [10 号文档](10-shandong-2027-and-ai-v1.1.md)）。

### 2.2 独立数学 / 数值 / 代码验算

```powershell
.\.venv\Scripts\python.exe scripts\verify_math.py
.\.venv\Scripts\python.exe scripts\verify_math_extra.py
```

- 原有检查（含修改后的 `math-06` 切线题）：**15/15 通过**，写入 `artifacts/answer-verification-report.json`。`math-06` 通过 SymPy 导数、切点回代、切触重根 `(x-1)^2(x+2)` 校验。
- 新增数学 14 题（`math-12`–`math-25`）：**14/14 题、85/85 项检查通过**，写入 `artifacts/math-extra-verification-report.json`。10 道选择题的 40 个选项均独立判定；覆盖极限、隐函数求导、反常积分、二重积分交换次序、级数、微分方程等。未出现线性代数或概率题。
- `verify_math.py` 还包含计算机题的实际 Python `exec` 输出、枚举程序实际运行与 Excel 数值复算（如 `computer-03/04/05/09`）。
- 英语、计算机概念、语文文本与古文题未纳入 SymPy；由出题子任务和主流程逐题抽查（语文引文在官方 25 篇清单内、英语无判断题、Office 版本 2016 等）。这属于项目自检，**不是第三方专家审定**。

### 2.3 类型检查

```powershell
node node_modules\vue-tsc\bin\vue-tsc.js --noEmit -p tsconfig.web.json
node node_modules\typescript\bin\tsc --noEmit -p tsconfig.node.json
```

结果：两条命令均退出 0，无类型错误。新增的 `AiSettingsPanel.vue`、`AiQuestionModal.vue`、`src/main/ai.ts`、IPC 方法、`origin` / `pendingCount` 等类型均通过。

### 2.4 单元 / 仓储 / AI 服务测试

```powershell
node node_modules\vitest\vitest.mjs run
```

结果：

```
Test Files  4 passed (4)
Tests       30 passed (30)
```

- `tests/board-and-grading.test.ts`：8 项（画板数据、套索、平移、判分规则）。
- `tests/qbank.test.ts`：4 项（JSON Schema 2020-12、100 题与四科各 25、字段/同源、无重复）。
- `tests/repository.test.ts`：12 项（核心表含 v2 新表、WAL/外键、100 题种子幂等、**种子升级：已有题更新且再次执行幂等**、组卷归档、提交原子性/锁定、多选/判断/填空、错题闭环、收藏/存疑、手动草稿/发布/重复、非法题拒绝、备份可读/裁剪）。
- `tests/ai.test.ts`：6 项（未配置 Key 拒绝、配置不回显 Key、请求端点/模型/Bearer Key、非法 URL/换 Key/清 Key、AI 出题有效与无效结构拦截、待审核不入练习、人工确认入库、重复题去重、非 JSON 失败审计、错题精讲只限错题、缓存不二次请求、字段缺失不写缓存）。

### 2.5 生产构建

```powershell
node node_modules\electron-vite\bin\electron-vite.js build
```

结果：main / preload / renderer 三段构建成功，`out/` 生成；构建输出见 `artifacts/build-stdout.txt`。

### 2.6 真实 Electron E2E（含本地 OpenAI 兼容 Mock）

```powershell
node scripts\e2e.mjs
```

报告：`artifacts/e2e-report.json`；最终结果 **`passed=true`、32 个步骤、`pageErrors=[]`、`consoleErrors=[]`**；日志 `artifacts/e2e-stdout.txt`。

覆盖并通过的场景：

1. 首启 **100 题、四科 25/25/25/25**、窗口标题；右栏全屏（Esc）、收起、展开。
2. **AI 设置**：在设置页填写 Mock 的 Base URL、模型与测试 Key → 保存 → 测试连接成功；验证 Key 输入框清空、`getAiConfig` 不回显 Key、配置 JSON 不含明文；真实请求带 `Bearer` Key 到 `/v1/chat/completions`。
3. 画板：鼠标钢笔保存 → 撤销/重做；矩形；套索选 2 项并移动；文字；KaTeX+html-to-image LaTeX；真实 PNG 上传；缩放；底纹；真实导出 PNG/PDF。
4. math-01 选 A 提交正确，解析自动打开；提交后画板界面与服务端双重锁定，直接 `saveBoard` 被拒。
5. math-08 故意选 A（错）→ 自动进入错题本；**点击“生成 AI 精讲”**，Mock 返回 why/how/mistake/fix/steps，界面显示“为什么这么做 / 怎么做 / 你错在哪 / 怎么改”，截图 `04b-ai-explanation.png`；缓存写入 SQLite。
6. 收藏/存疑计数各 1；答题卡 **5 格**；跳回已提交题；切到英语·词汇与语法 7 题；错题重练 1 题后手动移出；收藏练习后取消收藏。
7. 题库页 100 行；真实表单录入判断题并确认 → **101 题**、新章节统计；真实表单录入填空题保存草稿（approved 101、draft 1）→ 草稿确认 → **approved 102、draft 0、totalAll 102**。
8. **AI 出题**：题库管理 → AI 出题 → 选计算机／AI E2E 章节／单选／数量 1 → Mock 返回合法初稿 → 结构校验通过、写入待审核（`approved=102, pending=1, totalAll=103`）→ 关闭后待审核行显示“AI 生成/待审核” → 打开“审核 AI 生成题并入库”，勾选人工核对 → **approved=103, pending=0, totalAll=103**；核对入库题 `origin='ai'`。
9. 设置页标题/数据库路径/WAL 文案；立即备份生成真实文件（>10 KB）；截图 `09-settings.png`。
10. 切回数学章节恢复含 5 个画板元素的旧尝试；退出应用，用同一 userData 重启。
11. 重启后 **103 道已审核题**、草稿 0、错题 0、收藏 0；当前尝试 ID 与 math-01 提交时间不变；画板 JSON 深比较一致；手录判断题、填空题与 AI 题均可读回；无 pageerror / console.error。
12. 重启后的 math-09 空白页制作文字+坐标系+LaTeX 展示草稿；截图 `12-board-showcase.png`；再次断言 Mock 调用数 ≥3，均带保存的 Key，生成/讲解提示内容确实发送。
13. 截图 `07b-ai-generated.png`、`04b-ai-explanation.png` 等。

**E2E 的实际限制：**

- AI 的 HTTP 服务是本机 Mock（`127.0.0.1` 随机端口），**不是真实 DeepSeek/OpenAI/通义等模型**。验证的是客户端协议、Key 处理、JSON 校验、待审核/人工确认门禁、缓存、错误边界与 UI；不证明真实模型的题目质量、幻觉率、延迟或计费。
- `dialog.showSaveDialog` 被替换为固定测试路径；验证生成/保存内容与格式，未弹真实系统保存窗口。
- 没有在 E2E 中触发系统“截图”按钮，未抓取真实桌面；数位板压感、触屏笔、掌托误触、多屏、物理断网、强制结束进程、磁盘写满均未人工验收。
- Windows 安全存储（`safeStorage`）在本次 Windows 自动化会话中可用并完成了保存/重启/读取；换机器、换 Windows 用户或系统凭据损坏时需重新填 Key，这未在干净机验证。
- 没有真实用户数据迁移的端到端测试：种子升级行为由仓储单测覆盖（修改种子后更新、幂等、100 题）；E2E 用全新数据目录。

### 2.7 打包产物与打包版冒烟

命令（无代码签名证书）：

```powershell
node node_modules\electron-builder\out\cli\cli.js --win --dir --x64
node node_modules\electron-builder\out\cli\cli.js --win nsis --x64
node scripts\smoke-packaged.mjs
```

| 产物 | 路径/大小 | 实际验证 |
|---|---|---|
| 未打包目录 | `release/win-unpacked/知升专升本.exe`，250,930,688 B（约 239 MiB） | 用 Playwright 启动打包版，`version=1.1.0`、`approved=100`、四科各 25；reload 后仍可用；无 pageerror；截图 `artifacts/screenshots/11-packaged-app.png`；报告 `artifacts/packaged-smoke-report.json` |
| NSIS 安装包 | `release/ZhiSheng-ZSB-Setup-1.1.0.exe`，122,979,494 B（约 117 MiB） | **只完成构建，未在干净 Windows 机器实际安装运行**；无签名，可能触发 SmartScreen。旧 1.0.0 安装包已从 `release/` 移除，避免误用。 |

说明：打包版与 E2E 的渲染层 http(s) 拦截策略保留；唯一允许的主进程 AI 请求由 `src/main/ai.ts` 使用 Node fetch，不经过渲染层的下载拦截。打包版冒烟只验证基础启动与 100 题，没有在打包版内走真实 AI 流程（该流程在开发构建 E2E 中验证，打包后资源相同；未在干净机再测）。

## 3. 当前边界与未通过/未执行项

| 项 | 当前状态 |
|---|---|
| 真实 AI 服务（用户自己的 Key） | **未测试**；只验证了本地 Mock；需要用户配置后自行评估输出与费用 |
| AI 生成内容的独立数学验算 | **未内置**；只做结构校验、去重、人工审核；数学 AI 题必须人工核对 |
| 真实数位板/触屏笔压感、掌托误触 | **未执行**（无硬件）；鼠标 Pointer Events 不能替代 |
| 多显示器截图/DPI、截图按钮 | **未执行**；代码存在但未做真实抓屏验收 |
| 物理断网/强制结束/断电 | **未执行**；仅正常退出重启恢复 |
| 干净机安装与卸载、无签名 SmartScreen | **未执行**；安装包已构建 |
| 旧版数据升级的完整 E2E（含改写题历史作答） | **未执行**；有种子升级单元测试；历史作答会显示新版题面，已知限制 |
| 官方真题/全卷、主观题自动评分、作文 AI 批改 | **未实现** |
| 政治题库、高数（二）／（三）题库、2027 以外年份 | **未制作**；当前按高数（一）+英语 |
| 授权第三方题库导入 | **未导入**；未取得许可（详见 10 号文档）；批量导入功能未实现 |
| 独立外部教师审定 | **未做**；当前为项目自检与算法验算 |
| 第二版功能（逐行诊断、间隔复习、变式、限时模考、统计、批量导入、云同步） | **未实现**，保留设计 |

## 4. 结论

v1.1.0 已满足“山东 2027 范围切换 + 四科 100 道原创基础题 + 本地刷题/画板/错题/手动录题 + 本地 SQLite/备份 + AI 接口（出题待审核、错题精讲）”的代码级可运行交付，并在真实 Electron/SQLite 上通过了上述自动化门禁。它不是官方题库、不是完整全卷，AI 未在真实服务商上验收；所有未执行和未实现项已单列，不得作为已完成对外宣称。
