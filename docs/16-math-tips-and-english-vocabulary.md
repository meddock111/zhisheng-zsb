# 16 数学技巧扩充 + 英语背单词模块

> 日期：2026-12-24（Asia/Shanghai）。回应“数学技巧太少，加导学课/函数/求导/抓大头/因式分解；英语加 3000+ 单词，带读音、音标、翻译、例句、词性”。

> **后续更新（2026-12-24）**：用户提供了《高职高专英语3000词》PDF；已去重并入 474 个新单词，并把核心词与小学基础词分开。当前词库为 **3786 词（核心 2903 / 小学基础 883）**，基础区包含 the/and/am/i/is/are 等。本文的 3300 词、3115 例句是初始版本的历史数据，详见 [18 号文档](18-english-vocabulary-3000-merge.md)。

## 1. 数学技巧：从 68 条扩到 142 条

数据：`data/study-tips.json`；脚本：`scripts/add-math-tips.mjs`（幂等，重跑只替换 `tip-math-069`…`tip-math-142`）；校验：`node scripts/validate-study-tips.mjs`，日志 `artifacts/study-tips-validation.log`。

- 原来 167 条（数学 68、英语 30、计算机 33、语文 36）。
- 新增 **74 条数学技巧**，数学 **142 条**，全部技巧 **241 条**。题型 Schema、字段完整、ID 唯一、标题唯一、关键词/难度/来源全部通过；数学新增片段的 KaTeX 解析通过校验。
- 新增分类：

| 新分类 | 条数 | 覆盖 |
|---|---:|---|
| 导学课 | 11 | 学习顺序、三遍做题法、公式卡背法、选择题特值排除、填空三查、步骤分、证明题翻译/辅助函数、错题本、每日计划、审题三件事、代值/逆运算检查 |
| 函数 | 19 | 定义域红线、相同函数、分段函数、换元/配凑求解析式、奇偶性、复合函数单调性与定义域、反函数、二次函数最值与配方、零点、指数/对数、值域、抽象函数 |
| 极限抓大头 | 11 | x→∞最高次、x→0最低阶、有理式三句口诀、根号提最高次、∞−∞通分/有理化、等价无穷小加减边界、系数符号、增长速度阶层、无穷小乘有界、1^∞、含参数分类 |
| 因式分解 | 14 | 提公因式、平方差、完全平方、十字相乘、分组、立方和差、配方、拆添项、分式约分定义域、分母有理化、双根号、整体换元、漏“1”、展开回乘 |
| 求导 | 17 | 先化简、基本导数表、积/商法则、链式、多层链式、对数求导、隐函数、参数方程、分段点左右导数、可导与连续、切线法线、单调、极值、凹凸拐点、高阶导数、变限积分求导 |
| 计算与检验 | 2 | 代值/边界检查；解答题收尾四查 |

另外原有 68 条里的等价无穷小、泰勒、基本导数/积分公式仍保留。**不是官方资料或视频字幕抄录**；均为原创口诀/规则整理，例题为自制。

## 2. 英语背单词：3300 词

### 2.1 页面与交互

- 桌面顶部导航新增 **“背单词”**；手机底部导航新增 **“单词”**（原有 6 个 tab 变 7 个，真实 Edge 手机视口验证可点）。
- 两个入口共用 `data/english-vocabulary.json`：
  - 单词卡：单词、音标、词性、中文翻译、英文释义、最多 2 条中英双语例句（保留 Tatoeba 句子编号与命中词形）。
  - **美音 / 英音**：桌面主进程通过 `app:speak-word` IPC 调用 Windows SAPI（`System.Speech.Synthesis`，`en-US` / `en-GB`；若没有对应口音则回退到可用的英语语音）；Android APK 用自定义 Capacitor `WordSpeech` 插件调用系统 `TextToSpeech`；PWA/浏览器用 Web Speech API `speechSynthesis`。全部现场合成，**没有随包音频文件**；无语音引擎/语音包时显示提示。
  - 流程：先隐藏释义 → “显示中文释义、词性和例句” → “认识，标记已掌握” / “不认识，加入生词” → 自动下一词。
  - 上方统计已掌握/生词/收藏与进度条；支持上一个、下一个、收藏、跳过；收藏不混入题目收藏。
  - 桌面“词表搜索”模式 / 手机搜索框：按英文或中文搜索，点结果进入对应词卡。
  - 进度保存在本机 `localStorage`（桌面 key `zhisheng.words.v1`；手机 key `zhisheng.mobile.words.v1`）；不跨设备同步。桌面/手机各有清空接口。
