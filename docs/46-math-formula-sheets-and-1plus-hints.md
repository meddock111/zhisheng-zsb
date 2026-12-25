# 46 “1+□”配方逐题写清 + 7 章山东专升本高数公式速查长卡（2026-12-25）

> 用户指出的具体题：`lim_{x→∞}((x+3)/(x+2))^{3x}`，以及“先把底数改写成 `1+(a-b)/(x+b)`，再按 `(1+u)^{1/u}→e` 配指数”这类提示不够具体——到底怎么写出 `1+多少`，期间减什么、加什么？并且要求“不仅仅这两个，整个山东专升本的数学公式、小技巧都写进去”。

## 1. 先把“1+□”的配方写成算术步骤（不是只给 a/b/c 公式）

统一原理：对分式 $\frac{x+a}{x+b}$，分母是 $x+b$。把分子**先减去分母、再加上分母**（等价于“分母 + 余数”）：
$$x+a=(x+b)+(a-b),$$
所以
$$\frac{x+a}{x+b}=\frac{(x+b)+(a-b)}{x+b}=1+\frac{a-b}{x+b}.$$
其中余数 $a-b$ 就是“分子 $-$ 分母”；不是随便写，也不是把分母换掉。

**本题 math-45：** $\frac{x+3}{x+2}$ 的分母是 $x+2$，$x+3=(x+2)+1$（即 $3-2=1$），所以底数 $=1+\frac1{x+2}$。
令 $u=\frac1{x+2},v=3x$，先算 $uv=\frac{3x}{x+2}\to3$，原式 $=[(1+u)^{1/u}]^{uv}\to e^3$。

同类全部写清：

- `math-12`：$\frac{x+1}{x-2}$：$x+1=(x-2)+3$ → $1+\frac3{x-2}$，$u=\frac3{x-2},v=x$，$uv\to3$，答案 $e^3$。
- `math-37`：$\frac{x+3}{x+4}$：$x+3=(x+4)-1$ → $1+\frac{-1}{x+4}$，$u=\frac{-1}{x+4},v=x$，$uv\to-1$，答案 $e^{-1}$。
- `math-41`：$\frac{x+2}{x+1}$：$x+2=(x+1)+1$ → $1+\frac1{x+1}$，$u=\frac1{x+1},v=2x$，$uv\to2$，答案 $e^2$。
- `math-45`：$\frac{x+3}{x+2}$：$x+3=(x+2)+1$ → $1+\frac1{x+2}$，$u=\frac1{x+2},v=3x$，$uv\to3$，答案 $e^3$。
- `math-36/40/44`：底数本来就是 $1+3x$ / $1+x$，令 $u=3x$ / $x$，再乘指数 $v$：$uv$ 分别等于 $3/2/3$ → $e^3/e^2/e^3$。
- `math-38/42`（$\cos$ 型）：$\cos2x=1+(\cos2x-1)$，$\cos2x-1\sim-\frac{(2x)^2}{2}=-2x^2$；$\cos x-1\sim-\frac{x^2}{2}$；取对数后分别得 $e^{-2}$、$e^{-1/2}$。
- `math-39/43`（$1+\sin$ 型）：$u=\sin x\sim x$ 或 $u=\sin2x\sim2x$，$v=1/x$，$uv\to1/2$ → $e/e^2$。

### 修改范围与结果

- 新增 `scripts/refine-limit-hints.mjs`：把 **20 个母题模板 + 32 道变式 = 52 题** 的 `correctionAdvice`（面板里的“做题提醒”）与 `commonMistakes`（解析里的“常见错误”）从 general 的 `$a$`、`$b$`、`$c x$`、`a-b` 改为**本题实际数字**的步骤；包括上面的全部幂指型，以及连续性与待定常数 9 个模板（平方差、约去 $x\ne x_0$、根式系数 $1/2$、等价无穷小等）。
- 例如 `math-48` 现在显示：$\sin3x\sim3x$（不是 $\sin3\cdot x$），$\tan x\sim x$，所以比值 $3x/x=3$，$k=3$；`math-49` 写清 $\sqrt{1+2x}-1\sim\frac12(2x)=x$，也可有理化。
- 另外全量检查数学 `correctionAdvice + commonMistakes` 的 KaTeX：**6777 个公式 0 errors**。

## 2. 整个山东专升本高数：7 张“公式速查”长卡（`tip-math-294`…`300`）

新增脚本 `scripts/add-math-formula-sheets.mjs`，每章一张长卡（可搜索“公式速查”）：

