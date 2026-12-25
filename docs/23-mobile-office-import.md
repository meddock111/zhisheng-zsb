# 23 手机版批量导入 Word / Excel（2026-12-24）

> 手机版此前的批量导入只能粘贴 `@字段:` 文本模板或选择 `.md/.txt/.tex`。本轮补上 `.docx` 与 `.xlsx` 文件读取，缩小白名单差异；所有文件内容都先变成模板文本/草稿，必须人工核对后再确认入库。

## 1. 已实现

### 手机“题库管理 → 批量导入”

- 文件选择器现在接受：
  - `.md` / `.markdown` / `.txt` / `.tex`：沿用文本模板读取（≤ 2 MB）；
  - `.docx`：提取段落文本（≤ 8 MB）；
  - `.xlsx`：提取第一张工作表并转成模板文本（≤ 8 MB）。
- 读取完成后不会自动入库：内容填入批量导入文本框，用户点“解析并存入草稿”后才进入 `state.userQuestions`，状态仍为 `draft`，**不会直接进入练习**。预览、人工编辑、确认入库/撤回/删除与之前一致。
- `.docx` 流程：使用 fflate 解压 zip → 读取 `word/document.xml` → 按 `<w:p>` 取段落，拼接每个 `<w:t>` 的文本并解码 XML 实体 → 每个非空段落输出一行。把整段文本直接当模板使用（每行一个 `@字段:`，用 `---` 分隔题目）。
- `.xlsx` 流程：使用 fflate 解压 zip → 读 `xl/sharedStrings.xml`（共享字符串）→ 读 `xl/worksheets/sheet*.xml` 中**第一张**工作表 → 逐行逐单元格读取（支持共享字符串、`inlineStr`、数值 `<v>`）→ 首行作为表头映射成中文字段名 → 其余每行生成一个 `@字段` 块，用 `---` 连接 → 再走文本模板解析。
- 支持的表头与桌面 `IMPORT_XLSX_HEADERS` 对齐：`科目`、`章节`、`知识点`、`题型`、`难度`、`题干`、`选项A`–`选项D`、`答案`、`解析1`、`解析2`、`常见错误1`、`常见错误2`、`错因标签`、`修改方法`、`来源链接`、`材料`；也支持英文别名（subject/chapter/knowledgePoint/type/difficulty/stem/optionA/answer/explanation1/errorTags/correctionAdvice 等）。
- `.docx` 的段落内容可以照桌面模板填写 `@科目:` 等字段；`.xlsx` 首行至少要有“章节”“题干”列。

## 2. 依赖与离线

- 新增 `mobile/vendor/fflate.js`：由 `scripts/build-mobile-pwa.mjs` 从 `node_modules/fflate/esm/browser.js` 复制；手机 app 通过动态 `import('./vendor/fflate.js')` 使用 `unzipSync/strFromU8`。许可证文件 `mobile/vendor/fflate-LICENSE.txt` 由构建脚本复制（fflate MIT）。
- `mobile/sw.js` 的 CORE 预缓存新增 `./vendor/fflate.js`；缓存版本升到 `zhisheng-mobile-v2.0.0-r8 → r9`。
- 体积变化：PWA zip 121,603,584 → 121,630,125 B（增加约 26 KB）；APK 相应增加约 26 KB。

## 3. 边界 / 没做的

- **不支持旧格式 `.doc` / `.xls`**；不支持 Word 表格、图片、文本框、页眉页脚、批注；只按段落文字读取。
- **XLSX 只读第一张工作表**；不计算公式（公式文本/缓存值以文件内 `<v>` 为准）；不读样式、合并单元格、图片；如需多表请另存或拆分。
- 这是“字段模板读取”，不是完整 Office 渲染；文件里的排版不会保留。
- 生成的全部是草稿，未逐题人工审定；批量解析后请检查选项、答案、解析，再确认入库。

## 4. 测试与构建

- E2E 用 fflate 生成合成文件：
  - `.xlsx`：共享字符串 + 工作表 XML，表头 14 列，一行单选题 → `userQuestions` +1、`type=single_choice`、4 个选项、`answer=B`、`chapter=函数、极限与连续`、`status=draft`；题目仍 2130（未进练习）。
  - `.docx`：`word/document.xml` 段落逐个包含 `@科目` 等模板字段 → 解析为 `true_false` 草稿、`answer=true`、题干与解析保留；题目仍 2130。
- 手机 Edge E2E 由 20 步增至 **22 步通过**（0 pageerror / 0 console.error）。
- 其他回归：技巧 validator（345 条/30 章）通过；Vitest 46 项；桌面主 E2E 32 步；桌面 v2 E2E 12 步；桌面打包版冒烟通过（桌面代码本轮未改，安装包不需重打）；Android APK versionCode 20020、apksigner verify 通过。

### 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20020**） | 125,068,022 B | `9BDC1F8B791704F973A4877A3E3CA35FB4C034D70FB7B5C6BB9E39F4BAB7E75D` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | 121,630,125 B | `75D629963E1CF9C14EFC6ADA782B5A36D8D38510FE96DD6AF88D8C2DBA124842` |

桌面安装包保持上一轮（345 技巧）：
`release/ZhiSheng-ZSB-Setup-2.0.0.exe`，242,553,398 B，SHA-256 `480D4CB5D648973FD8E8F59A73A2AA616506CBE36404CD3472ABD807050B8FA3`。

日志：`artifacts/build-mobile-office.log`、`artifacts/e2e-mobile-office.log`、`artifacts/gradle-mobile-office.log`、`artifacts/apk-verify-mobile-office.log`。

## 5. 仍未对齐

- 局域网协作白板（手机端仍无加入桌面 `/zhisheng-collab` 房间的客户端）。
- 桌面完整画板高级功能（压感、高亮、形状/坐标轴、文字/LaTeX、图片/截图、套索、缩放、PDF 导出、按题绑定、掌托误触过滤）。
- 桌面 SQLite 快照与手机 JSON 快照互操作；手机 WebDAV 仅手动 JSON 快照。
- 真实 Word/Excel 文件只做了合成 fixture 的自动化验证；未用各种真实 Office 文件/低端手机验收。**不声称与桌面版完全一致。**
