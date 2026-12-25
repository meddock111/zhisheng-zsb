# 60 全部上传真题抄录完成：2021–2025 二十套 + 2026年12月一模两套（22 套 / 845 题）


> 后续 [61 号文档](61-image-import-and-view-switch-performance.md) 新增图片入库与切换性能优化，并重新打包桌面安装包（大小/hash 以 61 号文档为准）；本文 APK/PWA 20056/r40 信息不变。
## 1. 用户要求

> “范围说明：本次全文抄录的是这次上传的语文、高数一这两份；之前压缩包里保留的 20 套原卷（含高数一 5 套）仍作为 PDF 原卷档案保留，尚未逐题抄录。”
> **“所有都抄录”**

本轮把 2021–2025 二十套保留原卷（高数一、英语、计算机、大学语文各 5 套）全部逐题抄录为结构化试卷，与 2026年12月一模语文/高数一合并，**共 22 套 / 845 题**。桌面/手机都直接作答，答案交卷后显示；PDF 原卷仅作档案保留。

## 2. 22 套 / 845 题总表

| 年份 | 高数一（math） | 英语（english） | 计算机（computer） | 大学语文（chinese） |
|---|---:|---:|---:|---:|
| 2021 | 21题/100 | 33题/100 | 60题/100 | 40题/100 |
| 2022 | 21题/100 | 33题/100 | 75题/100 | 40题/100 |
| 2023 | 21题/100 | 33题/100 | 70题/100 | 40题/100 |
| 2024 | 21题/100 | 33题/100 | 70题/100 | 40题/100 |
| 2025 | 21题/100 | **13题/55**（回忆版缺阅读45分） | **59题/93**（回忆版缺7分） | 40题/100 |
| 2026-12 一模 | 21题/100 | — | — | 40题/100 |
| 合计 | 126题/6套 | 145题/5套 | 334题/5套 | 240题/6套 |

- 总计：**22 套 / 845 题 / 22 套全部有 answer + explanation**；每套的分值合计等于其 `totalScore`（不是强行全部 100）。
- 来源：`data/transcribed-parts/*.json`（8 个分片 + 2026-12 分片，共 9 个）；合并为 `data/transcribed-real-papers.json`（bundle version **all-real-exams-v3**）。
- 每套 `id`：`builtin-<年>-<科>`（数学一用 `math1`），如 `builtin-2021-math1`、`builtin-2025-chinese`；2026-12 两份为 `builtin-2026-12-math1-mock1` / `builtin-2026-12-chinese-mock1`。
- 题型：`single_choice` 单选、`multiple_choice` 多选、`true_false` 判断、`fill_blank` 填空（纯文本、自动判分）、`subjective` 主观题（参考答案/评分参考，自评）。多选题答案按字母升序；复杂符号填空按“填空题（自评）”处理。
- 阅读/完形/七选五/古诗文/现代文材料均写入相关题的 `material`；计算机图题、关系表、SmartArt、VLOOKUP 表等用【图X】文字描述进 `material`，不看 PDF 也可作答。

## 3. 2025 回忆版缺载处理（不编造、不凑分）

- **2025 英语**：原 PDF 仅 3 页，只有 Part I Cloze（15分）+ Part III Translation（20分）+ Part IV Writing（20分），**原卷没有 Part II Reading Comprehension（45分）**。不设占位题、不虚增分数；收录实有 **13 题 / 55 分**，`totalScore=55`，标题注明“回忆版·仅55分”，`sourceTitle`/`license` 说明缺载。
- **2025 计算机**：原卷说明填空共 10 小题但只载 41–45（缺 5 题/5 分），第 59 题原卷仅写“暂缺”（2 分）；不编造、不设占位，收录实有 **59 题 / 93 分**（无 q59），`totalScore=93`，title/sourceTitle/instructions 注明缺载。
- 2025 高数一（21题/100）、2025 大学语文（40题/100）原卷实有齐全，仍为 100 分。
- 2021–2024 的 16 套均为 100 分（`totalScore=100`）。
- 如果之后用户补充 2025 英语完整阅读、2025 计算机缺题，只需替换对应分片并重跑合并脚本；现有题目 id/历史作答不受影响。

## 4. 抄录/校验/答案质量说明

- 所有题按原 PDF 抄录；文字层清晰者直接提取并抽查页面；扫描/OCR 版用 PyMuPDF 2.2× 渲染页面并逐页/局部放大核对（渲染页与核对记录存 `artifacts/transcribed-pages/`、`artifacts/transcribed-notes/`）。
- 原 PDF 明显排印/答案错误处：**不静默改动**——要么保留原卷答案并在 `explanation` 标注“原卷答案X；按学科知识/题意应为Y（存疑）”，要么按题意校正并在 `explanation` 留下“原 PDF 印作…/原解析误算…”的可追溯说明。代表例：
  - 高数一 2022 Q2/Q16：原 PDF 选项/方程与答案不自洽，按原答案/公开原题校正并注明；2022 Q19 原解析面积 8/3 误算，按正确交点给 16/3 并注明；2025 Q8 原卷漏印“=1”，补足并注明；2025 Q15 原答案与题干矛盾，按题干给直线方程并注明。
  - 英语 2022 Q19/Q20 原答案字母误标，按原解析/文意取 B、D 并注明；2024 Q19 原答案 A 与文意 C 矛盾，保留 A 并显著标注；2023/2024 阅读、完形等 OCR 脱字已据页面渲染校正并注明。
  - 计算机 2021 Q34–36 答案页被红水印遮挡，依残句/同场答案核对并在解析注明；2021 Q50 公式与题干矛盾、2022 Q45 原卷缺题干（补录通行回忆版并注明）、原卷答案疑误 4 处保留原答案并标注；2025 缺载不补。
  - 语文 2024 Q39 原样例“4个月”与题干“40天”矛盾，按题干改 40 天并注明；2023 Q34/35 原卷两小问拆分为 34（1）（2）、35（1）（2）（3）保持 40 题/100 分；2025 原卷部分用字/答案与常见说法有出入处保留并注明。
  - 各科缺答案的主观题（作文立意/部分翻译/证明/操作等）给“项目参考/评分参考”并在解析注明；原卷有范文/答案者优先原卷。
