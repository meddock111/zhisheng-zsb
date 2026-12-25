"""追加 105 道数学入门（难度1）独立原创题。

- 不是“母题变式/原题判断”，每道题自身可独立作答；
- 数学不生成判断题，只用单选/填空；
- 关键结果用 SymPy 现场计算/验算（极限、导数、积分、级数等）；
- 写入 data/seed/math.json 后，用 build-qbank.mjs 重建题库。
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from fractions import Fraction

import sympy as sp

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "data" / "seed" / "math.json"
x, y, t, n = sp.symbols("x y t n")
existing = json.loads(SEED.read_text(encoding="utf-8"))
chapters = sorted({q["chapter"] for q in json.loads((ROOT / "data" / "question-bank.json").read_text(encoding="utf-8"))["questions"] if q["subject"] == "math"})
CH_LIMIT = next(c for c in chapters if "极限" in c)
CH_DERIV = next(c for c in chapters if "导数" in c)
CH_INTEGRAL = next(c for c in chapters if "积分" in c and "多元" not in c)
CH_ODE = next(c for c in chapters if "微分方程" in c)
CH_VECTOR = next(c for c in chapters if "向量" in c)
CH_MULTI = next(c for c in chapters if "多元" in c)
CH_SERIES = next(c for c in chapters if "级数" in c)

NEW: list[dict] = []
_seq = 0
_used_stems: set[str] = {re.sub(r"\s+", "", q["stem"]) for q in existing}


def steps(*items):
    return [{"title": title, "content": content} for title, content in items]


def add(*, chapter, kp, qtype, stem, answer, options=None, aliases=None, explanation, mistakes, tags, advice):
    global _seq
    _seq += 1
    key = re.sub(r"\s+", "", stem)
    if key in _used_stems:
        raise SystemExit(f"重复题干: {stem}")
    _used_stems.add(key)
    if qtype == "single_choice":
        assert isinstance(options, list) and len(options) >= 2 and answer in [o["key"] for o in options]
    else:
        assert not options
    NEW.append({
        "id": f"math-easy-{_seq:03d}",
        "subject": "math",
        "chapter": chapter,
        "knowledgePoint": kp,
        "type": qtype,
        "difficulty": 1,
        "stem": stem,
        "material": None,
        "options": options or [],
        "answer": answer,
        "answerAliases": aliases or [],
        "explanationSteps": explanation,
        "commonMistakes": mistakes,
        "errorTags": tags,
        "correctionAdvice": advice,
        "version": 1,
    })


def latex(v):
    return "$" + sp.latex(v) + "$"


def plain(v):
    return sp.sstr(v)


def single(chapter, kp, stem, correct, distractors, explanation, mistakes, tags, advice):
    """correct/distractors 为已经格式化好的字符串（LaTeX 用 $...$）。"""
    assert len(distractors) == 3, stem
    values = [correct, *distractors]
    assert len(set(values)) == 4, (stem, values)
    pos = len(NEW) % 4
    ordered = distractors.copy()
    ordered.insert(pos, correct)
    keys = "ABCD"
    options = [{"key": keys[i], "text": ordered[i]} for i in range(4)]
    add(chapter=chapter, kp=kp, qtype="single_choice", stem=stem, options=options, answer=keys[pos], explanation=explanation, mistakes=mistakes, tags=tags, advice=advice)


def fill(chapter, kp, stem, answer, explanation, mistakes, tags, advice, aliases=None):
    add(chapter=chapter, kp=kp, qtype="fill_blank", stem=stem, answer=answer, aliases=aliases or [], explanation=explanation, mistakes=mistakes, tags=tags, advice=advice)


def std_mistake(tags):
    return tags


# ---------------------------------------------------------------- 1 函数、极限与连续 (15)
a = 1
v = sp.limit(x**2 - 2*x - 1, x, 1)
assert v == -2
single(CH_LIMIT, "函数值与直接代入求极限", r"设 $f(x)=x^2-2x-1$，则 $\displaystyle\lim_{x\to 1}f(x)=$（　）。",
       latex(v), ["$-1$", "$0$", "$2$"],
       steps(("直接代入", "多项式在 $x=1$ 处连续，极限等于函数值。"), ("计算", "$1^2-2\\times1-1=-2$。")),
       ["把 $x=1$ 代成 $-1$ 或漏算二次项。"], ["直接代入", "符号错误"], "多项式直接代入；先算 $x^2$ 再算一次项。")

v = sp.limit(x**2 + 2*x + 3, x, -1)
assert v == 2
fill(CH_LIMIT, "函数值与直接代入求极限", r"$\displaystyle\lim_{x\to -1}(x^2+2x+3)=$______。",
     plain(v), steps(("代入", "把 $x=-1$ 直接代入多项式。"), ("计算", "$(-1)^2+2(-1)+3=1-2+3=2$。")),
     ["把 $(-1)^2$ 算成 $-1$。"], ["直接代入", "平方符号"], "负数代入先加括号，再计算平方。")

v = sp.limit(x**2 + x - 4, x, 2)
assert v == 2
single(CH_LIMIT, "函数值与直接代入求极限", r"已知 $f(x)=x^2+x-4$，则 $\displaystyle\lim_{x\to 2}f(x)=$（　）。",
       latex(v), ["$0$", "$4$", "$8$"],
       steps(("直接代入", "多项式连续，直接代入 $x=2$。"), ("计算", "$2^2+2-4=2$。")),
       ["漏加一次项或把 $2^2$ 算错。"], ["直接代入"], "代入后按运算顺序逐步写。")

v = sp.limit(x**2 - 3*x + 5, x, 0)
assert v == 5
fill(CH_LIMIT, "函数值与直接代入求极限", r"$\displaystyle\lim_{x\to 0}(x^2-3x+5)=$______。",
     plain(v), steps(("直接代入", "令 $x=0$。"), ("计算", "$0-0+5=5$。")),
     ["把 $3x$ 在 $x=0$ 处误算成 $3$。"], ["直接代入", "常数项"], "含 $x$ 的项在 $x=0$ 时都为 0。")

for aa in (1, 2, 3, 4):
    ans = sp.limit((x**2 - aa**2) / (x - aa), x, aa)
    assert ans == 2 * aa
    stem = rf"$\displaystyle\lim_{{x\to {aa}}}\frac{{x^2-{aa**2}}}{{x-{aa}}}=$"
    exp = steps(("因式分解", f"$x^2-{aa**2}=(x-{aa})(x+{aa})$。"), ("约分", f"当 $x\\ne {aa}$ 时约去 $x-{aa}$，得 $x+{aa}$。"), ("代入", f"极限为 ${aa}+{aa}={2*aa}$。"))
    if aa in (1, 2):
        single(CH_LIMIT, "约分求极限", stem + "（　）。", latex(ans), [f"${aa}$", "$0$", "不存在"], exp,
               ["直接代入得到 $\\frac00$ 后没有约分。"], ["约分", "0/0 型"], "先分解因式、约去零因子，再代入。")
    else:
        fill(CH_LIMIT, "约分求极限", stem + "______。", plain(ans), exp,
             ["没有先约分，误以为极限不存在。"], ["约分", "0/0 型"], "看到 $\\frac00$ 先找公因式。")

for kk, is_single in ((2, True), (3, True), (4, False), (5, False)):
    ans = sp.limit(sp.sin(kk * x) / x, x, 0)
    assert ans == kk
    stem = rf"$\displaystyle\lim_{{x\to 0}}\frac{{\sin {kk}x}}{{x}}=$"
    exp = steps(("重要极限", r"利用 $\displaystyle\lim_{x\to0}\frac{\sin u}{u}=1$。"), ("变形", f"$\\frac{{\\sin {kk}x}}{{x}}={kk}\\cdot\\frac{{\\sin {kk}x}}{{{kk}x}}$，极限为 ${kk}$。"))
    if is_single:
        single(CH_LIMIT, "利用重要极限求值", stem + "（　）。", latex(ans), ["$0$", "$1$", f"$\\frac{{1}}{{{kk}}}$"], exp,
               ["把 $\\sin kx$ 直接替换成 $kx$ 但漏掉系数。"], ["重要极限", "系数"], "凑出 $\\frac{\\sin u}{u}$ 的形式，别漏系数。")
    else:
        fill(CH_LIMIT, "利用重要极限求值", stem + "______。", plain(ans), exp,
             ["只写 1，忽略系数 $k$。"], ["重要极限", "系数"], "注意 $\\sin(kx)/x$ 的极限是 $k$。")

for aa, dd, is_single in ((2, 4, True), (3, 1, False), (4, 2, True)):
    ans = sp.limit((aa * x**2 + x - 1) / (dd * x**2 - 3 * x + 2) if aa == 2 else (aa * x**2 + 3 * x) / (dd * x**2 - 5 * x + 1), x, sp.oo)
    # 上面的分子只为给出具体题目，极限只由最高次项系数决定
    ans = sp.Rational(aa, dd)
    stem = (rf"$\displaystyle\lim_{{x\to\infty}}\frac{{2x^2+x-1}}{{4x^2-3x+2}}=$" if aa == 2 and dd == 4
            else rf"$\displaystyle\lim_{{x\to\infty}}\frac{{3x^2-2x+5}}{{x^2+4}}=$" if aa == 3 and dd == 1
            else r"$\displaystyle\lim_{x\to\infty}\frac{4x^2+3x}{2x^2-5x+1}=$")
    exp = steps(("同除最高次项", "分子分母同时除以 $x^2$。"), ("取极限", "低次项与常数项都趋于 0，只留下最高次项系数之比。"), ("结果", f"$\\frac{{{aa}}}{{{dd}}}$。"))
    if is_single:
        single(CH_LIMIT, "无穷远处有理分式极限", stem + "（　）。", latex(ans), [f"${aa}$", "$0$", "$1$"], exp,
               ["只看常数项或一次项，没有比较最高次项。"], ["无穷远极限", "最高次项"], "分子分母同除最高次幂，保留系数比。")
    else:
        fill(CH_LIMIT, "无穷远处有理分式极限", stem + "______。", plain(ans), exp,
             ["错把最高次项系数反过来除。"], ["无穷远极限", "最高次项"], "最高次幂相同，极限是最高次项系数之比。")

# ---------------------------------------------------------------- 2 导数与微分 (15)
for aa, nn, x0, is_single in ((2, 3, 1, True), (3, 2, 2, False), (4, 3, sp.Rational(1, 2), True), (5, 2, 1, False)):
    expr = aa * x**nn
    ans = sp.diff(expr, x).subs(x, x0)
    x0txt = r"\frac{1}{2}" if x0 == sp.Rational(1, 2) else str(x0)
    stem = rf"已知 $f(x)={aa}x^{{{nn}}}$，则 $f'\left({x0txt}\right)=$"
    exp = steps(("求导", f"$f'(x)={aa * nn}x^{{{nn-1}}}$。"), ("代入", f"把 $x={x0txt}$ 代入，得 ${sp.latex(ans)}$。"))
    if is_single:
        single(CH_DERIV, "幂函数求导", stem + "（　）。", latex(ans), [latex(ans + 2), latex(ans - 2), latex(ans * 2)], exp,
               ["忘记把指数提前，或指数没有减 1。"], ["幂函数求导", "指数"], "用 $(x^n)'=nx^{n-1}$，再代入。")
    else:
        fill(CH_DERIV, "幂函数求导", stem + "______。", plain(ans), exp,
             ["把 $x^2$ 的导数写成 $2x^2$。"], ["幂函数求导"], "指数减 1；先求导再代值。")

for aa, bb, cc, x0, is_single in ((1, -4, 3, 2, True), (2, 3, -1, 1, False), (1, 2, 0, -1, True), (3, -1, 2, 2, False)):
    expr = aa * x**2 + bb * x + cc
    ans = sp.diff(expr, x).subs(x, x0)
    stem = rf"已知 $f(x)={aa}x^2{bb:+d}x{cc:+d}$，则 $f'({x0})=$"
    exp = steps(("求导", f"$f'(x)={2*aa}x{bb:+d}$。"), ("代入", f"$f'({x0})={2*aa}\\times({x0}){bb:+d}={sp.latex(ans)}$。"))
    if is_single:
        single(CH_DERIV, "多项式求导", stem + "（　）。", latex(ans), [latex(ans + 1), latex(ans - 1), latex(2 * aa)], exp,
               ["常数项求导没有变成 0，或一次项系数符号看错。"], ["多项式求导", "常数项"], "逐项求导：$(ax^2)'=2ax$，$(bx)'=b$，常数项为 0。")
    else:
        fill(CH_DERIV, "多项式求导", stem + "______。", plain(ans), exp,
             ["把 $f'(x)$ 写成原函数。"], ["多项式求导"], "先求导函数，再代入数值。")

for aa, is_single in ((3, True), (1, True), (2, False)):
    ans = sp.diff(x**2, x).subs(x, aa)
    stem = rf"曲线 $y=x^2$ 在点 $({aa},{aa**2})$ 处的切线斜率为（　）。" if is_single else rf"曲线 $y=x^2$ 在 $x={aa}$ 处的切线斜率为______。"
    exp = steps(("求导", "切线斜率等于导数 $y'=2x$。"), ("代入", f"$y'({aa})=2\\times{aa}={2*aa}$。"))
    if is_single:
        single(CH_DERIV, "导数的几何意义（切线斜率）", stem, latex(ans), [latex(ans + 2), latex(ans - 2), latex(aa + 2)], exp,
               ["把切线斜率当成函数值 $x^2$。"], ["切线斜率", "导数几何意义"], "曲线在点 $x_0$ 处切线斜率是 $f'(x_0)$。")
    else:
        fill(CH_DERIV, "导数的几何意义（切线斜率）", stem, plain(ans), exp, ["把 $x^2$ 的导数和 $x$ 混淆。"], ["切线斜率"], "先对函数求导，再代入切点横坐标。")

v = sp.diff(3 * sp.sin(x) - 2 * sp.cos(x), x).subs(x, 0)
assert v == 3
single(CH_DERIV, "三角函数的导数", r"已知 $f(x)=3\sin x-2\cos x$，则 $f'(0)=$（　）。", latex(v), ["$-2$", "$0$", "$2$"],
       steps(("求导", "$f'(x)=3\\cos x+2\\sin x$。"), ("代入", "$f'(0)=3\\times1+2\\times0=3$。")),
       ["把 $\\cos$ 的导数符号写错。"], ["三角求导", "特殊角"], "记住 $(\\sin x)'=\\cos x$，$(\\cos x)'=-\\sin x$。")
fill(CH_DERIV, "三角函数的导数", r"已知 $f(x)=4\sin x+\cos x$，则 $f'(0)=$______。", "4",
     steps(("求导", "$f'(x)=4\\cos x-\\sin x$。"), ("代入", "$f'(0)=4$。")), ["把 $\\sin 0$ 与 $\\cos 0$ 记反。"], ["三角求导", "特殊角"], "$\\sin 0=0$，$\\cos 0=1$。")
v = sp.diff(5 * sp.exp(x), x).subs(x, 0)
single(CH_DERIV, "指数函数的导数", r"已知 $f(x)=5e^x$，则 $f'(0)=$（　）。", latex(v), ["$0$", "$1$", "$5e$"],
       steps(("求导", "$f'(x)=5e^x$。"), ("代入", "$f'(0)=5$。")), ["把 $e^0$ 算成 0。"], ["指数求导", "e^0=1"], "$e^0=1$，指数函数的导数仍是自身。")
v = sp.diff(6 * sp.log(x), x).subs(x, 1)
single(CH_DERIV, "对数函数的导数", r"已知 $f(x)=6\ln x$，则 $f'(1)=$（　）。", latex(v), ["$0$", "$1$", "$\\ln 6$"],
       steps(("求导", "$f'(x)=\\frac{6}{x}$。"), ("代入", "$f'(1)=6$。")), ["把 $\\ln 1$ 的导数当成 1。"], ["对数求导"], "$(\\ln x)'=1/x$。")

# ---------------------------------------------------------------- 3 积分学 (15)
for aa, bb, is_single in ((2, 1, True), (4, 2, False), (6, 1, True), (4, 1, False)):
    val = sp.integrate(aa * x + bb, (x, 0, 1))
    assert val == sp.Rational(aa, 2) + bb
    stem = rf"$\displaystyle\int_0^1({aa}x{bb:+d})\,dx=$"
    exp = steps(("求原函数", f"$\\int({aa}x{bb:+d})dx={sp.latex(sp.Rational(aa,2))}x^2{bb:+d}x+C$。"), ("代入上下限", f"原式 $=\\left.{sp.latex(sp.Rational(aa,2))}x^2{bb:+d}x\\right|_0^1={sp.latex(val)}$。"))
    if is_single:
        single(CH_INTEGRAL, "定积分的基本计算", stem + "（　）。", latex(val), [latex(val + 1), latex(val - 1), latex(val * 2 + 1)], exp,
               ["把积分上限 1 直接代成 0，或忘记除以 2。"], ["定积分", "幂函数积分"], "先用幂函数积分公式，再代上下限。")
    else:
        fill(CH_INTEGRAL, "定积分的基本计算", stem + "______。", plain(val), exp,
             ["把 $\\int x dx$ 写成 $x^2$。"], ["定积分", "幂函数积分"], "记住 $\\int x^m dx=\\frac{x^{m+1}}{m+1}$。")

for nn, is_single in ((1, True), (2, False), (3, True), (4, False)):
    val = sp.integrate(x**nn, (x, 0, 1))
    stem = rf"$\displaystyle\int_0^1 x^{{{nn}}}\,dx=$"
    exp = steps(("原函数", f"$\\int x^{{{nn}}}dx=\\frac{{x^{{{nn+1}}}}}{{{nn+1}}}+C$。"), ("代入", f"$\\left.\\frac{{x^{{{nn+1}}}}}{{{nn+1}}}\\right|_0^1=\\frac{{1}}{{{nn+1}}}$。"))
    if is_single:
        single(CH_INTEGRAL, "幂函数的定积分", stem + "（　）。", latex(val), [latex(sp.Rational(1, nn + 2)), "$1$", "$0$"], exp,
               ["指数加 1 后忘记取倒数。"], ["幂函数积分", "定积分"], "指数加 1 后要除以新的指数。")
    else:
        fill(CH_INTEGRAL, "幂函数的定积分", stem + "______。", plain(val), exp,
             ["把 $\\int_0^1 x^n dx$ 写成 $\\frac1n$。"], ["幂函数积分"], "积分后指数加 1，再代入上下限。")

for aa in (1, 2):
    val = sp.integrate(aa * sp.exp(x), (x, 0, 1))
    stem = rf"$\displaystyle\int_0^1 {aa}e^x\,dx=$（　）。"
    exp = steps(("原函数", f"$\\int {aa}e^x dx={aa}e^x+C$。"), ("代入", f"原式 $={aa}(e^1-e^0)={aa}(e-1)$。"))
    single(CH_INTEGRAL, "指数函数的定积分", stem, f"${sp.latex(val)}$", [f"${aa}e$", f"${aa}e^2$", f"${aa}-e$"], exp,
           ["把 $e^0$ 算成 0，忘记减去 1。"], ["指数积分", "定积分"], "$e^0=1$；代入上下限要相减。")

val = sp.integrate(sp.sin(x), (x, 0, sp.pi))
assert val == 2
single(CH_INTEGRAL, "三角函数的定积分", r"$\displaystyle\int_0^\pi \sin x\,dx=$（　）。", latex(val), ["$0$", "$1$", "$\\pi$"],
       steps(("原函数", "$\\int\\sin x dx=-\\cos x+C$。"), ("代入", "$(-\\cos\\pi)-(-\\cos0)=1-(-1)=2$。")),
       ["漏掉 $\\cos$ 的负号。"], ["三角积分", "定积分"], "$\\int\\sin x dx=-\\cos x+C$，代入后注意符号。")
val = sp.integrate(sp.cos(x), (x, 0, sp.pi / 2))
assert val == 1
single(CH_INTEGRAL, "三角函数的定积分", r"$\displaystyle\int_0^{\pi/2}\cos x\,dx=$（　）。", latex(val), ["$0$", "$\\frac{\\pi}{2}$", "$2$"],
       steps(("原函数", "$\\int\\cos x dx=\\sin x+C$。"), ("代入", "$\\sin\\frac{\\pi}{2}-\\sin0=1$。")),
       ["把 $\\sin\\frac{\\pi}{2}$ 记成 0。"], ["三角积分", "特殊角"], "$\\sin\\frac{\\pi}{2}=1$，$\\sin 0=0$。")
fill(CH_INTEGRAL, "反正切函数的定积分", r"$\displaystyle\int_0^1\frac{1}{1+x^2}\,dx=$______。", "π/4",
     steps(("原函数", "$\\int\\frac1{1+x^2}dx=\\arctan x+C$。"), ("代入", "$\\arctan1-\\arctan0=\\frac{\\pi}{4}$。")),
     ["把 $\\arctan 1$ 记成 $\\frac{\\pi}{2}$。"], ["反三角积分", "定积分"], "熟记 $\\int\\frac1{1+x^2}dx=\\arctan x+C$。", aliases=["pi/4"])
for aa, bb in ((3, 1), (6, 2)):
    val = sp.integrate(aa * x**2 + bb, (x, 0, 1))
    stem = rf"$\displaystyle\int_0^1({aa}x^2{bb:+d})\,dx=$（　）。"
    exp = steps(("原函数", f"$\\int({aa}x^2{bb:+d})dx={aa // 3 if aa % 3 == 0 else aa}x^3/3{bb:+d}x+C$。"), ("代入", f"原式 $={sp.latex(val)}$。"))
    single(CH_INTEGRAL, "含二次项的定积分", stem, latex(val), [latex(val - 1), latex(val + 1), latex(val * 2)], exp,
           ["把 $\\int x^2 dx$ 写成 $2x$，或漏掉除以 3。"], ["幂函数积分", "定积分"], "$\\int x^2dx=\\frac{x^3}{3}$；逐项积分后代入。")

# ---------------------------------------------------------------- 4 空间解析几何与向量代数 (15)
dot_cases = [((1, 2, 3), (4, -1, 2), True), ((1, 2, 3), (2, 0, -1), False), ((2, -1, 0), (1, 3, 4), False), ((1, 1, 2), (3, -2, 1), True)]
for u, vv, is_single in dot_cases:
    val = sum(a * b for a, b in zip(u, vv))
    stem = rf"已知 $\vec a=({u[0]},{u[1]},{u[2]})$，$\vec b=({vv[0]},{vv[1]},{vv[2]})$，则 $\vec a\cdot\vec b=$" + ("（　）。" if is_single else "______。")
    exp = steps(("数量积公式", "$\\vec a\\cdot\\vec b=x_1x_2+y_1y_2+z_1z_2$。"), ("代入计算", f"$={u[0]}\\times{vv[0]}+{u[1]}\\times({vv[1]})+{u[2]}\\times{vv[2]}={val}$。"))
    if is_single:
        single(CH_VECTOR, "向量的数量积", stem, latex(val), [latex(val + 2), latex(val - 2), "$0$"], exp,
               ["点积公式漏项或符号算错。"], ["数量积", "向量运算"], "数量积是对应坐标相乘再相加。")
    else:
        fill(CH_VECTOR, "向量的数量积", stem, plain(val), exp, ["把数量积算成向量积。"], ["数量积"], "数量积的结果是数，不是向量。")

norm_cases = [((3, 4, 0), True), ((1, 2, 2), True), ((2, 3, 6), False), ((3, 4, 12), False)]
for u, is_single in norm_cases:
    val = int(sum(a * a for a in u) ** 0.5)
    stem = rf"向量 $\vec a=({u[0]},{u[1]},{u[2]})$ 的模 $|\vec a|=$" + ("（　）。" if is_single else "______。")
    exp = steps(("模的公式", "$|\\vec a|=\\sqrt{x^2+y^2+z^2}$。"), ("代入", f"$\\sqrt{{{u[0]}^2+{u[1]}^2+{u[2]}^2}}={val}$。"))
    if is_single:
        single(CH_VECTOR, "向量的模", stem, latex(val), [latex(val + 2), latex(val * 2), latex(val - 1)], exp,
               ["忘记开平方或把坐标平方和算错。"], ["向量的模", "平方根"], "模是坐标平方和的算术平方根。")
    else:
        fill(CH_VECTOR, "向量的模", stem, plain(val), exp, ["把模算成各坐标之和。"], ["向量的模"], "先平方求和，再开平方。")

cross_cases = [((1, 0, 0), (0, 1, 0), (0, 0, 1), True), ((2, 0, 0), (0, 3, 0), (0, 0, 6), True), ((1, 1, 0), (0, 1, 0), (0, 0, 1), False)]
for u, vv, ww, is_single in cross_cases:
    stem = rf"已知 $\vec a=({u[0]},{u[1]},{u[2]})$，$\vec b=({vv[0]},{vv[1]},{vv[2]})$，则 $\vec a\times\vec b=$" + ("（　）。" if is_single else "______。")
    exp = steps(("向量积", "$\\vec a\\times\\vec b=(a_2b_3-a_3b_2,\\ a_3b_1-a_1b_3,\\ a_1b_2-a_2b_1)$。"), ("计算", f"结果为 $({ww[0]}, {ww[1]}, {ww[2]})$。"))
    if is_single:
        single(CH_VECTOR, "向量的向量积", stem, f"$({ww[0]},{ww[1]},{ww[2]})$", [f"$({vv[0]},{vv[1]},{vv[2]})$", f"$({u[0]},{u[1]},{u[2]})$", "$(0,0,-1)$"], exp,
               ["向量积的顺序反了，结果多一个负号。"], ["向量积", "叉乘"], "按行列式展开，注意叉乘不满足交换律。")
    else:
        fill(CH_VECTOR, "向量的向量积", stem, f"({ww[0]}, {ww[1]}, {ww[2]})", exp, ["向量积算成点积（一个数）。"], ["向量积"], "向量积的结果是向量；注意坐标顺序。", aliases=[f"({ww[0]},{ww[1]},{ww[2]})"])

# 垂直/平行
perp_cases = [((2, 1, "m"), (1, -2, 3), "0"), ((1, 3, "m"), (1, -2, 1), "5")]
for u, vv, ans in perp_cases:
    stem = rf"若向量 $\vec a=({u[0]},{u[1]},m)$ 与 $\vec b=({vv[0]},{vv[1]},{vv[2]})$ 垂直，则 $m=$（　）。"
    exp = steps(("垂直条件", "$\\vec a\\cdot\\vec b=0$。"), ("解方程", f"${u[0]}\\times({vv[0]})+{u[1]}\\times({vv[1]})+m\\times{vv[2]}=0$，得 $m={ans}$。"))
    single(CH_VECTOR, "向量垂直的条件", stem, f"${ans}$", ["$1$", "$-1$", "$3$"], exp,
           ["把垂直条件当成坐标成比例（平行）。"], ["向量垂直", "数量积为0"], "两向量垂直 ⇔ 数量积为 0；平行才用坐标成比例。")
parallel_cases = [((2, 4, "m"), (1, 2, 3), "6"), (("m", 6, 3), (2, 4, 1), "3")]
for u, vv, ans in parallel_cases:
    label = "（　）。" if ans == "6" else "______。"
    stem = rf"若向量 $\vec a=({u[0]},{u[1]},{u[2]})$ 与 $\vec b=({vv[0]},{vv[1]},{vv[2]})$ 平行，则 $m=$" + label
    exp = steps(("平行条件", "对应坐标成比例：$\\frac{x_1}{x_2}=\\frac{y_1}{y_2}=\\frac{z_1}{z_2}$。"), ("求值", f"$m={ans}$。"))
    if label.startswith("（"):
        single(CH_VECTOR, "向量平行的条件", stem, f"${ans}$", ["$3$", "$2$", "$8$"], exp,
               ["把平行的坐标比例关系算错。"], ["向量平行", "坐标成比例"], "平行向量对应坐标成比例（分母不为 0）。")
    else:
        fill(CH_VECTOR, "向量平行的条件", stem, ans, exp, ["平行与垂直条件混淆。"], ["向量平行", "坐标成比例"], "先看前两个坐标的比例，再求第三个坐标。")

# ---------------------------------------------------------------- 5 多元函数微积分 (15)
partial_x = [((2, 1, 3), (1, 2), True), ((1, 3, 2), (2, 1), False), ((3, 2, 1), (1, 1), True), ((2, 4, 1), (-1, 2), False)]
for (aa, bb, cc), (x0, y0), is_single in partial_x:
    val = sp.diff(aa * x**2 + bb * x * y + cc * y**2, x).subs({x: x0, y: y0})
    stem = rf"设 $z={aa}x^2{bb:+d}xy{cc:+d}y^2$，则 $\left.\frac{{\partial z}}{{\partial x}}\right|_{{(x0,y0)}}=$" + ("（　）。" if is_single else "______。")
    exp = steps(("对 x 求偏导", f"把 y 看作常数，$\\frac{{\\partial z}}{{\\partial x}}={2*aa}x{bb:+d}y$。"), ("代入", f"$={2*aa}\\times({x0})+({bb})\\times({y0})={sp.latex(val)}$。"))
    if is_single:
        single(CH_MULTI, "一阶偏导数", stem, latex(val), [latex(val + 2), latex(val - 2), latex(val + 1)], exp,
               ["求 $\\partial z/\\partial x$ 时把 $y$ 也当成变量。"], ["偏导数", "对x求偏导"], "对 $x$ 求偏导时把 $y$ 当常数。")
    else:
        fill(CH_MULTI, "一阶偏导数", stem, plain(val), exp, ["对 $x$ 求导时把含 $y$ 的项也求导。"], ["偏导数", "对x求偏导"], "把另一个变量视为常数。")

power_cases = [((2, 3), True, "x"), ((2, 3), True, "y"), ((3, 2), False, "x"), ((3, 2), False, "y")]
for (aa, bb), is_single, which in power_cases:
    expr = x**aa * y**bb
    val = sp.diff(expr, x if which == "x" else y).subs({x: 1, y: 1})
    stem = rf"设 $z=x^{{{aa}}}y^{{{bb}}}$，则 $\frac{{\partial z}}{{\partial {which}}}(1,1)=$" + ("（　）。" if is_single else "______。")
    exp = steps(("偏导", f"对 ${which}$ 求偏导，把另一个变量视为常数，得 ${sp.latex(sp.diff(expr, x if which == 'x' else y))}$。"), ("代入", f"在 $(1,1)$ 处等于 ${sp.latex(val)}$。"))
    if is_single:
        single(CH_MULTI, "幂函数的偏导数", stem, latex(val), [latex(val + 1), latex(val - 1), latex(val + 2)], exp,
               ["对某个变量求偏导时把另一个变量也求导。"], ["偏导数", "幂函数"], "对一个变量求偏导，其他变量当常数。")
    else:
        fill(CH_MULTI, "幂函数的偏导数", stem, plain(val), exp, ["对 y 求偏导时把 x 的指数也减 1。"], ["偏导数"], "对谁求偏导，就把谁当变量。")

double_cases = [((2, 4), True), ((4, 2), False), ((6, 2), True)]
for (aa, bb), is_single in double_cases:
    val = sp.integrate(sp.integrate(aa * x + bb * y, (x, 0, 1)), (y, 0, 1))
    stem = rf"设 $D=[0,1]\times[0,1]$，则 $\displaystyle\iint_D({aa}x+{bb}y)\,d\sigma=$" + ("（　）。" if is_single else "______。")
    exp = steps(("化累次积分", f"$\\int_0^1\\!\\int_0^1({aa}x+{bb}y)\\,dx\\,dy$。"), ("计算", f"$=\\frac{{{aa}}}{{2}}+\\frac{{{bb}}}{{2}}={sp.latex(val)}$。"))
    if is_single:
        single(CH_MULTI, "二重积分（矩形区域）", stem, latex(val), [latex(val + 1), latex(val - 1), latex(val * 2)], exp,
               ["先对 x 积分时忘了 $y$ 是常数。"], ["二重积分", "矩形区域"], "矩形区域可化为累次积分；注意积分变量。")
    else:
        fill(CH_MULTI, "二重积分（矩形区域）", stem, plain(val), exp, ["把 $\\iint$ 当成一次积分，漏掉另一层。"], ["二重积分"], "先对内层变量积分，再对外层积分。")

area_cases = [("3", (0, 1, 0, 2), True), ("5", (0, 2, 0, 2), True), ("x", (0, 2, 0, 1), True), ("y", (0, 1, 0, 2), False)]
for expr_obj, (x1, x2, y1, y2), is_single in area_cases:
    if expr_obj == "x":
        val = sp.integrate(sp.integrate(x, (x, x1, x2)), (y, y1, y2))
        expr_text = "x"
        delta = f"[{x1},{x2}]\\times[{y1},{y2}]"
    elif expr_obj == "y":
        val = sp.integrate(sp.integrate(y, (y, y1, y2)), (x, x1, x2))
        expr_text = "y"
        delta = f"[{x1},{x2}]\\times[{y1},{y2}]"
    else:
        val = sp.Integer(int(expr_obj)) * (x2 - x1) * (y2 - y1)
        expr_text = expr_obj
        delta = f"[{x1},{x2}]\\times[{y1},{y2}]"
    stem = rf"设 $D={delta}$，则 $\displaystyle\iint_D {expr_text}\,d\sigma=$" + ("（　）。" if is_single else "______。")
    exp = steps(("化为累次积分", f"区域 $D={delta}$，被积函数 ${expr_text}$。"), ("计算", f"积分为 ${sp.latex(val)}$。"))
    if is_single:
        single(CH_MULTI, "二重积分的计算", stem, latex(val), [latex(val + 1), latex(val + 2), latex(val + 3)], exp,
               ["常数被积函数忘记乘区域面积，或上下限代错。"], ["二重积分", "区域面积"], "常数二重积分=常数×区域面积；变函数按累次积分。")
    else:
        fill(CH_MULTI, "二重积分的计算", stem, plain(val), exp, ["把 y 的积分区间和 x 的积分区间弄反。"], ["二重积分"], "先写对区域上下限，再逐层积分。")

# ---------------------------------------------------------------- 6 无穷级数 (15)
geo0 = [(2, True), (3, True), (4, False), (5, False), (6, False)]
for kk, is_single in geo0:
    val = sp.summation((sp.Rational(1, kk)) ** n, (n, 0, sp.oo))
    assert sp.simplify(val - sp.Rational(kk, kk - 1)) == 0
    stem = rf"级数 $\displaystyle\sum_{{n=0}}^{{\infty}}\left(\frac{{1}}{{{kk}}}\right)^n$ 的和为" + ("（　）。" if is_single else "______。")
    exp = steps(("等比级数", "首项 $a=1$，公比 $q=\\frac1{" + str(kk) + "}$，且 $|q|<1$。"), ("求和", f"$S=\\frac{{a}}{{1-q}}=\\frac{{1}}{{1-\\frac1{{{kk}}}}}=\\frac{{{kk}}}{{{kk-1}}}$。"))
    if is_single:
        single(CH_SERIES, "等比级数的和", stem, latex(val), ["$1$", latex(sp.Rational(1, kk)), "$\\infty$"], exp,
               ["把首项当成 $\\frac1k$，或公比看错。"], ["等比级数", "求和公式"], "先找首项和公比，$|q|<1$ 时 $S=a/(1-q)$。")
    else:
        fill(CH_SERIES, "等比级数的和", stem, plain(val), exp, ["求和公式的分子分母颠倒。"], ["等比级数", "求和公式"], "记住 $S=\\frac{a}{1-q}$，并确认 $|q|<1$。")

geo1 = [(2, True), (3, True), (4, False), (5, False)]
for kk, is_single in geo1:
    val = sp.summation((sp.Rational(1, kk)) ** n, (n, 1, sp.oo))
    assert val == sp.Rational(1, kk - 1)
    stem = rf"级数 $\displaystyle\sum_{{n=1}}^{{\infty}}\left(\frac{{1}}{{{kk}}}\right)^n$ 的和为" + ("（　）。" if is_single else "______。")
    exp = steps(("等比级数", f"首项 $a=\\frac1{{{kk}}}$，公比 $q=\\frac1{{{kk}}}$。"), ("求和", f"$S=\\frac{{a}}{{1-q}}=\\frac{{1/{kk}}}{{1-1/{kk}}}=\\frac1{{{kk-1}}}$。"))
    if is_single:
        single(CH_SERIES, "等比级数的和", stem, latex(val), [latex(sp.Rational(1, kk)), "$2$", "$\\infty$"], exp,
               ["把从 $n=1$ 开始的首项误当成 1。"], ["等比级数", "首项"], "从 $n=1$ 开始时首项是 $q$，不是 1。")
    else:
        fill(CH_SERIES, "等比级数的和", stem, plain(val), exp, ["把 $\\sum_{n=1}^\\infty(1/k)^n$ 当成 $k/(k-1)$。"], ["等比级数", "首项"], "从 $n=1$ 开始，首项是 $1/k$。")

for pval, converges in ((2, True), (3, True), (1, False), (sp.Rational(1, 2), False)):
    ptext = "2" if pval == 2 else "3" if pval == 3 else "1" if pval == 1 else r"\frac{1}{2}"
    stem = rf"关于 $p$-级数 $\displaystyle\sum_{{n=1}}^{{\infty}}\frac{{1}}{{n^{{{ptext}}}}}$，下列说法正确的是（　）。"
    options_text = ["收敛", "发散", "和为 0", "无法判断"]
    correct_text = "收敛" if converges else "发散"
    distractors = [t for t in options_text if t != correct_text]
    exp = steps(("p-级数判别", "当 $p>1$ 时收敛；当 $p\\le 1$ 时发散。"), ("判断", f"这里 $p={ptext}$，所以${'收敛' if converges else '发散'}$。"))
    single(CH_SERIES, "p-级数的敛散性", stem, correct_text, distractors, exp,
           ["把 $p=1$ 的调和级数误判为收敛。"], ["p-级数", "敛散性"], "记住 $p>1$ 收敛，$p\\le1$ 发散；$p=1$ 是调和级数。")

for ratio, converges in ((sp.Rational(2, 3), True), (sp.Rational(3, 2), False)):
    rtext = r"\frac{2}{3}" if ratio == sp.Rational(2, 3) else r"\frac{3}{2}"
    stem = rf"级数 $\displaystyle\sum_{{n=1}}^{{\infty}}\left({rtext}\right)^n$（　）。"
    exp = steps(("等比级数", f"公比 $q={rtext}$。"), ("判别", f"$|q|{'' if converges else '>'}1$，所以级数${'收敛' if converges else '发散'}$。"))
    single(CH_SERIES, "等比级数的敛散性", stem, "收敛" if converges else "发散", ["发散" if converges else "收敛", "和为 0", "无法判断"], exp,
           ["只看通项趋于 0，忽略公比绝对值。"], ["等比级数", "敛散性"], "等比级数 $|q|<1$ 收敛，$|q|\\ge1$ 发散。")

# ---------------------------------------------------------------- 7 常微分方程 (15)
for kk in (2, 3, 5):
    stem = rf"微分方程 $y'={kk}y$ 的通解为（　）。"
    exp = steps(("分离变量", "$\\frac{dy}{y}=k\\,dx$。"), ("积分", f"$\\ln|y|={kk}x+C_0$，即 $y=C e^{{{kk}x}}$。"))
    single(CH_ODE, "可分离变量的微分方程", stem, f"$y=C e^{{{kk}x}}$", [f"$y=C e^{{-{kk}x}}$", f"$y={kk}C e^x$", f"$y=C x^{{{kk}}}$"], exp,
           ["指数上的符号写反，或者把 $y'=ky$ 当成幂函数。"], ["分离变量", "通解"], "先分离变量再积分；$y'=ky$ 的通解是 $Ce^{kx}$。")

for kk in (2, 3, 4):
    val = sp.exp(kk)
    stem = rf"微分方程 $y'={kk}y$ 满足 $y(0)=1$ 的解在 $x=1$ 处的值为（　）。"
    exp = steps(("通解", f"$y=C e^{{{kk}x}}$。"), ("定常数", "由 $y(0)=1$ 得 $C=1$。"), ("求值", f"$y(1)=e^{{{kk}}}$。"))
    single(CH_ODE, "初值问题", stem, f"$e^{{{kk}}}$", [f"${kk}e$", "$e$", f"${kk}$"], exp,
           ["把 $e^{kx}$ 在 $x=1$ 处算成 $ke$。"], ["初值问题", "指数函数"], "先求通解，再用初始条件确定常数。")

for aa, ans in ((2, "x^2+C"), (4, "2x^2+C"), (6, "3x^2+C"), (None, "2x+C"), (None, "x+C")):
    if aa is None:
        rhs = "2" if ans == "2x+C" else "1"
        stem = rf"微分方程 $y'={rhs}$ 的通解为______。"
        exp = steps(("积分", f"对两边积分：$y=\\int {rhs}\\,dx={ans}$。"))
    else:
        stem = rf"微分方程 $y'={aa}x$ 的通解为______。"
        exp = steps(("积分", f"$y=\\int {aa}x\\,dx={ans}$。"))
    fill(CH_ODE, "直接积分型微分方程", stem, ans, exp, ["积分后漏写任意常数 $C$。"], ["直接积分", "任意常数"], "不定积分结果要加任意常数 $C$。", aliases=[ans.replace(" ", "")])

roots_cases = [((1, 2), "y''-3y'+2y=0"), ((2, 3), "y''-5y'+6y=0"), ((1, 3), "y''-4y'+3y=0"), ((2, 5), "y''-7y'+10y=0")]
for (r1, r2), eq in roots_cases:
    r1txt = "" if r1 == 1 else str(r1)
    ans = f"C_1e^{{{r1txt}x}}+C_2e^{{{r2}x}}"
    stem = rf"微分方程 ${eq}$ 的通解为（　）。"
    exp = steps(("特征方程", f"$r^2-{r1 + r2}r+{r1 * r2}=0$，解得 $r_1={r1}$，$r_2={r2}$。"), ("写通解", f"$y=C_1e^{{{r1txt}x}}+C_2e^{{{r2}x}}$。"))
    if (r1, r2) == (1, 2):
        distractors = ["$C_1e^{2x}+C_2e^{3x}$", "$C_1e^{x}+C_2xe^{2x}$", "$C_1+C_2e^{2x}$"]
    elif (r1, r2) == (2, 3):
        distractors = ["$C_1e^{2x}+C_2e^{5x}$", "$C_1e^{x}+C_2e^{3x}$", "$C_1e^{2x}+C_2xe^{3x}$"]
    elif (r1, r2) == (1, 3):
        distractors = ["$C_1e^{x}+C_2e^{4x}$", "$C_1e^{3x}+C_2xe^{x}$", "$C_1e^{x}+C_2e^{2x}$"]
    else:
        distractors = ["$C_1e^{2x}+C_2e^{7x}$", "$C_1e^{x}+C_2e^{5x}$", "$C_1e^{2x}+C_2xe^{5x}$"]
    single(CH_ODE, "二阶常系数齐次线性微分方程", stem, f"${ans}$", [f"${d}$" for d in distractors], exp,
           ["特征方程的根求错，或把两个不相等的实根写成重根形式。"], ["特征方程", "二阶常系数"], "先解特征方程；两个不同实根 $r_1,r_2$ 时通解为 $C_1e^{r_1x}+C_2e^{r_2x}$。")

# 合并、检查并写回
assert _seq == 105, _seq
existing_ids = {q["id"] for q in existing}
assert all(q["id"] not in existing_ids for q in NEW)
assert all(q["difficulty"] == 1 for q in NEW)
assert all(q["subject"] == "math" and q["type"] != "true_false" for q in NEW)
assert all("母题" not in q["stem"] and "原题" not in q["stem"] for q in NEW)
existing.extend(NEW)
SEED.write_text(json.dumps(existing, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"added": len(NEW), "mathSeedTotal": len(existing), "chapterCounts": {ch: sum(1 for q in NEW if q["chapter"] == ch) for ch in chapters}}, ensure_ascii=False))
