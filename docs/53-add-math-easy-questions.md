# 53 补题：105 道数学入门（难度 1）独立原创题

> 后续已完成数学拆章/学习进度（55号）与每章+200独立题（56号，题库→8438）；本文保留当时补105道的历史记录。

> 最新包/hashes 见 [55 号文档](55-learning-progress-and-math-chapter-split.md) 与 20 号文档第 3 节。

> 后续 [54 号文档](54-multiple-choice-partial-credit.md) 增加了多选题少选计分；最新包/哈希见 54 号与 20 号文档第 3 节。

## 1. 起因

用户截图报错：

> 符合条件的已审核题目只有 **22** 道，无法组成 **25** 题的试卷

排查确认：清洗题库后，数学各难度题量为 **难度1 = 22、难度2 = 128、难度3 = 167、难度4 = 127、难度5 = 50**。用户选择“数学 + 难度1 + 25题”时，22 道正好不够；不是程序错误，是入门题不够。用户要求“你再多找找题”。

## 2. 补题内容

新增 **105 道数学入门（难度1）独立原创题**，每道题可独立作答：

- 按 7 个章节分布，每章 **15 题**：
  - 函数、极限与连续
  - 导数与微分
  - 积分学
  - 空间解析几何与向量代数
  - 多元函数微积分
  - 无穷级数
  - 常微分方程
- 题型：**65 道单选 + 40 道填空**；**0 道判断题**（数学不设判断题）。
- **没有“母题/原题/变式判断”套壳**：题干不出现“母题”“原题”，每道题都是完整题面 + 选项/填空 + 分步解析 + 常见错误 + 错因标签 + 修改方法。
- 关键计算由 **SymPy 1.14 现场计算/校验**（极限、导数、积分、级数、偏导、二重积分等）；向量点积/模/叉积、二阶常系数微分方程等按公式演算并检查选项互异、答案唯一。
- 生成脚本保留：`scripts/add-math-easy-questions.py`（写入 `data/seed/math.json`，可审计/可重建）；题库 `bankVersion 2.1.0 → 2.2.0`。

### 补题后的数量

| 项目 | 清洗后（52） | 补题后（53） |
|---|---:|---:|
| 总题量 | 2119 | **2224** |
| 数学 | 494 | **599** |
| 英语 | 505 | 505 |
| 计算机 | 615 | 615 |
| 语文 | 505 | 505 |
| 数学难度1 | 22 | **127** |
| 单选 | 1362 | **1427** |
| 多选 | 204 | 204 |
| 判断题 | 207（仅英语/计算机/语文） | 207（数学仍 0） |
| 填空 | 346 | **386** |

- 数学现在：单选 **443**、多选 **21**、填空 **135**、判断题 **0**。
- 数学难度1 **127 道**：现在可正常生成 **25 题**（甚至 50 题）数学入门模拟卷。
- 题库校验：**2224/2224，0 errors**；`removedQuestionIds` 仍是 2911（清洗删除的旧题 ID 不变，新题不会与它们冲突）。
- 技巧映射重新生成：`matched 1494 / fallback 730 / total 2224`；原 E2E 关键映射（math-01/26/36/46/48 等）保持。

## 3. 验证

- 新增仓储回归测试：`数学入门（难度1）题库足够生成 25 题模拟卷（修复“只有22道”报错）`
  - math 总题量 599；
  - `startExamAttempt({kind:'mock', subject:'math', difficulty:1, questionCount:25, durationMinutes:30})` 生成 25 道、无重复、全部 math + difficulty1、无 true_false。
- Vitest：**12 文件 63 项通过**（`artifacts/vitest-easy-bank.log`）。
- 桌面主 E2E：**34 步通过**，显式断言初始 `baseApproved=2224`、数学 599、无母题、`mathTrueFalse=0`、数学只有单选/多选/填空；初始 2224 → 最终 2227，重启恢复（`artifacts/e2e-desktop-easy-bank.log`）。
- v2 E2E：**12 步通过**，首启 `599/505/615/505，合计 2224`（`artifacts/e2e-v2-easy-bank.log`）。
- 手机 E2E：**23 步通过**，首启 2224；函数、极限与连续章节 **65→80 题**（新增15题）全题集（`artifacts/e2e-mobile-easy-bank.log`）。
- **打包版冒烟通过**，并在打包版中直接回归用户报错场景：
  - approved = 2224；
  - `listBankQuestions` 中数学难度1 = **127**；
  - `startExamAttempt({kind:'mock',subject:'math',difficulty:1,questionCount:25,durationMinutes:30})` → **25 题**、25 个不同 ID、全部数学难度1、无判断题；不再报“只有22道”。
- **真实 DB 副本升级模拟**（不改生产 DB）：
  - `approved 2224, totalAll 2224, math 599/505/615/505, variants 0, mathTF 0, easy 127, examItems 25, examUnique 25, examAllEasy true`。
- APK **20049** / SW **r33** 签名验证通过；APK 内题库 2224 / bankVersion 2.2.0 / removedQuestionIds 2911 / mathTF 0 / math easy 127。

## 4. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,604,732 B | `B98EBEE820323EFCF94784D00D313C984DC2B895175A042864924ABF03002212` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20049**，SW r33） | 125,393,627 B | `B24ED531773674A84B1B4BE214209150EE00E931D66D518AEDAF86066E1C3327` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r33） | 121,965,368 B | `B58FF91029153B4C22BBFCC5D3EA403F85C1D2C20A520B352DE7FC326C5687CB` |

日志：`artifacts/e2e-desktop-easy-bank.log`、`artifacts/e2e-v2-easy-bank.log`、`artifacts/e2e-mobile-easy-bank.log`、`artifacts/vitest-easy-bank.log`、`artifacts/qbank-validation-easy.log`、`artifacts/smoke-packaged-easy-bank.log`、`artifacts/apk-verify-easy-bank.log`、`artifacts/upgrade-easy-sim.log`。
