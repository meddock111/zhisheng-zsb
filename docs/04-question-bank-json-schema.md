# 04 题库 JSON Schema

> **v2.0 当前提示（2026-12-24 更新）**：当前题库 **2130 题（数学/英语/语文各 505，计算机 615）**；Schema 结构未变，扩展题由 `build-qbank.mjs` 从 `data/seed/*-bulk*.json` 合并（含计算机追补 `computer-bulk-more.json` 110 题），并在 `review.note` 标 AI 辅助说明。详见 [11 号文档](11-v2.0-features-and-verification.md)。

> **v1.1.0 更新提示（2026-12-23）**：当前精选库为 **100 题（四科各 25）**，范围来源为山东 2027；JSON Schema 结构未变。`origin` 是数据库列，不在种子 JSON 的必填字段中。当前数据与 AI 生成题说明见 [10 号文档](10-shandong-2027-and-ai-v1.1.md)。以下示例与 38 题计数为 v1.0.0 历史记录。

## 1. 文件与版本

| 文件 | 用途 | 标准 |
|---|---|---|
| [`schemas/question.schema.json`](../schemas/question.schema.json) | 单题对象；数组项/手动导入校验 | JSON Schema Draft 2020-12 |
| [`schemas/question-bank.schema.json`](../schemas/question-bank.schema.json) | 题库种子/导出文件（头信息 + questions） | JSON Schema Draft 2020-12 |
| [`data/question-bank.json`](../data/question-bank.json) | 第一版正式题库（38 题） | 由 `scripts/build-qbank.mjs` 生成并通过验证 |
| [`data/seed/*.json`](../data/seed/) | 自编题核心内容源（按科目拆分，作者维护） | 构建时补齐来源/版权/审核公共字段 |

Schema 版本与题库版本相互独立：`schemaVersion="1.0.0"` 描述结构，`bankVersion="1.0.0"` 描述内容批次。修改字段结构要递增 `schemaVersion` 并提供迁移脚本；仅增删题要递增 `bankVersion`。

## 2. 题库文件外壳（`question-bank.schema.json`）

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| schemaVersion | string | 是 | 必须为 `"1.0.0"` | 题库 JSON 结构版本 |
| bankVersion | string | 是 | `^\d+\.\d+\.\d+$` | 内容批次版本 |
| generatedAt | string | 是 | `YYYY-MM-DD` 开头 | 题库生成/校验日期 |
| scopeNote | string | 是 | 1–1000 字 | 范围/免责声明 |
| licenseNote | string | 是 | 1–2000 字 | 版权总说明 |
| questions | array | 是 | ≥1，逐项引用单题 Schema | 题目数组 |

当前文件：`scopeNote` 写明“原创基础题库（38 题）· 范围参考重庆 2026 年专升本考试说明 · 非官方真题，不代表对任何省份考纲的完整覆盖”；`licenseNote` 写明全部为项目原创、《论语》引文属公有领域、未复制未授权材料。

## 3. 单题字段字典

### 3.1 所有题型必填

