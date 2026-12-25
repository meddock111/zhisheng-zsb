# 05 画板与错题诊断模块设计

> **v2.0 当前提示（2026-12-23）**：新增 AI 逐步骤错因推断（需 AI 接口，看不到真实步骤的标 unclear）、数学七模块规则变式、协作白板与掌托误触过滤；逐行确定性步骤诊断仍未实现。详见 [11 号文档](11-v2.0-features-and-verification.md)。

> **v1.1.0 更新提示（2026-12-23）**：v1.1 新增“AI 错题精讲”（why/how/mistake/fix/steps，按作答记录缓存），但**逐行步骤诊断仍未实现**；AI 精讲不是第二版分步诊断。当前功能边界见 [10 号文档](10-shandong-2027-and-ai-v1.1.md) 第 3.3 节。以下画板与第二版设计为历史正文。

> 第一版**已经实现**的是第 1–6 节的画板、保存/锁定与结果级解析；第 7 节起是第二版/第三版的**设计稿**，代码尚未实现，界面也不会伪造这些输出。

## 1. 画板第一版架构

### 1.1 技术选型

- 使用自研 **Canvas 2D 场景渲染**（`src/renderer/src/components/WhiteboardCanvas.vue` + `src/renderer/src/lib/boardRender.ts`），不依赖 DOM/SVG 逐笔节点，避免几千笔时 DOM 膨胀；没有使用 Konva 第三方封装，但仍满足“Canvas 或 Konva”的要求。
- 一个可见 `<canvas>`，按 DPR 设置物理像素：CSS 尺寸 × `devicePixelRatio`；所有交互坐标从屏幕坐标反算为世界坐标：`world = (screen - pan) / zoom`。
- 渲染层顺序：纸色底 → 网格/横线 → `doc.items` 顺序 → 当前笔/形状预览 → 套索多边形 → 选中包围盒。选择/预览不进持久化文档。
- 文本用系统字体绘制；显示公式（题干/解析）由 KaTeX 渲染；画板里插入的 LaTeX 被栅格化为自包含 PNG，导出/重启不依赖 KaTeX 字体。

### 1.2 场景数据结构（`BoardDocument`）

```ts
interface BoardDocument {
  schemaVersion: 1
  background: 'blank' | 'grid' | 'lines'
  items: BoardItem[]
}

type BoardItem =
  | { id: string; type: 'stroke'; tool: 'pencil'|'pen'|'highlighter'|'eraser';
      points: { x: number; y: number; p: number }[]; color: string; size: number; opacity: number }
  | { id: string; type: 'shape'; shape: 'line'|'arrow'|'rect'|'circle'|'triangle'|'axes';
      x1: number; y1: number; x2: number; y2: number; color: string; size: number }
  | { id: string; type: 'text'; x: number; y: number; text: string; color: string; fontSize: number }
  | { id: string; type: 'image'; x: number; y: number; width: number; height: number;
      src: string; kind: 'upload'|'screenshot'|'latex'; alt: string }
```

- `points[].p` 为 0–1 压力；画笔粗细按压力插值（钢笔 0.32+0.88p，铅笔 0.5+0.55p；高光/橡皮恒定宽度并按工具放大 3.2 倍）。颜色必须是 `#rrggbb`，图片 `src` 只接受 base64 `data:image/(png|jpeg|webp)`。
- 元素顺序即叠放顺序；橡皮是 `destination-out` 的 `stroke` 元素，**按顺序**擦除其之前的笔迹。因此把被擦除对象移动或把橡皮放错层，视觉结果会不同；这是轻量实现的已知限制，文档中明确，不假装是专业分图层白板。
- 服务端校验（`validateBoardDocument`）：`schemaVersion=1`；背景三选一；每种元素字段白名单/坐标有限/范围；最多 4000 元素、250000 总点数、单笔 12000 点、JSON 字节 ≤24MB。非法数据直接拒绝，不落库。

### 1.3 工具矩阵与输入

