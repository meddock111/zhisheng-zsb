# 20 手机版与电脑版功能对齐（进行中）

> **后续更新**：2026-12-24 题库按“每科每章 +100”从 2130 扩到 **5030 题**；下方各里程碑段落中的 2130 是当时口径，见 [37 号文档](37-qbank-100-more-per-chapter.md)。

> 2026-12-24。用户要求最终手机版功能与电脑版一致。手机端是 localStorage/PWA/Android WebView，桌面端是 Electron/SQLite；下表记录**已经对齐**和**仍在补齐**的内容，未完成前不能宣称完全一致。

## 1. 已完成对齐（本轮）

### 1.1 数学技巧数据
- 桌面与手机共用按**题库章节**归类的 **428 条技巧**（数学 300 / 英语 36 / 计算机 40 / 语文 52；30 个章节）；手机由 `build-mobile-pwa.mjs` 复制最新 `study-tips.json` 与 `study-tip-chapters.json`；搜索、分科、章节、收藏与桌面同一数据。详见 [19 号文档](19-math-tips-reorganized-2027.md)、[22 号文档](22-tips-chaptered-2027.md)、[25 号等价无穷小扩充](25-equivalent-infinitesimals-expanded.md)、[28 号速算结论](28-high-math-quick-results-2027.md)、[29 号课程审计](29-math-course-79-episode-audit.md)、[30 号反向合并](30-mobile-to-desktop-snapshot-import.md)、[31 号画板缩放/平移](31-mobile-board-zoom-pan.md)、[32 号画板压感](32-mobile-board-pressure.md)、[33 号画板点选移动删除](33-mobile-board-select-move-delete.md)、[34 号画板LaTeX公式](34-mobile-board-latex-insert.md)、[35 号p19 AI字幕](35-math-course-ai-subtitle-ep19.md) 与 [36 号画板框选多选](36-mobile-board-marquee-multiselect.md)。

### 1.2 模拟考试
- 手机“我的 → 全部功能 → 模拟考试”。
- 可选定科目（四科全部/数学/英语/计算机/语文）、题量（5/10/20/30/50）、限时（10/20/30/60/120 分钟）；从手机本机题库随机抽题，倒计时自动交卷；可前后翻题、保存本题、手动交卷；交卷后按“正确题数 ÷ 总题数 × 100”计分（等同桌面等权规则），整场只结算一次。
- 成绩保存到 `state.examHistory`（最近 20 场）；错题进入错题本、进入复习计划、四科正确率与累计统计同步更新；中途离开页面不会停表；刷新/重开仍可恢复进行中的考试；交卷后不能修改。
- 与桌面边界一致：随机抽题来自本机已审核原创题库，不是官方卷面配比，也不是真题。

### 1.3 间隔复习
- 手机“我的 → 全部功能 → 间隔复习”。
- 每次在手机练习或模拟考试中作答后，按与桌面同规则写 `state.review`：答错次日；答对间隔 2 → 4 → 7 → 15 → 30 天；答错重置为 1 天。
- 页面显示今日到期数、复习队列总数、即将到期；到期题最多 80 题一组开始复习；列表显示到期题题干与即将到期日期。
- 手机版规则为桌面规则的简化实现：未实现跨设备同步/账号；复习条目只存本机 localStorage。

### 1.4 完整统计
- 手机“我的 → 全部功能 → 完整统计”：累计作答、总正确率、待复习数、已考考试数、四科正确率条、最近模拟考试历史。
- 已补桌面版同款的**近 14 天作答柱状图**（有作答的日子显示柱高；6 月/日期标签）。数据存 `state.daily`，练习/模拟考试都会记录。

### 1.5 AI 接口与 AI 批改
- 手机“我的 → 全部功能 → AI 批改”。
- **AI 设置**：Base URL（默认 `https://api.deepseek.com/v1`）、模型（默认 `deepseek-chat`）、API Key；保存到本机 `localStorage`。**与桌面不同**：手机端 API Key 明文存储（不是 safeStorage）；仅在本机使用，界面已提示。Android APK 的 AI 请求优先走 CapacitorHttp 原生 HTTP（可绕开网页 CORS）；PWA 直连则受服务商 CORS 影响，失败会显示错误。
- **AI 批改/作文批改**：与桌面同一套系统提示词和 JSON 字段（score 0–100、level、summary、strengths、issues[{location,problem,fix}]、nextSteps、revisedExcerpt）；支持主观解答/作文两种类型和通用/四科；最近 20 条保存 `state.aiGrades`；不进入正式统计。需使用者在界面主动点击才会联网。
- 手机 E2E 用本地 route mock：保存 API 设置 → 填写议论文 → 返回 82 分、亮点/问题/修改建议 → 保存一条记录；0 console error。
- **AI 错题精讲**：手机练习答错后，反馈区出现“AI 错题精讲”；使用与桌面一致的 why/how/mistake/fix/steps/diagnosisSteps 字段，显示“可能正确/可能出错/不确定”的逐步骤误因推断，并明确“只看到最终错误答案，是推断不是过程扫描”。E2E Mock 可从错题进入并显示四个讲解段落与诊断。
- 仍缺：AI 单题出题/待审核草稿、AI 出题模板与自动建卷（见第 2 节）。AI 整套出卷已见 1.6。

### 1.6 AI 整套出卷（手机版：生成 + 查看）
- 手机“我的 → 全部功能 → 真题卷 · AI 整套出卷”。
- 使用与桌面同一份 `data/ai-paper-blueprints.json`（由 `src/shared/aiPaperBlueprints.ts` 导出）：2025 高数一 21 题、2023 英语 33 题、2025 计算机 65 题、2025 大学语文 40 题，都是 100 分 / 120 分钟。
- **点一次**“生成一整套仿真卷”：按大题分组、每组内按块调用 AI（脚本中同桌面生成逻辑），全卷完成后一次性保存成一张 AI 原创仿真卷；生成过程中只更新进度提示，不逐题弹窗；模板/难度与桌面相同；生成结果 `origin:'ai'`，橙色“AI 原创 · 非真题”。
- 生成后保存 `state.aiPapers`（最近 20 套），可“查看试卷与参考答案”→ 每个大题、题号、选项、参考答案、解析。
- **整套作答**：点“开始整套作答”后按卷面顺序作答，120 分钟倒计时，可前后翻题/保存本题/提前交卷/自动交卷；客观题自动判分，主观题提交后显示参考答案与评分要点并可按题输入自评得分（0–本题分值）。结果页动态汇总客观题得分 + 主观题自评；数学模板客观题 30 分（单选 15 + 填空 15）、主观题 70 分（计算 48 + 应用 14 + 证明 8）。作答结果进入考试历史，客观题错题进入错题本/复习。
- 手机 E2E Mock：选数学模板，8 个分批请求（一次点击）→ 21 题 / 100 分整卷 → 开始作答 → 第一道单选答对，客观题 3/30 → 一道 6 分主观题自评 5 分 → 主观题自评 5/70、总分 8/100。0 console error。
- 仍未做：原卷 PDF 库、授权 JSON 导入；AI 仿真卷重复生成同一套的检查也沿用“每次新生成一张卡片”。

### 1.7 AI 单题出题 + 题库管理（草稿）
- 手机“我的 → 全部功能 → 题库管理”。
- 支持 AI 单题出题：科目、章节、知识点、题型（单选/多选/判断/填空）、难度 1–5、数量 1–5；与桌面一致地**先生成草稿，不直接进入章节练习**。使用与桌面相近的系统提示词与输出字段（knowledgePoint、stem、material、options、answer、explanationSteps、commonMistakes、errorTags、correctionAdvice）。
- 草稿列表显示题干、选项、答案、解析；可“确认入库，进入练习”“撤回为草稿”“删除”。确认入库后 `questions` 会追加自定义题并计入章节题数，撤回后从练习移除；草稿/自定义题存 `state.userQuestions`（最多 200 条），刷新后保留。
- E2E Mock：AI 出题 1 道单选 → 草稿状态、题库总数仍 2130 → 确认入库后 2131 → 撤回后恢复 2130。
- **题库人工编辑**：每道自定义题/草稿有“编辑”；可改题干、知识点、难度、选项 A–D（选择题）、答案、解析、常见错误、错因标签、修改方法；答案按题型校验单选题 A–D、多选题至少 2 个、判断题 true/false；保存后重建题库（已入库时立即影响练习）。E2E 把一道批量导入草稿的题干改掉、答案 B→A，状态读回正确。
- 尚未做：重复题检查列表、完整题库筛选审核页面。批量导入见 1.12 与 1.14（Word/Excel 已在手机补齐）。

### 1.8 授权真题 JSON 导入（手机版）
- 手机“我的 → 全部功能 → 真题卷”内有“导入授权真题卷（JSON）”粘贴框 + 必须勾选的授权声明 + “校验并导入”。
- 兼容电脑版 `RealPaperInput` 的字段：`title / subject / year / durationMinutes / totalScore / sourceTitle / license / sections[{title,instructions,questions[{number,typeLabel,kind,stem,material,options,answer,score,explanation}]}]`；导入后生成手机内部 ID，`origin:'authorized'`，卡片/详情显示“授权导入”，和 AI 仿真卷区分。
- 导入的试卷可查看，也可进入整套作答（客观自动判分 + 主观自评；走与 AI 仿真卷相同流程）。导入保存在 `state.aiPapers`（最近 20 套）。
- E2E：1 道单选的授权样例题 JSON → 勾选授权声明 → 导入 → 详情 1 题、`origin=authorized`、aiPapers 2 条；未勾选声明会报错。
- 尚未做：原卷 PDF 库 30 套/35 份的内置阅读；大文件/图片题、多选/填空/主观题格式的导入 E2E（应用同一转换逻辑）。**原卷 PDF/图片题不是本项已完成范围。**

### 1.9 学习工具：本地备份/恢复 + WebDAV 云快照
- 手机“我的 → 全部功能 → 学习工具”。
- **本地备份/恢复**：生成完整学习数据 JSON（`study` + `words` + AI 配置的 baseUrl/model，不含 API Key）；复制保存后可粘贴回来恢复。恢复前弹确认，提示会覆盖本机学习数据；恢复后重建 `questions`，更新 wordState 与 UI。备份包含错题、收藏、统计、复习、考试历史、AI 批改记录、AI 试卷、自定义题与背单词进度。
- **WebDAV 快照**：填目录 URL/用户名/应用密码并保存到本机；PUT `zhisheng-mobile-study-latest.json` 上传当前 JSON 快照；GET 下载最新快照到备份文本框，**不自动覆盖本机**，需用户确认“从 JSON 恢复”。与桌面一样是手动快照，不是实时双向合并；手机快照是 JSON，桌面是 SQLite 文件，格式不同。
- 安全差异：手机 WebDAV 密码与 AI Key 一样明文 localStorage（桌面用 safeStorage）；PWA 直连 WebDAV 可能受 CORS 限制，Android 走 CapacitorHttp。
- E2E：导出备份（确认不含 API Key）→ 把备份 stats.answered 改成 999 → 确认恢复后读回 999 → WebDAV PUT/GET Mock 上传下载快照。
- 仍缺：手机 JSON → 桌面 SQLite 的反向导入；桌面 SQLite → 手机 JSON 单向导出已在 1.18 补上。局域网协作白板见 1.15；批量导入见 1.12、1.14。

### 1.10 真题原卷 PDF 库（手机版内置 PDF.js 阅读）
- 手机“我的 → 全部功能 → 真题卷”里有可展开的“真题原卷库 · 30 套 / 35 份 PDF”。与电脑版同一份 `data/real-exam-sources.json` + `data/real-exam-pdfs/`（用户提供的 35 份原卷/答案/解析 PDF，约 114 MiB）一起打进手机 PWA / APK。
- 用 **PDF.js 4.10.38**（Apache-2.0；文件在 `mobile/vendor/pdf.min.js` 与 `pdf.worker.min.js`，由 `build-mobile-pwa.mjs` 从 `artifacts/pdfjs-dist/package/build/` 复制）内置渲染：canvas 逐页显示、上一页/下一页、页码；扫描版按原 PNG/扫描页直接显示，不做 OCR 转写。PDF.js 的构建文件从 npmmirror 获取（`.mjs` 改名为 `.js` 以适配 WebView/Capacitor 的 MIME；内容仍按 ES module 动态 import）。
- PWA Service Worker：manifest 与 PDF.js 文件进入预缓存；PDF 首次打开时按同源 GET 请求加载并缓存，之后可离线重开。手机包因此变大（PWA zip 约 116 MiB；APK 约 125 MB）。未把 35 份 PDF 预列进 install 缓存，避免首启一次性写入巨量缓存。
- E2E：Android/Edge 手机视口打开 2024 英语答案 PDF → 等 PDF.js 加载为 2 页 → 第 1/2 页 canvas width > 0 → 下一页 → 第 2/2 页 → 返回列表。0 console error。
- 仍需注意：Android WebView 的 PDF.js 渲染未在真机上人工验收；大 PDF 在低端机加载可能慢；首次打开需要文件被本地服务器提供（APK 内已打包含文件）。授权/来源边界与电脑版相同：用户提供、仅本机个人学习，不再是“未内置原卷”。