| 字段 | JSON 类型 | 约束 | 说明/示例 |
|---|---|---|---|
| id | string | 3–80 字符，小写字母/数字/连字符，首字符为字母或数字 | `math-01`、`user-…`；全局唯一由校验器与主键保证 |
| subject | string enum | `math`/`english`/`computer`/`chinese` | 科目编码 |
| chapter | string | 1–80 字 | 章节名；手动录题会按名 find-or-create |
| knowledgePoint | string | 1–80 字 | 知识点；后续变式/诊断按此与题目 ID 关联 |
| type | string enum | `single_choice`/`multiple_choice`/`true_false`/`fill_blank` | 第一版全部为客观题型 |
| difficulty | integer | 1–5 | 1 入门、2 基础、3 进阶、4 较难、5 挑战 |
| stem | string | 1–12000 字 | 题干；支持 `$...$` 行内公式、`$$...$$` 块级、行内代码、```lang 围栏代码 |
| material | string \| null | ≤12000 字 | 阅读材料/代码/案例；无则 `null` |
| options | array | 见下方条件规则 | 每项 `{key,text}`，key 为 A–H，题目内不重复；选择题 A 起连续 |
| answer | string \| string[] \| boolean | 见下方条件规则 | 标准答案；不得用展示文本代替选项字母 |
| answerAliases | string[] | 唯一项；仅填空允许非空 | 完整可接受答案；仅在 NFKC/小写/合并空白后**精确等于**标准答案或某个别名才得分 |
| explanationSteps | array | ≥1；每项 `{title,content}` | 标题 1–120 字，内容 1–8000 字；分步解析 |
| commonMistakes | string[] | ≥1，唯一，每项 1–1000 字 | 常见错误与错误结果说明 |
| errorTags | string[] | ≥1，唯一，每项 1–40 字 | 错因/考点标签；用于错题列表与后续诊断 |
| correctionAdvice | string | ≤4000 字，可为空串 | 可执行修改方法/订正建议 |
| source | object | 见 §3.3 | 来源、URL、定位、访问日期 |
| copyright | object | 见 §3.4 | 版权状态、许可、署名、备注 |
| version | integer | ≥1 | 题目内容版本，第一版为 1 |
| review | object | 见 §3.5 | 审核状态与证据摘要 |

### 3.2 按题型条件规则

| 题型 | options | answer | answerAliases |
|---|---|---|---|
| `single_choice` | ≥2 项，≤8 | 字符串，匹配 `^[A-H]$`，且是现有选项 key | 必须为空数组 |
| `multiple_choice` | ≥2 项，≤8 | 字符串数组，≥2 项、不重复、每项为现有选项 key；不计顺序 | 必须为空数组 |
| `true_false` | 必须为空数组 | boolean（`true`=正确，`false`=错误） | 必须为空数组 |
| `fill_blank` | 必须为空数组 | 非空字符串，≤500 字 | 可为空或若干完整替代写法 |

**为什么答案用字母而不是选项文本**：选项顺序可变且文本可含公式；用 key 判分稳定。展示时用 `formatAnswer` 把 key 映射回文本（并保留公式渲染）。

**文本判分归一化**（仅填空；`normalizeFillAnswer`）：Unicode NFKC、去首尾空白、英文小写、连续空白合并为一个空格、去掉首尾 `$`。不采用“包含关键词即对”，不做数学等价符号推导（如 `1/2` 与 `0.5` 需要作者写入 `answerAliases`）。这一限制防止误判，同时把数学等价范围的控制权留在题目审核。

### 3.3 `source` 来源对象

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| type | string enum | 是 | `original`/`public_official`/`open_license`/`authorized`/`user_import` | 来源分类；非原创/非用户导入必须填 URL |
| title | string | 是 | 1–300 字 | 文件/素材的准确标题或“用户手动录入 · 原创” |
| url | string \| null | 是（可为 null） | `^https?://`，≤2000 字 | 来源可核验链接；原创题可链接受参考的大纲说明页并在 locator 写明“仅范围参考” |
| locator | string \| null | 是（可为 null） | ≤500 字 | 页码/题号/章节/“仅用于核对考点范围，题干解析原创”等定位 |
| accessedAt | string \| null | 是（可为 null） | `YYYY-MM-DD` 开头 | 访问/核对日期 |

### 3.4 `copyright` 版权对象

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| status | string enum | 是 | `original`/`public_domain`/`cc_by`/`cc_by_sa`/`cc_by_nc`/`cc_by_nc_sa`/`authorized` | 不接受 `unknown` 入库；NC 仅在非商业场景并确认合规时使用，商业发布前须复核 |
| license | string | 是 | 1–300 字 | 具体许可说明/授权编号，不得只写“网上公开” |
| attribution | string \| null | 是（可为 null） | ≤500 字 | 引文出处、标题—作者—来源—许可（TASL）等 |
| note | string | 是 | ≤2000 字，可为空串 | 第三方素材例外、改动说明 |

### 3.5 `review` 审核对象

| 字段 | 类型 | 必填 | 约束 | 说明 |
|---|---|---|---|---|
| status | string enum | 是 | `draft`/`pending`/`approved`/`rejected` | `pending` 供后续 AI 草稿；第一版种子/手动发布为 approved、存草稿为 draft |
| reviewedBy | string \| null | 是（可为 null） | ≤120 字 | 第一版种子为 `authoring-qa-pipeline`；手动发布为 `local-user-confirmation` |
| reviewedAt | string \| null | 是（可为 null） | `YYYY-MM-DD` 开头 | 审核时间；草稿 null |
| note | string | 是 | ≤2000 字 | 审核做了什么/未做什么，不能写空泛“没问题” |

**审核语义**：`approved` 只表示经过了该流程的校验并可进入练习，不表示官方认证或独立专家审定。种子题的 `review.note` 明确写“来源与结构已校验；……独立脚本验算；非官方真题，非 AI 生成”。

## 4. 完整示例（真实种子题 `english-07` 多选；为控制篇幅裁剪了部分解析/错误文字）

实际文件见 [`data/question-bank.json`](../data/question-bank.json)；下面是结构示例，省略长解析文字：

