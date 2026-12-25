# 18 用户提供的《高职高专英语3000词》并入 + 小学基础词汇单独分区

> 日期：2026-12-24（Asia/Shanghai）。用户提供 `<用户目录>\Documents\xwechat_files\<微信ID>\business\favorite\temp\高职高专英语3000词.pdf`，要求：看看有没有重复的，不重复的加进去；and / am / i / are 这种小学基础词汇不要放在主词库里，基础词汇放另一个区域。

## 1. 结果总览

| 项目 | 数量 |
|---|---:|
| 合并前高频核心词 | 3300 |
| PDF OCR 得到的不同词条/词组（清洗前） | 1642 |
| 其中单词（排除 452 条短语/词组） | 1190 |
| 与已有 3300 词重复的单词 | 716 |
| 新增不重复的 PDF 单词 | **474**（核心 473，基础 1：subway） |
| 补入的 be / have / do 常用变形（`is are was were has had does did been having doing done`） | 12（基础区） |
| 合并后单词总数 | **3786** |
| 核心词汇（`level: core`） | **2903** |
| 小学基础词汇（`level: basic`） | **883** |
| 音标可用 | 3769（17 个新增词暂无音标） |
| 有 Tatoeba 双语例句的词 | 3503（新增词中 376 个有例句；其余 283 个暂无） |

原来的 `the be and of a in to have it i that for you ...` 等不再放在核心词里；例如 `the`、`and`、`am`、`i`、`is`、`are`、`was`、`were`、`has`、`had`、`does`、`did` 都在 **小学基础词汇** 区域。核心区第一个词现在是 `state`；新增的 `abstract` 等在原 PDF 中未与旧词重复，进入核心区。

## 2. 数据来源与处理

- 源 PDF 23 页、约 4.4 MB、纯扫描图片（无可提取文本），用户提供；用 `pymupdf` 2× 渲染 + `RapidOCR` 23 页，保存了每行坐标：`artifacts/english-3000-source/ocr-boxes.json`（脚本 `scripts/ocr-english-3000.py`）。
- PDF 是双栏词汇表。按 x 坐标分栏、按 y 坐标把中文释义归到最近的词头行；OCR 把 `abstract* n.摘要...` 或 `annual / a.每年的` 等拆成不同框，脚本处理了拆分、词头星号、`dynamic(al)` / `defence/defense` / `fulfil(l)` 等变体（取主词形）；输出在 `artifacts/english-3000-source/parsed.json`，解析脚本 `scripts/parse-english-3000.py`。
- 处理结果：源词表 OCR 出 1647 个词头行，去重后 **1642 个不同词条**；其中 **1190 个单词 + 452 个短语/词组**。短语/词组中有 OCR 合并误差、空格缺失，**本版没有并入单词卡**（例如 `standupto`→`stand up to` 的自动拆分不可靠，故不强行加入）；因此“PDF 3000 词”实际干净并入的是 474 个不重复单词，而不是把 PDF 所有行硬塞进词库。
- 重复检查：按小写词形精确比较旧 `english-vocabulary.json`。716 个重复单词跳过；474 个新词成为 `w-3301` 起的词条，`source = vocational-3000`。合并脚本 `scripts/merge-english-vocabulary.py` 先备份旧库到 `artifacts/english-vocabulary-before-merge-3300.json`，再写入。
- 新词的音标/英文释义来自 ECDICT core 20k 的精确匹配（457/474 有音标）；没有匹配到的 17 个保留空音标，UI 显示“音标暂缺”：appetizing, centigrade, flavour, graph, hi-tech, litre, lorry, means, predetermine, punctual, salutation, typist, volt, walkman, website, payback, takeover。中文释义用 PDF 的词性与中文释义（OCR 原样，可能有识别错字）；例句从 Tatoeba 中英句对按原有用例规则补入（最多 2 条）。
- 由于原 ECDICT 词表没有列出 `is / are / was / were / has / had / does / did / been / having / doing / done` 等变形（原 3300 里也没有），为了使基础区真的包含用户点名的 `are`，人工补了 12 个基础词条；每条带音标、中文释义、例句，`source = basic-supplement`。它们不是 PDF 新增，避免与“PDF 新增 474”混淆。

## 3. 核心 / 基础分区