### 1.11 手绘画板（初版手机简版；后续增强见 1.17）
- 手机“我的 → 全部功能 → 手绘画板”。
- （初版记录）Canvas 指针绘制：支持触控/鼠标；笔、橡皮（destination-out）、5 种颜色、3 种粗细；撤销、清空、导出 PNG（下载链接）；当时笔画保存在 `state.boardStrokes`，现已迁移为 `state.boardDoc`（见 1.17）。
- （初版记录）E2E：通过 page.mouse 在手机视口画布画两段轨迹 → `boardStrokes` 1 条且 points ≥2 → 撤销恢复 0 条；canvas 宽度 >0。
- 初版与桌面完整画板的差距（已在 1.17 补上高亮、形状/坐标轴、纯文字、图片、重做、PDF、掌托误触等，仍有压感/LaTeX/套索/缩放等未对齐）；手机版是**草稿画板**，不能宣称与桌面专业画板完全一致。

### 1.12 文本模板批量导入（手机版）
- 手机“我的 → 全部功能 → 题库管理”下有“批量导入（文本模板）”折叠区。
- 支持粘贴 `@字段:` 模板，`---` 分隔多题；字段：科目、章节、知识点、题型、难度、题干、材料、选项A–D、答案、解析1/2、常见错误1/2、错因标签、修改方法。解析后转为**草稿**（`state.userQuestions`），不会自动进入练习；确认入库/撤回/删除仍走题库管理。
- E2E：粘贴一道单选模板 → 解析存入 1 条新草稿；`questions` 仍 2130（草稿不进练习）。
- 另支持选择 `.md / .markdown / .txt / .tex` 文本文件读取填充模板（≤2 MB）；E2E 选择 .txt 模板后读入并解析为草稿。
- 文本模板/文本文件；另有 `.docx/.xlsx` 读取见 1.14。复杂解析/多空答案等边界仍需人工核对。

### 1.13 技巧库按章节区分（四科 345 条）
- `data/study-tips.json` 的每条技巧新增 `chapter`（对齐 `data/question-bank.json` 的章节）；`category` 保留为章节里的考点/专题；`data/study-tip-chapters.json` 是四科章节顺序目录（数学含通用章“学习与应试”）。
- 本轮新增 **44 条**：数学 15（向量 4、多元 4、级数 4、常微分 3）、英语阅读理解 6、计算机计算思维 7、语文现代文阅读 7 + 古诗文鉴赏 9；总数 301 → **345**，补全了原先没有技巧的章节。
- 桌面技巧库新增“章节”下拉（`高数 · 函数、极限与连续（84）`等），保留“考点”筛选，卡片按章节分组显示条数；手机技巧库新增章节下拉、分组标题与条数，切换学科自动重置章节；两端搜索都能匹配 `chapter`。
- E2E：桌面 v2 验证 345 条 / 30 章，高数·函数、极限与连续 84 条，英语·阅读理解 6 条；手机 E2E 新增“技巧库按章节”一步（20 步）。
- 校验：validator **valid:true / 345 条 / 0 errors**，章节目录与题库一致、30 章全覆盖；数学 217 条的 **1900 段公式** KaTeX 解析通过（此前 202 条 1753 段）。详见 [22 号文档](22-tips-chaptered-2027.md)。
- 本轮顺手修复了移动构建脚本对不存在 `src/mobile/core.js` 的 Vite 打包残留（移除 `mobile-core.js` 的 index/sw 引用），手机包不再依赖该文件。

### 1.14 手机版批量导入 Word / Excel（.docx / .xlsx）
- 手机“题库管理 → 批量导入”文件选择器新增 `.docx`、`.xlsx`（Office 文件 ≤8 MB；文本仍 ≤2 MB），仍先把读取结果填入模板文本框，点“解析并存入草稿”后成为 `state.userQuestions` 草稿，不直接进入练习。
- `.docx`：用 fflate 解压 zip，读 `word/document.xml`，按 `<w:p>` 段落拼接 `<w:t>` 并解码 XML 实体 → 每段一行进入模板。
- `.xlsx`：读 `xl/sharedStrings.xml` 和第一张 `xl/worksheets/sheet*.xml`；支持共享字符串、inlineStr、数值；首行表头映射为中文字段（科目/章节/知识点/题型/难度/题干/选项A-D/答案/解析1-2/常见错误1-2/错因标签/修改方法/来源链接/材料，兼容英文别名），其余行转成 `@字段:` 块（`---` 分隔）。
- 依赖：`node_modules/fflate/esm/browser.js` 由构建脚本复制成 `mobile/vendor/fflate.js` 并加入 Service Worker 预缓存（缓存版本 **r9**）；手机用动态 import 加载。与 1.13 提到的移除 mobile-core 残留不冲突（fflate 是真实存在的新依赖）。
- 边界：不支持旧 `.doc`/`.xls`、Word 表格/图片/文本框/页眉页脚、XLSX 公式计算、样式、合并单元格；只读第一张工作表。见 [23 号文档](23-mobile-office-import.md)。
- E2E 新增两步（20 → **22 步**）：合成 `.xlsx` → 共享字符串/工作表解析 → 单选草稿（答案 B、4 选项、章节正确、draft、题目仍 2130）；合成 `.docx` → 段落提取 → 判断题草稿（答案 true、draft、题目仍 2130）。0 console error。

### 1.15 手机版协作白板（加入桌面主机房间）
- 手机“我的 → 全部功能 → 协作白板”：填桌面主机分享的 `http(s)://…/zhisheng-collab` 地址与 6 位房间码 → 加入房间；协议与桌面 `CollabService` 相同（`GET ?code=` 取 `{board,revision,title}`、`POST ?code=` body `{board,code}` 取新 revision）。Android 原生优先 CapacitorHttp，PWA 用 fetch。
- 手机 canvas 渲染桌面 BoardDocument：stroke（pen/pencil/highlighter/eraser、颜色、线宽、opacity）、shape（line/arrow/rect/circle/triangle/axes）、text（纯文本，不解析 LaTeX）、image（data URL 载入后按原尺寸位置绘制，载入中占位）；背景 blank/grid/lines；内容包围盒缩放到手机宽度。
- 可在房间画布上用笔/橡皮续画：指针坐标反算到桌面画板坐标，追加 `stroke` item（points `{x,y,p}`），`dirty` 标记未发送；点“发送到房间”整板 POST，成功后 revision 更新、dirty=false；“拉取最新”GET，若 revision 更大则覆盖（有未发送笔迹时先 confirm）；“退出房间”只清内存房间状态，不动本地草稿画板。状态不持久化，刷新后需重新加入。
- 桌面 `src/main/collab.ts` 新增 `OPTIONS` CORS 预检：204 + Allow-Origin `*` + Allow-Methods `GET, POST, OPTIONS` + Allow-Headers `Content-Type, X-Collab-Code` + Max-Age 600。**实际 GET/POST 仍校验 6 位房间码**，POST 仍校验整板和大小限制；新增 Vitest 用例验证预检头。
- 手机 E2E 新增一步（22 → **23 步**，Mock `collab-mock.local`）：加入 3 项版本 1 → Mock 主机更新到版本 2 后拉取（4 项）→ page.mouse 在协作 canvas 续画一笔（5 项、stroke/pen、points≥2、dirty）→ 发送整板（Mock POST，revision 3、dirty=false、保存的 board 5 项）→ 退出 joined=false。0 console error；截图 `artifacts/screenshots/28-mobile-collab.png`。
- 限制（仍是两边共同语义）：整板 last-write-wins，无冲突拒绝/CRDT/实时推送；手机只追加自由笔迹/橡皮，不能移动/删除已有项、画形状、插文字/图片或套索；LaTeX 文本按纯文本；不持久化连接；仍需可信局域网明文 HTTP 与房间码，不是强认证；未做真实两机局域网人工验收。详见 [24 号文档](24-mobile-collab-whiteboard.md)。

### 1.16 等价无穷小扩充（数学 239 条 / 总 367 条）
- 用户问“等价替换就这么一点吗……再给我找找看看”。复查后确认原库只有 001…010 基础十条与若干使用规则，缺二阶/三阶差、复合嵌套、系数与多倍角、x→+∞版本、高阶余项。
- 新增 **22 条** `tip-math-218`…`239`（全部 `chapter: 函数、极限与连续`、`category: 极限与连续`）：一阶/二阶/三阶速查、arcsin x−x、x−arctan x、e^x−1−x、ln(1+x)−x、`(1+x)^α` 二阶、sec x−1、1−cos^α x、ln cos x、ln(1+x+x²)、a^x−1−x ln a、`(1+x)^{1/x}−e`、tan x−arcsin x、arctan x−sin x、开 n 次根、复合嵌套、`(1+x)^x−1`、乘积型、x→+∞倒代换、等价替换vs泰勒、带系数/多倍角、四/三阶余项、1−cos(1−cos x)、根式差。
- 数量：总 345 → **367**，数学 217 → **239**；“函数、极限与连续”章节 84 → **106**；“极限与连续”category 46 → **68**；30 章不变。详见 [25 号文档](25-equivalent-infinitesimals-expanded.md)。
- 校验：validator **valid:true / 367 条 / 0 errors**；数学 239 条 **2102 段** KaTeX 公式通过；SymPy 45 项等价/极限核验 **0 failed**（`artifacts/equiv-expansion-verification.json`）。手机 Edge E2E **23 步**、桌面 v2 E2E **12 步**更新断言后通过（367 条 / 106 条该章节）。

### 1.17 手机草稿画板增强（BoardDocument、形状/文字/图片、重做、PDF）
- 本地画板数据从 `state.boardStrokes` 浮点数组升级为与桌面/collab 同形的 `state.boardDoc = { schemaVersion:1, background:'grid', items:[] }`；`normalizeBoardState()` 在加载/恢复旧备份时把旧 strokes 迁移成 `stroke` items，旧数据不丢。
- 渲染复用 `drawCollabItem`：笔、荧光笔（opacity 0.35、线宽加大）、橡皮（destination-out）、直线/箭头/矩形/圆/三角形/坐标轴、纯文字、图片（data URL）。**工具共 9 种**：笔/荧光笔/橡皮/直线/箭头/矩形/圆/三角形/坐标轴；5 色、粗细 2/4/8。
- 新增纯文字输入（`#board-text-input` + “添加文字”，字号随粗细 14/20/32）；图片文件上传（`#board-image-input`，`image/*` ≤4 MB，按画布宽度缩放，最小 32px）；**撤销/重做**（JSON 快照，最多 20 步；清空也可撤销）；**导出 PDF**（jsPDF 4.2.1 UMD 拷入 `mobile/vendor/jspdf.umd.min.js` 和许可证，加入 index 和 SW 缓存 **r10**；把 canvas PNG 放进 A4，是栅格 PDF 不是矢量）。
- **掌托误触过滤（启发式）**：`pointerType=touch` 且触点宽/高 >48 或距最近 `pen` <1.2s 时忽略。
- E2E（手机 **23 步**，0 errors）：笔 → undo 0 → redo 1；荧光笔 opacity .35；矩形 shape；文字；8×8 合成图显示 32×32 image；`waitForEvent('download')` 捕获导出 PDF。`state.boardDoc.items` 为断言入口。
- 尚未对齐：真实压感（p 固定 0.5）、LaTeX 文本渲染（纯文本）、截图插入、套索/移动/删除已有项、50–300% 缩放、矢量 PDF、按题绑定、真机手写笔/WebView 下载验收。**本轮仍未做 SQLite/JSON 快照互操作。** 详见 [26 号文档](26-mobile-board-enhancement.md)。

