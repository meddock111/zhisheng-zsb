# 25 等价无穷小扩充：新增 22 条（2026-12-24）

> **后续更新**：之后按“山东专升本高数一课程/速算结论”补了 30 条快速出数结论（`tip-math-240`…`269`），又按 79 集课程目录审计补了 18 条初等预备/证明题缺口（`tip-math-270`…`287`），现为 **416 条 / 数学 288 条**；见 [28-high-math-quick-results-2027.md](28-high-math-quick-results-2027.md)、[29-math-course-79-episode-audit.md](29-math-course-79-episode-audit.md)。

> 用户问：“等价替换就这么一点吗，我记得不止吧，你再给我找找看看”。
> 复查原库：`tip-math-001`…`010` 只有 10 条基础/一阶差，另外 011（何时能换）、047（无穷小的阶）、104（加减中不能随手换）、041（重要极限）、108（1^∞）、179（变限积分）等是使用规则；确实缺少常用的二阶、三阶、复合嵌套、系数/多倍角、x→+∞ 版本与高阶余项。本轮补 **22 条**。

## 1. 数量变化

| 项目 | 原 | 现在 |
|---|---:|---:|
| 总技巧 | 345 | **367** |
| 数学 | 217 | **239** |
| 英语 / 计算机 / 语文 | 36 / 40 / 52 | 36 / 40 / 52 |
| 数学“函数、极限与连续”章节 | 84 | **106** |
| 数学“极限与连续”category | 46 | **68** |
| 四科章节数 | 30 | 30 |

新增 ID：`tip-math-218` … `tip-math-239`，全部 `subject: math`、`chapter: 函数、极限与连续`、`category: 极限与连续`，仍 `source: original`、`verified: true`。

## 2. 常用等价无穷小总表（本轮补进卡片）

### 一阶（u→0）

| 等价 | 等价 |
|---|---|
| sin u ~ u | tan u ~ u |
| arcsin u ~ u | arctan u ~ u |
| e^u − 1 ~ u | a^u − 1 ~ u ln a（a>0, a≠1） |
| ln(1+u) ~ u | log_a(1+u) ~ u / ln a（a>0, a≠1） |
| (1+u)^α − 1 ~ αu（α≠0） | sin ku ~ ku（乘数 k 不平方） |
| ln(1+u+u²) ~ u（真数最低阶为 u，一阶） | — |

### 二阶（u→0）

| 等价 | 等价 |
|---|---|
| 1 − cos u ~ u²/2 | sec u − 1 ~ u²/2 |
| u − ln(1+u) ~ u²/2 | ln(1+u) − u ~ −u²/2 |
| e^u − 1 − u ~ u²/2 | a^u − 1 − u ln a ~ (ln a)²u²/2 |
| (1+u)^α − 1 − αu ~ α(α−1)u²/2 | √(1+u) − 1 − u/2 ~ −u²/8 |
| ln cos u ~ −u²/2 | 1 − cos^α u ~ αu²/2 |

### 三阶（u→0）

| 等价 | 等价 |
|---|---|
| u − sin u ~ u³/6 | tan u − u ~ u³/3 |
| arcsin u − u ~ u³/6 | u − arctan u ~ u³/3 |
| tan u − sin u ~ u³/2 | arcsin u − arctan u ~ u³/2 |
| tan u − arcsin u ~ u³/6 | arctan u − sin u ~ −u³/6 |

### 其它高频（u→0 或换元）

| 等价 | 备注 |
|---|---|
| (1+u)^(1/u) − e ~ −e·u/2 | 先取对数：ln(1+u)/u = 1 − u/2 + … |
| (1+u)^u − 1 ~ u² | 幂指函数，e^{u ln(1+u)} − 1 |
| sin u(1 − cos u) ~ u³/2 | 拆分多因子 |
| 1 − cos(1 − cos u) ~ u⁴/8 | 复合嵌套，阶数相加/相乘 |
| sin(sin u) ~ u | 内层趋 0 整体当 u |
| √(1+u) − √(1−u) ~ u | 分子有理化或展开 |
| √(1+u²) − 1 ~ u²/2 | 根号内 u² 是二阶小量 |
| ln(1+u) − u + u²/2 ~ u³/3 | 三阶余项 |
| e^u − 1 − u − u²/2 ~ u³/6 | 三阶余项 |
| cos u − 1 + u²/2 ~ u⁴/24 | 四阶余项 |
| sin u − u + u³/6 ~ u⁵/120 | 五阶余项 |
| x→+∞：sin(1/x) ~ 1/x，ln(1+1/x) ~ 1/x，e^{1/x}−1 ~ 1/x | 令 t=1/x→0 套表 |
| x→+∞：√(x²+1) − x ~ 1/(2x)，(1+1/x)^x − e ~ −e/(2x) | 根式有理化/取对数 |

> 通式 `1 − cos^α u ~ αu²/2`、`(1+u)^α − 1 − αu ~ α(α−1)u²/2` 是 α 为常数时成立；α=1 等退化情形要往更高阶看。