| 工具 | 交互 | 参数/行为 |
|---|---|---|
| 铅笔 | 拖拽/落笔，PRESSURE 变宽，略透明（opacity 0.92） | `1–24` 笔粗滑块 + 2/4/8/14 预设；7 色板 + `<input type=color>` 自定义 |
| 钢笔（默认） | 压力变宽，opacity 1 | 同上 |
| 荧光笔 | 恒定宽 ×3.2，opacity 0.32，圆头圆角 | 可选择高亮黄或任意颜色；与笔共用色板/笔粗 |
| 橡皮 | `destination-out` 路径，宽 ×3.2 | 擦除已画元素像素；不擦背景；可撤销 |
| 直线/箭头/矩形/圆/三角形/坐标系 | 按下定起点拖到终点，实时预览；松手距离达阈值才创建 | Shift：直线/箭头吸附 45°；矩形/圆/三角约束为等边宽高；坐标系以起点为 O，终点提供两轴方向 |
| 套索 | 空白处拖出多边形 → 相交元素入选；在选中包围盒内拖动 → 移动所有选中；Delete/Backspace 删除；Esc 取消 | 多边形点间距 ≥2px/zoom 才追加；小于 3 点的点击命中该点最上层元素 |
| 文字 | 打开插入面板，输入 1–1200 字，插入当前视口中心附近 | 18px 系统字体，按当前颜色；多行支持 |
| LaTeX | 输入 LaTeX（≤1500 字，可带 `$` 包裹），预览后插入 | KaTeX 0.19.1 渲染 → `html-to-image` 2.3.3 `toPng` 透明背景，pixelRatio 2；固定为 `image:latex` |
| 图片 | 文件选择（PNG/JPG/WebP，≤20MB）→ 压缩（最长边 1600，JPEG 0.86，纸色底）→ 居中插入 | 显示宽度 170–380 世界 px，同时受视口 68%/62% 约束 |
| 截图 | 调主进程 `desktopCapturer.getSources({types:['screen']})`，取首屏缩略图 ≤1920、JPEG 0.88 → 同一压缩/插入流程 | 用于错误输入/题目截图；失败 toast，不改画板 |
| 缩放/平移 | Ctrl/⌘+滚轮以指针为锚；按钮 ±15%；普通滚轮平移；重置 ↺ | zoom 0.5–3.0；视口变换不保存 |
| 撤销/重做 | Ctrl+Z、Ctrl+Y / Shift+Ctrl+Z；按钮 | 快照含背景+items，栈上限 60；每次撤销/重做本身也触发保存 |
| 清空 | 清空 items 保留背景；可撤销 | 禁用条件：无元素/已锁定 |
| 背景 | 空白/网格/横线 | 设置时记撤销快照并保存 |
| 导出 PNG / PDF | 仅导出场景（不含选区/预览），按内容包围盒 +48 世界px 留白 | PNG 经系统保存对话框写入；PDF 将 PNG 以 10mm 边距居中放入 A4 竖/横向（jsPDF 4.2.1） |

**输入实现**：统一 Pointer Events。`pointerdown` 做 `canvas.focus()`、`setPointerCapture`，记录 `pointerId`，第二指/其他指针在首指未结束时忽略；`pointermove` 使用 `getCoalescedEvents()` 增加采样点（世界距离阈值 0.55px/zoom）；`pointerup` 收尾，`pointercancel` 丢弃未完成笔迹（移动取消会恢复快照）。CSS `touch-action:none`，禁用指针选择。鼠标 pressure 视为 1、pen 用真实 pressure（无值回退 0.5）、touch 回退 0.5。**未实现**：掌托误触、双指缩放、笔杆按键、倾斜角、多指手势。

### 1.4 撤销/选择与交互细节

- 历史快照是 `{background, items}` 的深拷贝；`pushHistory` 在真正修改前调用。移动套索：第一次拖动超过阈值前才把“拖动前快照”入栈，因此只点不拖不产生脏历史。
- 选中包围盒是所有选中元素包围盒并集；移动时每个元素相对原始坐标平移同一 `(dx,dy)`。套索元素是否相交用“包围盒角点/中心在多边形内、多边形点在某 bounds 内、边相交”三种测试，见 `boardGeometry.ts`。
- 焦点在画布时键盘快捷键生效。切换工具会关闭插入面板并清空选择；切换题时组件按 `item.id` 重新挂载，因此**撤销栈不跨题、不跨重挂载**保留（文档中写明，不把它当作持久历史）。
- 插入元素时当前视口中心可能已有内容，用户可立即用套索移动；v1 没有“点击指定位置插入”的模态定位。