### 1.18 桌面 SQLite → 手机 JSON 学习快照（单向导出）
- `StudyRepository.getMobileSnapshotJson()` 从桌面 SQLite 只读生成手机版可识别的 `{app:'zhisheng-mobile',version:1,study:{...}}`：`wrong`（未解决错题）、`favorites`（书签）、`stats`、`subjectStats`、`review`（由 review_schedules 映射 level/interval/dueAt）、`daily`（近 14 天）、`examHistory`（最近 10 场）；`examSetup/session/exam` 默认值；`boardDoc` 空 grid。
- 不导出：API Key、AI 批改/试卷、自定义题、单词进度、画板；不导出答题明细。手机原“从下方 JSON 恢复”入口即可导入，会覆盖手机的错题/收藏/统计/复习/近期考试并弹确认；无 `data.words` 时手机现有单词进度保留。
- IPC/Preload：`app:mobile-snapshot-json` → `StudyApi.getMobileSnapshotJson()`；桌面“学习工具 → 云同步”新增“生成手机 JSON 快照”按钮，下载 `zhisheng-mobile-study-latest.json`，并显示“手机端快照（SQLite → JSON）”边界提示。
- 测试：新 `tests/mobile-snapshot.test.ts`（1 项）验证 wrong/favorites/stats/subjectStats/daily/review/examHistory、无 API Key；Vitest **10 文件 48 项通过**；桌面 v2 E2E 新增断言（调用 IPC 校验形状 + 点击按钮等消息；日志步数仍 12）；主桌面 E2E 32 步；打包冒烟通过；桌面重新打包。
- **仍缺**：手机 JSON → 桌面 SQLite 反向导入/合并；SQLite `.db` 仍不能由手机直接读取。只是基础学习数据的单向、覆盖式迁移，不是实时同步。详见 [27 号文档](27-desktop-to-mobile-snapshot.md)。

### 1.19 山东专升本高数一“直接得出数”速算结论（新增 30 条）
- 用户要求搜山东专升本数一课程、把技巧放进软件、找能直接得出数的结论。检索了 B 站高数全程班/秒杀课/麦克劳林课程与公开专项资料作题型索引（链接见 [28 号文档](28-high-math-quick-results-2027.md)），未复制原文；仅收录 2027 高数一考纲范围的通用结论。
- 新增 **30 条** `tip-math-240`…`269`：极限 7（e^{ab} 秒算、方框重要极限、开方 max 型、判型路线、洛必达先化简、基础极限速查、n 项和夹逼）、导数 7（e/三角 n 阶导、幂/对数/分式 n 阶导、麦克劳林系数求 f^(n)(0)、奇偶求导、F_x/F_y、导数定义组合、f(x)/x=f′(0)）、积分 8（∫0π x f(sin x)、Wallis 推广、对称区间偶部、半圆面积、Beta 阶乘、分部积分表、反常积分直接值、旋转体体积汇总）、多元 3（轮换对称、圆域 πR²/πR⁴/2、极坐标定限）、级数 1（xⁿ/n、nxⁿ 等和函数）、ODE 1（k² 型）、向量 2（叉积面积、三点平面）、学习与应试 1（条件反射清单）。
- 数量：总 367 → **397**，数学 239 → **269**；“函数、极限与连续”章节 106 → **113**；30 章不变。
- 校验：validator **valid:true / 397 条 / 0 errors**；数学 269 条 **2381 段** KaTeX 通过；新增公式 SymPy **37 checks / 0 failed**（上一轮等价无穷小 45 checks 也保持 0 failed）；手机 E2E **23 步**、桌面 v2 E2E **12 步**更新断言后通过（397 条 / 113 条该章节）；Vitest 48 项；打包冒烟通过；APK 20025 签名验证通过。

### 1.20 高数一全程班 79 集目录审计（补 18 条，现 415 条 / 数学 287）
- 课程：软件内置 `math-sh-1` 山东省统招专升本高等数学（一）零基础全程班（更新中，渔夫数学，BVID BV1Me516mExt），**79 集 / 123,907 秒**。用 Bilibili view API 读取了所有 79 集的标题/cid/时长；逐集对照已有数学卡片，审计表见 [29 号文档](29-math-course-79-episode-audit.md)。
- **B 站登录未完成**：字幕接口需要登录（`need_login_subtitle:true`），匿名 AI 摘要 -403；按授权尝试使用 Edge 已登录会话时，Computer Use 的 Edge 访问审批在超时窗口未获确认（APP_ACCESS_TIMED_OUT），所以没有拿到登录 cookie、没有字幕/音频转写。本轮是**目录级覆盖审计**，未逐字观看 79 集视频；不能宣称“已看完全部视频”。后续有字幕授权可继续补例题/口播说法。
- 补 **18 条** `tip-math-270`…`287`：初等预备 12 条（一元二次方程三件套、一元二次/绝对值/分式不等式、二元一次方程组、同角三角函数、诱导公式、二倍角与降幂、面积体积勾股、集合运算、常用逻辑、分数指数幂）+ 证明题 6 条（根唯一性、恒等式证明、拉格朗日中值定理证不等式、辅助函数、罗尔证拉格朗日、切线放缩）。
- 数量：总 397 → **415**，数学 269 → **287**；函数、极限与连续 **125**；导数与微分 **55**；其余章节不变；30 章不变。数学 category 新值：函数 50、一元函数微分学 55，其余同 1.19。
- 校验：validator **valid:true / 415 条 / 0 errors**；数学 287 条 **2576 段** KaTeX 通过；新增18条经定义/切线上界/极值检查，公式无 KaTeX 错误。手机 E2E **23 步**、桌面 v2 E2E **12 步**更新为 415 条 / 125 条该章节后通过；Vitest 48 项；打包冒烟通过；APK 20026 签名验证通过。SymPy 37 checks（速算 30 条）仍 0 failed。

### 1.21 手机 JSON → 桌面 SQLite 反向合并（收藏/错题/复习计划）
- 桌面“云同步”新增“导入手机 JSON 快照（手机 → 桌面，反向合并）”：选 `.json` → `window.studyApi.importMobileSnapshotJson(text)`；IPC `app:mobile-snapshot-import`；成功显示合并计数并 `emit('changed')` 刷新外壳（CloudSyncPanel 新增 changed 事件）。
- 只合并 `study.favorites`（INSERT OR IGNORE 到 bookmarks）、`study.wrong`（upsert wrong_questions、清除 resolved_at 重新打开）、`study.review`（upsert review_schedules；dueAt 毫秒→ISO，interval 1–3650；step_index 按 interval 映射到 1/2/4/7/15/30 六档；ease 新默认2.5，已有保留）。未知题号跳过计数；非法 review 计数；transaction 失败回滚；重复导入幂等（收藏已有不重复、错题/复习 upsert）。不删除桌面数据、不覆盖答题明细。
- **不导入**：stats/subjectStats/daily/examHistory/aiGrades/aiPapers/userQuestions/tipFavorites/boardDoc/session/exam/examSetup（`ignoredFields` 回传）；不能从聚合数字重建桌面答题明细。仍不是全量双向同步。
- 测试：`tests/mobile-snapshot.test.ts` 2 项（原导出 + 反向导入幂等/拒绝坏 JSON）；Vitest **10 文件 49 项通过**；桌面 v2 E2E 新增文件上传合并断言（合成快照 favorites=math-01、wrong=math-02、review、stats=987；导入后读回有 favorites/wrong/review 且 stats 未变 987；等“已合并：收藏 +1”消息）；12 日志步数不变；主桌面 E2E 32 步通过；打包冒烟通过；桌面重打包。
- 详见 [30 号文档](30-mobile-to-desktop-snapshot-import.md)。

### 1.22 手机草稿画板：50–300% 缩放与平移
- 新增 `boardViewport={zoom,panX,panY}` 与 `boardPanning`；画板工具区加“− 缩小 / 百分比 / ＋ 放大 / 适应 100%”按钮，缩放限制 **0.5–3.0（50–300%）**、每次×1.25、以画布中心为锚点；新增“✋ 平移”工具，拖动画布只改视图不改 items、不写撤销历史；10 种工具。`pointerdown/move` 坐标改为世界坐标 `(client − pan)/zoom`；`paintLocalBoard` 对网格/items 做 translate+scale（网格按可见范围重绘，线宽 1/zoom）。
- `withBoardFullView()` 在 PNG/PDF 导出前临时复位居中视图、导出后恢复，所以缩放/平移后导出仍是**整板**；PDF 仍是 jsPDF 的栅格 PDF。`restoreStudyBackup()` 重置视图并清 `boardDrawing/boardPanning`。缩放/平移是当前会话视图，不写入 `state.boardDoc`/备份（刷新回 100%）；暂无双指捏合/滚轮。
- 调试 API 增加 `window.__zhishengMobile.getBoardViewport()`；SW 缓存 **r10→r11**。
- 手机 Edge E2E **23 步通过**（0 errors）：初始100→放大125%（pan 为负）→切平移工具拖40×50px（pan 增大、items 仍5）→重置{1,0,0}→再125%后导出 PDF（保留视图）→放大到300%按钮禁用、缩小到50%按钮禁用。E2E日志仍23步。
- **仍缺**：套索/单项移动删除、LaTeX 文字渲染、截图插入、真实压感、按题绑定、矢量 PDF；插入的文字/图片仍固定世界坐标(24,24)/(16,16)，缩放后在视口外需平移/适应。

### 1.23 手机画板：真实指针压感笔迹（p=pointer pressure）
- 新增 `boardPressure(event)`：pen 取 `pressure`（0.05–1，缺省0.5）、touch 取（0.1–1，缺省0.5）、mouse=1；本地 pen 的 `pointerdown` 首点和 `pointermove` 点都写入真实 `p`（之前固定0.5）。手机协作 pen 同样写 `p`。
- `drawCollabStroke` 改用桌面压力系数 `0.32+0.88p`：每段线宽 `size×(factor(prev)+factor(curr))/2`、下限0.45；单点按该半径画圆；**高亮/橡皮保持恒定宽**（高亮 2×size、0.35，橡皮 destination-out）；缺失 `p` 回退0.5。完全对齐桌面 `boardRender.ts` 的笔迹宽度规则。
- 手机 E2E 仍 **23 步通过**：在缩放/平移/PDF 后重置100%、切笔，合成 `pointerType:'pen'` 的 pointerdown(0.8)→move(0.25)→move(0.95)→up，断言 items=6、最后 stroke/pen、`points[].p=[0.8,0.25,0.95]` 有高低差且全部 0<p≤1；0 pageerror/0 console.error。旧画板全部步骤继续通过。
- **限制**：仅合成 PointerEvent 测过；未在真机手写笔/Android WebView 验收，鼠标固定 p=1 不可测压感；无 pencil 工具；旧数据缺 p 用0.5。仍无套索、LaTeX 文字、截图、按题绑定、矢量 PDF。
- SW 缓存 **r11→r12**；详见 [32 号文档](32-mobile-board-pressure.md)。

### 1.24 手机画板：点选单个元素、拖动移动、删除选中
- 工具新增 `select`（☝️选择，共11种）。`findBoardItemAt` 从上层往下命中：stroke/line/arrow 用点到线段距离；rect/circle/triangle/axes、text（measureText 宽×行高×1.42）、image 用 bbox；`boardSelectedId` 画蓝色虚线框；`withBoardFullView` 导出时临时清选中，导出不含选中框。
- 拖动：select 命中后 `boardMoving`，位移>0.5 世界单位才 **push 一次历史**；stroke 移动所有 points，shape 移动 x1/y1/x2/y2，text/image 移动 x/y；pointerup `save();render()`。单击只选中不写历史。删除选中按钮（无选中disabled）→ push历史→splice→save/render，撤销可恢复；undo/redo/clear/restore/切换工具都清选中/移动状态。状态条显示“N项·已选中 stroke”。
- E2E 仍 **23步通过**：压感测试后 items=6，选“☝️选择”，dragBoard(105,300→140,340) 拖最后压感 stroke，断言 id 不变、首点位移≈35/40、items=6、删除选中 enabled；点删除→5，撤销→6；0 errors。只测 stroke，其余类型共享 bbox 路径未逐类 E2E；未真机触摸验收。
- **仍缺**：框选/套索多选、改文字/颜色/字号/端点、LaTeX 文字、截图、按题绑定、矢量 PDF。详见 [33 号文档](33-mobile-board-select-move-delete.md)。

### 1.25 手机画板：KaTeX LaTeX 公式 → 透明 PNG 插入
- 新增 `#board-latex-input` + `插入公式`（`data-action="board-add-latex"`）。`addBoardLatexFormula()` 把公式用 `katex.renderToString(displayMode:true, throwOnError:true, strict:'ignore', trust:false, output:'html')` 写入屏幕外 host（32px、当前画笔色），等 `document.fonts.ready` 后用 `window.htmlToImage.toPng(host,{pixelRatio:2,backgroundColor:'transparent',waitForFonts:true,timeout:25000})` 转透明PNG；非空校验后用 **当前视口中心** 世界坐标插入 `{type:'image',kind:'latex',...}`，`targetHeight=min(150,max(34,naturalHeight/2*0.78))`，`alt=公式前160字`，push 一次历史，save/render；空/超1500字符/KaTeX错/库缺失均有提示。`boardLatexBusy` 防重入；`trust:false`。
- 依赖 html-to-image 2.3.3：`vendor/html-to-image.js` + LICENSE，build-mobile-pwa 复制，index 加载，SW CORE加入；**缓存 r13→r14**。既有图片绘入/选中移动删除/撤销重做/缩放平移/整板PDF自动适用。桌面同款后续可用；手机公式是 PNG（非矢量、不可编辑文本）。
- 手机 E2E **23步通过**：在点选/删除/撤销后 items=6，输 `\frac{1}{2}+\sqrt{x}` → 插入后 items=7，最后 item `type:image,kind:latex`，src `data:image/png;base64,…`，宽高>20/≥30，alt 精确，中心x与画布中心<2px；0 errors。未在 Android WebView/真机验收字体与耗时。
- **仍缺**：框选/套索多选、改文字/颜色/字号/端点、截图、按题绑定、矢量 PDF。详见 [34 号文档](34-mobile-board-latex-insert.md)。

