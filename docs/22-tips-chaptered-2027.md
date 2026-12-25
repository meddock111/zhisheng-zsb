# 22 解题技巧按章节整合：四科 345 条（2026-12-24 当时的快照）

> **后续更新**：之后又补充了 22 条等价无穷小（`tip-math-218`…`239`）、30 条“直接得出数”速算结论（`tip-math-240`…`269`）和按 79 集课程目录审计补的 18 条初等预备/证明题（`tip-math-270`…`287`），现为 **416 条 / 数学 288 条**，“函数、极限与连续”章节由 84 增至 **126** 条；详见 [25-equivalent-infinitesimals-expanded.md](25-equivalent-infinitesimals-expanded.md)、[28-high-math-quick-results-2027.md](28-high-math-quick-results-2027.md) 与 [29-math-course-79-episode-audit.md](29-math-course-79-episode-audit.md)。本文表格记录的是当时章节整合轮的结果。

> 用户要求：“继续专升本的软件，数学技巧整合一下，还有别的技巧，按章节区分”。
> 此前数学已按 2027 高数一考纲的 9 个专题归为 `category`，但英语/计算机/语文的 `category` 是更细的考点，且没有统一到题库章节。本轮在不删除旧卡的前提下，为**四科全部技巧**补上 `chapter`（题库章节），并给原先没有技巧的章节补充新卡。

## 1. 结果

| 学科 | 原技巧 | 新增 | 现在 | 章节数 |
|---|---:|---:|---:|---:|
| 数学 | 202 | 15 | **217** | 8（7 个题库章节 + 学习与应试） |
| 英语 | 30 | 6 | **36** | 5 |
| 计算机 | 33 | 7 | **40** | 10 |
| 语文 | 36 | 16 | **52** | 7 |
| 合计 | 301 | **44** | **345** | **30** |

- 全部保留 `source: original`、`verified: true`，每张卡仍有 `content / mnemonic / example / caution / keywords / difficulty`。
- 新增 ID：`tip-math-203`…`217`、`tip-english-031`…`036`、`tip-computer-034`…`040`、`tip-chinese-037`…`052`。
- 字段：`id / subject / chapter / category / title / content / mnemonic / example / caution / keywords / difficulty / source / verified`。**`chapter` 是题库章节，`category` 是章节内的考点/专题。**
- 新文件 `data/study-tip-chapters.json` 为四科章节顺序的单一来源；章节目录由 `scripts/validate-study-tips.mjs` 与 `data/question-bank.json` 对比：除数学的通用章“学习与应试”外，**必须与题库的章节名称、顺序一致**。
- 本轮把原来的 `tip-math-211` 易错提示里的一个 `\t` 控制字符转义修正为 `\\to`，所以 KaTeX 检查通过。

## 2. 数学：原来 9 个 category → 7 个题库章节 + 学习与应试

| chapter（题库章节） | 旧 category | 总卡数 | 本轮新增 |
|---|---|---:|---:|
| 函数、极限与连续 | 函数（38） + 极限与连续（46） | **84** | 0 |
| 导数与微分 | 一元函数微分学（42） | 42 | 0 |
| 积分学 | 一元函数积分学（23） | 23 | 0 |
| 常微分方程 | 常微分方程 | 12 | 3 |
| 空间解析几何与向量代数 | 向量代数与空间解析几何 | 12 | 4 |
| 多元函数微积分 | 多元函数微积分学 | 15 | 4 |
| 无穷级数 | 无穷级数 | 14 | 4 |
| 学习与应试 | 学习与应试（非题库章节，单独保留） | 15 | 0 |

数学新增 15 条（均为 2027 高数一考纲范围内，未加入三重积分、曲线/曲面积分、梯度、曲率、傅里叶级数等考纲外内容）：

- 向量/几何（4）：两向量夹角的锐/直/钝判定；两平面平行或垂直（法向量）；直线与平面平行/垂直；两直线位置关系。
- 多元（4）：二元函数定义域取交集；二元极限不存在的两路径判定；二元函数连续的三条件；二重积分可加、比较、估值性质。
- 无穷级数（4）：调和级数发散；幂级数和函数（逐项求导/积分）；常用麦克劳林级数五条；缺项幂级数整体通项做比值。
- 常微分方程（3）：齐次方程令 u=y/x 化为可分离变量；微分方程应用题的变量—关系—初值四步；解完代回检验通解/特解。

## 3. 英语：5 个题库章节

| chapter | 对应旧 category | 总卡数 | 本轮新增 |
|---|---|---:|---:|
| 词汇与语法 | 时态、被动语态、主谓一致、连词 | 9 | 0 |
| 阅读理解 | 新增 | **6** | 6 |
| 翻译 | 翻译技巧 | 2 | 0 |
| 语法进阶 | 状语从句、非谓语动词、定语从句、名词性从句、虚拟语气、倒装句、强调句 | 17 | 0 |
| 写作基础 | 写作模板 | 2 | 0 |

英语新增 6 条阅读理解（补上原先完全没有阅读技巧的章节）：细节题定位、主旨大意、词义猜测、推理判断、作者态度、指代题。

## 4. 计算机：10 个题库章节