## 2. 保存与提交锁定状态机

```
          change (emit board-change)
   ┌────────────────────────────────────┐
   ▼                                    │
[dirty/pending] ──queueSave──▶ [saving] ──ok──▶ [saved]
       ▲                           │
       │                           └─error─▶ [saveError] ──2.5s retry / flush / 手动重试──▶ [saving]
       │
       └── new change during saving（循环 while pendingSave）
```

- **渲染层串行保存**：`requestSave()` 若已有 `saveInFlight` 则把 `pendingSave=true` 等当前完成后继续；每次保存 `cloneBoard(doc)` 快照，服务端返回 revision 但不覆盖本地新改动。成功后清错误、记录 `boardSavedAt`；失败保留 `pendingSave/pendingSaveError`，2.5s 自动重试并显示“重试保存”。
- **客户端防护**：
  - 每次变更前先校验文档（24MB / 元素数 / 字段）；超限则错误栏提示并不发请求；用户可撤销/删除图片。
  - `flush()` 会等当前 in-flight；若仍有 pending/error 再尝试一次，返回 `true` 仅当无 pending、无 in-flight、无错误。
  - 提交答案前 `PracticeView.flushAllPending()` 依次 flush 作答草稿、计时、画板；任何一个失败就**不提交**，避免锁定旧状态。
  - 提交后 `locked` 变 true：取消重试计时、取消手势/清选择/关插入面板；watch 清空所有编辑入口。
- **服务端防护**：`saveBoard` 在事务内读取 `locked_at`；非空立即抛 `BOARD_LOCKED`。`submitAnswer` 更新答案、判分、写 `locked_at`、更新错题都在同一 `BEGIN IMMEDIATE` 事务中；重复提交返回 `ALREADY_SUBMITTED`。
- **持久化点**：每个画板元素落盘通过 revision 更新；计时按 5 秒 heartbeat 累加 attempt/item 的 `duration_ms`，切题/隐藏/失活时 flush；作答草稿 240ms 防抖保存。应用被强杀时，最后不足 240ms 的草稿、最多 5 秒计时或 2.5s 内重试的画板变更可能未落盘，但不会留下半笔元素、半提交答案或“已判分但未锁画板”的状态。
- **崩溃恢复**：启动时 `ensureSeed` → 自动 `VACUUM INTO backups/study-<ISO>.db` → 保留最近 14 份；v1 没有自动回滚/一键恢复，恢复需关闭应用后用备份文件替换 `study.db`（并删除同目录 `-wal/-shm`）。设置页提供打开目录和立即备份。这个恢复步骤应写进后续“恢复 UI”，当前仅作为运维手册说明。

### 2.1 导出细节与测试证据

- E2E 用真实的 PNG/JPG 上传、文字、LaTeX、形状、套索移动，随后在**不 mock 渲染**的前提下导出；只替换了 `dialog.showSaveDialog` 返回测试路径，验证落盘文件签名/大小。产物见 `artifacts/exports/e2e-board.png` 与 `e2e-board.pdf`。
- 导出实现位于 `src/renderer/src/lib/boardRender.ts` 的 `exportBoardToPng` 与 `src/renderer/src/lib/boardPdf.ts`。PNG 颜色/网格以纸色为底；空画板导出 1200×800、1.5× 像素密度，不会抛空异常。

## 3. 第二版：分步诊断模块目标

### 3.1 总原则

1. **先证据、后结论**：任何“第几步/第几句/哪一行错了”的诊断必须带 `anchor`（定位）与 `evidence`（证据）。不能解析/不能验证时输出 `unable_to_diagnose`，不编造。
2. **结构化输入优先于手写 OCR**：第一版只有手写画板；第二版先增加“步骤工作台”（数学逐行公式输入、英语分句翻译输入、计算机代码/公式/配置输入等），诊断引擎读结构化文本。手写笔迹只作为原过程回看；将来 OCR 只作辅助并显示置信度，不直接作为确定错因。
3. **规则/确定性校验优先**：数学用 CAS（候选实现：本地 SymPy 或等价 parser/AST 服务；绝不把未验证的 LLM 推导当正确性依据）；计算机代码用沙箱/测试断言/静态检查；英语/语文用可追溯规则 + 人工 rubric。LLM 只作为候选生成器，不掌握发布权。
4. **统一错误分类**：所有 findings 用 `subject + category + error_tag + anchor_type + anchor_index + evidence + correction + confidence + source` 存储；前端按科目渲染到具体步骤/句子/选项/语法点/分句/代码行。AI findings 默认 `human_verdict=NULL`，低置信度必须提示“待确认”。
5. **反馈到学习闭环**：错误 finding → 要求用户订正并**独立重做**（隐藏答案/解析）→ 通过后推送 2–3 道同考点变式 → 排入间隔复习。未通过独立重做不能进入下一阶段。