### 1.26 用已登录 B 站拿到 p19 AI 字幕：新增「数轴法」tip-math-288
- 用户给了已登录 Bilibili 标签并在本轮通过它打开 `math-sh-1` p19「第一章 第二节 极限的计算」；匿名 player 需登录且 `subtitles:[]`，登录后的 `x/player/wbi/v2` 返回 `need_login_subtitle:false` 与 `ai-zh` 字幕；下载字幕 JSON **212,476 字节、1448 条、0.98–3591.08s**（不放交付包、不传 Cookie）。`view/conclusion/get` 对 p19 为 -403，未用 AI 总结。
- 从字幕 ~1305–1497s 的“数轴法”提取并原创整理 **`tip-math-288` 等价无穷小数轴法：两根数轴记二阶与三阶差**：arctan x<sinx<x<arcsinx<tanx（相邻差 ∼x³/6）；ln(1+x)<x<eˣ−1（相邻差 ∼x²/2）。原口述“右减左正、左减右负、数几格乘几格”写成 mnemonic/caution（x<0 顺序反；相减不能只用主项换）。
- 同一集其他主题（七种未定式、幂指 u^v=e^{vlnu}、等价、抓大头、有理化、重要极限）与现有卡片去重；只新增 1 条。**剩余 78 集仍只有目录级审计，未取得字幕**：登录 player 接口按 cid 一次一条，当前 browser 工具不暴露 Cookie/批量脚本，本轮无法 79 次复用登录态；未编造未看到的视频内容。
- 数量：415→**416**，数学 287→**288**；函数、极限与连续 125→**126**；30章不变；公式段 2576→**2591**。validator valid/0 errors；tip-288 的 8 个差值 SymPy 0 failed。手机 E2E 23步、桌面v2 E2E 12步更新断言(416/126)后通过；打包冒烟通过；APK 20031、SW r15。详见 [35 号文档](35-math-course-ai-subtitle-ep19.md)。

### 1.27 手机画板：矩形框选多选 + 整组移动/删除
- `boardSelectedId`→`boardSelectedIds: string[]`，新增 `boardLasso`。`select`工具下点空白开始矩形框选（画半透明蓝框）；pointerup 用矩形与各 item bbox 相交选全部；拖动<4×4 当点空白清选区。点已选元素保持整组，拖任意被选元素→`boardMoving.items` 全部一起移动（第一次超0.5世界单位才 push 一次历史）；点未选元素则重置为它。`删除选中`过滤选中id集合、push一次历史、撤销恢复整组；`withBoardFullView` 导出前暂存并清空选区，导出不含框；undo/redo/clear/restore/切工具都清空选区+lasso。调试 API 加 `getBoardSelection()`；状态条“已选中N项”。
- 手机 E2E **23步通过**：items=7（含LaTeX）时，select 拖 (30,205→280,375) 框选，`getBoardSelection().length>=2`，items仍7；点选区内的 (160,235) 拖到 (180,245)，选区id不变、**所有**被选元素起始坐标都+20/+10（容差4）；删除选中→数量=7−选区数；撤销→回7；旧点选/压感/缩放/LaTeX/PDF仍通过，0 errors。仅bbox相交，不是自由曲线套索；没测触摸真机/Shift加选。
- **仍缺**：自由曲线/多边形套索、Shift加减选、样式/尺度编辑、截图、按题绑定、矢量PDF。详见 [36 号文档](36-mobile-board-marquee-multiselect.md)。

### 1.28 练习随机顺序 + 手机“我的”页直接填写 API Key
- 桌面 `StudyRepository.shuffledAttemptIds()` 对新建章节练习/错题/收藏/复习 attempt 做 Fisher–Yates 乱序，并在 `app_settings` 按指纹记上一轮首题、首题重复就交换前两题；续做中的 attempt 顺序保持。主桌面 E2E 固定 math-01 操作，仅其 Electron 子进程设 `ZSB_DISABLE_SHUFFLE=1`（真实启动不设）；随机性由 Vitest restart 测试与手机 E2E 覆盖。
- 手机 `shuffleQuestionIds()` 用于章节 `start` 与 `review-start`；`localStorage.zhisheng.mobile.lastFirst.v1` 防连续两次首题相同；练习页提示“题目每次新建时随机排序；退出后重新开始会再次打乱”。E2E：同一174题章节两次开始，length174、排序集相同、数组/首题不同。
- 手机“我的”页顶部新增 `#me-ai-settings` 直接填 Base URL/模型/API Key（`me-ai-save-config`，与 `zhisheng.mobile.ai.v1` 共用，提示“API Key 已保存到本机…”）；原 AI 批改页的配置表单保留，全部功能按钮改“AI 批改 / API Key”。此前入口只在“我的→全部功能→AI批改”里，确实不易找。
- 当前题库 5030（每章+100），技巧 421；详见 [37 号文档](37-qbank-100-more-per-chapter.md)、[38 号文档](38-practice-shuffle-and-mobile-api-key.md)。

### 1.29 真题卷：逐题演算板 + 交卷后逐题 AI 解析
- 桌面 `RealPaperView` 每题题头加“✍️ 演算板”，抽屉内嵌 `WhiteboardCanvas`（全套桌面画板工具）并用组件内存 `scratchBoards[qid]` 存草稿（`saveHandler` 不上写 SQLite，不计 attempt item；开始新卷/返回列表清空，交卷关闭）。
- 手机 `exam.kind==='paper'` 每题下方加 `#exam-scratch-canvas` 轻量演算板（笔迹+清空，`state.exam.scratch[qid]` 按题保存，仅本场）；普通模拟考试不显示。手机成绩单从只列主观题改为列**全部题**：客观题显示你的答案/参考答案/对错/原解析；主观题保留自评；每题下方可生成 AI 解析。
- 桌面新增 IPC `ai:real-paper-explain` / `explainRealPaperQuestion`；主进程按 `paperId/questionId` 本地取题，AI prompt 要求严格 JSON `{why,formulas,steps}`：为什么用这个思路、可用公式/二级结论（含成立条件）、快速步骤；`formulas` 2–6 条、`steps` 2–8 条。手机复用 `aiChat` 同一 prompt 结构，结果存 `state.exam.aiAnalyses`。只发送本题上下文（不发送整卷）；不自动批量调用，用户每题按需点击。
- 测试：Vitest **10 文件 51 项**通过（新增 2 项真题 AI 解析）；v2 桌面 E2E 12 步、手机 E2E 23 步均通过：拖画演算板/检查笔迹 → 交卷 → 生成 AI 解析显示“为什么这么做 / 可用的快速公式 / 快速解答步骤”；0 pageerror。详见 [39 号文档](39-real-paper-scratchpad-and-ai-analysis.md)。

### 1.30 手机 API 不能用：CapacitorHttp 启用 + 传输加固 + 测试连接
- 定位：`capacitor.config.json` 未开启 `plugins.CapacitorHttp.enabled=true`，Android WebView 的外部 `fetch` 不走原生；若 `Capacitor.Plugins.CapacitorHttp` 不可用会退化为 CORS 请求并失败；且无超时/错误说明，`http://` 自建 API 被 Android 9+ 默认拦截。
- 修复：Capacitor 配置启用 CapacitorHttp（cap sync 后 Android assets 与 APK 内均确认）；AndroidManifest `usesCleartextTraffic=true`（APK 合并清单确认）；`aiChat()` 原生请求用 JSON 字符串 body + `responseType:json` + 20s/120s 超时，失败回退 fetch（120s Abort），401/402/403/404/429 映射为具体中文提示并保留服务端摘要；同时支持 AI 错误响应中的 `error` 字段。
- 新增“测试 API 连接”：`我的`页与 AI 批改页各一个按钮，先保存当前字段再发最小请求（“这是一次接口连通性测试。请只回复：OK”）；成功 `连接成功（模型）：OK`，失败显示具体原因，供用户自查/反馈。手机 E2E 23 步通过（mock 请求数 2=精讲+连通、3=批改），APK 20036/SW r20 签名验证通过；详见 [40 号文档](40-mobile-api-connectivity-fix.md)。

### 1.31 手机 AI 整套出卷：JSON 数组容错 + 自动重试/拆批
- 用户报错“AI 没有返回合法 JSON 数组，请重试或更换模型”。旧 `extractAiArray` 只能用“整段恰为 fenced 代码块”或 first `[`~last `]` 硬切；模型带说明文字、尾部方括号、尾逗号或 max_tokens 截断时立即失败，且没有重试。
- 改为：任意位置 fenced 块提取、字符串/转义感知的平衡括号扫描（只收题目对象数组 / `{questions:[...]}`）、尾逗号修复、截断数组抢救完整对象；`generatePaperBatch` 对同批两次尝试（0.55→0.15），不足/解析失败且题数>1则对半递归拆批（5→3+2），HTTP/Key/网络硬错误直接抛不空耗。
- 手机 E2E 23 步通过：直接验证 fenced+说明、object+说明、截断、尾逗号、损坏5种解析；Mock 让 math 首块 5 道单选连续两次返回“说明+截断2题”，程序抢救2/5→同批重试→拆3+2成功，最终仍21题，`mockPaperRequests` 8→11；全部旧流程通过。APK 20037/SW r21。详见 [41 号文档](41-ai-paper-json-parser-and-adaptive-retry.md)。

### 1.32 手机整卷：多格式回复体 + reasoning 空 content 自动抬高 max_tokens
- 用户新报错“AI 返回格式异常（响应缺少 choices[0].message.content）”。根因：推理模型（reasoner / 带思考的模型）思考与正文共用 max_tokens，思考耗尽返回 `content:""`+`reasoning_content`+`finish_reason:"length"`；以及部分兼容平台返回 `content` 数组/`choices[0].text`/`output_text` 等非标准结构。
- `extractAiReply` 支持 string、多段 content 数组、message.text/output_text、choice.text、Responses output_text/output[]、外层 data 包装，并保留 reasoning/finishReason/keys；`aiChat` 在空 content 且 reasoning 或 finish_reason=length 时自动以 `max(×2,4096)` 提高 max_tokens 重试（最多3次，上限12800）；仍空则明确提示“只返回推理内容，请改 deepseek-chat”。`generatePaperBatch` 对 reasoningExhausted 进入拆批；`parseAiReplyForTest` 调试。
- 手机 E2E 23 步通过：测试连接 mock 在 24 token 时返回空 content+reasoning_content+length，自动以4096重试拿到 OK（Mock 请求数 2→3、3→4）；`parseAiReplyForTest` 验证数组 content/legacy text/output_text/reasoning-only；整卷首批截断重试拆批21题等旧流程通过。APK 20038/SW r22。详见 [42 号文档](42-mobile-ai-reply-shapes-and-reasoning-token-retry.md)。

### 1.33 做练习时题目旁“小技巧”小按钮（桌面 + 手机）
- 桌面 `QuestionPanel`（章节/错题/收藏/复习练习共用）题头操作区新增 `💡 小技巧` 按钮，点开题头下方浅金面板；手机 `practiceView` 知识点标题右侧同样加按钮 + 面板；“收起”或翻题自动关闭。
- 面板：**做题提醒**（始终显示该题 `correctionAdvice`）+ 若有强匹配则显示一条**相关技巧卡**（title/content/mnemonic/example/caution，来自 421 条技巧，`data-tip-id` 可追溯）；无强匹配则提示“暂无强匹配的技巧卡”，不硬塞无关内容。
- 新脚本 `scripts/build-question-tip-map.mjs` 生成 `data/question-tip-map.json`（3404/5030 题有强匹配，1626 题只用做题提醒），新文件已复制到 `mobile/data/` 并进 SW r23 缓存。评分：同科目、关键词 IDF/长度/位置、标题与知识点块/bigram、同章权重；只有出现在题干/知识点/材料且足够具体才 strong，防错配。
- 测试：桌面主 E2E 33 步（math-01 小技巧按钮 → 面板含做题提醒/1-cos x 的等价替换/口诀/`tip-math-001`，关闭后 detached；后续均通过）；手机 E2E 23 步（`getQuestionTip('math-01')` 正确，当前题点小技巧显示提醒/匹配卡或暂无强匹配，收起）；v2 E2E 12 步通过；打包冒烟通过；APK 20039/SW r23。详见 [43 号文档](43-question-small-tip-button.md)。

