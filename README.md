# 知升专升本 · Windows 本地优先刷题软件 v2.0.0

Electron + Vue 3 + TypeScript + SQLite 的山东专升本（2027 范围）桌面刷题应用。左侧做题、右侧手绘画板；**四科共 8449 道独立原创题（数学 2424、英语 1505、计算机 2615、语文 1905；每章 +200 共新增 6200 道 AI 辅助独立题；已剔除母题变式/数学判断题；数学章节拆为函数/极限/连续）**；**每次新建章节练习随机打乱题目顺序**；**做题页每题旁 💡 小技巧（做题提醒 + 相关技巧卡）**；**手机版练习页题目下方直接内嵌演算画板**；**手机版横屏双栏（题目左/画板右）**；**画板答案可保存并交 AI 识图审核（桌面/手机双端识图插件）**；**AI 整套卷自动查重；卷子结果解析带全部选项并标出正确答案/我的选择**；**技巧库同类型（考点）技巧装进同一个框、框内用 ◆ 虚线分隔**；**428 条解题技巧卡片（数学 300 条，四科按题库章节归为 30 章，含 7 张“山东专升本高数公式速查”长卡；含等价无穷小一/二/三阶总表 + 30 条直接得出数的速算结论 + 按 79 集课程目录审计补的 18 条初等预备/证明题 + 用户三图整理的 5 条极限基础卡）**；**极限章 118 题解析补全（等价代换、通分、1+□、因式分解约分逐步写清）**；**英语背单词 3786 词（核心 2903 + 小学基础 883，含用户提供《高职高专英语3000词》去重新增 474 词）**、音标/词性/中译/双语例句/美英音朗读；AI 出题初稿→人工审核、错题 AI 精讲与**逐步骤错因推断**；**间隔复习、原创模拟卷/智能组卷/限时训练、统计、批量导入、AI 批改/作文批改、WebDAV 云快照、局域网协作白板和掌托误触过滤**。另有 **“真题卷”** 模块：**你提供的 2021–2025 共 30 套 / 35 份真题原卷 PDF**（内置原卷库，系统阅读器打开）、授权 JSON 导入、**AI 按真题题型/题量/分值一次生成整套原创仿真卷（非真题）**；真题卷作答时**每题可打开演算板**，交卷后每题可生成 **AI 解析（为什么这么做 / 用什么公式快速解答）**；以及 **“视频课堂”**（B 站免费公开全程课 + 官方嵌入播放器，4 门课 407 集）和 **手机版（Android APK + PWA）**。


