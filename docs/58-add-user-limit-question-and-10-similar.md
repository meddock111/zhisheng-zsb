# 58 用户截图极限题入题库 + 10 道同类等价无穷小极限题

## 1. 用户要求

> 这个题加入题库，多设计 10 道类似的。

截图题：**求极限**
$$\lim_{x\to 0}\frac{e^{x}-e^{-x}}{\ln(1+\sin x)}$$

截图板书：提公因式 $e^x(1-e^{-2x})$，分母 $\ln(1+\sin x)\sim\sin x$，再用 $1-e^{-2x}\sim 2x$，约分后 $\lim 2e^x=2$。

## 2. 新增内容

- 入题库：**用户截图题 1 道 + 同类题 10 道 = 11 道**，全部为数学 / 极限 / 填空题，难度 2–3（不影响数学难度1的 141 道）。
- ID：`math-add-1801` … `math-add-1811`（写入 `data/seed/math.json`；`math-add-1801` 即截图题）。
- 新增脚本：`scripts/add-limit-similar-questions.py`，幂等追加；11 道全部通过 **SymPy `limit` 验算**，并与原 8438 题做 ID/题干重复检查（0 重）。
- 题库：**8438 → 8449**；数学 **2413 → 2424**；极限 **244 → 255**；填空题 **1700 → 1711**；其余科目/题型不变；`bankVersion 3.0.0 → 3.1.0`。
- 题目来源说明：截图题按用户提供题整理录入（常见课堂例题；解析为项目重写），同类 10 道为项目按该题型设计的独立题；非官方真题。

## 3. 11 道题与答案

| ID | 题目 | 答案 | 难度 |
|---|---|---|---:|
| math-add-1801 | $\displaystyle\lim_{x\to0}\frac{e^x-e^{-x}}{\ln(1+\sin x)}$（截图题） | 2 | 2 |
| math-add-1802 | $\displaystyle\lim_{x\to0}\frac{e^{2x}-e^{-2x}}{\ln(1+\sin 3x)}$ | 4/3 | 3 |
| math-add-1803 | $\displaystyle\lim_{x\to0}\frac{\ln(1+\sin 2x)}{e^{3x}-1}$ | 2/3 | 2 |
| math-add-1804 | $\displaystyle\lim_{x\to0}\frac{e^{x}-1}{\ln(1+3x)}$ | 1/3 | 2 |
| math-add-1805 | $\displaystyle\lim_{x\to0}\frac{\ln(1+2x)}{\sin 5x}$ | 2/5 | 2 |
| math-add-1806 | $\displaystyle\lim_{x\to0}\frac{e^{2x}-1}{\tan 3x}$ | 2/3 | 2 |
| math-add-1807 | $\displaystyle\lim_{x\to0}\frac{e^{3x}-e^{x}}{\ln(1+\sin 2x)}$ | 1 | 3 |
| math-add-1808 | $\displaystyle\lim_{x\to0}\frac{\ln(1+\tan 2x)}{e^{4x}-1}$ | 1/2 | 2 |
| math-add-1809 | $\displaystyle\lim_{x\to0}\frac{\sin 3x-\sin x}{e^{2x}-1}$ | 1 | 3 |
| math-add-1810 | $\displaystyle\lim_{x\to0}\frac{e^{3x}-1}{\ln(1+\sin 4x)}$ | 3/4 | 2 |
| math-add-1811 | $\displaystyle\lim_{x\to0}\frac{\ln(1+\sin 4x)}{e^{2x}-e^{-2x}}$ | 1 | 2 |

每题都有：知识点、2 步等价无穷小解析、常见错误（特别标注系数/提公因式/嵌套代换易错点）、错因标签、修改方法。答案别名支持简单分数/小数（如 `1/2` 也可填 `0.5`，`3/4` 也可填 `0.75`，`2/5` 也可填 `0.4`）。

## 4. 验证

- `scripts/add-limit-similar-questions.py`：11/11 SymPy 极限验算通过；与旧库题干/ID 重复 0。
- `build-qbank.mjs`：**8449 题**（数学2424、英语1505、计算机2615、语文1905）；`build-question-tip-map.mjs`：matched 5884 / fallback 2565 / total 8449。
- `validate-qbank.mjs`：**8449/8449，schemaValid=true，0 errors**；题型：单选4716/多选928/判断1094/填空1711；`artifacts/qbank-validation-limit.log`。
- Vitest：**12 文件 66 项通过**（`artifacts/vitest-limit.log`）：题库总数 8449、数学总数 2424、函数章节 225 等断言同步通过。
- 主桌面 E2E：**34 步通过**（`artifacts/e2e-desktop-limit.log`）：初始 8449 → 最终 8452；极限 255 题；`math-01/math-09/math-12` 仍为前三题（新 `math-add-18xx` 排序不破坏题号断言）；数学 2424；画板审核自动过关等继续通过。
- v2 E2E：**12 步通过**（`artifacts/e2e-v2-limit.log`）。
- 手机 E2E：**23 步通过**（`artifacts/e2e-mobile-limit.log`）：8449 题、极限 255 题、四科 2424/1505/2615/1905；AI 单题 8449→8450→8449。
- 打包版冒烟：**PASS**（`artifacts/smoke-packaged-limit.log`）：approved 8449、数学难度1 141、25题入门卷、计算机难度3多选计分 score=3.9。
- APK：`versionCode 20054`、SW `r38`、`apksigner verify` 通过；APK 内 bank 8449/3.1.0/数学2424/极限255，`math-add-1801..1811` 11 道均存在。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,466,032 B | `D1B393D0D43B3D6F546AD319A611F06C6AB91CB4D50680E22ED9F68C806F533B` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20054**，SW r38） | 126,853,884 B | `C8486F0E1317A022F2B34EE58F19EE1AFE66F0196092406FAE4AAD93D3A91CC5` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r38） | 123,428,590 B | `6326E61483D26E3653A5C7DB445F1DB6ADF20C25BA64D9258F0DC4B99333C043` |

日志：`artifacts/build-qbank-limit.log`、`artifacts/build-question-tip-map-limit.log`、`artifacts/qbank-validation-limit.log`、`artifacts/vitest-limit.log`、`artifacts/e2e-desktop-limit.log`、`artifacts/e2e-v2-limit.log`、`artifacts/e2e-mobile-limit.log`、`artifacts/smoke-packaged-limit.log`。