### 1.34 手机练习页题目下方内嵌画板 + 阿里百炼 Qwen4-Max API 适配
- 用户：“手机版要在练习题下面加画板而不是在我的里面加；API 用 qwen4-max 仍用不了”。把 `boardView` 抽成 `boardControlsHtml({inline})`，手机 `practiceView` 在操作行下方直接内嵌 `practice-board`（默认展开，可收起/展开），复用全部手机画板工具与 `state.boardDoc`；`render()` 在 practice+open 时调 `setupBoardCanvas()`；原“我的→手绘画板（增强版）”保留为同草稿的全屏入口。手机 E2E：内嵌画板落笔 `boardDoc.items=1`，内嵌撤销回 0；后续 My 完整画板等旧流程通过。
- 阿里百炼：Qwen4-Max OpenAI 兼容地址应为 `https://dashscope.aliyuncs.com/compatible-mode/v1`，模型 `qwen4-max`；其默认 `enable_thinking=true`，思考会占 max_tokens，部分模型非流式直接 400 `parameter.enable_thinking must be set to false...`，导致“API 用不了/无 content”。`aiEndpoint` 对 `aliyuncs.com` 主机自动把根/`/api/v1`/`/compatible-mode` 规范成 `/compatible-mode/v1/chat/completions`；`aiRequestBodyFor` 对 qwen/qwq 模型或 aliyuncs URL 自动加 `enable_thinking:false`（DeepSeek 不加）；“我的”页提示补充 Qwen4-Max/DeepSeek 示例配置。
- 手机 E2E 23 步通过：fill `https://dashscope.aliyuncs.com`（故意不写全路径）+ `qwen4-max` + Key → 点测试连接成功；捕获请求 URL=`.../compatible-mode/v1/chat/completions`、body.model=`qwen4-max`、enable_thinking=false、stream=false；root/apiV1/compatible 三种输入均规范化一致；qwen body 有 enable_thinking、deepseek body 无；之后恢复 mock-ai 继续 AI 批改/整套出卷/演算板等全部通过。APK 20040/SW r24。详见 [44 号文档](44-mobile-inline-practice-board-and-qwen4max.md)。


### 1.35 用户三图进技巧库/提示 + 118 题极限解析补齐（通分、1+□、约分/有理化）
- 把用户三张图整理成 **5 条新技巧卡**：`tip-math-289` 极限四则运算（前提/写法/反例）、`tip-math-290` 未定式路线图（0/0、∞−∞、∞/∞、0·∞，带通分例题）、`tip-math-291` 常用等价无穷小总表（含 Δ 形式与二/三阶差）、`tip-math-292` 1+□ 结构（1^∞ 拆1与配指数）、`tip-math-293` 0/0 先化简（约分/有理化/通分三个逐步例题）。每条带 content/mnemonic/example/caution，example 就是逐步解析。技巧数 416→**421**，数学 288→**293**，函数极限章 126→**131**，数学公式段 2591→**2718**；`validate-study-tips` valid/0 errors。
- 小技巧面板升级：桌面/手机技巧卡现在显示 **例题拆解**（example）与 **易错提醒**（caution）。`build-question-tip-map.mjs` 按知识点强制映射：等价无穷小代换/识别/阶比较→291，重要极限/幂指型→292，连续性与待定常数/真假判断→293；总匹配仍 3404/5030。
- **118 题解析重写**（48 个母题模板 + 全部对应变式）：等价无穷小代换（指数对数型）30、重要极限（幂指型）+ math-12 共33、连续性与待定常数19、无穷小阶比较20、真假判断16。补写“为什么能换/为什么不能直接换”“分子−分母拆1+□”“平方差与约去 x−1 的前提”“根式系数1/2”“通分公分母/共轭”等；清除 `$a$/$b$/$2a=2$` 占位符；修复 20 题里 `\alpha/\beta` 被转义成 U+0007/U+0008 的乱码；清理 36 题 `1x` 残留为 x（保留 `\frac1x`）；修复 `generate-math-bulk.py` 的 raw f-string。题库仍 5030，未增删题。
- 验证：`validate-qbank` 5030/0 errors；极限解析 KaTeX 1189 公式 0 failed；Vitest 51；桌面主 E2E 33（技能卡例题/易错提醒）、v2 E2E 12（421/131）、手机 Edge E2E 23（421/131、新映射、例题/易错提醒、搜索“通分”）；打包冒烟通过；APK 20041/SW r25 签名与内容确认。详见 [45 号文档](45-limit-foundation-tips-and-detailed-explanations.md)。

### 1.36 1+□ 配方逐题写清 + 7 章山东专升本高数公式速查长卡（428 条技巧）
- 用户指出 math-45 的“做题提醒”仍是 generic $a/b/c$，要求写清“怎么减、怎么加”。新增 `scripts/refine-limit-hints.mjs`：20 个母题模板+32 变式=**52 题** 的 `correctionAdvice` 与 `commonMistakes` 改成实际数字：`x+3=(x+2)+1`→`1+1/(x+2)`、`x+3=(x+4)−1`、`x+1=(x−2)+3`，并算 `u·v` 得 `e^3/e^{-1}/e^2`；连续性与待定常数 9 个模板也写清平方差、约去 $x≠x_0$、根式系数 1/2。数学提示+易错 KaTeX 6777 公式 0 errors。
- 新增 `scripts/add-math-formula-sheets.mjs`：**7 张山东专升本高数公式速查长卡**（`tip-math-294`…`300`，按 7 个数学章各一张：极限/导数/积分/ODE/空间解析几何/多元/级数），覆盖基本公式、法则、判别、展开式；技巧 428 = 数学 300 + 36 + 40 + 52；数学章节计数：函数极限132、导数56、积分32、ODE14、空间15、多元19、级数16、学习与应试16；公式段 **3038**；validator valid/0 errors。
- `question-tip-map.json` 新增 `formulaTips`（`math|章节`→294…300）；原逐题最相关映射保持 **3404/5030**（公式长卡不参与主匹配）。桌面/手机 💡 小技巧面板现在除主技巧卡外都附可展开的“📘 本章公式速查”，展开显示该章完整公式表+速记+用法示例+适用条件；E2E 断言 math-01 展开含“重要极限/等价无穷小/连续与间断”，手机断言 7 章样本映射。
- 验证：`validate-study-tips` 428/30章/0 errors；`validate-qbank` 5030/0 errors；Vitest 51；主桌面 E2E 33、v2 E2E 12（428/132）、手机 E2E 23（428/132+公式速查）；打包冒烟通过；APK 20042/SW r26 签名与内容确认。详见 [46 号文档](46-math-formula-sheets-and-1plus-hints.md)。

### 1.37 手机版横屏适配：练习页题目左 + 画板右双栏
- 用户要求“手机版横屏做一个适配”。在 `@media (orientation: landscape) and (max-height:560px) and (max-width:1100px)` 下：顶栏压到 36px（隐藏副标题）、底部导航压到 ~37px；练习页 `<main class="practice-main">` 加 `.practice-layout` grid（题目列 1.08fr / 画板列 .92fr）。横屏隐藏练习页大标题，压缩题卡与选项；画板列 `position:sticky`、限高 `100dvh-86px-safe`、内部滚动；画板列内用 flex order 改为“标题→画布→工具栏”，**画布首屏可见可落笔**；给画板子项 `flex:0 0 auto` 修复 flex 压缩导致 `.board-wrap` 高 0、canvas 被工具栏盖住。
- `setupBoardCanvas`：内嵌练习画板且横屏时 canvas 高度 `clamp(180, innerHeight*0.54, 320)`（844×390 实测 211px），竖屏/完整画板页仍原高度；新增 `resize`/`orientationchange` 监听（横竖方向变化、150ms 防抖）清瞬时笔迹状态并重算 draw-canvas / 协作 / 真题演算板尺寸。非练习页横屏：技巧列表 2 列、统计 4 列、真题演算板高 220。竖屏与桌面不变。
- 手机 Edge E2E（仍 23 步）：在首题竖屏画板落笔/撤销后切 844×390，断言 `question.right <= board.left`、顶底栏 ≤46、board sticky+限高、pageHead 隐藏、canvas 重算（宽>200、高180–330）、canvas 底边不被底栏遮挡、无横向溢出；截图 `artifacts/screenshots/24-mobile-landscape-practice.png`；横屏画板落笔/撤销通过；切回 390×844 断言恢复“题目在上、画板在下”、canvas 高>300，后续全流程通过；0 pageerror/console.error。详见 [47 号文档](47-mobile-landscape-practice-layout.md)。

### 1.38 画板答案：保存/不保存 + AI 识图审核 + 双端识图插件（练习 + 真题卷）
- 用户要求：真题卷和练习题等数学计算题可在画板上提交答案，选择保存/不保存，保存的画板由 AI 审核是不是正确的式子；模型无识图能力时双端加识图插件。桌面练习 `BoardPanel` 题头加“📤 提交画板/画板审核”，桌面真题卷每题草稿头加“📤 画板答案”；手机练习内嵌画板头、手机数学真题卷演算板头同样加按钮。点击先把当前画板导出为 ≤1400px 白底 JPEG，弹窗选择 **保存并 AI 审核** 或 **不保存**；不保存不写记录、不请求 AI；保存后弹窗显示“式子正确/部分正确/有错误/看不清”、识别到的式子、问题、建议、置信度；可重新打开上次审核/重新提交当前画板；不改变原答案和成绩。
- 桌面 `AiService` 新增 `reviewBoardAnswer/getBoardAnswerReview/testVisionConnection` + IPC；审核记录存 `app_settings` 的 `board_answer_review_v1:<contextKey>`（练习 `practice:<questionId>`；真题卷 `paper:<paperId>:<questionId>`），含 JPEG 图与 JSON 内容；`preserve` 重启后仍可查看。`AiConfigInput/View` 扩展 `visionBaseUrl/visionModel/visionApiKey`，`AiSettingsPanel` 新增“识图插件（画板答案审核）”区域（保存/测试/清除识图 Key），Key 仍用 safeStorage；主模型可识图（qwen4-max 等）可留空自动用主模型；否则配独立视觉模型；同 Base URL 留空 Key 自动沿用主 Key；Qwen 地址自动规范化并加 `enable_thinking:false`（桌面端本次也补齐）。
- 手机 `app.js`：AI 配置新增识图插件字段，“我的”页新增识图插件 card（`#me-vision-*`，`me-vision-save/me-vision-test`）；`aiChat` 支持 configOverride 和 `image_url` 多模态 messages；`boardVisionConfig` 同桌面优先级；练习页/数学真题卷加画板答案按钮与自定义弹窗，保存到 `localStorage` 的 `zhisheng.mobile.boardReviews.v1`（最多12条，压缩 JPEG，存储满有错误提示）；新增 `getBoardReviews` 调试接口。
- 新增 `BoardAnswerReviewCard.vue`、`BoardAnswerModal.vue`、`tests/board-review.test.ts`；修改 `WhiteboardCanvas`（captureAnswerImage）、`BoardPanel`、`PracticeView`、`RealPaperView`、`AiSettingsPanel`、`ai.ts/ipc/preload/types`、`mobile/app.js/styles.css`、桌面/手机 E2E。
- 验证：Vitest **11 文件 54 项**通过；主桌面 E2E **34 步**、v2 E2E **12 步**、手机 Edge E2E **23 步**通过（含画板答案/识图插件全流程）；打包版冒烟通过（5030）；APK apksigner verify 通过（**20044**/SW r28）；APK/PWA 内画板答案 UI、识图字段、横屏 CSS 与 r28 已确认。详见 [48 号文档](48-board-answer-ai-vision-review.md)。