> **分类勘误**：`ln(1+u+u²) ~ u` 的阶是**一阶**（最低阶项是 u），不是二阶；此前把它写在“二阶”清单里是**归类错误**，公式本身没错。它在 `tip-math-225` 里与二阶的 `ln cos u ~ −u²/2` 放在同一张“主部”卡中，卡片的 mnemonic 已说明“cos 的差是二次，x+x² 是一次”。

## 3. 新增的 22 张卡（按 ID）

- `tip-math-218` 常用等价无穷小·一阶速查
- `tip-math-219` 常用等价无穷小·二阶速查
- `tip-math-220` 常用等价无穷小·三阶速查
- `tip-math-221` arcsin x−x 与 x−arctan x 的三阶差
- `tip-math-222` e^x−1−x 与 ln(1+x)−x 的二阶差
- `tip-math-223` (1+x)^α 的二阶余项
- `tip-math-224` sec x−1 与 1−cos^α x 的二阶等价
- `tip-math-225` ln cos x 与 ln(1+x+x²) 的主部
- `tip-math-226` a^x−1−x ln a 的二阶余项
- `tip-math-227` (1+x)^(1/x)−e 的等价
- `tip-math-228` tan x−arcsin x 与 arctan x−sin x
- `tip-math-229` 根式：(1+x) 开 n 次方减 1
- `tip-math-230` 复合嵌套：内层趋零时整体当 u
- `tip-math-231` (1+x)^x−1 与 sin x(1−cos x)
- `tip-math-232` 乘积型：几个等价因子各自换
- `tip-math-233` x→+∞ 时的等价小量：令 t=1/x
- `tip-math-234` 等价替换还是泰勒展开：怎么选
- `tip-math-235` 带系数与多倍角的等价：别漏 k 和 k²
- `tip-math-236` 四阶余项：cos x 与 sin x 减到二阶/三阶
- `tip-math-237` 三阶余项：ln(1+x) 与 e^x 减到二阶
- `tip-math-238` 复合嵌套的高阶例：1−cos(1−cos x)
- `tip-math-239` 根式差：√(1+x)−√(1−x) 与 √(1+x²)−1

## 4. 共享规则

- 乘除因子直接换；和差先看主项是否抵消（`tan x−sin x` 都换 x 得 0 是错的）。
- 主项抵消就提公因式或展开到同阶：`u−sin u ~ u³/6`，`u−ln(1+u) ~ u²/2` 等。
- 先判阶（一阶/二阶/三阶），再选表；注意“谁减谁”的符号与 k²/系数。

## 5. 校验（已执行）

| 检查 | 结果 |
|---|---|
| `node scripts/validate-study-tips.mjs` | **valid: true, total 367, errors: []**；数学 239 / 英语 36 / 计算机 40 / 语文 52；schema 通过；ID 连续、标题唯一；30 章全部有卡 |
| KaTeX | 数学 239 条共 **2102 段**公式解析通过（上一轮 1900 段） |
| SymPy 数值/级数核验 | `artifacts/equiv-expansion-verification.json`：**45 checks, 0 failed**（`artifacts/verify-equiv-expansion.py` 用 `.venv` 的 SymPy 1.14）；覆盖一阶/二阶/三阶、高阶余项与若干极限值（如 `(sin2x·ln(1+3x))/(1−cos x) → 12`、`(1−cos3x)/(x sin2x) → 9/4`） |
| 手机 Edge E2E | **23 步通过**，更新断言为 367 条 / 106 条“函数、极限与连续” |
| 桌面 v2 E2E | **12 步通过**，更新断言为 367 条 / 30 章 / 106 条 |
| Vitest | 47 项通过（桌面 E2E 前一次回归）；打包版冒烟通过（2130 题） |

## 6. 本轮产物（重新打包）

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 242,556,765 B | `DF1DE96C782534B9D6CCA845DEC741F28940817724F1531BD2FBEB989297A227` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20022**） | 125,077,181 B | `1C012843756F3CAEE13B8E27E2D348688EC1A1EEF92CCF424E315E690326635D` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip` | 121,639,531 B | `6C1523BC2197AC4C08A77A7093BD6160E2824A38D673E370EB4C381FA671763B` |

日志：`artifacts/tips-equiv-expansion.log`、`artifacts/study-tips-equiv-validation.json`、`artifacts/equiv-expansion-verification.json`、`artifacts/e2e-mobile-equiv.log`、`artifacts/e2e-v2-equiv.log`、`artifacts/desktop-package-equiv.log`、`artifacts/gradle-mobile-equiv.log`、`artifacts/apk-verify-mobile-equiv.log`、`artifacts/smoke-packaged-equiv.log`。

## 7. 仍未对齐（与上一轮相同）

桌面完整画板高级功能（压感/高亮、形状/坐标轴编辑、文字/LaTeX、图片/截图、套索、缩放、PDF 导出、按题绑定、掌托误触过滤）；桌面 SQLite 快照与手机 JSON 快照互操作。协作白板仍是整板 last-write-wins 的嘉宾客户端。
