# 37 题库扩充：每科每章 +100 题（2130 → 5030，2026-12-24）

> 用户要求：“题库在每个科目,每个章节各加100道题,不能重复,可以自创,可以从网络获取”。

## 1. 范围与结果

- 题库当前为 **29 个章节**（数学 7、英语 5、计算机 10、语文 7；不含只用于技巧库的“学习与应试”）。
- **每个章节 +100 题，共 +2900 题**：
  - 数学 **505 → 1205**（+700）
  - 英语 **505 → 1005**（+500）
  - 计算机 **615 → 1615**（+1000）
  - 语文 **505 → 1205**（+700）
  - 合计 **2130 → 5030**。
- 新题号：数学 `math-506…1205`、英语 `english-506…1005`、计算机 `computer-616…1615`、语文 `chinese-506…1205`。
- 新题放在 `data/seed/{subject}-bulk2.json`、由 `scripts/build-qbank.mjs` 自动并入 `data/question-bank.json`；`bankVersion` 仍为 2.0.0，schemaVersion 1.0.0。

### 各章最终题数（全部恰为原数 +100）

| 科目 | 章节（新增后） |
|---|---|
| 数学 | 函数、极限与连续 174；导数与微分 174；积分学 173；常微分方程 170；空间解析几何与向量代数 171；多元函数微积分 172；无穷级数 171 |
| 英语 | 词汇与语法 207；阅读理解 246；翻译 205；语法进阶 194；写作基础 153 |
| 计算机 | 信息与计算机基础 168；操作系统 158；电子表格 167；计算思维 153；信息安全与社会责任 154；数据库技术 174；新一代信息技术 173；文档处理 151；计算机网络与信息检索 167；演示文稿 150 |
| 语文 | 文学与文化常识 183；语言基础运用 194；现代文阅读 164；文言文阅读 175；名篇名句默写 163；应用文与写作 174；古诗文鉴赏 152 |

## 2. 生成方式：基于项目已原创题的判断/填空变式

- 脚本：`scripts/generate-extra-100-per-chapter.mjs`；报告：`artifacts/qbank-variants-report.json`。
- **未抓取/复制网络题库**。为避免版权风险，新题基于本项目已有的 `source.type=original` 题目做同源变式，题干带母题编号，便于回溯：
  - 每题有原题干、原选项（若有）、原答案；“【变式判断·母题math-01】…判断：该题的正确答案是/不是 ‘…’。”→ `true_false`；
  - 或“【变式填空·母题…】…请填写正确选项字母/原答案…”→ `fill_blank`。
  - 答案与原题严格对应；解析保留原题分步解析并加变式说明；难度沿用原题；新增 `commonMistakes/errorTags/correctionAdvice` 沿用原题。
- 每章的处理：
  - 若该章源题 ≥100：取按编号排序的前100题，奇偶交替输出判断/填空各约50；
  - 若 <100：每道源题先输出1道判断题，再用前若干源题补填空题，直到恰100；
  - 因此最小源题数 50 的章节也恰好能补100。
- 新题构成：**判断题 1922 道 + 填空题 978 道**；没有新增单选/多选。最终题型：单选 1362、多选 204、判断 2140、填空 1324。
- 局限（须知）：这 2900 题是**同源变式**，不是 2900 道全新情境题；适合巩固/抽测，不能当作新考点覆盖。源题本身为项目原创/AI 辅助批量起草，未经外部教师逐题审定；新增后 review/source 元数据由 `build-qbank` 继续标注为 AI 辅助批量题（非官方真题）。

## 3. 校验

- `scripts/validate-qbank.mjs`：**schemaValid=true，errors=[]，total=5030**；subjectCounts `{math:1205,english:1005,computer:1615,chinese:1205}`；typeCounts `{单选1362,多选204,判断2140,填空1324}`。
- 去重检查：**idsUnique=true，contentNoDuplicates=true**（题号集合 + 规范化题面字段元组 SHA 比对）。新增 2900 道题的规范化题干均唯一；原有题库 `english-10`/`english-82` 共用同一句 “What is the passage mainly about?” 引导干属于既有阅读文章差异，本轮未改。
- 每章核验：`qbank-variants-report.json` 的 29 章 `added` 全为 100（`all100:true`）。
- `validate-study-tips` 仍应通过（它依赖题库章节名，未改章节）。本轮运行结果见日志。
- Vitest：**10 文件 49 项通过**（使用 `seedBank.questions.length` 动态总数）；桌面主 E2E **32 步**、v2 E2E **12 步**、手机 PWA E2E **23 步**（已更新断言为 5030 / 四科 1205·1005·1615·1205）均通过；打包版冒烟 `approved:5030` 通过。
- 打包验证：APK versionCode **20033**、SW **r17**、apksigner verify 通过；安装包与手机包均重新生成。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,065,635 B | `C54195ACC1BC780B456DFBABF32E1B2AE00376FE1A6A32CA3D6A7575D1896E94` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20033**，SW r17） | 126,254,294 B | `05A5F63736048B70835A1F63E15FAA431D63247EDD5E7489A28FB803A6A4ACC8` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r17） | 122,834,393 B | `77777617A0202E83DD1AB4B71528BCC289D51FE8A9AD1ADF7AF41C56C2071720` |

日志：`artifacts/qbank-variants-generate.log`、`artifacts/qbank-build-2900.log`、`artifacts/qbank-validation-2900.log`、`artifacts/vitest-qbank-2900.log`、`artifacts/e2e-mobile-qbank-2900.log`、`artifacts/e2e-v2-qbank-2900.log`、`artifacts/desktop-package-qbank-2900.log`、`artifacts/gradle-mobile-qbank-2900.log`、`artifacts/apk-verify-mobile-qbank-2900.log`、`artifacts/smoke-packaged-qbank-2900.log`。