- 词条字段：`id, word, phonetic, partOfSpeech（中文词性数组）, posRaw（原词性缩写）, translation（中译行数组）, definition（英文释义）, examples[{en,zh,enId,zhId,form}]`。
- 3,300 词；3,115 词有双语例句（5,977 条），185 词暂无例句（界面会提示，并显示英文释义与中译）。

### 2.2 词表来源与许可（必须保留的说明）

- 词条：**ECDICT core 20k**（通过 FluentRead 的 `ecdict-core-full.json`，MIT，Copyright (c) 2025 Linwei；上游 skywind3000/ECDICT）。取频序前 3,300 个纯字母/连字符小写词形，丢弃没有音标或中译的条目。
- 例句：**Tatoeba** 中英句对（leonsilicon 导出包 v0.20260520.0，76,607 对，CC BY 2.0 FR，Tatoeba contributors；每条例句保留原 `enId`/`zhId`）。按词形/常见屈折形式匹配，最多取 2 条最短句；没有改写原句。部分中文译文为繁体。
- 详情与完整 MIT/CC-BY 文字：`data/english-vocabulary.LICENSE.md`；数据 meta 也带来源、许可、计数。
- **不是山东省 2027 官方词表**，只是 ECDICT 高频词顺序的前 3300 个可用词。若要“官方考纲 3000+”，需要提供有授权的官方词表再替换。
- 中文翻译上游来源有复杂性（ECDICT issue 也提到）；本项目用于个人学习、不单独出售词库；商用/再分发请自行核验。若无法接受该许可风险，可以只用 AI 自编词条替换。

### 2.3 生成与验证

- 生成：`scripts/build-english-vocabulary.py`；输入缓存 `artifacts/ecdict-core-full.json`、`artifacts/tatoeba/sentences.json`；输出 `data/english-vocabulary.json`、`artifacts/english-vocabulary-report.json`。
- 源数据：ECDICT core 20k（3,913,556 B），Tatoeba 中英 76,607 对（7,272,601 B）；词表 JSON 约 3.0 MB，打包进手机 App。
- E2E：桌面 v2 流程新增（背单词打开 `the`、音标 `ðə`、中文 `art. 那`、例句、标已掌握、词表搜索 `database`）；手机 Edge 流程新增（3300 词、音标/中译/例句、标已掌握、搜索 `database`）。
- 结果：v2 E2E **12 步**、手机 E2E **7 步**；主 E2E **32 步**。Windows SAPI 已用构建后的 Electron 做 IPC smoke：`speakWord('the','us')` 返回 `true`，PowerShell SAPI 进程约 1.97 秒后正常退出（本机有 `Microsoft Zira Desktop` en-US，无 en-GB，英音会回退）；Android 的 `WordSpeechPlugin` 已编译进 release APK（`TextToSpeech`），但**未在 Android 真机实际听取声音**；未测量音量/清晰度/不同设备语音包；没有预录音频文件可离线直接播放，播放依赖系统 TTS 引擎。
- 自动验收只读取/操作页面；不向真实外部服务上传学习记录。词库来源数据下载已缓存到 artifacts，最终用户安装包不联网。

## 3. 当前整体口径

- 题库仍是 **2130 题**（数学/英语/语文各 505，计算机 615）。
- 技巧库 **241 条**（数学 142、英语 30、计算机 33、语文 36）。
- 背单词 **3300 词**（双语例句 3115 词、5977 条；185 词无例句）。
- 其他既有功能、边界见 README、[11](11-v2.0-features-and-verification.md)、[12](12-authorized-real-papers-and-mobile.md)、[13](13-bilibili-video-classroom.md)、[14](14-android-app-package.md)、[15](15-computer-topics-and-ai-practice-papers.md)。