### 3.2 数学：按步骤对比与四类高频错因

**诊断模板**（存储于 `diagnosis_templates.template_json`，人工审核后随题发布）：

```json
{
  "subject": "math",
  "schemaVersion": 1,
  "startNode": "s0",
  "nodes": [
    {
      "id": "s1", "title": "等价替换", "goal": "将 1-cos x 换成 x^2/2，将 sin3x 换成 3x",
      "expectedExpression": "(x^2/2)/(x*3*x)",
      "allowedEquivalent": ["(1-cos(x))/(x*sin(3*x))", "1/6"],
      "checks": ["equivalent_substitution_applicable", "denominator_nonzero_domain"],
      "commonErrors": ["missing_half", "sin3x_as_3sinx"],
      "next": "s2"
    }
  ]
}
```

实际字段设计：`nodes[]` 每个有 `id,title,goal,expectedExpression,allowedEquivalents,domainConstraints,checks,commonErrors,next`；`edges[]` 为可选步骤顺序；`errorRules[]` 用命名检查器 + 示例。渲染层把每一步的“参考表达式”与用户步骤规范化后比对。

**算法步骤**：

1. 逐行解析用户结构化工作台文本：按等号/推导符号切分为 `StepLine{line_no, lhs, rhs, relation, raw}`；拒绝空行/多等号含混（请用户拆分）；用 SymPy `parse_expr`（限定允许符号/函数，解析超时）或等价 CAS 解析为 AST。
2. 将每行与模板节点的允许表达式做**等价性检验**：`simplify(user_ast - ref_ast)==0`，若为极限表达式则用 `limit` 两边检验；注意定义域/无定义点（如 `x=0` 时表达式本身 0/0 要通过极限，不是直接代入）。等价通过后进入期待的下一步。
3. 若不等价，先找“第一个不一致的明确节点”；输出 `anchor_type='step', anchor_start=line_no, anchor_text=raw`，再跑命名错误检查并把**命中证据**写入 finding：

   | 错误标签 | 检查器（示例） | 返回证据 |
   |---|---|---|
   | 等价替换不成立 | 对用户当前行中的替换因子 `f(x)` 与模板期待因子 `g(x)`，求 `limit(f/g,x→a)`；若不等于 1，定位替换所在行；检查是否只在乘除因子中替换（AST 处） | “在 x→0 时 (1-cos x)/x 的极限为 0，不是 1，说明把 1-cos x 当成了 x 的同阶等价无穷小” |
   | 通分漏括号 | 解析用户分式合并结果，与参考通分式的 AST 比较；若去掉括号后符号/项数差匹配，则给出具体项 | “分子应为 (x+1)-x，实际写成 x+1-x 的相反/少乘分母时……（按题目模板具体化）” |
   | 负号丢失 | 在用户式与参考式差异中尝试把某一个 `-` 翻转/项取反，若 `simplify(corrected-ref)==0`，即定位到运算符 | “第 2 行第二项应为 -1/(x+1)，写成 +1/(x+1)” |
   | 凑 1 时差值算错 | 检查“加一项再减同一项”的恒等变形：把用户写的常数差/待定系数代入 `simplify(original - transformed)`；非 0 则定位差值 | “为凑 1 加了 1 却只减了 1/2，变化量不为 0” |
   | 链式法则漏乘 | 对复合结构取符号导数，比较用户导数与 `reference'`；差一个内层导数因子即可识别 | “漏乘 2x” |
   | 积分上下限/符号错 | 比较定积分分段/上下限 AST 或对参考结果求导回验 | “下限 0 代入后漏掉 -(-1) 的符号” |

