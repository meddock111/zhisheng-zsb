# 52 清理题库：全部“母题变式”套壳题 + 数学判断题（2026-12-25）

> 后续已完成学习进度/数学章节拆分（55号）与每章+200独立题（56号，题库→8438，bankVersion3.0.0，APK20052/SWr36）；本文保留历史清理记录。

> 最新包/hashes 以 [55 号文档](55-learning-progress-and-math-chapter-split.md) 与 20 号文档第 3 节为准。


> 后续更新：用户反馈“数学25题卷只有22道”后，已在 [53 号文档](53-add-math-easy-questions.md) 补充 **105 道数学入门（难度1）独立题**，题库最终为 **2224**（数学 599、数学难度1 127）。本文件保留“清洗到 2119”这一步的原始记录；最新包/hashes 以 [54 号文档](54-multiple-choice-partial-credit.md) 与 20 号文档第 3 节为准。


> 用户反馈：“第 4 题 / 20 判断题……【变式判断·母题math-46】原题：…… 你这个AI出题出的什么,没让你这么出,数学有判断题吗?不要什么原题,你自己出的题,经过演算就是真题”。

## 1. 处理结论

- **删除范围（从当前题库与客户端可见题目中彻底剔除）**
  - 全部 **2900 道** “变式判断·母题…” / “变式填空·母题…” 套壳题：1922 道判断题 + 978 道填空题；它们都在题干里复制“原题：…原题选项：…”，不是可独立作答的原创题。
  - 数学的 **判断题（true_false）共 516 道**（其中 505 道是上述变式题，另有 11 道旧的数学判断题）。山东高数（一）按单选/多选/填空组织，不设判断题。
  - 合计移除 **2911 道**；保留 **2119 道** 可独立作答的原创题：
    - 数学 **494**、英语 **505**、计算机 **615**、语文 **505**
    - 单选 1362、多选 204、判断题 207（只在英语/计算机/语文）、填空 346
  - 题库 `bankVersion` **2.0.0 → 2.1.0**；`removedQuestionIds` 记录 2911 个旧 ID（schema 已加字段）。
- 没有通过“减少数量凑数”或“把原题改个名”保留这类题；**原来的“母题变式”内容彻底不再进入题库/练习/模拟考/AI 抽题**。

## 2. 代码/数据改动

1. `scripts/build-qbank.mjs`：构建时跳过所有含“母题”的 `变式判断/变式填空` 题，以及 `subject=math && type=true_false` 的题；把跳过的 ID 写入 `bank.removedQuestionIds`；`generatedAt=2026-12-25`、`bankVersion=2.1.0`、scopeNote 写明清洗结果。`data/question-bank.json` 重建为 2119 题（原 16MB→约 8MB）。
2. `schemas/question-bank.schema.json` + `src/shared/types.ts`：允许 `removedQuestionIds` 字段。
3. `src/main/repository.ts`：
   - `ensureSeed` 升级时遍历 `removedQuestionIds`，把旧本机 DB 里同 ID 的种子题 `status='archived'`（不物理删除，保留已完成的作答历史）；同时清除它们的收藏、存疑标记、复习计划、错题本记录；若进行中的练习/模拟卷包含它们，则把该 attempt 置 `abandoned`（下次进入重新抽题）。返回 `retired` 计数。
   - `listBankQuestions` 只列 `status='active'`；`getOverview.totalAll` 不再统计 archived；`index.ts` 启动日志增加 `retired=`。
   - 旧库升级模拟（使用本机真实 study.db 的**副本**，未改生产 DB）：启动后 overview = `2119`，`totalAll=2119`，数学 494/英语 505/计算机 615/语文 505；`variants=0`、`mathTF(active)=0`；DB 中 2911 道旧题为 archived、数学旧题 math-531 已 archived、包含 math-531 的进行中 attempt 为 0；无 pageerror。
4. `src/shared/validation.ts`：新增规则 `math + true_false` → 校验错误“高等数学不设判断题；请改为单选题、多选题或填空题”。桌面手动录题/批量导入/AI 单题生成都受此约束。
5. 桌面 UI：`AiQuestionModal.vue` 与 `QuestionFormModal.vue` 在科目为数学时不再显示“判断”选项；切到数学时原判断类型自动改为单选。手机 `app.js` 的 AI 单题表单同样按 `form.subject==='math'` 隐藏判断，并在提交时再次拦截；手机批量导入文本含 `@科目: math` + `@题型: true_false` 会报错拒绝。
6. 手机启动：题库变为 2119 后，自动清掉 `wrong`/`favorites` 中已不存在的题、`review` 中旧题键；含旧题的 `session`/`exam` 置空并保存（桌面由归档+放弃 attempt 处理）。
7. `data/question-tip-map.json` 重新按 2119 题生成：matched 1399 / fallback 720（原 3404/1626）；手机 E2E 中 `math-75` 的旧映射已不适用，改用仍映射到 `tip-math-293` 的 `math-48` 验证。
8. E2E/冒烟/测试计数：`5030→2119`、`[1205,1005,1615,1205]→[494,505,615,505]`；`>=500`→`>=490`；函数、极限与连续章节 174→65 题；Word 导入判断题样例从 math 改到 computer（数学不再接受判断题）。

## 3. 验证

- `scripts/build-qbank.mjs` 输出：`2119 {math:494, english:505, computer:615, chinese:505}`。
- `scripts/validate-qbank.mjs`：0 errors，2119/2119，bankVersion 2.1.0；数学判断题 0、no “母题” variant。
- Vitest：**12 文件 62 项通过**（新增：题库无母题/数学无判断题/removedQuestionIds 完整/数学判断题校验拒绝；旧种子题归档且不进入列表/练习/概览/收藏/存疑/active attempt 的迁移测试）。
- 桌面主 E2E：**34 步通过**，显式断言 `baseApproved=2119`、无母题、`mathTrueFalse=0`、数学题型仅 `fill_blank/multiple_choice/single_choice`；初始 2119→最终 2122，重启恢复。
- 桌面 v2 E2E：**12 步通过**（首启 `494/505/615/505，合计 2119`；其余功能不变）。
- 手机 E2E：**23 步通过**（首启 2119；函数极限章节 65 题；函数极限 132 技巧仍按类型装框）。
- 打包版冒烟：**通过**（approved 2119；版本 2.0.0 仍为应用版本，题库版本 2.1.0）。
- 旧库升级模拟（本机真实 DB 副本）：`approved 2119, totalAll 2119, variants 0, mathTF 0, ids 2119`；2911 archived；无 pageerror。
- APK **20048** / SW **r32** 签名通过；APK 内 `question-bank.json` 为 2119 题 / bankVersion 2.1.0 / removedQuestionIds 2911，JS 含“高等数学不设判断题”。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,594,922 B | `D8B599A1F340089CB0494375A202D2E896B9739E14DEEECCFD431B68CE15E2A5` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20048**，SW r32） | 125,383,275 B | `0E286A73DB2926B86103844AB7CA79DD5044AC21CE66AFEABE3880598E4AE397` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r32） | 121,954,901 B | `E33818000D217773D6311418ADC4B141F126245F7FBDE51DDCCD5E7DE90FECD7` |

日志：`artifacts/e2e-desktop-clean-bank.log`、`artifacts/e2e-v2-clean-bank.log`、`artifacts/e2e-mobile-clean-bank.log`、`artifacts/vitest-clean-bank.log`、`artifacts/qbank-validation-clean.log`、`artifacts/smoke-packaged-clean-bank.log`、`artifacts/apk-verify-clean-bank.log`。