```json
{
  "id": "english-07",
  "subject": "english",
  "chapter": "词汇与语法",
  "knowledgePoint": "虚拟语气：(should) + 动词原形",
  "type": "multiple_choice",
  "difficulty": 3,
  "stem": "Which TWO sentences are grammatically correct?",
  "material": null,
  "options": [
    { "key": "A", "text": "She suggested that he goes to see a doctor." },
    { "key": "B", "text": "She suggested that he go to see a doctor." },
    { "key": "C", "text": "It is important that every student be present on time." },
    { "key": "D", "text": "It is important that every student to be present on time." }
  ],
  "answer": ["B", "C"],
  "answerAliases": [],
  "explanationSteps": [
    { "title": "判断 A、B：suggest 表示“建议”", "content": "suggest 表示“建议”时，后面的宾语从句常用虚拟语气，结构为 that + 主语 + (should) + 动词原形。B 中 he 后接动词原形 go，正确；A 用第三人称单数 goes，错误。" },
    { "title": "判断 C、D：It is important that...", "content": "在 It is important that... 的主语从句中，谓语常用 (should) + 动词原形；C 用 be，正确；D 误用不定式 to be 作谓语，错误。" }
  ],
  "commonMistakes": ["只看到第三人称单数就选 goes/is，忽略虚拟语气要求动词原形。"],
  "errorTags": ["虚拟语气", "宾语从句", "主语从句", "多选题漏选"],
  "correctionAdvice": "整理建议/要求/命令类动词后的 that 从句和 It is important that... 两类触发词。",
  "source": {
    "type": "original",
    "title": "项目原创基础题（范围参考重庆 2026 年专升本考试说明）",
    "url": "https://www.cqzk.com.cn/CRKS/CRKS_news/1981543433824346112.html",
    "locator": "仅用于核对考点范围；题干、选项与解析均为原创",
    "accessedAt": "2026-12-23"
  },
  "copyright": {
    "status": "original",
    "license": "原创题目与解析；仅授权本项目使用",
    "attribution": null,
    "note": "未复制任何未授权真题、教辅、付费题库或图片。"
  },
  "version": 1,
  "review": {
    "status": "approved",
    "reviewedBy": "authoring-qa-pipeline",
    "reviewedAt": "2026-12-23",
    "note": "来源与结构已校验；英语语法依据逐项核对；非官方真题，非 AI 生成。"
  }
}
```

## 5. 校验流程与实际结果

```powershell
# 1) 核心内容源 → 补齐来源/版权/审核字段 → 生成 data/question-bank.json
node scripts/build-qbank.mjs

# 2) Ajv 2020-12 校验 + 业务唯一性/答案合法性/原创/审核闸门检查
node scripts/validate-qbank.mjs

# 3) 独立数值/符号验算（需 Python + requirements-dev.txt）
python scripts/verify_math.py
```

`validate-qbank.mjs` 除 Schema 外还检查：

- 题号唯一；选项字母不重复且从 A 连续；单选/多选答案都在选项内；
- 种子全部 `source.type=original`、`copyright.status=original`、`review.status=approved` 且有来源 URL；
- 用规范化元组检查完全重复题（同题号/同题干+选项+答案+解析等）；
- 输出 [`artifacts/qbank-validation-report.json`](../artifacts/qbank-validation-report.json)，含科目/题型计数、章节列表和 readiness 标志。

2026-12-23 的执行结果：Schema 有效、0 错误、38 题、四科 11/9/9/9、单选 26/多选 4/判断 4/填空 4；详见 [验证记录](09-qa-and-verification-report.md)。

## 6. 扩展兼容规则

1. **v2 新字段必须可选或通过迁移升版**：例如 `diagnosisTemplate`、`variants`、`media` 先设为可选；读取器遇到未知字段应报错而不是悄悄丢弃（当前单题 Schema `additionalProperties:false` 会在校验阶段抓住拼写错误）。
2. **来源/版权审计不可省略**：批量导入器不能生成 `source.type='original'` 的假来源；用户导入即填 `user_import`，发布前仍要人工确认许可。AI 生成永远写 `pending`，由主进程强制而非只靠前端。
3. **版本不可变**：v2 引入题目版本快照后，已提交作答引用旧版本；新版本发布不重写旧 `explanationSteps`，否则历史错因诊断失真。
4. **选项顺序与变式**：随机变式要同时变换 `options` 与 `answer` key；不能只打乱选项文本。每次变式都过一遍当前 Schema + 答案校验器 + 重复检测，再 `pending`。
5. **合规边界**：JSON Schema 能验证“字段齐全”，不能验证“来源真实/许可有效/答案正确”；这三件事分别由来源台账、人工审核、独立校验负责，任何自动校验通过都不能替代它们。