4. 若用户的答案最终正确但某中间行不等价（例如强行写错再接回），也要指出该行错误；若无法解析/模板不覆盖，finding 类型 `unable_to_diagnose` + 建议人工复核，不用猜测行号填空。
5. 用独立验证器校验候选订正（`verify_candidate(corrected_form)`），不通过不下发。

**输出示例（finding JSON）**：

```json
{
  "subject": "math", "category": "step", "errorTag": "等价替换不成立",
  "anchor": {"type": "step", "start": 2, "end": 2, "text": "原式 = lim (x)/(x·3x)"},
  "evidence": "lim_{x→0}(1-cos x)/x = 0 ≠ 1；等价无穷小 1-cos x ~ x^2/2",
  "reason": "把 1-cos x 当作与 x 同阶，替换后改变极限",
  "correction": "该行改为 lim (x^2/2)/(x·3x)，再约分",
  "confidence": 0.98, "source": "deterministic"
}
```

### 3.3 英语：句子 / 选项 / 语法点 / 翻译分句

- **错选与语法选择题**：`anchor_type='option'`；`error_tag` 来自受限词表（时态、主谓一致、固定搭配、词性、非谓语、从句、倒装、虚拟语气…）+ 题干句子锚点（`sentence_index`，`start_token`/`end_token`）。规则检查器先找“为什么正确项对、干扰项错”：主谓一致检查主语中心词与谓语数、时态标志词、固定搭配词典、句子成分解析；输出 expected form 与学生选择的原文。
- **阅读理解**：`anchor_type='sentence'` 或 `'paragraph'`，定位原文证据句与选项；错误类型：细节偷换、无中生有、反向、以偏概全、因果倒置；evidence 直接引用原文句子索引，避免“凭感觉”；需模板/rubric 支持。
- **翻译题**：把中文原句与参考译文按分句/信息点对齐；锚点 `clause_index + source_span + target_span`；逐条 rubric（信息完整、主谓一致、时态、搭配、句式/倒装、冠词/介词）。输出“你写的第 2 分句缺少‘只有…才…’的倒装标记”“中文分句 1 的‘坚持’译为 keep doing，不是 insist”。参考答案只作对照，不把 LLM 文本作为唯一标准答案。
- **作文（第三版）**：rubric 五维（切题、结构、连贯、语言、格式）+ 句级批注；AI 初评必须用户确认 + 人工复核。

### 3.4 计算机：别把不同错误都归成“粗心”

**错误类别（固定枚举，展示时可细分）**：

| 大类 | 子类示例 | 诊断方法 |
|---|---|---|
| 概念 concept | 存储层次、易失/非易失、协议作用、病毒特征 | 对照概念图/命题表；定位选项中偷换的定义关键词 |
| 操作顺序 operation | 复制→粘贴、先选后操作、保存/另存、文件路径 | 与有序步骤模板对比，找出缺失/颠倒的那一步（anchor=操作第 n 步） |
| 快捷键 shortcut | Ctrl+Shift+Esc vs Ctrl+Alt+Delete、Win+L | 快捷键词典；锚点=选项中的键位组合 |
| 公式 formula | Excel SUM/引用、进制/地址位数、复杂度 | 公式 AST + 赋值复算（如引用范围、绝对/相对引用、2^k 边界）；与参考结果比对 |
| 代码 code | 循环边界、缩进/类型、语法、逻辑 | 沙箱运行题目自带测试用例（代码不落库执行无输入版）；静态 AST/变量追踪；anchor=代码行号；输出实际输出 vs 期望输出 |
| 配置 config | 文件扩展名/权限/网络地址/软件设置 | 对照配置校验器/模拟状态；anchor=配置键 |

代码检查在隔离的 worker/子进程/容器（按平台能力定；v2 先用受限 JS/Python 运行器与超时、内存、标准输出上限），不对任意网络/文件系统开放；无法执行则标记“未验证”，不能直接说错。第一版只做概念类客观题判分，不运行用户代码。

### 3.5 大学语文：从“感觉没答对”到可定位依据