### 1.39 AI 整套卷查重 + 结果解析带全部选项
- 用户要求：AI 出真题卷很多题重复，要加判断、出完题后检查；卷子解析要带选项，不要只显示答案和我的答案。新增 `src/shared/paperDedupe.ts` 与手机同名 JS：NFKC/去 LaTeX 排版/空白标点归一化 + 题干字符二元组 Dice 相似度（阈值 0.95，短题干仅完全相同）；`isDuplicatePaperStem`/`findDuplicatePaperStem`。
- 桌面 `generateAiPaper`：逐题同时比对当前卷已接受题、同科已有 AI 仿真卷（相似度≥0.95）和题库已有题干（规范化完全相同）；重复候选丢弃计数，带着“剩余题数+禁用题干清单”自动让 AI 重出，最多 6 轮；按原分值题号补入。所有大题出完后再全卷 `findDuplicatePaperStem` 终检，不通过抛 `AI_PAPER_DUPLICATE` 拒绝入库。`sourceTitle` 写“已自动查重…”/“跳过重复候选 N 道并重出”，桌面成功 toast 提示。手机 `generateAiPaper` 同逻辑（`generatePaperBatch` 透传 avoidStems，最后终检），新增 `paperDuplicateForTest`；AI 出卷页加查重提示。
- 结果解析选项：桌面 `RealPaperView` 结果页新增 `.result-options`（单选/多选列 A-D 完整选项文本，判断列正确/错误；正确项 `.is-correct`+“正确答案”，已选项 `.is-selected`+“你的选择”；可同项双标签；选项下方仍保留答案对错/解析/AI解析）。手机 `paperExamResultView` 新增 `examResultOptionsHtml` + `.exam-result-options` 同样展示，填空/主观题无选项。AI 解析 prompt 原本已带 options。
- 测试：Vitest **12 文件 57 项**（新增 `tests/paper-dedupe.test.ts` 3 项）；桌面 v2 E2E 12 步：Mock 故意注入 1 道重复题 → 自动多请求/跳过重复并仍生成 65 题/6 大题/100 分，`sourceTitle` 含已自动查重；结果页第一题 `.result-option` 4 个、正确选项含“2”+“正确答案/你的选择”；手机 E2E 23 步：注入重复 → 21 题 `paperDuplicateForTest===null`、`sourceTitle` 含已自动查重、Mock 请求数 11→13；结果页第一题 4 个选项、选项 B 含“正确项 B/正确答案/你的选择”。主桌面 E2E 仍 34 步。
- 打包版冒烟通过；APK **20045**/SW **r29** 签名与内容确认。详见 [49 号文档](49-ai-paper-dedupe-and-result-options.md)。

### 1.40 技巧库：同类型（考点）技巧装进同一个框、框内虚线 ◆ 分隔
- 用户要求：“技巧里面一个类型的技巧写在一个框里面,用东西分隔开”。桌面 `TipsView.vue` 与手机 `tipsView()` 在“学科→章节”内再按 `tip.category`（考点/类型，如 极限与连续、函数；非谓语动词、定语从句；Excel 函数）分组，每个类型一个 `.tip-type-box`，框头 `.tip-type-heading` 显示类型名 + 条数 + 学科色点；原来每条一盒的卡片改成框内项，`.tip-type-items .tip-card` 纵向排列，相邻技巧用 `1px dashed` 虚线和居中 `◆` 分隔符（`.tip-card + .tip-card::before`）。
- 保留：每条的学科标签、收藏、标题、内容、背法/用法、例、易错、关键词、难度；章节标题/30 章、搜索、章节筛选、只看收藏、抽一张背（高亮改框内描边）；`.tip-card` 仍一条技巧（428 条），E2E 计数不变。桌面页面说明、手机页头/提示均说明“同类型（考点）技巧圆框内用虚线 ◆ 分隔”；手机横屏两列时章节标题跨列，类型框两列排；竖屏单列。
- 验证：桌面 v2 E2E 12 步（高数·函数、极限与连续筛选后 `.tip-type-box` = 2，极限与连续 82 条 + 函数 50 条，第二张卡 borderTopStyle=dashed；截图 `14b-tips-grouped.png`）；手机 E2E 23 步同样验证 2 框/82+50/虚线（截图 `30-mobile-tips-grouped.png`）；桌面主 E2E 34 步；Vitest 12 文件 57 项；打包冒烟通过；APK **20046**/SW **r30** 签名与内容确认。详见 [50 号文档](50-tips-grouped-by-type.md)。

### 1.41 识图修复：qwen4-max / deepseek-v4.1-flash-1214 自动识图 + 只填模型插件 + 红蓝图实测
- 用户反馈阿里千问 API 下 qwen4-max、deepseek-v4.1-flash-1214 在客户端不能识图。用本机已保存配置直接调用真实接口、发送真实图片排查：两模型 + qwen3-vl-plus 均 HTTP 200 正确识别（左红右蓝测试图与已保存的画板 JPEG 都通过）；qwen-vl-max 返回 404 Model not exist。结论是模型/接口没问题，客户端逻辑有漏。
- 修复：`looksVisionModel`/`aiModelSupportsVision` 增加 `deepseek-v4.1-flash*`、`qwen4-(max|plus|flash)`、`qwen3.5–3.8`、`qwen*omni`、`deepseek-vl` 等；`requestNeedsThinkingOff`/`aiRequestBodyFor` 增加 `qianwenaiapi.com`/`qianwenai.com` 域名与 deepseek-v4.1-flash；台/手机识图插件支持**只填模型**（Base URL 留空沿用主模型，同地址 Key 留空沿用主 Key），只填 Base 不给模型才报不完整；插件模型输入加推荐 datalist。
- “测试识图连接”从只发文字改为发送 **240×120 左红右蓝 PNG**（`【VISION_TEST_IMAGE】`），模型回答必须同时含红/蓝才算成功；否则 `AI_VISION_TEST_FAILED` 并提示可能不能真正读图；桌面/手机 UI 按钮与说明同步。真实接口实测 deepseek-v4.1-flash-1214 加 `enable_thinking:false` 正常返回 content（非仅 reasoning）。
- 测试：Vitest **12 文件 60 项**（`board-review.test.ts` 6 项：新增 deepseek 主模型自动识图、只填模型插件+真实红蓝图连通、只回 OK 被拒）；桌面主 E2E 34 步（识图测试 Mock 返回红色，蓝色）；v2 E2E 12 步；手机 E2E 23 步（红蓝图 Mock 分支）；打包版冒烟通过；APK **20047**/SW **r31** 签名与内容确认。详见 [51 号文档](51-vision-models-deepseek-qwen-fix.md)。

### 1.42 清理题库：全部“母题变式”套壳题 + 数学判断题
- 用户怒斥练习题/模拟卷出现“【变式判断·母题math-46】原题：…判断：该题正确答案不是‘2’”，明确要求数学不要判断题、不要“原题”套壳。处理：**全部 2900 道“变式判断/变式填空·母题…”套壳题（1922 判断 + 978 填空）剔除**；**数学判断题共 516 道全部剔除**（505 道含在上述变式 + 11 道旧数学判断题）；合计 2911 道，题库 5030 → **2119**（数学494/英语505/计算机615/语文505；单选1362/多选204/判断207/填空346）。数学仅保留单选/多选/填空。
- 数据：`build-qbank.mjs` 永久过滤并写 `bank.removedQuestionIds`（2911 ID），schema/types 增加字段，`bankVersion 2.0.0→2.1.0`、`generatedAt=2026-12-25`；重构 `question-bank.json` 与 `question-tip-map.json`（2119 题，matched1399/fallback720）。
- 旧库迁移：`ensureSeed` 将旧本机 DB 中同 ID 种子题 `status=archived`（保留历史作答），清除其收藏/存疑/复习计划/错题，并放弃包含旧题的进行中 attempt；`listBankQuestions` 只列 active；`totalAll` 不含 archived；启动日志 `retired=`。手机启动清理 wrong/favorites/review 中不存在的题、session/exam 含旧题则置空。
- 生成端：`validateQuestionInput` 拒绝 math+true_false；桌面 `AiQuestionModal`/`QuestionFormModal` 与手机 AI 单题/批量导入在数学下隐藏/拒绝判断题；E2E 用 computer 的判断题覆盖判分与 Word 导入。
- 验证：使用本机真实 study.db 的副本模拟升级（不改生产 DB）→ `approved 2119, totalAll 2119, variants 0, mathTF 0, ids 2119`，DB 中 2911 archived、math-531 archived、含 math-531 的 active attempt 0、无 pageerror；Vitest **12 文件 62 项**；主桌面 E2E 34 步（显式断言 2119/无母题/数学无判断/数学仅三种题型；2119→2122）；v2 E2E 12 步（首启 494/505/615/505）；手机 E2E 23 步（首启2119，函数极限章节65）；`validate-qbank` 2119/2119 0 errors；打包版冒烟 2119；APK **20048**/SW **r32** 签名与内容确认。详见 [52 号文档](52-remove-variant-wrapper-and-math-truefalse.md)。

### 1.43 补 105 道数学入门（难度1）独立题：修复“数学25题卷只有22道”
- 用户截图报错“符合条件的已审核题目只有 22 道，无法组成 25 题的试卷”，要求“你再多找找题”。排查：清洗后数学难度1只有 22 道（其余：难度2=128、3=167、4=127、5=50）；用户选了数学+难度1+25题，确实不够。
- 新增 **105 道数学入门（难度1）独立原创题**：7 章 × 15 题（函数极限/导数/积分/空间向量/多元/级数/微分方程），**65 单选 + 40 填空，0 判断**；全部完整题面+选项+解析+常见错误+错因标签，无“母题/原题/变式判断”套壳。生成脚本 `scripts/add-math-easy-questions.py`；极限/导数/积分/级数/偏导/二重积分等用 SymPy 1.14 现场计算并检查选项互异；`bankVersion 2.1.0→2.2.0`。
- 结果：题库 **2119→2224**（数学 **494→599**、英语505/计算机615/语文505）；数学难度1 **22→127**；题型：单选1427、多选204、判断207（数学0）、填空386。技巧映射 2119→2224（matched1494/fallback730，关键 math-01/26/36/46/48 映射不变）。
- 验证：新增仓储回归测试“数学入门（难度1）题库足够生成25题模拟卷”；Vitest **12 文件 63 项**；主桌面 E2E **34步**（首屏2224、数学599、无母题/数学无判断；2224→2227）；v2 E2E **12步**（599/505/615/505）；手机 E2E **23步**（2224；函数极限章节65→80题）；`validate-qbank` 2224/2224 0 errors。
- 打包版冒烟直接回归用户场景：approved 2224、数学难度1=127、`startExamAttempt(math, difficulty1, 25题)` 生成 **25 题/25个不同ID/全部数学难度1/无判断**，不再报“只有22道”。真实 study.db 副本升级模拟：`approved 2224, totalAll 2224, subjects 599/505/615/505, variants 0, mathTF 0, easy 127, examItems 25, examUnique 25, examAllEasy true`。APK **20049**/SW **r33** 签名与内容验证通过。详见 [53 号文档](53-add-math-easy-questions.md)。

### 1.44 多选题计分：少选得1分、错选0分、全对满分
- 用户要求“其他科目多选题的规则，选错没分，单选一个且正确一分，全正确满分”。按山东专升本计算机官方指导语实现：全对=本题满分；少选（非空真子集、无错项；选1个或选部分正确项均算）=1分；含任一错误选项/多选/未选=0分。适用四科全部 multiple_choice 的考试：模拟/智能/限时、桌面/手机真题卷与AI仿真卷。章节练习无分数，仍按全对判对错/维护错题本。
- 实现：`grading.ts` 新增 `isPartialMultipleChoice`；`repository.examResultFor` 查询题型+标准答案+作答，计算 `partial`，总分为等权满分+少选1分（每题满分=100/题量，少选分封顶）；`realPaper.ts` 加 `objectivePartial` 并给少选 `min(1, question.score)`；`ExamResult/ExamSubjectResult/RealPaperResult` 类型同步。
- UI：桌面模拟成绩单显示“少选得分”及分科少选数，说明文字写明规则；真题/AI卷显示“另有N题少选得1分”，逐题显示“少选得1分”并加 partial 样式；手机成绩单/逐题同样显示；`ExamCenterView`/`SettingsModal` 文案同步。
- 验证：Vitest **12 文件 65 项**（新增少选边界、授权卷少选、仓储考卷34题：全对1+少选1+错选1 → correct=1/partial=1/score=3.9）；主桌面 E2E 34步、v2 E2E 12步、手机 E2E 23步全部通过；打包版冒烟直接调 API 验证 34题多选计分 `score=3.9`；APK **20050**/SW **r34** 签名与内容确认。详见 [54 号文档](54-multiple-choice-partial-credit.md)；后续 1.45 增加学习进度与章节拆分，最新包见 [55 号文档](55-learning-progress-and-math-chapter-split.md)。