| chapter | 总卡数 | 本轮新增 |
|---|---:|---:|
| 信息与计算机基础 | 5 | 0 |
| 操作系统（Windows 10/国产操作系统） | 2 | 0 |
| 电子表格（Excel 2016） | 5 | 0 |
| 计算思维 | **7** | 7 |
| 信息安全与社会责任 | 4 | 0 |
| 数据库技术 | 7 | 0 |
| 新一代信息技术 | 4 | 0 |
| 文档处理（Word 2016） | 1 | 0 |
| 计算机网络与信息检索 | 4 | 0 |
| 演示文稿（PowerPoint 2016） | 1 | 0 |

计算机新增 7 条**计算思维**（原先没有这一章）：二分查找与比较次数、时间复杂度、栈与队列、冒泡/选择/插入排序、递归、程序阅读逐行跟踪、算法五大特征。

## 5. 语文：7 个题库章节

| chapter | 总卡数 | 本轮新增 |
|---|---:|---:|
| 文学与文化常识 | 3 | 0 |
| 语言基础运用 | 12 | 0 |
| 现代文阅读 | **7** | 7 |
| 文言文阅读 | 12 | 0 |
| 名篇名句默写 | 5 | 0 |
| 应用文与写作 | 4 | 0 |
| 古诗文鉴赏 | **9** | 9 |

语文新增：现代文阅读 7 条（衬托与对比、修辞赏析模板、段落作用、句子含义、人物形象、标题作用、信息类文本筛选整合）；古诗文鉴赏 9 条（叙事详略、文言人物形象、劝说辞令、写景手法、意象情感、炼字、表达技巧、语言风格、文言理解逐项回原文）。

## 6. 界面：桌面端与手机端都按章节展示

- 桌面 `src/renderer/src/components/TipsView.vue`：新增“章节”筛选（`学科 · 章节 · 条数`，30 个章节全列），保留“考点”筛选；卡片按 30 个章节分组，章节标题显示条数。搜索会同时匹配 `chapter`。
- 手机 `mobile/app.js`：`tipsView()` 新增章节下拉（显示当前学科对应章节及条数）、按章节分组的标题、`data-tip-chapter` 属性；切换学科自动把章节重置为全部；搜索匹配章节名。
- 新增静态资源 `data/study-tip-chapters.json` 已加入手机预缓存（`mobile/sw.js` 缓存 `zhisheng-mobile-v2.0.0-r8`）并由 `scripts/build-mobile-pwa.mjs` 复制进手机包。

## 7. 校验与测试（2026-12-24 执行）

| 检查 | 结果 |
|---|---|
| `node scripts/validate-study-tips.mjs` | **valid: true, 345 条, errors: []**；四科数量 217/36/40/52；ID 连续、标题唯一、字段恰好 13 项、Schema 通过；30 个章节全部有卡；`chapterCatalogValid: true` |
| 数学公式 KaTeX | 217 条数学卡的 **1900 段公式**解析通过（此前 202 条时 1753 段） |
| Vitest | 9 文件 **46 项通过** |
| 桌面主 E2E | **32 步通过** |
| 桌面 v2 E2E | **12 步通过**；新增断言：技巧 345 条、30 个章节标题；按章节筛选 高数·函数、极限与连续 → 84 条、英语·阅读理解 → 6 条 |
| 手机 Edge E2E | **20 步通过**；新增“技巧库按章节”步骤：345 / 30 章，高数·函数极限与连续 84 条，切换学科自动重置，英语·阅读理解 6 条 |
| 打包版冒烟 | 通过（2130 题、版本 2.0.0） |
| Android APK | `versionCode 20019`，apksigner verify 通过；aapt2 已确认版本；含章节资源 |

### 最新产物（本轮重新构建）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe`（重新打包，含桌面 345 技巧章节 UI） | 242,553,398 B | `480D4CB5D648973FD8E8F59A73A2AA616506CBE36404CD3472ABD807050B8FA3` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode 20019） | 125,042,115 B | `63B49E3752E205EFF313958A70A5FE983F78FA93F81A4F2872558F693704A04D` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | 121,603,584 B | `500551297DEF79DC7CD7E144EF79025DCF18F6E764250B0727F198BBBD1E8585` |

回归日志：`artifacts/study-tips-validation.log`、`artifacts/desktop-package-tips-chapters.log`、`artifacts/e2e-tips-chapters.log`、`artifacts/e2e-v2-tips-chapters.log`、`artifacts/e2e-mobile-tips-chapters.log`、`artifacts/smoke-packaged-tips-chapters.log`、`artifacts/apk-verify-mobile-tips-chapters.log`。

## 8. 维护方式

- 改章节：先在 `data/study-tip-chapters.json` 调整目录；它必须与题库章节（`data/question-bank.json`）一致（顺序相同，数学另含末尾“学习与应试”）。
- 新增技巧：编辑 `scripts/reorganize-tips-by-chapter.mjs` 的 `NEW_TIPS` 后运行 `node scripts/reorganize-tips-by-chapter.mjs`（按标题幂等，会自动给 ID 续号并保留 13 个字段）；或手工往 `data/study-tips.json` 添加带 `chapter` 的条目，但必须保持各科 ID 从 001 连续且学科分组顺序正确。
- 必须运行 `node scripts/validate-study-tips.mjs`，再构建桌面/手机并跑相应 E2E；本轮 `data/study-tips.schema.json` 已把 `chapter` 列为必填。
- `scripts/build-mobile-pwa.mjs` 已移除对不存在 `src/mobile/core.js` 的 Vite 打包步骤；手机端 `app.js` 自包含，`mobile-core.js` 的旧引用（index.html/sw.js）已清理。这是本轮恢复移动构建时发现的未提交残留。