- 全部 845 题 `stem`/`answer`/`explanation`/`score` 非空；选择题 `options` 与答案 keys 合法；填空答案无 `$` 以便纯文本判分。
- 验证：
  - `check-transcribed-parts.py`：**22 套 / 845 题 / 0 errors**。
  - `tests/transcribed-papers.test.ts`：22 套全部通过 `validateRealPaperInput`；`ensureBuiltinRealPapers` 首次插入 22 套、重复启动 skipped=22；原卷库仍 20 套/23 份（数学仅高数一）。
  - Vitest：**13 文件 70 项通过**（`artifacts/vitest-alltranscribed.log`）。
  - 主桌面 E2E：**34 步通过**（`artifacts/e2e-desktop-alltranscribed.log`）。
  - v2 E2E：**12 步通过**（`artifacts/e2e-v2-alltranscribed.log`；22 套内置→导入后 23→AI 整套后 24；原卷库 20 套、数学筛选 5 套）。
  - 抄录卷专项 E2E：**5 步通过**（`artifacts/e2e-transcribed-all.log`；22 套内置；语文40题/高数一21题直接作答、作答中0答案/0解析、交卷后40/21题参考答案可见、符号键盘π、原卷库20套/高数一5套）。
  - 手机 E2E：**24 步通过**（`artifacts/e2e-mobile-alltranscribed.log`；内置22套抄录卷、生成AI后23、导入后24；手机语文抄录卷40题整卷作答→交卷后答案；PDF库20套/23份）。
  - 打包版冒烟：**PASS**（`artifacts/smoke-packaged-alltranscribed.log`；approved 8449；打包 DB `real_papers`=22）。
  - `pnpm typecheck` 通过（`artifacts/typecheck-alltranscribed.log`）。

## 5. 实现位置

- 抄录分片：`data/transcribed-parts/`（`math1-a/b`、`english-a/b`、`computer-a/b`、`chinese-a/b`、`mock-2026-12`）。
- 分片校验：`scripts/check-transcribed-parts.py`；合并：`scripts/merge-transcribed-parts.py` → `data/transcribed-real-papers.json`（`all-real-exams-v3`）；2026-12 两份由 `scripts/build-transcribed-papers.py` 生成到分片。
- 桌面：`src/main/repository.ts#ensureBuiltinRealPapers`（22 套写入 `real_papers`，版本 `all-real-exams-v3`；同版本跳过，保留历史作答）；`index.ts` 启动调用。
- 手机：`mobile/app.js` 加载 `data/transcribed-real-papers.json` 合并进 `state.aiPapers`（22 套标“用户提供 · 全文抄录”，上限从 20 调到 50 避免截断）；`mobile/sw.js` 升 **r40**。
- 真题卷 UI 说明：22 套直接作答，PDF 原卷仅作档案（原卷库仍 20 套/23 份；数学只保留高数一 5 套，数二/数三已移除）。
- 原 PDF 仍在 `data/real-exam-pdfs/`、`mobile/data/real-exam-pdfs/`、Android assets（23 份，档案用途）；题库 8449 不变（仍是项目独立原创题 / 极限+11，bankVersion 3.1.0）。

## 6. 本轮产物（20056 / SW r40）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 227,237,704 B | `67285441D1FCB37731C7179298890FE300552404D5BDCBF2F6BBBF0C723325B3` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20056**） | 110,615,622 B | `B25BA67901F2BB352ABF09F2BE302FDEA2133F831002CC66A26A488D516E41BF` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r40） | 107,187,116 B | `5B825B5447E310CCDDF04B609A8B12381A3D91B1C5BCB1801CF9212DC90C7B91` |

- APK：`versionCode='20056'`，`apksigner verify` 通过（v1/v2）；APK/PWA 内 `data/transcribed-real-papers.json` 为 `all-real-exams-v3`、**22 套/845 题**；`data/real-exam-sources.json` 20 套/23 份、数学均为高数一；`real-exam-pdfs` 23 份；SW r40。
- 打包数据库检查：`real_papers`=22（`builtin-2021-chinese` 等 20 套 + 2026-12 两套）。
- 注意：2025 英语（55分）/2025 计算机（93分）为原 PDF 回忆版缺载，**没有编造缺题**；其余 20 套为 100 分。
