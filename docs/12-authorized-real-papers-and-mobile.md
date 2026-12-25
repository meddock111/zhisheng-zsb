# 12 v2.0 增补：真实考试卷（授权导入）与手机 PWA

> 日期：2026-12-23（Asia/Shanghai）。本文件记录 v2.0.0 之后的增补模块；题库与桌面版其他功能仍见 [11 号文档](11-v2.0-features-and-verification.md)。

> **Android APP 已打包**：同一份 `mobile/` 已用 Capacitor 包装为可直接安装的 `release/ZhiSheng-ZSB-2.0.0-Android.apk`，不需要运行 `node mobile/serve.mjs` 或理解“根目录”。安装、签名与限制见 [14 号文档](14-android-app-package.md)。

## 1. 真实考试卷：只接受有授权的真题

### 1.1 为什么不预置“真正真题”

用户要求“四科由真正的考试题目，出题类型来出题”。本轮没有再搜到可合法直接复制的四科真题：

- 山东省教育招生考试院 2027 公共基础课考试要求及附件中没有样题、例题或答案；官网声明未经授权不得复制、转载、建立镜像。官方要求不是可供复制分发的真题库。
- 之前找到的 [thy56/tiku](https://github.com/thy56/tiku) 声称有 4566 道四科题，但 GitHub API `license: null`、无 LICENSE 文件；其衍生项目 `zsbcomputer` 的 MIT 许可不能替上游数据授权。仍不导入。
- 其他搜索结果是付费资料、网盘合集、社交媒体内容或培训机构材料，没有可核验的复制许可。

因此本版**没有内置任何真题**，也不把原创模拟题标成“真题”。如果用户提供有合法使用权的真题文件，可通过本模块导入；如果没有授权，本模块保持空列表。若需要我直接预置真题，请提供：文件来源、年份/科目、原卷与答案、可证明的授权（购买许可/学校许可/著作权人许可或明确开放许可）。

### 1.2 模块位置与操作

顶部导航：**真题卷**。

- 进入“真实考试卷档案”，空状态写明“没有预置授权真题卷”。
- 点“导入授权真题卷”：可选择一个 `.json` 文件或粘贴 JSON；先校验并预览标题、科目、年份、时长、题数、总分、来源与许可。
- 勾选“我确认拥有该真题卷的合法使用权……”后，点“导入本地真题卷”，试卷保存到本地 SQLite（`real_papers`）。
- 卡片显示来源、许可、题量、总分与最近成绩；可删除试卷（同时删除其本地成绩）。
- “开始考试”：按你导入的 `sections`（大题）分区显示题干与官方题型名（如“单项选择题”“多项选择题”“计算题”“简答题”“阅读分析题”“写作题”等）。倒计时默认使用卷面时长；到 0 自动交卷。
- 客观题（单选/多选/判断/填空）根据标准答案自动判分；主观题（计算、解答、证明、应用、翻译、写作、简答、分析、操作、综合应用等）显示**参考答案与评分参考**，由用户按分值自评（0–该题分数）。这是自评，不是自动评分。
- 交卷后显示客观题得分、主观题自评、总分，并可“保存成绩到档案”。成绩记录在 `real_paper_attempts`，列表显示最近成绩。每次保存新增一条历史；不排名、不上传。
- 未交卷的作答不保存；没有把本模块混入“章节练习/模拟卷”的题量统计。真题卷的答案/评分参考只作学习参考，不是考试院官方评分细则（除非用户导入的授权材料本身提供）。
- **AI 出题（v2.0 增补）**：右上角“AI 出题”使用同款 OpenAI 兼容出题弹窗（科目/章节/知识点/4 类客观题型/难度/1–5 题）。AI 返回并通过既有校验的题目同时进入题库管理的“待审核”，并自动生成一份 **AI 原创仿真卷** 存入 `real_papers`（`origin='ai'`，橙色“AI 原创 · 非真题”标记）；可在真题卷页直接开始考试、客观题自动判分、保存成绩。此类卷的 `license` 写明“AI 原创仿真练习；非真题；未经教师逐题审定”。**它不是授权真题，不改变主题库 2130 题的总数，也不把 AI 题计入已审核题库。** 无 API Key 时不会发请求，弹窗显示错误。

### 1.3 JSON 导入格式（约定）

顶层字段：`title`、`subject`（math/english/computer/chinese）、`year`、`province`、`durationMinutes`、`totalScore`、`sourceTitle`、`sourceUrl`（可为 null）、`license`（必填）、`sections`。

`sections` 每项：`title`、`instructions`（可空）、`questions`。每题字段：

| 字段 | 说明 |
|---|---|
| id | 可选；不填会自动生成 `p1-q1` 形式；全卷唯一 |
| number | 题号显示文本（如 “1”“21”） |
| typeLabel | 官方题型名（如 “计算题”“写作题”“多项选择题”），会原样显示 |
| kind | `single_choice` / `multiple_choice` / `true_false` / `fill_blank` / `subjective`。缺省时按 typeLabel 推断：含“单选/多选/判断/填空”对应映射，其余按 `subjective` 处理 |
| stem | 题干，纯文本，公式用 `$...$` |
| material | 可选材料 |
| options | 客观选择题选项；可以是字符串数组或 `{key,text}` 数组；非选择题可省略 |
| answer | 客观题的标准答案；主观题写参考答案/评分参考（字符串）。单选用字母；多选用 `["A","C"]` 或 `"A,C"`；判断用 true/false；填空用字符串 |
| score | 该题分值，正数；全卷总分必须与各题之和一致 |
| explanation | 解析或评分参考；可选 |

`typeLabel` 支持官方列出的各种题型：高数的选择/填空/判断/计算/解答/证明/应用；英语的单选/多选/填空/阅读理解/英译汉/汉译英/写作；计算机的单选/多选/判断/填空/简答/分析/操作/综合应用；语文的单选/多选/填空/判断/词语解释/文言文翻译/阅读分析/写作。自动判分只对 four objective `kind` 生效，其余统一按 `subjective` 自评。

### 1.4 数据表与测试

- schema 升为 **v4**，migration `v4_authorized_real_exam_papers`：`real_papers(id, data_json, created_at, updated_at)`，`real_paper_attempts(id, paper_id FK→real_papers CASCADE, result_json, created_at)`。
- IPC：`real-paper:list/import/delete/save-attempt/list-attempts`；所有导入和成绩都走主进程校验与 SQLite。
- `tests/real-paper.test.ts` 3 项：官方题型/分区校验、总分与客观分、无许可/总分不符/答案不在选项等拒绝、导入/列表/成绩存档/删除级联。
- v2 UI E2E 增加授权测试卷（明确标注非真题）：JSON 校验 → 导入 → 分区作答 → 客观自动判分 → 主观自评 → 保存成绩，结果 `10 / 12`；测试文件仅在 `artifacts/e2e-v2-authorized-paper.json`，不是随包题库。
- 没有真实四科真题样本可测内容正确性；模块只验证机制与自造授权样例。**没有导入任何真题进正式题库**，题目总数仍为 2020。

## 2. 手机网页版（PWA）

### 2.1 交付物与启动

- 手机版源码：`mobile/`（原生 HTML/CSS/JS，不依赖 Electron，也不需要构建）。
- 脱机资源：题库、技巧库、KaTeX 与字体、图标。
- 可部署压缩包：[ZhiSheng-Mobile-PWA-2.0.0.zip](../release/ZhiSheng-Mobile-PWA-2.0.0.zip)。
- 启动方式：在项目根目录执行 `node mobile/serve.mjs 4173`；终端会打印 `http://127.0.0.1:4173/` 和同一 Wi-Fi 手机的 `http://<局域网IP>:4173/`。手机浏览器打开后者。
- 首次打开需要手机与电脑在同一局域网。浏览器支持时，在菜单选择“添加到主屏幕/安装应用”；Service Worker 缓存页面、题库、技巧库和 KaTeX 后，可离线打开已缓存内容。
- 也可以把 `mobile/` 目录（zip 解压）部署到任意 HTTPS 静态网站；不要直接双击 `index.html`（`fetch` 与 Service Worker 需要 HTTP/HTTPS）。

### 2.2 手机版已实现

- 四科共 2130 道题的**网页版题库**（数学/英语/语文各 505，计算机 615；从 `mobile/data/question-bank.json` 读取，当前与桌面版同步；计算机 10 个官方模块均 ≥50 题）。
- 按科目、章节开始客观题练习：单选、多选、判断、填空自动判分；提交后显示标准答案、分步解析、常见错误与修改方法；可上一题/下一题/退出。
- 错题自动收录；收藏；错题本与收藏列表可看答案与解析、可移出/取消收藏。
- 技巧库 **241 条**（数学 142 条）：搜索、按学科筛选、收藏、KaTeX 公式渲染。
- **背单词 3786 词（核心 2903 / 小学基础 883）**：手机底部“单词”页签；分“核心词汇 / 小学基础词汇”两个 chips，基础区包含 the/and/am/i/is/are；新增用户提供的《高职高专英语3000词》去重 474 词（详见 [18 号文档](18-english-vocabulary-3000-merge.md)）。单词卡显示音标/词性/中译/英文释义/最多 2 条中英双语例句，美音/英音由 Android APK 的原生 `TextToSpeech` 插件朗读（PWA 用 Web Speech API）；认识/生词/收藏、进度条、上一个/下一个、搜索词表；进度存 localStorage。词条来自 ECDICT core（MIT）+ 用户 PDF，例句来自 Tatoeba（CC BY 2.0 FR）；不是官方 2027 词表。
- 视频课堂：与桌面版同一份 B 站免费公开课快照（4 门课 407 集）；手机版可切换科目、选分集、按上/下一集，点击后在页面内加载 B 站官方 iframe 播放器，也可用链接在 B 站打开；需要联网播放，视频本身不缓存到离线包。
- “我的”：累计作答、正确率、错题数、收藏数；清空本地学习记录。
- 本地保存（`localStorage`）：成绩统计、错题、收藏、当前练习进度；刷新后恢复。
- 响应式 390 px 手机屏、底部导航、touch 友好按钮；由真实 Microsoft Edge/Chromium 手机视口验收。

### 2.3 手机版没有做（与桌面版边界）

- 没有画板、AI 出题/批改、错题 AI 精讲、模拟考试/智能组卷、真实真题卷导入、云同步、协作白板、间隔复习。
- 数据只在当前浏览器/localStorage，**不跨设备同步**，也没有账号。清浏览器数据会清空学习记录；无导入/导出 UI。
- 手机版 PWA 是网页；另有同一份 `mobile/` 打包的 Android APK（Capacitor，自签名，见 [14 号文档](14-android-app-package.md)），没有 iOS 包，也没有上架应用商店。
- 仅对 390×844 的 Edge 手机视口做自动验收；没有在 iPhone Safari、Android Chrome/微信内置浏览器、低端真机上人工验收。Service Worker 在 HTTPS/localhost 下工作；局域网 HTTP 下部分浏览器可能不允许安装/离线缓存，请用手机 Chrome 或部署 HTTPS。
- 没有做真实手机性能（2130 题 JSON 约 6.6 MB，首次加载可能需要数秒）；没有离线修改题库。

### 2.4 验证

- `scripts/e2e-mobile.mjs`：真实 Edge headless，390×844，`isMobile/hasTouch`，**7 步**，读取 2130 题库；章节答题正确/错误；错题与收藏；技巧搜索 `1-cos`；手机视频课堂（4 门课、英语 62 集、点击后 iframe src 指向 B 站官方 embed，E2E route 模拟播放器）；**背单词 3786 词（核心 2903 / 基础 883；基础区 the/is/are；核心 state/database）**；统计；Service Worker（r4）接管后 **断网 reload**，练习页与技巧库仍可打开；0 pageerror/0 console.error。报告 `artifacts/mobile-pwa-e2e-report.json`，截图 `artifacts/screenshots/20-mobile-practice.png`、`21-mobile-tips.png`、`22-mobile-videos.png`、`25-mobile-words.png`。
- `scripts/build-mobile-pwa.mjs`：从最新题库、技巧库、KaTeX 和图标生成 `mobile/` 资源与 zip。
- 未做真机/多浏览器/安装到主屏幕人工验收。

## 3. 当前状态与限制

- 桌面版仍为 v2.0.0，手机版 zip 标 v2.0.0；新增真实考试卷模块为 v2.0 增补。
- 2130 道主题库的题目为原创扩展题（数学/英语/语文各 505、计算机 615）；真题卷单独存表，**不计入**题库结构校验的 2130/2130。真题卷页面新增“AI 出题”生成的 AI 原创仿真卷也单独记录在 `real_papers`（不改变主题库题目总数），带 `origin='ai'` 标记，并非授权真题。
- 用户要求“四科由真正的考试题目出题”：**当前只有真正考试卷的导入、考试与判分机制，没有预置四科真题**，因为本轮没有取得合法可复制的真题；需要你提供授权材料才能填入。若把“真实考试卷”理解为“官方题型结构”，`typeLabel`/官方题型覆盖和分大题已实现；若必须内置四科具体真题，此项未完成。