- `data/english-vocabulary.json` 每个词新增 `level: "core" | "basic"`、`source`；`meta` 更新为 `count=3786, coreCount=2903, basicCount=883`、`levels`、`vocationalSource`。
- “小学基础词汇”是**人工按小学常见教材主题整理**（家庭、学校、身体、颜色、动物、食物、时间、科目、运动、天气、交通、基础动词/形容词等）再加上高频日常词，不是官方小学词表；可在 `scripts/merge-english-vocabulary.py` 的 `BASIC_WORDS` 集合增删后重跑（会从 3300 备份重新合并）。
- 桌面“背单词”页顶部新增 **核心词汇（2903）/ 小学基础词汇（883）** 切换；标题、序号、词表搜索、进度条、上一词/下一词都只针对当前分层。切换层级会把当前位置重置到该层第一个词；掌握/生词/收藏仍按词条 ID 记录，跨层保留。首次升级旧的本地进度若没有 `level` 字段则回到核心区第一个词；原 known/learning/favorites 仍保留。
- 手机版“单词”页签新增同样两个 chips（核心词汇 / 小学基础词汇）；手机端原有 `wordState.index` 变为当前层内的序号；未带 `level` 的旧状态自动按 core 打开。手机搜索也只在当前分层内搜索。
- 缺失音标时桌面/手机都显示“音标暂缺”，不再显示 `//`；没有例句的提示不再说“全词库约 94%”。
- 桌面和手机都显示新增词源：用户提供的 PDF、OCR、原始 1642 条，单词 1190，重复 716，新增 474；452 条短语/词组未并入。每个新词也带 `source`，便于和 ECDICT 高频词区分。

## 4. 验证

- `tests/vocabulary.test.ts`：新增 1 项测试（总测试数 46 项），验证计数、唯一词形/ID、`level` 合法、基础区含 `the/and/am/i/is/are/was/were/...`、核心含 `state/abstract`、474 个 PDF 新增、`vocationalSource.added=474`。
- v2 桌面 E2E（12 步）：切到“小学基础词汇”→第一条是 `the`，可显示音标/中文/例句、标记已掌握；切回核心词汇→第一条 `state`；词表搜索 `database`，再搜 `abstract` 可找到 PDF 新增词。日志显示 `3786 词分核心 2903 / 小学基础 883`。
- 手机 Edge E2E（7 步）：`getWords().length=3786`，核心 2903 / 基础 883；核心首词 `state`，基础区可见 `the` 和 `are`；标记、搜索 database 通过；SW 缓存版本升为 r4。
- 类型检查 web/node 0 错误；`node --check mobile/app.js` 通过。
- 未做对 PDF 的逐词人工校对；OCR 源词的中文释义/词性有少量识别误差（如个别无点号词性标记），建议发现错误再以原 PDF 核对。

## 5. 数据与复现

```powershell
python scripts\ocr-english-3000.py       # 23 页 → artifacts/english-3000-source/ocr-boxes.json
python scripts\parse-english-3000.py     # 分栏/词头 → parsed.json
Copy-Item artifacts\english-vocabulary-before-merge-3300.json data\english-vocabulary.json -Force
python scripts\merge-english-vocabulary.py  # 去重、补音标例句、分层 → data/english-vocabulary.json
```

构建手机版前 `node scripts/build-mobile-pwa.mjs` 会把新词库复制到 `mobile/data/english-vocabulary.json`。本轮会更新 PWA zip、Android APK 与电脑安装包（见后续最终交付记录）。

## 6. 最终产物（2026-12-24 重建）

- 桌面安装包 `release/ZhiSheng-ZSB-Setup-2.0.0.exe`：242,530,284 B，SHA-256 `1FFB618022972F3BAC55B62BEB56B247DB41EF38200888CD0B53031F93D7BE78`；打包版冒烟通过（2130 题，版本 2.0.0）。
- 手机 PWA `release/ZhiSheng-Mobile-PWA-2.0.0.zip`：2,570,950 B，SHA-256 `F77E07A94AD571FCD7F4F4FD4D76082D206871F9197199A6DEA8291C69C360C6`；由 `build-mobile-pwa.mjs` 重新生成，含 3786 词与 r4 SW 缓存。
- Android APK：`release/ZhiSheng-ZSB-2.0.0-Android.apk`，6,041,670 B，versionCode 升至 20004，SHA-256 `B2FB00970B6C3FCEFBC44CB8E657886155FBC617097891D14EBE82F52A6571BE`；解包确认 `assets/public/data/english-vocabulary.json` 为 3786 词（核心 2903 / 基础 883），`apksigner verify` 通过（同一签名密钥）。
- 桌面 E2E：主流程 32 步、v2 流程 12 步通过；手机 Edge E2E 7 步通过；Vitest 9 文件 46 项通过。