| 类别 | 锚点 | 证据要求 | 订正要求 |
|---|---|---|---|
| 审题 prompt | 题干/设问关键词；选项 | 标出被忽略的限定词（“主要”“不正确”“结合全文”） | 重读题干并圈出任务词，再重做 |
| 文本理解 text_understanding | 原文句/段索引 | 引用原句证据；标出错在哪类逻辑（偷换、无中生有、因果倒置） | 回原文划出对应句，写“原文—选项”对照 |
| 手法判断 technique | 句子/语段，手法名 | 指出手法构成（如“以动衬静”：动态树影 + 静境小院 + “反而衬得”）；排除相近手法 | 用“手法 + 文本依据 + 表达效果”三句式订正 |
| 概括遗漏 summary_gap | 答题点编号、答案要点 | 对照 rubric 要点表，列出漏掉的要点编号；不要泛称“不完整” | 补写漏点后再合并成句，限制字数 |
| 文言翻译 classical_translation | 原句分句 + 关键词/句式 | 给出实词义、虚词用法、词类活用/特殊句式、语境依据；对照参考译文按信息点给反馈 | 逐词落实后重写全句，保留直译 |
| 作文结构 essay_structure | 段落编号 | 提纲/结构 rubric：立意、开头、分论点、论据、过渡、结尾；AI 只在第三版做初评且标“待人工确认” | 按提纲重写段落，不直接代写全文 |

文本依据存储在题目 `explanationSteps/commonMistakes/errorTags` 与 v2 `diagnosis_templates`；没有文本依据的题目在 v2 不允许发布诊断模板。

### 3.6 诊断流水线与存储

```
提交/重做 → 收集 anchor 输入（结构化步骤/选项/分句/代码）
   → diagnosis_runs(engine='rule'|'ai'|'hybrid') 
   → 规则/CAS/运行器 findings + 可选 AI 候选（标记 source='ai', confidence）
   → 交叉验证（数学代回、代码测试、英语规则、语文 rubric）
   → 保存到 diagnosis_findings，human_verdict=NULL/待确认
   → 渲染：具体行/句/分句 + 证据 + 原因 + 订正
   → 用户确认/教师复核（接受/修改/驳回，写 human_verdict）
   → 独立重做 + 2–3 道变式 + SRS 入队
```

表见 [数据库设计 §4.2](03-database-design.md)。AI 调用只放主进程 `DiagnosisProvider` 适配器，记录 provider/model/prompt_version；API Key 不入数据库、不进渲染层；输入只含当前题必要内容，不上传整套学习记录。没有密钥/离线时只走规则引擎并显示“仅规则初筛”。

### 3.7 输出协议（给 v2 实现者的 TypeScript 接口草案）

```ts
// src/shared/diagnosis.ts —— 尚未加入第一版
export interface DiagnosisAnchor {
  type: 'step' | 'sentence' | 'option' | 'token' | 'span' | 'code_line' | 'clause' | 'paragraph'
  start: number
  end: number
  text: string
}

export interface DiagnosisFinding {
  subject: 'math' | 'english' | 'computer' | 'chinese'
  category: string          // 各科固定枚举，例：step/grammar/shortcut/prompt
  errorTag: string
  anchor: DiagnosisAnchor
  evidence: string
  reason: string
  correction: string
  confidence: number        // 0..1
  source: 'deterministic' | 'ai' | 'teacher'
}

export interface DiagnosisProvider {
  readonly id: string
  diagnose(input: DiagnosisInput): Promise<DiagnosisFinding[]> // 必须返回带 anchor 的候选，不允许空口结论
}
```

任何 provider 返回的 finding 都要通过校验器（anchor 在当前题目范围内、confidence 0–1、枚举合法、证据非空、订正候选可由确定性校验）才能进入 `diagnosis_runs` 的“succeeded”；否则标记 failed/needs_review。

## 4. 错题订正、独立重做与变式设计（v2）