### 1.45 学习进度（每科自选章节）+ 数学拆分为“函数 / 极限 / 连续”
- 用户要求：“设置每个科目的学习进度，把函数、极限、连续这几个分开，然后自己选择学习的进度，练习、试卷的题从进度里面出”。实现：设置→学习进度（四科标签页 + 章节复选框 + 全选/清空/保存）；桌面 SQLite `learning_progress`，手机 `state.progress`；重开保留。
- 数学原“函数、极限与连续”80 道按知识点拆分：函数16（斜渐近线12+函数值4）、极限44、连续20；补 14 道难度1独立题（函数9+连续5，`math-split-001…014`）使函数/连续各25题。题库 **2224→2238**（数学599→613；单选1438/多选204/判断207/填空389；数学难度1 127→141；章节29→31；数学7→9）；`bankVersion 2.3.0`。
- 练习/组卷：`startChapterAttempt` 拒绝进度外章节（有 approved 题时）；`startExamAttempt` 先 subject/difficulty 再按各科进度章节过滤；`saveLearningProgress` 归档进度外进行中章节 attempt；`getOverview` 带 `learningProgress` 并按“函数、极限、连续、导数…”顺序。桌面 ChapterPicker 只显示进度章节；PracticeView 默认优先极限；ExamCenter 显示抽题范围并可打开设置。手机首页章节下拉、startExam 同样按进度；手机“我的→学习进度”可改。真题原卷/AI整套卷/错题/收藏/复习不按进度过滤。
- 技巧：428 条/30 章分类保持不变；题目小技巧映射把新三章视为旧“函数、极限与连续”别名，公式速查 tip-math-294 三章都可用；原 math-01/26/36/46/48 映射保留。
- 验证：Vitest **12 文件 66 项**（新增进度持久化/章节拦截/组卷过滤/重开保留/非法章节）；主桌面 E2E 34步（2238→2241；默认从极限math-01开始；math-12替代拆到连续的math-08）；v2 E2E 12步；手机 E2E 23步（2238；极限章节44题；技巧仍132条两框）；桌面 UI 检查（设置只留函数→练习25题纯函数→章节选择器只列函数）与手机 UI 检查（进度只留函数→章节下拉仅函数→练习25题→模拟考20题纯函数）；打包版冒烟 approved2238/难度1=141/25题入门卷/多选score3.9；APK **20051**/SW **r35**。详见 [55 号文档](55-learning-progress-and-math-chapter-split.md)。

### 1.46 每章 +200 道独立原创题：题库 2238 → 8438（+6200）
- 用户确认“确认每章200道题补”。按每章新增200道执行：31章×200=6200；数学+1800、英语+1000、计算机+2000、语文+1400；总题 **2238→8438**；题型：单选4716、多选928、判断1094、填空1700；数学 **2413**、英语1505、计算机2615、语文1905；math难度1仍 **141**（新题难度2–5），计算机难度1–2新题不碰难度3回归池；`bankVersion 2.3.0→3.0.0`。
- 每章最终题数：数学 函数225/极限244/连续225/导数与微分288/积分学288/常微分方程285/空间解析几何与向量代数286/多元函数微积分286/无穷级数286；英语 词汇与语法307/阅读理解346/翻译305/语法进阶294/写作基础253；计算机 信息与计算机基础268/操作系统258/电子表格267/计算思维253/信息安全与社会责任254/数据库技术274/新一代信息技术273/文档处理251/计算机网络与信息检索267/演示文稿250；语文 文学与文化常识283/语言基础运用294/现代文阅读264/文言文阅读275/名篇名句默写263/应用文与写作274/古诗文鉴赏252。
- 生成：`scripts/generate-200-per-chapter.cjs`（Electron，运行时解密 AI Key；模型 deepseek-v4.1-flash；每批20、并发8；输出 `data/seed/{subject}-bulk-200.json`）；题干规范化全局去重 + 题型/选项/答案形态/长度校验；数学无判断题；阅读类带材料；语言基础运用最后1道由固定题补入（chinese-add-1400）。AI 辅助批量起草，结构/内容抽检，未逐题外部教师审定；数学新题未逐题 SymPy 验算（原119道保留 SymPy/人工口径）。
- 验证：Vitest 12文件66项；主桌面E2E 34步（8438→8441；极限244题；math-01/09/12仍前三，重启第2题math-09）；v2 E2E 12步；手机E2E 23步（8438；极限244题；AI单题8438→8439→8438；小技巧固定math-01避免244题随机首单选不稳定）；桌面/手机进度UI检查 PASS（函数225题、模拟考纯函数）；validate 8438/8438 0 errors；打包版冒烟 approved8438/难度1=141/25题入门卷/多选score3.9；APK **20052**/SW **r36**。详见 [56 号文档](56-add-200-per-chapter.md)。

### 1.47 画板审核正确自动过关 + 填空数学符号键盘 + 鼠标书写优化
- 用户反馈：画板 AI 审核已显示“式子正确”，但题仍 0/25；填空打不出 δ/α/ln 等；电脑鼠标写字抖。修复：AI `verdict=correct` 且 `isCorrectExpression!==false` 时，桌面 `PracticeView` 自动把标准答案作为作答走正常 `submitAnswer` 入库/判分，弹窗显示“已自动提交本题并计为回答正确”并以“查看解析”关闭；手机 `autoCompleteBoardAnswer` 对章节练习直接写 `session.results`/记录统计，对数学真题/仿真卷写 `exam.answers`；partial/incorrect/unclear 不改答案成绩。
- 填空符号键盘：桌面 `QuestionPanel` 输入框右侧“Σ 数学符号”、手机练习/模拟填空“ƒx 数学符号”，可插入/替换光标处：α beta…（δ delta/derta、Δ、α alpha、β、γ、θ、λ、μ、π、σ、φ、ω、Ω、∞）与 ln/log/lim/sin/cos/tan/√/x²/eˣ/±/≤/≥/≠/≈/→/⇒/∑/∫/∈/∪/∩/°/1/2；显示 delta/alpha 等小字名称；锁定/非数学/主观题不显示；手机面板不触发重渲染以保留已输入答案。
- 鼠标写字：`WhiteboardCanvas` 新增“鼠标平滑·开/关”（默认开，可关闭）；鼠标 pointerType 速度自适应指数防抖，慢写更稳/快写跟手，抬笔补末点；`boardRender` 高亮/橡皮 tracePath 改经过中点的二次曲线、钢笔/铅笔变宽笔画逐段改二次曲线；预览与落库一致；仅影响渲染/采样，旧 points 数据兼容。
- 验证：Vitest 12文件66项；主桌面E2E 34步（AI 判正确→math-01 自动提交 correct、无需手选/Enter，解析自动打开；board-answer-auto-ok 可见）；v2 E2E 12步；手机E2E 23步（paper 画板审核 correct 后 exam.answers 自动标准答案；原21题分数/解析不变）；专项桌面UI PASS（平滑开关+真实鼠标1 stroke/26点；符号 δ+ln+x→δlnx；选区替换 αb）；专项手机UI PASS（δlnx；mock correct 后 math-easy-007 自动 results correct/统计1/1、显示回答正确）；打包版冒烟8438/141/多选3.9；APK **20053**/SW **r37**。详见 [57 号文档](57-board-auto-pass-math-symbols-mouse-writing.md)。

### 1.48 用户截图极限题入题库 + 10 道同类题
- 用户要求“这个题加入题库，多设计 10 道类似的”。截图题：$\lim_{x\to0}(e^x-e^{-x})/\ln(1+\sin x)$，答案 **2**（提公因式+等价无穷小；SymPy 验算）。
- 新增 11 道数学/极限/填空题：`math-add-1801`…`math-add-1811`（1801 为截图题，1802–1811 为同类独立题，答案 2、4/3、2/3、1/3、2/5、2/3、1、1/2、1、3/4、1；难度2–3；每题2步解析/常见错误/错因标签/修改方法）；脚本 `scripts/add-limit-similar-questions.py`，11/11 SymPy 验算，旧库题干/ID 重复0；写入 `data/seed/math.json`。
- 题库 **8438→8449**；数学 **2413→2424**；极限 **244→255**；填空 **1700→1711**；数学难度1仍141；其余不变；`bankVersion 3.0.0→3.1.0`。
- 验证：Vitest 12文件66项；主桌面E2E 34步（8449→8452；极限255题；math-01/09/12仍前三）；v2 E2E 12步；手机E2E 23步（8449；极限255题；AI单题8449→8450→8449）；validate 8449/8449 0 errors；tip map matched5884/fallback2565/total8449；打包版冒烟 approved8449/数学难度1=141/多选score3.9；APK **20054**/SW **r38**。详见 [58 号文档](58-add-user-limit-question-and-10-similar.md)。

### 1.49 用户上传2026年12月一模（语文/高数一）全文抄录；数学原卷只保留数一
- 用户要求把 `12月一模考试-试题.pdf`（大学语文）与 `数一一模.pdf`（高等数学Ⅰ）导入，所有数学试题只保留数一（含之前上传的），所有上传试题直接抄写、不要PDF来看，答案做完后给且也抄写。
- 新增全文抄录卷：**语文 40 题/100 分**（单选10×1、填空10×1、词义解释10×1、文言翻译10分、阅读20分、应用文10分、作文30分；客观答案 B D A D D A B B C D；11–20 礼记/黑云压城城欲摧/江西/尝试集/飧/灯下漫笔/陈白露/金锁记/反复/奥赛罗；主观题均附参考答案与评分参考）；**高数一 21 题/100 分**（单选5×3、填空5×3、解答8×6、应用2×7、证明8；答案 A C B B A；6 `(1,3]`、7 `(π,0)`、8 `π/2`、9 `±(-2,0,1)/√5`、10 `∫₀¹dy∫√y^(2-y)f(x,y)dx`、11 `1/3`、12 `-1/3`、13 `(3/4)ln|x+3|+(1/4)ln|x-1|+C`、14 `(5e²-1)/2`、15 `1`、16 `[-1,3)`、17 `(x+3)/4=(y-2)/3=(z-5)/1`、18 `π/4(1-e⁻¹)`、19 增(-1,1)/减(-∞,-1),(1,+∞)/极小-1/极大1、20 `e/2-1`、21 介值+双中值证明）。**无官方答案文件，答案/解析为项目整理，非官方评分**。
- 数学 Q9/Q10 符号/书写复杂标为“填空题（自评）”；Q6–Q8 填空答案改为纯文本以支持输入判分。新增桌面真题卷填空“Σ数学符号”键盘（与练习/手机同一符号表；π 插入光标 E2E）。
- 数据：`data/transcribed-real-papers.json`（version **2026-12-mock1-v2**；由 `scripts/build-transcribed-papers.py` 生成；2 套）；`StudyRepository.ensureBuiltinRealPapers()` 启动时幂等写入 `real_papers`（保留历史作答；重复启动跳过）；手机 `app.js` 将两卷并入 `aiPapers`（“用户提供 · 全文抄录”），均可整卷作答。交卷前 0 参考答案/0 解析；交卷后 40/21 题参考答案与评分参考全部可见。
- 数学原卷只保留数一：`data/real-exam-sources.json` **30套/35份 → 20套/23份**；移除 2021–2025 数二/数三 10套/12份 PDF（`data/real-exam-pdfs/`、`mobile/data/real-exam-pdfs/`、Android assets 同步）；保留高数一5套+英语/计算机/语文各5套；桌面/手机学科筛选改“高等数学（一）”；标题动态 20套/23份。
- 范围说明：此前 zip 保留的 20 套原卷（含高数一5套）仍为 PDF 档案，本轮只对这次上传的两份 PDF 全文抄录；旧卷未逐题转结构化。
- 验证：Vitest **13文件70项**（新增抄录卷4项：schema/答案判分/原卷库高数一/seed幂等）；主桌面E2E **34步**；v2 E2E **12步**（内置2套抄录卷、原卷库20套/数学5套、AI整套65题）；手机E2E **24步**（新增手机语文抄录卷40题整卷作答→交卷答案、PDF库20套/23份）；抄录卷专项E2E **5步**；打包版冒烟 **PASS**（approved8449；打包DB real_papers=2）；typecheck通过。详见 [59 号文档](59-transcribe-dec-mock-chinese-math1-and-math1-only.md)。