| ID | 章节 | 覆盖内容（摘要） |
|---|---|---|
| `tip-math-294` | 函数、极限与连续 | 函数奇偶/周期、指数对数运算、两个重要极限与一般幂指极限、等价无穷小、连续/间断分类、闭区间定理、水平/垂直/斜渐近线、常用极限 |
| `tip-math-295` | 导数与微分 | 导数定义/切线法线、16 个基本导数表、和差积商/复合/反函数/参数/隐函数/对数求导、微分与高阶/莱布尼茨、Rolle/Lagrange/Cauchy/L'Hospital、单调极值凹凸拐点 |
| `tip-math-296` | 积分学 | 基本积分表 17 式、第一/二类换元、分部、三角代换、定积分性质/对称/周期、变限求导、反常积分、面积/体积/平均值/弧长 |
| `tip-math-297` | 常微分方程 | 可分离、齐次、一阶线性公式、可降阶、二阶常系数齐次（3 种特征根）、非齐次特解设型（多项式/三角函数） |
| `tip-math-298` | 空间解析几何与向量代数 | 向量模/方向余弦/点积/叉积/平行垂直、平面点法式一般式、直线对称式参数式、线线/线面/面面夹角、点线面距离、球面/柱面/椭球面/投影 |
| `tip-math-299` | 多元函数微积分 | 偏导/全微分、复合/隐函数求导、多元极值判别（$AC-B^2$）、条件极值、方向导数与梯度、二重积分直角/极坐标/对称性 |
| `tip-math-300` | 无穷级数 | 收敛必要条件、几何/p 级数、比较/比值/根值/积分判别、交错/绝对/条件收敛、幂级数收敛半径/端点、麦克劳林展开（$e^x,\sin x,\cos x,\ln(1+x),1/(1-x),(1+x)^\alpha$） |

- 数量：**428 条 = 数学 300 + 英语 36 + 计算机 40 + 语文 52**；数学 8 章计数更新为：函数极限 **132**、导数 **56**、积分 **32**、ODE **14**、空间 **15**、多元 **19**、级数 **16**、学习与应试 16；数学公式段 **3038**。validator `valid:true / 0 errors`。
- 每张卡也带 `mnemonic / example / caution`：例：`int xe^x dx` 分部、`y'+2y=e^{-x}` 一阶线性、`Σx^n/n` 收敛域等。

## 3. 提示面板：每题都附“📘 本章公式速查”

- `data/question-tip-map.json` 新增 `formulaTips: { "math|章节": "tip-math-294…" }` 7 条章节映射；原来的逐题强匹配 `tips` 保持 **3404/5030**（公式长卡不参与“单条最相关技巧”评分，避免抢走具体技巧）。
- 桌面 `QuestionPanel.vue` / 手机 `practiceTipPanelHtml`：打开 💡 小技巧后，主技巧卡下方新增可展开 `<details>`：
  - 桌面：`📘 本章公式速查：…`
  - 手机：`📘 本章公式速查：…`
  - 展开后显示该章完整公式表 + 速记 + 用法示例 + 适用条件/易错。
- 手机调试新增 `getQuestionFormulaTip(questionId)`；E2E 断言 7 个章节样本题分别映射 `tip-math-294`…`300`，且展开后显示“重要极限/等价无穷小”。

## 4. 验证

- `validate-study-tips`：**428 条 / 30 章 / 0 errors**；数学 300；函数极限章 132；数学公式段 3038。
- `validate-qbank`：5030 / 0 errors；数学 correctionAdvice+commonMistakes：**6777 个公式 KaTeX 0 failed**；118 题解析仍保留。
- Vitest：**10 文件 51 项通过**。
- 桌面主 E2E：**33 步通过**（math-01 打开小技巧 → 技巧卡例题/易错 → 展开“本章公式速查”，断言含重要极限/等价无穷小/连续与间断）。
- 桌面 v2 E2E：**12 步通过**（断言更新为 428 条 / 函数极限 132 条）。
- 手机 Edge E2E：**23 步通过**（428 条 / 132 条；7 个公式章节映射；展开公式速查看到重要极限/等价无穷小；其他旧流程全通）。
- 打包版冒烟通过（5030）；APK **20042** / SW **r26** 签名验证通过；APK/PWA 内确认 428 条技巧、7 张公式长卡、`formulaTips` 映射、`practice-tip-formula` UI 与 math-45/math-37 的具体提示。

## 5. 本轮产物

| 产物 | 大小 | SHA-256 |
|---|---:|---|
| `release/ZhiSheng-ZSB-Setup-2.0.0.exe` | 243,088,705 B | `EF6BEDE1F073D6F23C4E47D060D37DD992AF0A1FB5655680717D869DF9EF7C02` |
| `release/ZhiSheng-ZSB-2.0.0-Android.apk`（versionCode **20042**，SW r26） | 126,293,895 B | `BF7BFCA6361AC2BF5FC4CF8B0D5665A1653A3AB0A42E3E1A05856E7544D6B18F` |
| `release/ZhiSheng-Mobile-PWA-2.0.0.zip`（SW r26） | 122,874,377 B | `CE4AE9E4A3152BD186A1112CB3785E351F8F93388056C3D801CE73FD1AEBA4E3` |

日志：`artifacts/e2e-mobile-math-formulas.log`、`artifacts/e2e-desktop-math-formulas.log`、`artifacts/e2e-v2-math-formulas.log`、`artifacts/vitest-math-formulas.log`、`artifacts/study-tips-validation-428.json`、`artifacts/qbank-validation-limit-hints.log`、`artifacts/question-tip-map-build.log`、`artifacts/check-math-hints-katex.mjs`、`artifacts/apk-verify-math-formulas.log`、`artifacts/smoke-packaged-math-formulas.log`。