1. **独立重做**：点“重做”后新建一个 `retry` 模式的尝试项（新画板、空白答案），隐藏原答案与解析；不覆盖旧提交。未重新作答或作答错误，不推进复习。
2. **规则变式**：`variant_families.rule_json` 记录变化维度（数值、系数、正负号、问法、选项顺序）与约束（解必须在定义域、结果整数、难度不变）。生成器：
   - 先改参数：在允许范围采样并排除退化情况（分母 0、无解、过易）；
   - **自动重算标准答案**：数学用 SymPy 等 CAS 重新计算/化简并回代；英语按生成模板的正确答案重排选项；计算机复算公式/运行测试；
   - 生成干扰项：基于错误规则（漏半、负号、漏项等）产生，并验证干扰项确实错误、互异、不是“以上都不对”；
   - 校验器通过后题写入 `questions`，`review_status='pending'`；人工确认后才是 approved；
   - 推送 2–3 道同知识点、同难度带内的变式；若生成失败，则从同知识点已审核题中抽 2–3 道，不足就显示“题库暂缺”。
3. **变式不得冒充原题**：前端明确标记“变式”；原始错题保留；历史作答引用旧版本。

## 5. 间隔复习状态机（v2）

**日期约定**：以 `Asia/Shanghai` 的本地日历日为准，`anchor_date` 为首次/重置当天；本轮四个复查点为 `anchor+0, +2, +4, +7`（“当天、第2天、第4天、第7天”）。

```text
首次答错（D0）:
  review_schedule = {stage:0, anchor:D0, due:D0, stubborn:false}
  D0 当天要求：订正 → 独立重做正确 → 推 3 道变式（至少 2 道正确）
  完成 → stage=1, due=D0+2
  D0+2 到期：不先看解析，独立完成同考点题/原题变式
    正确 → stage=2, due=D0+4
    错误 → stubborn=true, lapses++, 重置 anchor=当天，due=当天（重新走 D0/D+2/D+4/D+7 流程）
  D0+4 到期：同上 → 正确 stage=3, due=D0+7
  D0+7 到期：正确 → stage=4（完成本周期；进入常规错题随机复测）
  任意周期再次答错：stubborn=true；错题本单独标记“顽固错题”，不自动移出；
    下一个周期仍保留 push 2–3 个变式，且统计按 stubborn 维度单列。
```

- “看过解析/看完答案才做对”不算独立正确；必须 `review_logs.outcome='independent_correct'`。
- 用户可手动“已掌握，移出”跳过第一版流程；v2 移出仅设置 `suspended`/`resolved_at`，历史日志保留。
- 未到期不弹打扰；逾期列出待复习数；推送 2–3 道变式前检查重复/审核状态/题库缺口。

## 6. 第三版 AI 接口预留

第一版没有 AI 模块，不安装任何模型 SDK、不读取密钥、不发网络请求。预留边界：

| 接口/文件（v3 建议） | 职责 | 输入 → 输出 |
|---|---|---|
| `src/main/ai/provider.ts` | 主进程模型适配器；密钥由系统凭据库/安全设置持有 | prompt 模板 + 题目 + 约束 → JSON |
| `QuestionDraftProvider` | 按科目/考点/难度/题型生成题干、选项、解析、错因 | ≤3 候选，带 `verificationReport`；写 `ai_drafts` 后 `review.status='pending'` |
| `DistractorProvider` | 生成并解释干扰项 | 只返回候选，由校验器用规则确认错误 |
| `DiagnosisProvider` | 产生候选 findings（见 §3.7） | 必须 anchor + evidence + confidence；与确定性引擎交叉验证 |
| `EssayGradingProvider` | 作文 rubrics 初评 | 第四维评分 + 句级建议，**必须用户确认 + 人工复核** |
| `EmbeddingProvider` | 题目相似度/去重候选 | 只在本地/受控服务生成向量，不把未授权官方材料或 NC 内容送入 RAG |

硬性闸门：

1. AI 生成题绝不自动进入正式题库：先 `ai_drafts.review_status='pending'`；自动验证（Schema、答案、重复、计算）只决定能否送审，不能替代人工确认。
2. 人工确认时在 UI 显示 provider/model/prompt 版本、验证报告和差异；`reviewed_by` 记录真实本地确认者。
3. 题面/解析/图片进入模型前检查许可：未获明确许可的官方说明、第三方真题/解析不进入 prompt/RAG/训练；NC/ND 内容遵守限制。无网络或没有配置密钥时全部 AI 入口显示未配置，不退化伪造结果。
4. `ai_jobs` 记录用量/失败，可审计；用户可一键清除 AI 记录；不把密钥写日志/数据库。