> **公开版安装包（任何人可下载）**：[Releases v2.0.0-public](https://github.com/meddock111/zhisheng-zsb/releases/tag/v2.0.0-public) — Windows `ZhiSheng-ZSB-Setup-2.0.0-Public.exe`、Android `...Android-Public.apk`（20059）、手机 PWA `...PWA-2.0.0-Public.zip`（SW r43）。公开版不含 22 套真题抄录、原卷 PDF、用户词表 474 词；完整版在私有仓库 Releases。

> **公开仓库说明**：为合规公开，已移除用户提供的真题原卷 PDF、22 套真题全文抄录、用户词表新增的 474 个词及第三方资料；本文件下文仍保留完整版的功能与数量口径。包含/不包含清单、如何本地运行及恢复完整版见 [GITHUB.md](GITHUB.md)。公开版 Vitest 为 14 文件 74 项；完整版安装包在私有仓库 Releases：[v2.0.0](https://github.com/meddock111/zhisheng-zsb-full-private/releases/tag/v2.0.0)（不随公开仓库分发）。

![AI 错题精讲](artifacts/screenshots/04b-ai-explanation.png)

> **先把边界说清楚**：当前题库 **8449 题**：保留原有 2238 题（原 100 + 旧扩展保留题；已剔除 2900 道“母题变式”套壳题 + 11 道数学判断题，并已补 119 道数学入门/拆分独立题）；本轮按用户确认“每章补 200 道”新增 **6200 道 AI 辅助独立原创题**（数学 +1800、英语 +1000、计算机 +2000、语文 +1400；31 章 ×200）。另新增 **11 道极限等价无穷小题**（用户截图题 1 道 + 同类 10 道，全部 SymPy 验算；见 [58](docs/58-add-user-limit-question-and-10-similar.md)）。新增 6200 道经结构/选项/答案形态/长度/全局去重校验与内容抽检，但为 AI 批量起草、**未经外部教师逐题审定**，数学新题也未逐题做 SymPy 形式化验算（原有 119 道仍按原 SymPy/人工管线口径）；全部不是官方真题。旧 ID 记在 `bank.removedQuestionIds`，升级时自动归档，不再进入练习/模拟卷。数学严格只保留单选/多选/填空；设置→学习进度可按科目勾选章节，章节练习与模拟/智能/限时组卷只从进度出题；保留题已做结构/答案/计算等自动校验，但**未经外部教师逐题审定，不是官方真题**。范围参考[山东省 2027 年公共基础课考试要求](https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445)，按用户“数一”先做**高等数学（一）**并假定外语为**英语**。主题库没有导入官方或第三方题目；

v1.0 / v1.1 的文档保留为历史阶段；**当前口径以本 README、[11 号文档](docs/11-v2.0-features-and-verification.md)、[12 号文档](docs/12-authorized-real-papers-and-mobile.md)、[13 号文档](docs/13-bilibili-video-classroom.md)、[14 号文档](docs/14-android-app-package.md)、[15 号文档](docs/15-computer-topics-and-ai-practice-papers.md)、[16 号文档](docs/16-math-tips-and-english-vocabulary.md)、[17 号文档](docs/17-user-real-papers-and-whole-paper-ai.md)、[18 号文档](docs/18-english-vocabulary-3000-merge.md)、[19 号文档](docs/19-math-tips-reorganized-2027.md)、[20 号文档](docs/20-mobile-feature-parity-progress.md)、[21 号交接总结](docs/21-handoff-summary.md)、[22 号文档](docs/22-tips-chaptered-2027.md)、[23 号文档](docs/23-mobile-office-import.md)、[24 号文档](docs/24-mobile-collab-whiteboard.md)、[25 号文档](docs/25-equivalent-infinitesimals-expanded.md)、[26 号文档](docs/26-mobile-board-enhancement.md)、[27 号文档](docs/27-desktop-to-mobile-snapshot.md)、[28 号文档](docs/28-high-math-quick-results-2027.md)、[29 号文档](docs/29-math-course-79-episode-audit.md)、[30 号文档](docs/30-mobile-to-desktop-snapshot-import.md)、[31 号文档](docs/31-mobile-board-zoom-pan.md)、[32 号文档](docs/32-mobile-board-pressure.md)、[33 号文档](docs/33-mobile-board-select-move-delete.md)、[34 号文档](docs/34-mobile-board-latex-insert.md)、[35 号文档](docs/35-math-course-ai-subtitle-ep19.md)、[36 号文档](docs/36-mobile-board-marquee-multiselect.md)、[37 号文档](docs/37-qbank-100-more-per-chapter.md)、[38 号文档](docs/38-practice-shuffle-and-mobile-api-key.md)、[39 号文档](docs/39-real-paper-scratchpad-and-ai-analysis.md)、[40 号文档](docs/40-mobile-api-connectivity-fix.md)、[41 号文档](docs/41-ai-paper-json-parser-and-adaptive-retry.md)、[42 号文档](docs/42-mobile-ai-reply-shapes-and-reasoning-token-retry.md)、[43 号文档](docs/43-question-small-tip-button.md)、[44 号文档](docs/44-mobile-inline-practice-board-and-qwen4max.md)、[45 号文档](docs/45-limit-foundation-tips-and-detailed-explanations.md)、[46 号文档](docs/46-math-formula-sheets-and-1plus-hints.md)、[47 号文档](docs/47-mobile-landscape-practice-layout.md)、[48 号文档](docs/48-board-answer-ai-vision-review.md)、[49 号文档](docs/49-ai-paper-dedupe-and-result-options.md)、[50 号文档](docs/50-tips-grouped-by-type.md)、[51 号文档](docs/51-vision-models-deepseek-qwen-fix.md)、[52 号文档](docs/52-remove-variant-wrapper-and-math-truefalse.md)、[09 验证记录](docs/09-qa-and-verification-report.md) 为准**。

## 1. 现在就能运行

**环境**：Windows 10/11 x64，Node 24.x，pnpm 11.x。首次安装需要网络下载 Electron 二进制。

```powershell
pnpm install
pnpm dev                 # 开发模式启动桌面应用
pnpm build && pnpm start # 构建后启动
```

Electron 下载超时可先设置镜像：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
pnpm install
```

**打包产物**（本工作区构建，未签名；版本 **2.0.0**）：

- 安装包：[ZhiSheng-ZSB-Setup-2.0.0.exe](release/ZhiSheng-ZSB-Setup-2.0.0.exe)（只构建，未在干净 Windows 实测安装）
- 免安装目录：[知升专升本.exe](release/win-unpacked/知升专升本.exe)（已用打包版冒烟启动通过；四科各 505 题）
- **手机 Android APP（直接安装，不再需要根目录/服务器）**：[ZhiSheng-ZSB-2.0.0-Android.apk](release/ZhiSheng-ZSB-2.0.0-Android.apk)（Android 6.0+，自签名 release，未实机安装；详见 [14 号文档](docs/14-android-app-package.md)）
- 手机 PWA 压缩包（备用/可部署网页）：[ZhiSheng-Mobile-PWA-2.0.0.zip](release/ZhiSheng-Mobile-PWA-2.0.0.zip)（解压后 `node mobile/serve.mjs 4173`，同一 Wi‑Fi 手机浏览器打开终端打印的地址；详见 [12 号文档](docs/12-authorized-real-papers-and-mobile.md)）

Windows 可能对未签名文件弹 SmartScreen 提示。数据默认在 `app.getPath('userData')`（Windows 通常为 `%APPDATA%\知升专升本`），以应用“设置”页显示为准；数据库 `study.db`，自动备份在 `backups/`。

## 2. v2.0.0 实际功能

| 模块 | 已实现 |
|---|---|
| 四科题库 | **8449 道：数学 2424、英语 1505、计算机 2615、语文 1905**；单选 4716、多选 928、判断题 1094、填空 1711；**数学章节：函数225、极限255、连续225、导数与微分288、积分学288、常微分方程285、空间解析几何与向量代数286、多元函数微积分286、无穷级数286**；已剔除 2900 道母题变式 + 11 道数学判断题、补 119 道数学入门/拆分独立题；另新增 **11 道极限等价无穷小题**（用户截图题1+同类10；SymPy验算）；本轮每章+200共新增 **6200 道 AI 辅助独立原创题**（数学+1800/英语+1000/计算机+2000/语文+1400；结构/答案/去重校验与抽检，未经外部教师逐题审定）；数学无判断、只保留单选/多选/填空；保留题均为独立原创题，含解析/常见错误/错因标签/修改方法/来源/审核字段 |
| 学习进度与章节拆分 | 设置 → 学习进度：四科分别勾选要学的章节（全选/清空/保存，至少保留一个章节），进度存 SQLite，重开保留；**数学原“函数、极限与连续”拆为 函数/极限/连续**；章节练习、原创模拟卷、智能组卷、限时训练只从进度勾选章节出题（组卷按各科进度过滤）；真题原卷/AI整套卷/错题/收藏/复习不按进度过滤；手机端“我的→学习进度”同样可改，首页章节下拉与模拟考试按进度过滤 |
| 每章 +200 道独立题 | 31 章 ×200 = **+6200**（数学+1800、英语+1000、计算机+2000、语文+1400）；题库 **2238→8438**（每章+200）；之后58号再加11道极限题 → **8449**，每章均恰好新增 200；math 难度2–5（难度1仍141），computer 新题难度1–2（难度3回归池34/14不变）；AI 辅助批量起草（`scripts/generate-200-per-chapter.cjs`，deepseek-v4.1-flash），结构/答案/去重校验+抽检，未逐题外部教师审定；阅读类带材料；详见 [56](docs/56-add-200-per-chapter.md) |
| 画板审核自动过关 / 填空数学符号 / 鼠标书写 | AI 审核 `correct` 自动提交本题并判为正确（弹窗绿色提示“已自动提交”，桌面/手机都生效；`partial/incorrect/unclear` 不改答案成绩）；数学填空旁“数学符号”键盘（δ=delta/derta、Δ、α、β、γ、θ、λ、μ、π、σ、φ、ω、Ω、∞、ln、log、lim、sin、cos、tan、√、x²、eˣ、±、≤、≥、≠、≈、→、⇒、∑、∫ 等）插入/替换光标处；鼠标平滑·开/关（默认开）+ boardRender 二次曲线笔画；详见 [57](docs/57-board-auto-pass-math-symbols-mouse-writing.md) |
| 用户截图极限题 + 10 道同类 | 截图题 $\lim_{x\to0}(e^x-e^{-x})/\ln(1+\sin x)=2$ 入题库（`math-add-1801`）；另设计 10 道同类等价无穷小极限题（`math-add-1802..1811`，答案 4/3、2/3、1/3、2/5、2/3、1、1/2、1、3/4、1；全部 SymPy 验算）；数学+11→2424，极限244→255，题库8438→8449，bankVersion3.1.0；详见 [58](docs/58-add-user-limit-question-and-10-similar.md) |
| 山东 2027 范围 | 按高数（一）七模块（**无线代、无概率**）；英语无听力；计算机十模块（Windows 10 / Office 2016、数据库、信息检索、新技术、计算思维）；语文应用文/写作基础/2027 文言 25 篇；已替换旧重庆范围题 |
| 技巧库 | **同类型（考点）技巧装进同一个框，框内用 `1px dashed` + `◆` 分隔**；**428 条**可背诵公式/口诀/模板：数学 **300**、英语 36、计算机 40、语文 52；全部按**题库章节**归类为 **30 章**（数学 8 章：函数极限与连续 **132**、导数与微分 56、积分学 32、常微分方程 14、空间解析几何与向量代数 15、多元函数微积分 19、无穷级数 16、学习与应试 16；英语 5、计算机 10、语文 7），章内再用考点专题 `category` 细分；累计新增 127 条 = 章节整合轮 44 条（数学 15、英语阅读 6、计算机计算思维 7、语文现代文阅读 7 + 古诗文鉴赏 9）+ 等价无穷小轮 22 条（`tip-math-218`…`239`）+ 高数一“直接得出数”速算结论 30 条（`tip-math-240`…`269`）+ 按 79 集课程目录审计补缺 18 条（`tip-math-270`…`288`：一元二次方程、不等式、三角公式、几何/集合/逻辑等初等预备 + 根唯一性、恒等式、中值定理证明、切线放缩）+ 用户三图极限基础轮 5 条（`tip-math-289`…`293`：极限四则、未定式路线图、等价无穷小总表、1+□、0/0化简/通分）+ 山东专升本高数公式速查 7 条（`tip-math-294`…`300`：各章完整公式表）；含 `1-cos x ~ x²/2` 的 `tip-math-001`；可搜索、分学科/章节/考点、收藏、抽背 |
| 背单词（核心 + 基础分层） | 顶部“背单词”：**3786 词 = 核心 2903 + 小学基础 883**。核心由 ECDICT 高频 3300 词重分层 + 用户提供的《高职高专英语3000词》去重新增 474 词；`the / and / am / i / is / are / was / were` 等 883 个基础词单独在“小学基础词汇”区域，不混在核心词里（人工按小学常见教材主题整理，非官方词表）。音标、词性、中译、英文释义、最多 2 条 Tatoeba 双语例句（3503 词有例句，283 词暂无）；**美音/英音系统语音朗读**；认识/生词/收藏、进度条、上一个/下一个、跳过；词表搜索；本地进度。手机版“单词”页签同样支持 |
| AI 接口 | 设置页填 OpenAI Chat Completions 兼容 Base URL、模型、API Key；测试连接；Key 用 Electron `safeStorage` 加密，界面不回显；未配置不发 AI 请求；另有 **“识图插件（画板答案审核）”** 可配置独立视觉模型；主模型 `qwen4-max` / `deepseek-v4.1-flash-1214` 等自动识图，插件只填模型时 Base URL/Key 自动沿用主模型；阿里千问 `qianwenaiapi.com` 域名自动处理；测试连接会发红蓝真实图片验证，不再只发文字 |
| AI 出题与审核 | AI 生成四类客观题初稿（界面 1–5 题）→ JSON/字段/答案形态校验 → 去重 → 待审核（`origin='ai'`，**不进正式练习**）→ 用户逐题勾选核对后入库；生成记录 `ai_generations`；无效输出拒绝 |
| 错题解析与 AI 精讲 | 所有题都有分步标准解析、常见错误、错因标签、修改方法；已提交且答错后可点“生成 AI 精讲”，输出“为什么这么做／怎么做／你错在哪／怎么改／步骤”，缓存 `ai_explanations`；可选 `diagnosisSteps` 显示**逐步骤错因推断**（看不到真实过程时标不确定，不冒充精确诊断） |
| 间隔复习 | 答错排入次日，复习答对按 1/2/4/7/15/30 天推进，答错重置；移出错题本同时移出计划；“间隔复习”页与今日复习卷（最多 80 题） |
| 模拟考试 | “模拟考试”页：**原创模拟卷、智能组卷（错题权重优先）、限时训练**；生成 `exam_sessions`、倒计时、提前交卷/到点自动交卷、分数与各科统计、历史进入统计；交卷后不能再作答/改画板；**模拟卷全为原创题，不是官方真题**。**抽题范围=当前学习进度勾选章节**（四科综合按各科进度）；考试页显示“高数X章/Y题 · …”并可打开设置修改。**多选题计分（四科通用）**：少选（只选部分正确选项、未选到错误项）得 1 分，含任一错误选项/多选/未选 0 分，全部选对得本题满分；模拟卷按题量等权（每题满分 100/题量，少选分封顶 1）；真题卷/AI 卷按该题 `score` 满分，少选加 1 分 |
| 统计 | 累计作答、总正确率、待复习数、已完成考试数、四科正确率、近 14 天作答柱状图、最近 10 场考试 |
| 规则变式 | 数学解析页：覆盖高数（一）七模块的**参数化规则变式**，每次 3 题、规则现算答案与步骤、答案默认隐藏；不写入题库；非数学题不假装生成 |
| 批量导入 | “学习工具→批量导入”：`.xlsx`、`.docx`、`.md`/`.markdown`、`.tex`/`.txt`（模板）→ 解析预览/错误清单 → 勾选权属声明 → 逐题写**草稿**（重复跳过；不进练习）→ 到题库管理逐题确认；支持 `fflate` 解 zip，不依赖 Office；不支持旧 .doc/.xls、图片、Word 表格 |
| AI 自动批改/作文批改 | “学习工具→AI 批改”：主观解答或作文，填题目/作文要求、作答、可选评分标准；AI 返回 0–100 参考分、level、总评、优点、逐条问题+改法、下一步、修改示例；保存 `ai_grades` 与最近 20 条历史；**不是官方评分，不入统计** |
| 画板答案与 AI 识图审核 | 数学练习题 + 真题卷（桌面/手机）画板可“提交画板答案”：弹窗选择 **不保存**（不落库、不请求）或 **保存并 AI 审核**；保存时把画板导出为 JPEG，连同题目/参考答案/原解析交给识图模型检查式子/步骤；结果显示“式子正确/部分正确/有错误/看不清”、识别到的式子、问题与建议、置信度；可重新打开上次审核、重新提交；**AI 判定 `correct`（核心式子和关键步骤正确）时自动把本题提交并计为回答正确（桌面走正常 `submitAnswer` 入库；手机练习写 `session.results`、数学真题卷写 `exam.answers`）**，`partial/incorrect/unclear` 只保存审核、不改变原答案与成绩。主模型不支持图片时，在“设置 → AI 接口 → 识图插件”（手机“我的 → 识图插件”）配置独立视觉模型；支持 OpenAI 兼容 `image_url`，同地址可沿用主 Key，Qwen 自动关闭思考 |
| 云同步 | “学习工具→云同步”：WebDAV 目录 URL+用户名+应用密码（safeStorage 加密）；上传当前 SQLite 快照（PUT）或下载最新快照（校验 SQLite 头后存 `backups/cloud-study-*.db`，不覆盖现库）；**手动快照同步，不是实时双向合并**。另新增 **“生成手机 JSON 快照”**（桌面 SQLite → 手机 JSON 单向导出：错题/收藏/统计/复习/近期考试；不含 API Key、单词、AI、自定义题、画板）和 **“导入手机 JSON 快照（手机 → 桌面反向合并）”**（只合并收藏/错题/复习计划，不导入统计/考试历史/AI/自定义题/画板，不覆盖已有答题明细） |
| 协作白板 | “学习工具→协作白板”：主机开房得局域网地址+6 位房间码，同局域网另一台应用加入；每次保存同步整份画板（last-write-wins，非 CRDT）；仅可信局域网明文 HTTP，非账号认证；不写个人练习画板 |
| 掌托误触过滤 | 默认启用：触摸接触面 >48px 或最近 1.2s 内使用过 pen 时忽略该触摸；启发式，非硬件级；不影响鼠标/正常触屏 |
| 真题卷（22 套全文抄录 + 20 套原卷 PDF 档案 + 授权导入 + AI 整套出卷） | 顶部“真题卷”：**2021–2025 的 20 套历年真题 + 2026年12月一模语文/高数一已全部逐题抄录入库（22 套/845 题）**（`builtin-2021-*`…`builtin-2025-*` + `builtin-2026-12-chinese-mock1` / `builtin-2026-12-math1-mock1`；手机同样内置；作答中不显示答案，交卷后显示参考答案/评分参考，不用 PDF；2025英语原卷仅55分、2025计算机原卷仅93分，缺载不编造，见 [60](docs/60-transcribe-all-2021-2025-real-exams.md)）；**真题原卷库**内置用户提供的 2021–2025 共 **20 套/23 份 PDF**（**数学只保留高数一 5 套，数二/数三共10套/12份PDF已移除**；英语/计算机/语文各5套），可按学科/年份筛选，用系统 PDF 阅读器打开原卷/答案；**授权 JSON 导入**按官方题型分区，客观自动判分（多选题少选得1分、错选0分、全对满分）、主观参考答案自评、成绩存档；右上角 **AI 整套出卷**按所选真题的题型/题量/分值**一次生成整套卷**（数学 21、英语 33、计算机 65、语文 40 题；100 分/120 分钟），橙色“AI 原创 · 非真题”，整卷校验通过后一次出现，不再逐题出；**生成时自动查重 + 出完题后最终检查**（卷内、同科旧 AI 仿真卷相似题干、题库已有题干；重复候选丢弃并让 AI 重出，仍不通过则拒绝入库，来源处记“已自动查重…”）；**结果页解析带完整选项**（正确项高亮“正确答案”、已选项标“你的选择”，不再只显示答案和我的答案）；原卷 PDF 原样保存，仅作档案；22 套抄录卷全部为结构化自动判分/自评题 |
| 图片入库（QQ截图粘贴 / 文件 / 拖入） | 顶部“图片入库”：QQ/微信截图后直接 Ctrl+V，或选 PNG/JPG/WebP 文件、拖入；AI 识图分类 **题目 / 答案·解析 / 技巧**，先预览后保存：题目→题库（可直接保存为已审核题，或存草稿稍后核对）；答案/解析→题库管理底部“图片答案卡”（不进入练习，不冒充练习题）；技巧→技巧库（用户技巧，带“图片入库”徽标，可搜索/收藏）。支持单选、多选、判断、填空；主观题按填空题答案参考入库；unknown 不编造；原图不保存。**桌面端与手机版均已支持**：桌面细节见 [61](docs/61-image-import-and-view-switch-performance.md)，手机端（相册选图/拍照/粘贴截图，APK 20057/SW r41）见 [62](docs/62-mobile-image-import.md) |
| 选择题逐项辨析 | 选择题（单选/多选）解析新增 **逐项辨析**：每个选项单独成条，标“正确项/不选”，说明它是什么、为什么选/不选；错误项点出错误类型/典型干扰。**math-01/02/09 内置人工校对**；其余选择题在已配置 AI 时打开解析自动逐项生成一次并缓存（桌面 `app_settings`，手机 `state.optionAnalyses`），未配置时先显示正确/不选状态并提供按钮；题干/选项/答案修改后缓存自动失效；AI 漏项会拒绝缓存。覆盖章节练习解析（含错题重练/收藏/间隔复习）；真题卷/模拟考结果页暂未接入。详见 [63](docs/63-choice-option-analysis.md) |
| 手机版（Android APP + PWA） | `mobile/`：四科 8449 题章节练习（**每次新建章节练习随机打乱，续做保持原顺序**）、**每题旁 💡 小技巧（做题提醒 + 相关技巧卡）**、**题目下方内嵌完整演算画板（与手绘画板共用草稿）**、**横屏适配（844×390 双栏：题目左/画板右 sticky、顶底栏压缩、转屏自动重算画布）**、**画板答案：保存/不保存 + AI 识图审核 + 识图插件（练习页与真题卷）；AI 判正确自动过关**、**填空题数学符号键盘（α/δ/ln/√/∞ 等）**、分步解析、错题本、收藏、428 条技巧按章节搜索、筛选与收藏、**背单词 3786 词（核心 2903 / 小学基础 883）**、本地进度、**视频课堂**（4 门课 407 集）、**模拟考试（随机组卷/限时/自动交卷）**、**间隔复习（2/4/7/15/30 天）**、**完整统计（四科正确率/近14天作答柱/考试历史）**、**AI 接口设置（“我的”页直接填写 API Key + 测试 API 连接；原生 HTTP/允许 http 自建网关；支持阿里百炼 Qwen4-Max 兼容地址自动规范化与 enable_thinking:false、DeepSeek）+ AI 批改/作文批改 + AI 错题精讲（含逐步骤误因推断）**、**AI 整套出卷（4 套真题结构，一次生成、整套作答、客观判分+主观自评；JSON 容错 + 自动重试/拆小批 + reasoning 空 content 自动抬高 max_tokens）**、**真题卷/授权卷每题演算板 + 交卷后逐题 AI 解析（为什么/快速公式/步骤）**、**授权真题 JSON 导入**、**内置 **22 套抄录卷**（2021–2025 二十套 + 2026-12 两套；2025 英语 55 分/计算机 93 分按原卷实有）、真题原卷 PDF 库（20 套/23 份，仅档案；内置 PDF.js 阅读；数学仅高数一）**、**AI 单题出题 + 题库管理（草稿→确认入库→撤回/删除→人工编辑题干/选项/答案/解析）**、**批量导入（文本模板/@字段 + .md/.txt/.tex/.docx/.xlsx，先存草稿）**、**图片入库（相册选图/拍照/粘贴截图 → AI 识别题目/答案/技巧；题目入库/草稿、图片答案卡、技巧库；APK20058/SW r42）**、**选择题逐项辨析（每个选项是什么/为什么选或不选；内置 math-01/02/09 + 已配置 AI 自动生成缓存）**、**本地备份/恢复 + WebDAV 云快照**、**手绘草稿画板（笔/荧光笔/橡皮、指针压感笔迹、6 种形状、纯文字、KaTeX LaTeX 公式→透明PNG、图片上传、撤销/重做、50–300% 缩放/平移、点选/矩形框选多选移动删除、PNG/PDF 整板导出）**、**协作白板（加入桌面主机房间，查看/续画/整板发送）**。Android APK 用 Capacitor 7.4.5 包装；手机版与电脑版对齐**仍在进行中**：桌面画板仍有自由曲线套索/截图等高级功能待补齐；已有部分字段的双向手动快照（桌面→手机导出；手机→桌面反向合并收藏/错题/复习），不是全量实时同步，见 [20 号文档](docs/20-mobile-feature-parity-progress.md) |
| 视频课堂（B 站免费全程课） | 顶部“视频课堂”：4 门免费公开课、407 个分集；数学 79（山东高数一，更新中）、英语 62（2027 山东新考纲）、计算机 217（2027 山东合集）、语文 49（26/27 通用含山东）；分集搜索/上下集/记住进度；点击后用 **B 站官方 iframe 播放器** 在应用内播放；外部打开兜底；不下载视频、不绕过付费、不预置课程内容 |
| 画板/做题/本地数据 | 原有能力保留：压感 Pointer、笔/高亮/橡皮、**鼠标书写平滑（速度自适应防抖，默认开/可关）与二次曲线笔画**、形状/坐标轴、文字/LaTeX/图片/截图、套索、50–300% 缩放、撤销重做、PNG/PDF 导出、提交锁定；作答/画板/计时自动保存；WAL+完整同步、启动备份 14 份；schema v4 自动迁移与种子升级 |

![AI 出题初稿待审核](artifacts/screenshots/07b-ai-generated.png)

更多截图：[AI 错题精讲](artifacts/screenshots/04b-ai-explanation.png)、[技巧库](artifacts/screenshots/14-tips.png)、[考试中心](artifacts/screenshots/13-exam-centre.png)、[AI 设置](artifacts/screenshots/09-settings.png)、[题库管理](artifacts/screenshots/06-bank-initial.png)、[AI 批改](artifacts/screenshots/17-ai-grade.png)、[协作白板](artifacts/screenshots/18-collab-whiteboard.png)、[首屏](artifacts/screenshots/01-practice-initial.png)、[画板展示](artifacts/screenshots/12-board-showcase.png)。

## 3. 明确没做 / 不能宣称

- **没有从网络预置官方真题**；现有 20 套/23 份真题 PDF 来自你提供的 zip（数学只保留高数一；数二/数三已移除），2021–2025 二十套与2026年12月一模语文/高数一均已全文抄录为可作答试卷（22 套/845 题）；原卷 PDF 仅作档案、原样内置仅供个人学习，扫描/回忆版与原卷答案的完整性以其 PDF 为准。主题库和 AI 整套出卷都不是官方真题；AI 整套卷已明确标“非真题”。授权 JSON 导入仍要求来源/许可/勾选授权声明。
- **视频课堂**是 B 站公开课的导航 + 官方嵌入播放器，不是下载视频/通用浏览器；视频版权归 UP 主，免费状态是 2026-12-23 快照，后续可能变化；不能保证每集可播或内容贴合 2027 考纲，加载失败时用“在 B 站打开”兜底。
- **没有听力音频**：山东 2027 英语官方不考听力，本版本不把听力放入统考范围。
- **AI 未用真实第三方模型/真实 Key 实测**：验收用本地 OpenAI 兼容 Mock（出题、精讲、逐步骤推断、批改、连接测试）；真实输出的正确性、延迟、费用由你所选服务负责；AI 题必须人工确认，AI 批改/讲解不是官方评分或逐行确定性诊断。
- **扩展题未经教师逐题审定**：1920 道为多路 AI 批量起草，数学有逐题 SymPy 证据、计算机 121 道有实际执行/复算、英语/语文有机器校验与抽查；不等同精品题或人工终审。
- **协作与云同步有限**：协作是局域网整板 last-write-wins，未在两台真实电脑/防火墙下验收；云同步是 WebDAV 手动快照，不实时合并记录；下载恢复仍需按 README 手动替换（无一键恢复 UI）。
- **规则变式**只覆盖数学七模块的 7 类模板，不是全部题库全量；没有把变式写回题库；非数学无规则变式。
- 批量导入仅解析文本；不支持旧 .doc/.xls、Word 表格、图片 OCR、LaTeX 整份文档编译；DOCX/XLSX 用最小合成文件测试，未用所有真实 Office 样式文件验收。
- 没有主观作文的本地自动评分；没有老师审核/云排名；没有真实数位板/触屏/多屏/物理断网/强制结束/干净机安装人工验收。

完整说明见 [11 号文档](docs/11-v2.0-features-and-verification.md)。

## 4. 开发与校验命令

```powershell
pnpm dev
pnpm build
pnpm start
pnpm typecheck                 # vue-tsc + tsc
pnpm test                      # 74 项，14 个文件（含协作 CORS 预检、手机 JSON 快照导出/反向合并用例、抄录卷/高数一原卷库用例、图片入库用例）
pnpm validate:qbank            # 8449/8449；JSON Schema 2020-12 + 业务校验
node scripts\validate-study-tips.mjs  # 428 条技巧校验（含题库章节对齐 + 等价无穷小 + 速算结论 + 课程审计补缺）
pnpm test:e2e                  # 需先 build；真实 Electron 主 E2E（34 步 + 本地 Mock AI）
node scripts\e2e-v2.mjs        # v2 新功能 UI E2E（13 步；含 428 技巧按 30 章分组与章节筛选/真题原卷库/AI 整套出卷/背单词与本地 Mock AI/图片入库）
node scripts\e2e-transcribed.mjs # 抄录卷专项（5 步；语文40题/高数一21题、交卷后答案、符号键盘、原卷库仅高数一）
node scripts\build-mobile-pwa.mjs   # 生成 mobile/ 资源与 release/ZhiSheng-Mobile-PWA-2.0.0.zip
node mobile\serve.mjs 4173     # 手机同 Wi‑Fi 打开终端打印的地址
node scripts\e2e-mobile.mjs    # 真实 Edge 手机视口 + 离线 PWA 验收
node scripts\update-bilibili-courses.mjs  # 重新核验/刷新 B 站免费课程快照（需要 Edge）

# 数学/数值验算（可选 .venv 开发依赖）
.\.venv\Scripts\python scripts\verify_math.py
.\.venv\Scripts\python scripts\verify_math_extra.py
.\.venv\Scripts\python scripts\verify_math_bulk.py   # 480 题 Ajv；SymPy 证据在 math-bulk-report.json

# Windows 打包（首次下载 Electron/NSIS；可设镜像）
pnpm dist:dir
pnpm dist
node scripts\smoke-packaged.mjs
```

## 5. 验收结果一览（2026-12-23，v2.0.0）

| 检查 | 结果 | 证据 |
|---|---|---|
| 题库结构/合法性 | **8449/8449 通过，0 错误**；数学 2424、英语 1505、计算机 2615、语文 1905；判断题 1094 道只在英语/计算机/语文，数学 0 道；数学章节9个（函数225/极限255/连续225/…）；数学难度1 141；无母题变式；31章均+200（共6200）；bankVersion 3.1.0 | `artifacts/qbank-validation-200.log` |
| 数学/数值验算 | 原检查 **15/15**；额外 14 题 **85/85**；math-bulk **480 题逐题 SymPy 证据 + Ajv 480/480**；computer-bulk **121 项执行/复算通过** | `answer-verification-report.json`、`math-extra-verification-report.json`、`math-bulk-report.json`、`computer-bulk-report.json` |
| 技巧库 | **428 条**（math 300 / english 36 / computer 40 / chinese 52）；按题库章节归为 **30 章**（数学另含学习与应试），章内按 `category` 类型装框、框内分隔，累计新增 126 条 = 章节整合 44 + 等价无穷小 22 + 速算结论 30 + 课程审计补缺 18 + 极限基础三图 5 + 公式速查 7；Schema/字段/关键词/难度/ID/标题唯一全部通过；章节目录与题库一致、30 章全覆盖；数学 300 条的 **3038 段** KaTeX 公式解析通过；SymPy 45 项等价 + 37 项速算公式核验 0 failed | `data/study-tips.json`、`data/study-tip-chapters.json`、`artifacts/study-tips-course-gap-validation.json`、`artifacts/quick-tips-sympy-verification.json`、`docs/29-math-course-79-episode-audit.md` |
| 背单词 | **3786 词（核心 2903 / 小学基础 883）**；3503 词有双语例句，283 词暂无；新增 474 个 PDF 单词 + 12 个基础变形补充；字段完备（音标/词性/中译/英文释义/例句）；E2E 读取并操作验证分层、新增 abstract、基础区 the/is/are | `data/english-vocabulary.json`、`artifacts/english-vocabulary-merge-report.json` |
| 单元/仓储/集成测试 | **15 文件 78 项通过**（含协作 CORS 预检、桌面 SQLite → 手机 JSON 快照导出、手机 JSON → 桌面 SQLite 反向合并、真题卷 AI 解析字段校验、画板答案 AI 识图/识图插件/持久化、AI 卷题干查重、deepseek-v4.1-flash 自动识图、只填模型插件/真实红蓝图连通/假识图失败、清洗后题库无母题变式/数学无判断题、旧种子题归档用例、数学入门（难度1）25题模拟卷回归、学习进度/章节拆分/组卷过滤、多选题少选计分/错选0分/全对满分、抄录卷结构化校验/内置seed/原卷库只保留高数一、图片入库 AI 识别/题目入库/答案卡/技巧库/unknown 拒绝、schema v5 迁移、选择题逐项辨析内置/生成/漏项拒绝/非选择题拒绝） | `artifacts/vitest-option-analysis.log` |
| 类型检查 | web/node 均 **0 错误** | 本次执行，见 [09](docs/09-qa-and-verification-report.md) |
| 生产构建 | **成功** | `out/` |
| 真实 Electron 主 E2E | **35 步通过，0 pageerror、0 console.error**（含本题小技巧/公式速查、画板答案不保存/保存并 AI 识图审核→correct 自动提交 math-01 并打开解析、设置识图插件并用红蓝真实图片测试连接）；初始 8449 → 最终 8452：AI Mock、待审核、重启恢复（题库已清洗，数学无判断题）；math-01 提交后逐项辨析 4 项（正确项/不选/漏掉分母/典型误算） | `artifacts/e2e-desktop-option-analysis.log` |
| 抄录卷专项 UI E2E | **5 步通过，0 pageerror、0 console.error**：22 套全文抄录卷；内置语文40题/高数一21题；作答中不显示参考答案/解析；交卷后 40/21 题参考答案与评分参考全部可见；语文客观2/20、数学客观4/8判分；数学符号键盘 π 插入光标；原卷库 20 套、数学仅高数一 5 套（无数二/三）；`real_papers` 数据来自全文抄录 | `artifacts/e2e-transcribed-all.log` |
| v2 新功能 UI E2E | **13 步通过，0 pageerror、0 console.error**：技巧库 **428 条按 30 章分组、同类型（考点）装一个框且框内虚线 ◆ 分隔（函数极限 132 = 极限与连续 82 + 函数 50 两框）**、章节筛选（高数·函数极限 132 / 英语·阅读理解 6）、统计、限时训练、Markdown 导入、AI 批改 Mock、协作房间、B 站视频课堂、**真题卷演算板 + 画板答案保存并 AI 识图审核 + 结果解析带完整选项（正确答案/我的选择） + 交卷后 AI 解析（为什么/快速公式/步骤）**、**真题原卷库 20 套（数学仅高数一）、内置 22 套抄录卷（2021–2025 20套 + 2026-12 2套；语文40题/高数一21题等）、AI 整套出卷 65 题/100 分/6 大题**（Mock，故意注入重复题→自动查重重出），以及**背单词分层 3786 词**、**图片入库（Ctrl+V 粘贴/文件上传→AI 分类→题目/答案卡/技巧分别入库）**；KeepAlive 后统计页/题库/技巧库激活刷新正常 | `artifacts/e2e-v2-option-analysis.log` |
| 手机 PWA E2E | **通过**（真实 Edge 390×844、hasTouch，**27 步**）：8449 题（极限255题）、答题、**章节练习每题 💡 小技巧（做题提醒/相关技巧卡）**、**题目下方内嵌画板落笔/撤销**、**844×390 横屏双栏（题目左/画板右 sticky、画板首屏可落笔并转回竖屏）**、**画板答案：练习不保存不请求；数学真题卷保存并 AI 审核→correct 自动填标准答案、重开不重复请求**、**AI 整卷自动查重（注入重复题→21题无重复）与结果解析带完整选项**、**技巧库同类型（考点）一个框+虚线 ◆ 分隔**、**阿里百炼 Qwen4-Max 根地址自动补 compatible-mode/v1 + enable_thinking:false 测试连接成功**、错题/收藏、技巧按章节（428 条 / 30 章、132 / 6 条筛选）、新技巧卡与“例题拆解/易错提醒”、搜索“通分”命中、AI 错题精讲、视频课堂、背单词 3786、模拟考试/复习/统计、**“我的”页保存 API Key → 测试 API 连接（reasoning 空 content 自动抬高 max_tokens 重试成功）→ AI 批改**、**AI 整套出卷 JSON 容错/首批截断自动重试拆成 3+2 题 → 21 题整卷**、AI 整套出卷与作答（**真题卷演算板 + 交卷后逐题 AI 解析**）、题库草稿/授权真题/PDF 库、备份与 WebDAV、画板、批量导入（文本/Word/Excel）、人工编辑、**协作白板加入/拉取/续画/发送**、**图片入库（选图→AI识别→题目入库/图片答案卡/技巧库并可搜索）**、**选择题逐项辨析（math-01 内置 4 项 + math-add-1460 AI 自动生成缓存）**、Service Worker 断网 reload | `artifacts/e2e-mobile-option-analysis.log`；截图 `21-mobile-tips.png`、`24-mobile-landscape-practice.png`、`30-mobile-tips-grouped.png`、`29-mobile-board-answer-review.png`、`28-mobile-collab.png`、`33-mobile-image-question.png`、`34-mobile-image-answer-cards.png`、`35-mobile-option-analysis.png` 等 |
| 打包版冒烟 | **通过**（8449 题、计算机 2615；版本 2.0.0；打包 DB real_papers=22；未干净机安装；未签名） | `artifacts/smoke-packaged-option-analysis.log` |
| 真实 AI 服务/真实 WebDAV/真实两机协作/硬件 | **未执行人工验收** | 见 [11 号文档](docs/11-v2.0-features-and-verification.md) |

## 6. 交付文档

| 主题 | 文档 |
|---|---|
| **v2.0 历史口径：旧 5030 题/技巧库/全部新功能/验证**（后已清洗为 8449，见 52、53、55、56 号） | [11-v2.0-features-and-verification.md](docs/11-v2.0-features-and-verification.md) |
| v1.1 山东 2027 范围、AI 接口、第一轮 100 题 | [10-shandong-2027-and-ai-v1.1.md](docs/10-shandong-2027-and-ai-v1.1.md) |
| v1.0 产品/布局/数据库/题库 schema/画板/架构/排期（历史正文，顶部有更新提示） | [01](docs/01-product-scope-and-acceptance.md)、[02](docs/02-layout-and-flows.md)、[03](docs/03-database-design.md)、[04](docs/04-question-bank-json-schema.md)、[05](docs/05-board-and-diagnosis-design.md)、[06](docs/06-architecture-and-directory.md)、[07](docs/07-test-plan-and-schedule.md) |
| 当前验证记录 | [09-qa-and-verification-report.md](docs/09-qa-and-verification-report.md) |
| **真实考试卷（授权导入）与手机 PWA** | [12-authorized-real-papers-and-mobile.md](docs/12-authorized-real-papers-and-mobile.md) |
| **B 站视频课堂（免费全程课与官方嵌入）** | [13-bilibili-video-classroom.md](docs/13-bilibili-video-classroom.md) |
| **手机 Android APP（APK 打包/安装/签名）** | [14-android-app-package.md](docs/14-android-app-package.md) |
| **计算机题库充实 + 真题卷 AI 出题** | [15-computer-topics-and-ai-practice-papers.md](docs/15-computer-topics-and-ai-practice-papers.md) |
| **数学技巧扩充 + 英语背单词 3300（初始版本）** | [16-math-tips-and-english-vocabulary.md](docs/16-math-tips-and-english-vocabulary.md) |
| **《高职高专英语3000词》合并 + 核心/小学基础分区（当前 3786 词）** | [18-english-vocabulary-3000-merge.md](docs/18-english-vocabulary-3000-merge.md) |
| **四科技巧按题库章节整合：345 条 / 30 章（当时快照）** | [22-tips-chaptered-2027.md](docs/22-tips-chaptered-2027.md) |
| **手机版批量导入 Word / Excel（.docx / .xlsx）** | [23-mobile-office-import.md](docs/23-mobile-office-import.md) |
| **手机版协作白板：加入桌面主机房间** | [24-mobile-collab-whiteboard.md](docs/24-mobile-collab-whiteboard.md) |
| 等价无穷小扩充：新增 22 条（当时 367 条 / 数学 239） | [25-equivalent-infinitesimals-expanded.md](docs/25-equivalent-infinitesimals-expanded.md) |
| **手机草稿画板增强：BoardDocument、形状/文字/图片、重做、PDF 导出** | [26-mobile-board-enhancement.md](docs/26-mobile-board-enhancement.md) |
| **桌面 SQLite → 手机 JSON 学习快照（单向导出）** | [27-desktop-to-mobile-snapshot.md](docs/27-desktop-to-mobile-snapshot.md) |
| 山东专升本高数一“直接得出数”速算结论 30 条（当时 397 条 / 数学 269） | [28-high-math-quick-results-2027.md](docs/28-high-math-quick-results-2027.md) |
| **高数一全程班 79 集目录审计：补 18 条初等预备/证明题（现 416 条 / 数学 288）** | [29-math-course-79-episode-audit.md](docs/29-math-course-79-episode-audit.md) |
| **手机 JSON → 桌面 SQLite 反向合并：收藏/错题/复习计划** | [30-mobile-to-desktop-snapshot-import.md](docs/30-mobile-to-desktop-snapshot-import.md) |
| **手机草稿画板：50–300% 缩放与平移（整板导出）** | [31-mobile-board-zoom-pan.md](docs/31-mobile-board-zoom-pan.md) |
| **手机草稿画板：真实指针压感笔迹** | [32-mobile-board-pressure.md](docs/32-mobile-board-pressure.md) |
| **手机草稿画板：点选单个元素、拖动移动、删除选中** | [33-mobile-board-select-move-delete.md](docs/33-mobile-board-select-move-delete.md) |
| **手机草稿画板：KaTeX LaTeX 公式 → 透明 PNG 插入** | [34-mobile-board-latex-insert.md](docs/34-mobile-board-latex-insert.md) |
| **登录 B 站取 p19 AI 字幕：新增等价无穷小「数轴法」** | [35-math-course-ai-subtitle-ep19.md](docs/35-math-course-ai-subtitle-ep19.md) |
| **手机草稿画板：矩形框选多选 + 整组移动/删除** | [36-mobile-board-marquee-multiselect.md](docs/36-mobile-board-marquee-multiselect.md) |
| **题库扩充：每科每章 +100 题（2130 → 5030；历史，后已清洗为 8449，见 52、53、55、56 号）** | [37-qbank-100-more-per-chapter.md](docs/37-qbank-100-more-per-chapter.md) |
| **练习随机顺序 + 手机“我的”页直接填写 API Key** | [38-practice-shuffle-and-mobile-api-key.md](docs/38-practice-shuffle-and-mobile-api-key.md) |
| **真题卷逐题演算板 + 交卷后逐题 AI 解析（为什么/快速公式）** | [39-real-paper-scratchpad-and-ai-analysis.md](docs/39-real-paper-scratchpad-and-ai-analysis.md) |
| **手机 API 不能用：CapacitorHttp 原生 HTTP 配置修复 + 测试连接/错误诊断** | [40-mobile-api-connectivity-fix.md](docs/40-mobile-api-connectivity-fix.md) |
| **AI 整套出卷：JSON 数组容错 + 自动重试/拆小批（手机）** | [41-ai-paper-json-parser-and-adaptive-retry.md](docs/41-ai-paper-json-parser-and-adaptive-retry.md) |
| **手机整卷：多格式回复体 + reasoning 空 content 自动抬高 max_tokens** | [42-mobile-ai-reply-shapes-and-reasoning-token-retry.md](docs/42-mobile-ai-reply-shapes-and-reasoning-token-retry.md) |
| **做练习时题目旁“小技巧”按钮（做题提醒 + 相关技巧卡）** | [43-question-small-tip-button.md](docs/43-question-small-tip-button.md) |
| **手机练习页题目下方内嵌画板 + 阿里百炼 Qwen4-Max API 适配** | [44-mobile-inline-practice-board-and-qwen4max.md](docs/44-mobile-inline-practice-board-and-qwen4max.md) |
| **极限基础三图进技巧库/提示 + 118 题解析逐步化（通分/1+□/约分/等价替换）** | [45-limit-foundation-tips-and-detailed-explanations.md](docs/45-limit-foundation-tips-and-detailed-explanations.md) |
| **1+□ 配方逐题写清 + 7 章山东专升本高数公式速查长卡（428 条技巧）** | [46-math-formula-sheets-and-1plus-hints.md](docs/46-math-formula-sheets-and-1plus-hints.md) |
| **手机版横屏适配：练习页题目左/画板右双栏、顶底栏压缩、转屏重算画布** | [47-mobile-landscape-practice-layout.md](docs/47-mobile-landscape-practice-layout.md) |
| **画板答案保存/不保存 + AI 识图审核 + 双端识图插件（练习+真题卷）** | [48-board-answer-ai-vision-review.md](docs/48-board-answer-ai-vision-review.md) |
| **AI 整套卷自动查重 + 结果解析显示完整选项（正确答案/我的选择）** | [49-ai-paper-dedupe-and-result-options.md](docs/49-ai-paper-dedupe-and-result-options.md) |
| **技巧库：同类型（考点）技巧装进同一个框、框内虚线 ◆ 分隔** | [50-tips-grouped-by-type.md](docs/50-tips-grouped-by-type.md) |
| **识图修复：qwen4-max / deepseek-v4.1-flash-1214 自动识图、只填模型插件、红蓝图实测** | [51-vision-models-deepseek-qwen-fix.md](docs/51-vision-models-deepseek-qwen-fix.md) |
| **题库清理：先剔除全部 2900 道“母题变式”套壳题 + 数学判断题（→2119），再补 105 道数学入门题（→2224），拆章再补 14 道（→2238）；旧库自动归档（后每章+200→8438，见56；再+11→8449，见58）** | [52-remove-variant-wrapper-and-math-truefalse.md](docs/52-remove-variant-wrapper-and-math-truefalse.md) |
| **补 105 道数学入门（难度1）独立题：修复“数学25题卷只有22道”**（后拆章再补14道，见55；后每章+200→8438，见56；再+11→8449，见58） | [53-add-math-easy-questions.md](docs/53-add-math-easy-questions.md) |
| **多选题规则：少选得 1 分、错选 0 分、全对满分（四科考试通用；桌面/手机成绩单与逐题判定）** | [54-multiple-choice-partial-credit.md](docs/54-multiple-choice-partial-credit.md) |
| **学习进度（每科自选章节），数学“函数/极限/连续”拆分；练习/组卷只从进度出题** | [55-learning-progress-and-math-chapter-split.md](docs/55-learning-progress-and-math-chapter-split.md) |
| **每章 +200 道独立原创题（+6200，题库 2238→8438，bankVersion 3.0.0，APK 20052/SW r36；后见58加11题→8449）** | [56-add-200-per-chapter.md](docs/56-add-200-per-chapter.md) |
| **画板审核正确自动过关 + 填空数学符号键盘 + 鼠标书写优化（APK 20053/SW r37）** | [57-board-auto-pass-math-symbols-mouse-writing.md](docs/57-board-auto-pass-math-symbols-mouse-writing.md) |
| **用户截图极限题入题库 + 10 道同类题（数学2424/极限255，题库8449，bankVersion3.1.0，APK20054/SWr38）** | [58-add-user-limit-question-and-10-similar.md](docs/58-add-user-limit-question-and-10-similar.md) |
| **2026年12月一模语文/高数一全文抄录 + 数学原卷只保留数一（题库8449，APK20055/SWr39）** | [59-transcribe-dec-mock-chinese-math1-and-math1-only.md](docs/59-transcribe-dec-mock-chinese-math1-and-math1-only.md) |
| **全部上传真题抄录完成：2021–2025 二十套 + 2026-12 两套（22套/845题，APK20056/SWr40）** | [60-transcribe-all-2021-2025-real-exams.md](docs/60-transcribe-all-2021-2025-real-exams.md) |
| **图片入库（QQ截图粘贴/文件→AI识别题目/答案/技巧）+ 切换懒加载/KeepAlive优化（桌面端，安装包已更新）** | [61-image-import-and-view-switch-performance.md](docs/61-image-import-and-view-switch-performance.md) |
| **手机版图片入库：相册选图/拍照/粘贴截图→AI识别题目/答案/技巧（APK 20057 / SW r41）** | [62-mobile-image-import.md](docs/62-mobile-image-import.md) |
| 数学技巧九章整理（历史口径 301 条 / 数学 202） | [19-math-tips-reorganized-2027.md](docs/19-math-tips-reorganized-2027.md) |
| **手机版与桌面版功能对齐（进行中）：已补模拟考试/间隔复习/完整统计** | [20-mobile-feature-parity-progress.md](docs/20-mobile-feature-parity-progress.md) |
| **用户提供的 30 套真题原卷 + 真题界面 AI 整套出卷**（后按59号：数学只保留高数一，原卷库 20 套/23 份） | [17-user-real-papers-and-whole-paper-ai.md](docs/17-user-real-papers-and-whole-paper-ai.md) |
| 历史重庆 2026 调研（已被取代） | [08](docs/08-question-research-and-gap-report.md) |
| 山东官方来源原始核验 | [research/shandong-source-research.md](research/shandong-source-research.md) |
| 机器可读题库 / Schema | `data/question-bank.json`、`schemas/question.schema.json`、`schemas/question-bank.schema.json` |
| 批量导入模板 | 学习工具页内模板；`scripts/e2e-v2-import.md` 是测试样例 |

## 7. 数据位置、升级与恢复

- 默认数据位置以“设置 → 本地 SQLite 数据库”显示为准；`ZSB_STUDY_DATA_DIR=<目录>` 可完全隔离测试/演示。
- 每次启动自动 `VACUUM INTO` 备份，保留最近 14 份；设置页有“立即备份”“打开数据目录”。
- **schema v4** 自动迁移（v3 的 `review_schedules`、`exam_sessions`、`ai_grades` + v4 的 `real_papers`、`real_paper_attempts`；v2 的 `origin`/`ai_*` 保留）。v1.1 升级到 v2.0：种子题原有 25 题不变，新增 480 题/科；旧种子题如来源/内容修订会在启动时更新（`ensureSeed`，`reviewedBy='ai-assisted-bulk-qa'`只用于扩展题）。
- 云下载备份存到 `backups/cloud-study-*.db`，不会覆盖 `study.db`。恢复步骤：关闭应用 → 备份/另存当前 `study.db` → 把要恢复的备份复制为 `study.db` → 删除同目录 `study.db-wal`、`study.db-shm` → 启动。应用运行时不要替换数据库文件。
- API Key 用系统安全存储（Windows DPAPI）加密，换机器/Windows 用户可能需重填；WebDAV 密码同样；备份文件包含学习数据，请妥善保管。