### 1.50 全部上传真题抄录完成：2021–2025 二十套 + 2026-12 两套（22套/845题）
- 用户确认“所有都抄录”：在上一轮2套基础上，8个分科 agent 抄录2021–2025二十套（高数一/英语/计算机/语文各5套），合并为 `data/transcribed-real-papers.json`（version **all-real-exams-v3**）共 **22套/845题**；全部有answer+explanation；分片/合并/校验脚本 `data/transcribed-parts/`、`merge-transcribed-parts.py`、`check-transcribed-parts.py`。
- 题量：2021 math21/eng33/comp60/chn40；2022 21/33/75/40；2023 21/33/70/40；2024 21/33/70/40；2025 21/**13（55分）**/**59（93分）**/40；2026-12 21/—/—/40。合计 math6套126题、english5套145题、computer5套334题、chinese6套240题。
- 2025英语原PDF缺Part II Reading45分→实有13题/55分；2025计算机填空仅41–45（缺5题/5分）、第59题“暂缺”（2分）→实有59题/93分；不编造、不设占位，title/sourceTitle/instructions注明。2025高数一/语文及2021–2024均100分。
- 原卷OCR/排印/答案矛盾处：渲染页面核对；保留原答案并标注疑误，或按题意校正并在explanation留痕；代表：math2022 Q2/Q16/Q19、2025 Q8/Q15；english2022 Q19/Q20、2024 Q19；computer 2021 Q34–36/Q50、2022 Q45、2024/2025疑误；chinese 2023 Q34/35拆分、2024 Q39日期、2025用字。详见[60号文档](60-transcribe-all-2021-2025-real-exams.md)。
- 桌面 `real_papers` 启动注入22套；手机 `aiPapers` 合并22套（上限20→50避免截断），PDF库仅档案（20套/23份，数学仅高数一）。22套均“用户提供·全文抄录”，作答中不显示答案，交卷后逐题参考答案/评分参考。
- 验证：checker **22套/845题/0 errors**；Vitest **13文件70项**（22套validate、seed插入22/skip22）；主桌面E2E **34步**；v2 E2E **12步**（22→导入23→AI24）；抄录专项E2E **5步**；手机E2E **24步**（22→生成23→导入24；语文40题手机作答→交卷答案）；冒烟PASS（DB real_papers=22）；typecheck通过。日志 `*-alltranscribed.log`。
- 产物：APK **20056**/SW **r40**；exe **227,237,704 B** `67285441D1FCB37731C7179298890FE300552404D5BDCBF2F6BBBF0C723325B3`；APK **110,615,622 B** `B25BA67901F2BB352ABF09F2BE302FDEA2133F831002CC66A26A488D516E41BF`；PWA zip **107,187,116 B** `5B825B5447E310CCDDF04B609A8B12381A3D91B1C5BCB1801CF9212DC90C7B91`。详见[60号文档](60-transcribe-all-2021-2025-real-exams.md)。

### 1.51 图片入库（QQ截图粘贴/文件/拖入→AI识别题目/答案/技巧）+ 切换性能优化（桌面端）
- 新增顶部“图片入库”页：Ctrl+V 粘贴 QQ/微信截图、选文件、拖入；压缩后调用已配置的识图模型；先预览再保存。question→题库（“保存到题库”已审核 / “存为草稿”）；answer→题库管理底部“图片答案卡”（不进入练习）；tip→技巧库（`user_tips`，带“图片入库”徽标，可搜索/收藏）；unknown 不编造。
- 后端：migration v5 新增 `user_tips` / `image_answer_cards`；repository CRUD；`AiService.analyzeStudyImage`（题干/选项/答案/解析归一化+章节提示+JSON校验）；IPC/Preload/StudyApi 新方法。真实用户旧库复制件 v4→v5 迁移测试通过（未改原库）。图片数据 URL≤3.5MB；原图不保存。
- 前端：`ImageImportView.vue`；BankView 头部入口+答案卡区；TipsView 合并用户技巧与新增章节；TopNav 第13项。
- 性能：非练习页全部 `defineAsyncComponent` 懒加载 + `<KeepAlive :max="12">` 缓存；StatsView/BankView/TipsView/WrongBookView/FavoritesView/ReviewView/RealPaperView 增加 onActivated 数据刷新（修旧缓存显示 stale）。构建拆出独立 chunk；主桌面 E2E 34步、v2 E2E 13步（含图片入库）继续通过。
- 验证：Vitest **14文件74项**（新增 `tests/image-import.test.ts` 4项）；v2 E2E **13步**（图片入库：QQ截图粘贴→题目保存已审核→答案卡→技巧库并可搜索）；主桌面E2E **34步**；打包冒烟 **PASS**（approved8449）；typecheck通过。
- 产物：**仅桌面 Windows 安装包更新**：`release/ZhiSheng-ZSB-Setup-2.0.0.exe` **227,262,265 B**，SHA-256 `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`。APK/PWA 本轮未重建，仍为 20056/r40（无手机端图片入库）。详见 [61号文档](61-image-import-and-view-switch-performance.md)。

### 1.52 手机版图片入库（相册选图 / 拍照 / 粘贴截图 → AI 识别 → 题库 / 图片答案卡 / 技巧库）
- 底部导航新增“图片”tab 第 8 项；“我的 → 全部功能”增加“📷 图片入库”。支持 `input[type=file][accept=image/*]` 选图/拍照与 `paste` 粘贴图片；本机压缩最长边≤1800 后调用“我的 → 识图插件”模型；先预览再保存。
- 与桌面同规则：题目→`state.userQuestions`（已审核保存时自动加入章节学习进度；也可存草稿）；答案/解析→`state.imageAnswerCards`，在题库管理底部“图片答案卡”展示（不进入练习/组卷）；技巧→`state.userTips`，合并进技巧库（428→429条可搜索、带“图片入库”徽标、可删除）；unknown 不编造；原图不保存。
- 状态兼容：`defaultState` 增加 `userTips`/`imageAnswerCards`；`loadState` 兼容旧数据；`rebuildTips()` 合并静态与用户技巧；`tipChapterList` 支持用户技巧新增章节；备份/恢复/WebDAV 快照包含新数据；reset 同步清理并重建。
- E2E：`scripts/e2e-mobile.mjs` Mock AI 新增 `【STUDY_IMAGE_IMPORT】` 分支；手机 PWA E2E **24→25步**（图片题入库 8449→8450、答案卡、技巧库 428→429 搜索“图片入库”、题库管理答案卡）；全部旧步骤通过，0 pageerror / 0 console.error。
- 版本：**APK 20058 / SW r42**；`node scripts/build-mobile-pwa.mjs`、`capacitor sync android`、`gradlew assembleRelease` 均成功；aapt2 确认 versionCode 20057；apksigner v1/v2 通过；APK/PWA 内均含图片入库代码与 r41。产物：APK **110,630,447 B** `B6F83CF2E27456E7A9899BB2065E9FD758449D1D08777AE5EFB6193B38070C9E`；PWA zip **107,201,993 B** `55F1CF683863FF2AD55EB1451521D675AB2C5DB84B4495C80FD6AF6D404D4721`；桌面 exe 未变 **227,262,265 B** `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`。详见 [62号文档](62-mobile-image-import.md)。

### 1.53 选择题逐项辨析（每个选项是什么、为什么选/不选）+ 技巧库描述修复后再次打包
- 用户反馈：选择题除正确项解析外，其他选项也要介绍“为什么不选、它是什么”。新增 **逐项辨析**：单选/多选每个选项一条，正确项/不选徽标 + 说明；错误项指出错误类型/典型干扰。桌面 `AnalysisPanel` 在“我的作答”后新增 02 节（原 02–05 顺延 03–06）；手机练习反馈同样加入。
- 实现：桌面 `ChoiceOptionAnalysisRecord` 类型 + `AiService.getChoiceOptionAnalysis/generateChoiceOptionAnalysis` + IPC/preload；`CURATED_CHOICE_ANALYSES` 内置人工校对 `math-01/02/09`；其余题已配置 AI 时打开解析自动生成一次、缓存到 `app_settings`（fingerprint 随题干/选项/答案变化失效）；未配置时先显示选项正确/不选状态并给按钮；AI 漏项拒绝缓存。手机 `MOBILE_CURATED_OPTION_ANALYSES` 同 3 题；`state.optionAnalyses` 缓存；`choiceOptionAnalysisHtml`、`generateChoiceOptionAnalysis`、`scheduleAutoOptionAnalysis`；已配置 AI 时提交后自动生成。
- 验证：Vitest **15 文件 78 项**（新增 `tests/choice-option-analysis.test.ts` 4 项）；主桌面 E2E **35 步**（math-01 逐项辨析 4 项断言）；v2 E2E **13 步**；手机 PWA E2E **27 步**（math-01 内置 4 项 + math-add-1460 非内置题自动生成并缓存）；冒烟 PASS；typecheck 通过；0 pageerror/console.error。
- 产物：桌面 **227,262,265 B** `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`；APK **20058** **110,630,447 B** `B6F83CF2E27456E7A9899BB2065E9FD758449D1D08777AE5EFB6193B38070C9E`（aapt2 20058、apksigner v1/v2 通过）；PWA **r42** **107,201,993 B** `55F1CF683863FF2AD55EB1451521D675AB2C5DB84B4495C80FD6AF6D404D4721`。详见 [63号文档](63-choice-option-analysis.md)。

## 2. 仍待对齐（继续做）

- **真题卷**：原卷 PDF 库（30 套/35 份）已内置 PDF.js 阅读；授权 JSON 真题导入、AI 整套出卷/整套作答/判分已补。
- **AI 剩余**：AI 单题出题/题库草稿、AI 批改/设置、AI 错题精讲（含逐步骤误因推断）、AI 整套出卷（生成+作答+判分+自评）已补；无待补 AI 核心项（单题出题的可选编辑仍未做）。
- **题库管理**：手机端已支持 AI 单题草稿的确认入库/撤回/删除、文本模板与 `.docx/.xlsx` 批量导入、题库人工编辑；尚缺重复题检查、完整题库审核筛选/存疑标记（旧 `.doc`/`.xls` 不支持）。
- **学习工具**：本地备份/恢复、WebDAV JSON 快照、局域网协作白板（1.15）、桌面 SQLite → 手机 JSON 单向快照（1.18）、手机 JSON → 桌面 SQLite 反向合并（收藏/错题/复习，1.21）已补；仍缺全量双向同步、手机统计/考试历史的桌面导入。
- **画板**：手机端已有 `boardDoc` 本地草稿画板（笔/荧光笔/橡皮、6 种形状、纯文字、图片上传、撤销/重做/清空、PNG/栅格 PDF、掌托误触启发式，1.17）；**50–300%缩放/平移**（1.22）、**指针压感**（1.23）、**点选单元素/拖动/删除**（1.24）、**KaTeX LaTeX 公式→透明PNG**（1.25）与**矩形框选多选/整组移动删除**（1.27）已补；仍缺截图、**自由曲线套索/加减选**、改文字/颜色/字号/端点、双指捏合、矢量 PDF、按题绑定。
- 桌面级的“智能组卷按章节/考点分布”等细节仍待对齐；14 天作答柱状图已补。
- 手机端与桌面端仍是两套独立数据（手机 localStorage、桌面 SQLite）；有部分字段的双向手动快照（1.18 导出、1.21 反向合并收藏/错题/复习），不是完整互读或实时同步（统计/考试/AI/自定义题/画板/单词未互通）。
- 需要明确：Android/WEB 无法完全照搬桌面 Electron 的“本机 HTTP 协作主机/系统打开 PDF”。届时会采用同功能的移动实现（例如文件分享/内置 PDF 阅读/加入已有房间），但不会假装完全一样。

## 3. 本轮产物

- 桌面安装包 `release/ZhiSheng-ZSB-Setup-2.0.0.exe`：**227,262,265 B**，SHA-256 `34579318241CB21A847B46C327476061BC34DD1BC064E184EFB736640B90CAB7`（新增图片入库 + 懒加载/KeepAlive切换优化 + 技巧库描述修复 + 选择题逐项辨析；22套/845题真题抄录；题库8449；PDF原卷仅档案）。
- Android APK `release/ZhiSheng-ZSB-2.0.0-Android.apk`：**110,630,447 B**，versionCode **20058**，SHA-256 `B6F83CF2E27456E7A9899BB2065E9FD758449D1D08777AE5EFB6193B38070C9E`；新增**图片入库** + **选择题逐项辨析**；题8449/极限255；22套抄录卷 all-real-exams-v3（845题）；原卷库20套23份（仅高数一）；SW **r41**。
- 手机 PWA zip：**107,201,993 B**，SHA-256 `55F1CF683863FF2AD55EB1451521D675AB2C5DB84B4495C80FD6AF6D404D4721`（SW r42，含图片入库 + 选择题逐项辨析；数据8449；22套抄录卷 v3/845题；原卷库20套23份）。
- 验证：Vitest **15 文件 78 项**通过；主桌面 E2E **35 步**（新增逐项辨析断言）、v2 E2E **13 步**（桌面图片入库）、手机 E2E **27 步**（图片入库 + 选择题逐项辨析，0 pageerror/console.error）、抄录卷专项 E2E **5 步**通过；打包版冒烟 **PASS**（approved 8449、DB real_papers=22）；APK **20058**/SW **r42**（含图片入库；aapt2 versionCode 20057、apksigner v1/v2 通过）与 PWA zip 已重建；APK/PWA 内含22套/845题、原卷库20套23份；桌面端图片入库见 [61 号文档](61-image-import-and-view-switch-performance.md)，手机端图片入库见 [62 号文档](62-mobile-image-import.md)，选择题逐项辨析见 [63 号文档](63-choice-option-analysis.md)。
- 之前 doc14 中 20004/hash 等是更早版本的记录；以本节为本轮最新口径。手机 AI 批改 Mock 的请求走 Playwright route，不调用真实 API。
