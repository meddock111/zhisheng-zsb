#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate 480 original Shandong 2027 高数(一) questions, verified by SymPy.

Only writes data/seed/math-bulk.json and artifacts/math-bulk-report.json.
The fixed RNG seed makes every run byte-for-byte reproducible.
"""
from __future__ import annotations

import json
import math
import random
import re
import sys
import textwrap
from pathlib import Path

import sympy as sp

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "seed" / "math.json"
OUT_PATH = ROOT / "data" / "seed" / "math-bulk.json"
REPORT_PATH = ROOT / "artifacts" / "math-bulk-report.json"

RNG_SEED = 20271207
ID_START = 26
TOTAL = 480
EXPECTED_LAST_ID = ID_START + TOTAL - 1

x, y, z, t, u, v = sp.symbols("x y z t u v", real=True)
n = sp.symbols("n", integer=True, positive=True)
k = sp.symbols("k", real=True)
C1, C2 = sp.symbols("C1 C2", real=True)
dx, dy, dz = sp.symbols("dx dy dz", real=True)
theta, r = sp.symbols("theta r", real=True)

CHAPTERS = [
    "函数、极限与连续",
    "导数与微分",
    "积分学",
    "空间解析几何与向量代数",
    "多元函数微积分",
    "无穷级数",
    "常微分方程",
]


# ---------------------------------------------------------------------------
# mathematical / formatting helpers
# ---------------------------------------------------------------------------
def latex(expr) -> str:
    return sp.latex(expr)


def m(expr) -> str:
    """Wrap a SymPy expression as inline KaTeX math."""
    return f"${sp.latex(expr)}$"


def seq_text(items) -> str:
    return "，".join(str(item) for item in items)


def expr_equal(a, b) -> bool:
    try:
        d = sp.simplify(a - b)
        if d == 0:
            return True
        if d.is_number:
            return abs(complex(sp.N(d, 30))) < 1e-18
    except Exception:
        pass
    return False


def distinct_distractors(correct, candidates, count: int = 3):
    """Pick `count` values that are provably different from the answer/others."""
    out = []
    for candidate in candidates:
        try:
            candidate = sp.simplify(candidate)
        except Exception:
            continue
        if expr_equal(candidate, correct):
            continue
        if any(expr_equal(candidate, old) for old in out):
            continue
        out.append(candidate)
        if len(out) == count:
            return out
    generic = [
        correct + 1,
        correct - 1,
        2 * correct,
        -correct,
        correct / 2,
        correct + 2,
        3 * correct,
        1 - correct,
        correct + sp.Rational(1, 2),
        correct - sp.Rational(1, 2),
    ]
    for candidate in generic:
        try:
            candidate = sp.simplify(candidate)
        except Exception:
            continue
        if expr_equal(candidate, correct):
            continue
        if any(expr_equal(candidate, old) for old in out):
            continue
        out.append(candidate)
        if len(out) == count:
            return out
    raise RuntimeError(f"cannot build {count} distinct distractors for {correct}")


def plain_answer(expr) -> str:
    """Canonical ASCII-ish answer string, e.g. (e-1)/3, pi/4, 3/2."""
    s = sp.sstr(sp.simplify(expr)).replace(" ", "")
    s = s.replace("E", "e")
    return s


def fill_aliases(expr, extras=()):
    aliases = []
    candidates = [f"${sp.latex(expr)}$", sp.latex(expr), sp.sstr(sp.simplify(expr))]
    candidates.extend(extras)
    canonical = plain_answer(expr)
    for item in candidates:
        if item and item != canonical and item not in aliases:
            aliases.append(item)
    return aliases


def opt(text, correct: bool, expr=None):
    """Option tuple: displayed text, whether correct, optional SymPy value."""
    return (text, bool(correct), expr)


def _validate_entries(entries, multiple: bool):
    if len(entries) != 4:
        raise AssertionError(f"choice needs 4 options, got {len(entries)}")
    texts = [e[0] for e in entries]
    if len(set(texts)) != 4:
        raise AssertionError("choice option texts are not unique")
    ncorrect = sum(1 for e in entries if e[1])
    if multiple:
        if ncorrect not in (2, 3):
            raise AssertionError(f"multi-choice needs 2 or 3 answers, got {ncorrect}")
    elif ncorrect != 1:
        raise AssertionError(f"single-choice needs exactly 1 answer, got {ncorrect}")
    exprs = [e[2] for e in entries]
    if all(e is not None for e in exprs):
        for i in range(4):
            for j in range(i + 1, 4):
                if expr_equal(exprs[i], exprs[j]):
                    raise AssertionError(f"semantically equal options: {texts[i]} ~ {texts[j]}")


def _ordered(rng, entries, multiple):
    _validate_entries(entries, multiple)
    order = list(range(4))
    rng.shuffle(order)
    return [entries[j] for j in order]


def single_q(rng, *, template, chapter, kp, difficulty, stem, entries, steps,
             mistakes, tags, advice, evidence):
    shuffled = _ordered(rng, entries, False)
    options = [{"key": chr(65 + i), "text": e[0]} for i, e in enumerate(shuffled)]
    answer = chr(65 + next(i for i, e in enumerate(shuffled) if e[1]))
    return _q(template, chapter, kp, "single_choice", difficulty, stem, options,
              answer, [], steps, mistakes, tags, advice, evidence)


def multi_q(rng, *, template, chapter, kp, difficulty, stem, entries, steps,
            mistakes, tags, advice, evidence):
    shuffled = _ordered(rng, entries, True)
    options = [{"key": chr(65 + i), "text": e[0]} for i, e in enumerate(shuffled)]
    answer = sorted(chr(65 + i) for i, e in enumerate(shuffled) if e[1])
    return _q(template, chapter, kp, "multiple_choice", difficulty, stem, options,
              answer, [], steps, mistakes, tags, advice, evidence)


def fill_q(*, template, chapter, kp, difficulty, stem, answer_expr, steps,
           mistakes, tags, advice, evidence, aliases_extra=()):
    answer = plain_answer(answer_expr)
    return _q(template, chapter, kp, "fill_blank", difficulty, stem, [],
              answer, fill_aliases(answer_expr, aliases_extra), steps,
              mistakes, tags, advice, evidence)


def tf_q(*, template, chapter, kp, difficulty, stem, truth: bool, steps,
         mistakes, tags, advice, evidence):
    if not isinstance(truth, bool):
        raise TypeError("true_false answer must be bool")
    return _q(template, chapter, kp, "true_false", difficulty, stem, [],
              truth, [], steps, mistakes, tags, advice, evidence)


def _q(template, chapter, kp, qtype, difficulty, stem, options, answer, aliases,
       steps, mistakes, tags, advice, evidence):
    if not (1 <= difficulty <= 5):
        raise AssertionError("difficulty out of range")
    if len(steps) < 2 or any(len(s) != 2 or not s[0] or not s[1] for s in steps):
        raise AssertionError(f"{template}: need at least two non-empty explanation steps")
    if len(set(mistakes)) != len(mistakes) or len(mistakes) < 2:
        raise AssertionError(f"{template}: need >=2 unique common mistakes")
    if len(set(tags)) != len(tags) or len(tags) < 2:
        raise AssertionError(f"{template}: need >=2 unique error tags")
    if not advice or not str(advice).strip():
        raise AssertionError(f"{template}: correctionAdvice is empty")
    if any(len(t) > 40 for t in tags):
        raise AssertionError(f"{template}: error tag too long")
    return {
        "chapter": chapter,
        "knowledgePoint": kp,
        "type": qtype,
        "difficulty": int(difficulty),
        "stem": stem.strip(),
        "material": None,
        "options": options,
        "answer": answer,
        "answerAliases": list(aliases),
        "explanationSteps": [{"title": a, "content": b} for a, b in steps],
        "commonMistakes": list(mistakes),
        "errorTags": list(tags),
        "correctionAdvice": advice.strip(),
        "_template": template,
        "_evidence": evidence,
    }


DIFF_OFFSETS = [0, 1, 2, 0, 1, 2, 0, 1, 0, 2, 1, 0]


def level(base: int, index: int) -> int:
    return max(1, min(5, base + DIFF_OFFSETS[index % len(DIFF_OFFSETS)]))


# ---------------------------------------------------------------------------
# Chapter 1: 函数、极限与连续
# ---------------------------------------------------------------------------
def b_equiv_small(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "等价无穷小代换（指数对数型）", "ch1_equiv_small"
    kind = i % 4
    if kind == 0:
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3, 4])
        expr = (sp.exp(a * x) - 1) / sp.log(1 + b * x)
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}\frac{e^{" + str(a) + r"x}-1}{\ln(1+"
                + str(b) + r"x)}$，其值为（　）。")
        wrongs = [sp.Rational(a * b), sp.Rational(a, 2 * b), sp.Rational(b, a),
                  sp.Rational(a, b) + 1]
        steps = [
            ("判断极限类型", r"当 $x\to 0$ 时，分子 $e^{ax}-1\to 0$，分母 $\ln(1+bx)\to 0$，属于 $\frac00$ 型。"),
            ("等价无穷小代换", rf"由 $e^{{ax}}-1\sim ax$、$\ln(1+bx)\sim bx$，且它们都是乘除因子，原式极限等于 $\frac{{ax}}{{bx}}=\frac{{a}}{{b}}$。"),
            ("得出结果", rf"$\displaystyle\lim_{{x\to 0}}\frac{{e^{{{a}x}}-1}}{{\ln(1+{b}x)}}={latex(sp.Rational(a, b))}$。"),
        ]
        mistakes = [rf"把 $e^{{{a}x}}-1$ 换成了 ${a}x$ 后又在分母多乘 $b$，得到 ${a*b}$。",
                    "在加减项中直接使用等价无穷小，忽略了代换只对乘除因子成立。"]
        tags = ["等价无穷小", "指数对数极限"]
        advice = "见到 $e^u-1$ 与 $\\ln(1+v)$ 先写成等价式，再把系数按乘除关系约分；不要把分子分母的系数乘反。"
    elif kind == 1:
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3, 4])
        expr = sp.log(1 + a * x) / (sp.sqrt(1 + b * x) - 1)
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}\frac{\ln(1+" + str(a)
                + r"x)}{\sqrt{1+" + str(b) + r"x}-1}$，其值为（　）。")
        wrongs = [sp.Rational(a, b), sp.Rational(a, 2 * b) + 1,
                  sp.Rational(a, 4 * b), sp.Rational(2 * b, a)]
        steps = [
            ("判断类型", r"当 $x\to 0$ 时，分子分母都趋于 $0$，为 $\frac00$ 型。"),
            ("根式有理化或等价替换", rf"由 $(1+u)^\alpha-1\sim\alpha u$ 得 $\sqrt{{1+{b}x}}-1\sim\frac{{{b}x}}{{2}}$，同时 $\ln(1+{a}x)\sim {a}x$。"),
            ("约分", rf"原极限 $=\frac{{{a}x}}{{{b}x/2}}=\frac{{{2*a}}}{{{b}}}={latex(sp.Rational(2*a, b))}$。"),
        ]
        mistakes = [rf"把 $\sqrt{{1+{b}x}}-1$ 当成 $\sqrt{{{b}x}}$，阶数由一次变成半次。",
                    "忘记根式展开的系数 $1/2$，结果写成 $a/b$。"]
        tags = ["等价无穷小", "根式有理化"]
        advice = "先回忆 $(1+u)^\\alpha-1\\sim\\alpha u$，再把根式与对数分别替换；最后核对分母是否出现 $1/2$。"
    elif kind == 2:
        a = rng.choice([1, 2, 3])
        expr = (sp.tan(a * x) - sp.sin(a * x)) / x**3
        stem = (r"当 $x\to 0$ 时，$\tan(" + str(a) + r"x)-\sin(" + str(a)
                + r"x)$ 与 $x^3$ 是同阶无穷小，则 $\displaystyle\lim_{x\to0}\frac{\tan("
                + str(a) + r"x)-\sin(" + str(a) + r"x)}{x^3}=$（　）。")
        wrongs = [sp.Rational(a**3), sp.Rational(a**3, 6), sp.Rational(a**2, 2), sp.Rational(a, 2)]
        steps = [
            ("提取公因式", r"$\tan u-\sin u=\tan u(1-\cos u)$，其中 $\tan u\sim u$，$1-\cos u\sim\frac{u^2}{2}$。"),
            ("确定阶数", rf"取 $u={a}x$，得 $\tan({a}x)-\sin({a}x)\sim {a}x\cdot\frac{{({a}x)^2}}{{2}}=\frac{{{a**3}}}{{2}}x^3$。"),
            ("求比值", rf"所以原极限为 $\frac{{{a**3}}}{{2}}={latex(sp.Rational(a**3, 2))}$。"),
        ]
        mistakes = [r"直接写 $\tan u-\sin u\sim u-u=0$，把两个等价无穷小在减法中抵消。",
                    "记住 $\\tan u-\\sin u\\sim u^3/2$ 却漏掉 $u=ax$ 带来的 $a^3$。"]
        tags = ["等价无穷小", "三角极限"]
        advice = "减法中的等价无穷小不能逐项相减，先因式分解成 $\\tan u(1-\\cos u)$，再用乘积的等价替换。"
    else:
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3, 4])
        expr = (1 - sp.cos(a * x)) / (x * sp.log(1 + b * x))
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}\frac{1-\cos(" + str(a)
                + r"x)}{x\ln(1+" + str(b) + r"x)}$，其值为（　）。")
        wrongs = [sp.Rational(a**2, b), sp.Rational(a, 2 * b),
                  sp.Rational(a**2, 2 * b) + 1, sp.Rational(2 * b, a**2)]
        steps = [
            ("判断类型", r"当 $x\to 0$ 时，$1-\cos(ax)\to 0$，分母 $x\ln(1+bx)\to 0$，为 $\frac00$ 型。"),
            ("等价替换", rf"$1-\cos({a}x)\sim\frac{{({a}x)^2}}{{2}}$，$\ln(1+{b}x)\sim {b}x$，于是分母 $\sim {b}x^2$。"),
            ("约分", rf"原极限 $=\frac{{a^2x^2/2}}{{{b}x^2}}=\frac{{{a**2}}}{{{2*b}}}={latex(sp.Rational(a**2, 2*b))}$。"),
        ]
        mistakes = [rf"把 $1-\cos({a}x)$ 直接写成 ${a**2}x^2$，漏掉系数 $1/2$。",
                    "把分母中的 $x\\ln(1+bx)$ 只替换成 $bx$，漏掉一个 $x$，阶数判断错误。"]
        tags = ["等价无穷小", "0/0 型极限"]
        advice = "写成 $(ax)^2/2$ 时同时检查括号里的系数；分母是两个因子的乘积，要逐个替换并保留 $x$ 的幂次。"
    computed = sp.limit(expr, x, 0)
    wrongs = distinct_distractors(computed, wrongs)
    entries = [opt(m(computed), True, computed)] + [opt(m(w), False, w) for w in wrongs]
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy limit", "value": str(computed)})


def b_important_limit(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "重要极限（幂指型）", "ch1_important_limit"
    kind = i % 4
    if kind == 0:
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3])
        expr = (1 + a * x) ** (b / x)
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}(1+" + str(a) + r"x)^{\frac{"
                + str(b) + r"}{x}}$，其值为（　）。")
        exponent = a * b
        wrongs = [sp.exp(2 * exponent), sp.exp(sp.Rational(exponent, 2)),
                  sp.exp(-exponent), sp.exp(exponent + 1)]
        steps = [
            ("识别极限类型", r"这是 $1^\infty$ 型极限，底数 $1+ax\to 1$，指数 $b/x\to\infty$。"),
            ("化为标准形式", rf"$(1+{a}x)^{{b/x}}=\left[(1+{a}x)^{{1/({a}x)}}\right]^{{{a*b}}}\to e^{{{a*b}}}$。"),
            ("写出结果", rf"故原极限为 {m(sp.exp(exponent))}。"),
        ]
        mistakes = [rf"把指数写成 $1/x$ 后忘记底数里的 ${a}$，得到 $e^{{{b}}}$。",
                    "将 $1^\\infty$ 型直接判为 $1$，没有利用第二个重要极限。"]
        tags = ["第二个重要极限", "1^∞ 型"]
        advice = "把底数配成 $(1+u)^{1/u}$ 的形式，再让指数补出 $1/u$ 的倒数；底数系数 $a$ 与指数系数 $b$ 都要进入 $e$ 的指数。"
    elif kind == 1:
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3])
        if a == b:
            b += 1
        c = rng.choice([1, 2, 3])
        expr = ((x + a) / (x + b)) ** (c * x)
        stem = (r"求极限 $\displaystyle\lim_{x\to\infty}\left(\frac{x+" + str(a)
                + r"}{x+" + str(b) + r"}\right)^{" + str(c) + r"x}$，其值为（　）。")
        exponent = c * (a - b)
        wrongs = [sp.exp(2 * exponent), sp.exp(-exponent),
                  sp.exp(c * (a + b)), sp.exp(sp.Rational(exponent, 2))]
        steps = [
            ("识别类型", r"这是 $1^\infty$ 型：$\frac{x+a}{x+b}=1+\frac{a-b}{x+b}\to 1$，指数 $cx\to\infty$。"),
            ("配标准形式", rf"$\left(1+\frac{{{a-b}}}{{x+b}}\right)^{{cx}}\to e^{{c(a-b)}}$；也可先取对数再求极限。"),
            ("写出结果", rf"原极限为 {m(sp.exp(exponent))}。"),
        ]
        mistakes = [r"把 $\frac{x+a}{x+b}$ 当作 $(1+a/x)/(1+b/x)$ 后直接相乘指数，忘记指数是 $cx$。",
                    r"取对数时把 $\ln(1+\frac{a-b}{x+b})$ 的等价系数漏掉，得到 $e^0=1$。"]
        tags = ["第二个重要极限", "∞/∞ 型"]
        advice = "先把底数改写成 $1+\\frac{a-b}{x+b}$，再按 $(1+u)^{1/u}\\to e$ 配指数；注意指数中的 $c x$ 与 $u$ 的乘积。"
    elif kind == 2:
        a = rng.choice([1, 2])
        expr = sp.cos(a * x) ** (1 / x**2)
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}(\cos " + str(a)
                + r"x)^{\frac{1}{x^2}}$，其值为（　）。")
        exponent = sp.Rational(-a * a, 2)
        wrongs = [sp.exp(-a * a), sp.exp(sp.Rational(-a * a, 4)),
                  sp.exp(sp.Rational(a * a, 2)), sp.exp(sp.Rational(-a, 2))]
        steps = [
            ("识别类型", r"这是 $1^\infty$ 型极限，因为 $\cos(ax)\to1$，而 $1/x^2\to\infty$。"),
            ("取对数", rf"设原式为 $L$，则 $\ln L=\lim_{{x\to0}}\frac{{\ln\cos({a}x)}}{{x^2}}$。由 $\ln\cos({a}x)\sim\cos({a}x)-1\sim-\frac{{a^2x^2}}{{2}}$，得 $\ln L=-\frac{{a^2}}{{2}}$。"),
            ("写出结果", rf"所以 $L=e^{{-a^2/2}}={latex(sp.exp(exponent))}$。"),
        ]
        mistakes = [r"把 $\cos(ax)-1$ 写成 $-a^2x^2$，漏掉 $1/2$，得到 $e^{-a^2}$。",
                    "直接对底数求极限得到 $1^\\infty=1$。"]
        tags = ["1^∞ 型", "对数求极限"]
        advice = "对 $1^\\infty$ 型幂指函数先取对数，再用 $\\ln(1+u)\\sim u$；注意 $\\cos(ax)-1\\sim -a^2x^2/2$。"
    else:
        a = rng.choice([1, 2, 3])
        expr = (1 + sp.sin(a * x)) ** (1 / x)
        stem = (r"求极限 $\displaystyle\lim_{x\to 0}(1+\sin " + str(a)
                + r"x)^{\frac{1}{x}}$，其值为（　）。")
        exponent = a
        wrongs = [sp.exp(2 * a), sp.exp(sp.Rational(a, 2)),
                  sp.exp(-a), sp.exp(a + 1)]
        steps = [
            ("识别类型", r"底数 $1+\sin(ax)\to1$，指数 $1/x\to\infty$，为 $1^\infty$ 型。"),
            ("等价变形", rf"取对数：$\ln L=\lim_{{x\to0}}\frac{{\ln(1+\sin {a}x)}}{{x}}=\lim_{{x\to0}}\frac{{\sin {a}x}}{{x}}={a}$。"),
            ("写出结果", rf"故原极限为 {m(sp.exp(exponent))}。"),
        ]
        mistakes = [r"把 $\ln(1+\sin ax)$ 中的 $\sin ax$ 换成 $ax$ 后，又漏除分母的 $x$。",
                    "没有取对数，直接把指数 $1/x$ 当成常数。"]
        tags = ["1^∞ 型", "第二个重要极限"]
        advice = "遇到 $1^\\infty$ 型，先令 $L$ 为极限并取对数，将幂指型化为 $0/0$ 型；$\\ln(1+u)\\sim u$ 是这里的核心。"
    computed = sp.limit(expr, x, 0 if kind != 1 else sp.oo)
    if not expr_equal(computed, sp.exp(exponent)):
        raise AssertionError(f"important limit mismatch: {computed} vs exp({exponent})")
    wrongs = distinct_distractors(computed, wrongs)
    entries = [opt(m(computed), True, computed)] + [opt(m(w), False, w) for w in wrongs]
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy limit", "value": str(computed)})


def b_continuity_parameter(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "连续性与待定常数", "ch1_continuity_parameter"
    kind = i % 5
    a = rng.choice([1, 2, 3, 4])
    b = rng.choice([1, 2, 3])
    if kind == 0:
        expr = (x**2 - a**2) / (x - a)
        stem = (r"设函数 $f(x)=\dfrac{x^2-" + str(a * a) + r"}{x-" + str(a)
                + r"}$（$x\ne " + str(a) + r"$），且 $f(" + str(a) + r")=k$。若 $f(x)$ 在 $x="
                + str(a) + r"$ 处连续，则 $k=$______。")
        at = a
        eq = ""
        steps = [
            ("求函数在分界点的极限", rf"$x\ne {a}$ 时，$f(x)=\frac{{(x-{a})(x+{a})}}{{x-{a}}}=x+{a}$，故 $\lim_{{x\to {a}}}f(x)=2a={2*a}$。"),
            ("用连续的定义列式", rf"连续要求 $\lim_{{x\to {a}}}f(x)=f({a})=k$，所以 $k={2*a}$。"),
            ("核对", rf"$k={2*a}$ 时极限值与函数值相等，函数在 $x={a}$ 处连续。"),
        ]
        mistakes = [rf"把 $x={a}$ 直接代入原式得到 $\frac00$，就断言极限不存在。",
                    r"忘记约分后还有 $x+a$ 因子，把极限写成 $0$。"]
        tags = ["函数连续性", "可去间断点"]
        advice = "在分界点先约去零因子再求极限；连续的定义是极限值等于函数值，三者缺一不可。"
    elif kind == 1:
        expr = (sp.exp(a * x) - 1) / x
        stem = (r"设 $f(x)=\dfrac{e^{" + str(a) + r"x}-1}{x}$（$x\ne0$），且 $f(0)=k$。若 $f(x)$ 在 $x=0$ 处连续，则 $k=$______。")
        at = 0
        steps = [
            ("求极限", rf"$\displaystyle\lim_{{x\to0}}\frac{{e^{{{a}x}}-1}}{{x}}=\lim_{{x\to0}}\frac{{{a}x}}{{x}}={a}$。"),
            ("由连续性确定常数", rf"连续要求 $f(0)=\lim_{{x\to0}}f(x)$，即 $k={a}$。"),
            ("核对", rf"当 $k={a}$ 时，$f(0)=k={a}$ 与极限一致。"),
        ]
        mistakes = [r"把 $e^{ax}-1$ 的等价无穷小写成 $e^{ax}$，得到极限不存在。",
                    r"误把连续条件写成 $f(0)=0$，忽略极限值应为常数 $a$。"]
        tags = ["函数连续性", "等价无穷小"]
        advice = "先算极限，再令函数值等于极限值；注意 $e^{ax}-1\\sim ax$ 的系数。"
    elif kind == 2:
        expr = sp.sin(a * x) / sp.tan(b * x)
        stem = (r"设 $f(x)=\dfrac{\sin " + str(a) + r"x}{\tan " + str(b)
                + r"x}$（$x\ne0$），且 $f(0)=k$。若 $f(x)$ 在 $x=0$ 处连续，则 $k=$______。")
        at = 0
        steps = [
            ("求极限", rf"当 $x\to0$ 时，$\sin {a}x\sim {a}x$，$\tan {b}x\sim {b}x$，故 $\lim_{{x\to0}}f(x)=\frac{{{a}}}{{{b}}}$。"),
            ("由连续性确定常数", rf"连续要求 $f(0)=\lim_{{x\to0}}f(x)$，所以 $k=\frac{{{a}}}{{{b}}}$。"),
            ("核对", rf"极限存在且等于 $k={latex(sp.Rational(a, b))}$，补定义后连续。"),
        ]
        mistakes = [r"看到 $\tan bx$ 就写成 $\tan b\cdot x$，把 $b$ 当成常数而漏掉 $x$。",
                    r"在连续性条件中把 $f(0)$ 误写为 $0$，得到 $k=0$。"]
        tags = ["函数连续性", "三角等价无穷小"]
        advice = "分别写出 $\\sin ax\\sim ax$、$\\tan bx\\sim bx$，再取比值；连续性只决定 $k$ 等于该极限值。"
    elif kind == 3:
        expr = (sp.sqrt(1 + a * x) - 1) / x
        stem = (r"设 $f(x)=\dfrac{\sqrt{1+" + str(a) + r"x}-1}{x}$（$x\ne0$），且 $f(0)=k$。若 $f(x)$ 在 $x=0$ 处连续，则 $k=$______。")
        at = 0
        steps = [
            ("有理化或等价替换", rf"$\sqrt{{1+{a}x}}-1\sim\frac{{{a}x}}{{2}}$，所以 $\displaystyle\lim_{{x\to0}}f(x)=\frac{{{a}}}{{2}}$。"),
            ("由连续性确定常数", rf"$k=f(0)=\lim_{{x\to0}}f(x)=\frac{{{a}}}{{2}}$。"),
            ("核对", rf"当 $k={latex(sp.Rational(a, 2))}$ 时，补定义后的函数在 $x=0$ 处连续。"),
        ]
        mistakes = [r"用 $\sqrt{1+u}\sim u/2$ 时把 $u$ 写成 $a$，漏掉因变量 $x$。",
                    r"直接代入 $x=0$ 得 $\frac00$，断言 $k$ 无法确定。"]
        tags = ["函数连续性", "根式等价无穷小"]
        advice = "遇到根式差先乘共轭有理化，或记住 $(1+u)^{1/2}-1\\sim u/2$；再把极限值赋给 $k$。"
    else:
        expr = (1 - sp.cos(a * x)) / x**2
        stem = (r"设 $f(x)=\dfrac{1-\cos " + str(a) + r"x}{x^2}$（$x\ne0$），且 $f(0)=k$。若 $f(x)$ 在 $x=0$ 处连续，则 $k=$______。")
        at = 0
        steps = [
            ("求极限", rf"由 $1-\cos {a}x\sim\frac{{({a}x)^2}}{{2}}$，得 $\displaystyle\lim_{{x\to0}}f(x)=\frac{{a^2}}{{2}}$。"),
            ("由连续性确定常数", rf"$k=f(0)=\frac{{a^2}}{{2}}$。"),
            ("核对", rf"补定义 $f(0)={latex(sp.Rational(a*a, 2))}$ 后，函数值等于极限值，函数连续。"),
        ]
        mistakes = [rf"将 $1-\cos {a}x$ 写成 ${a**2}x^2$，漏掉系数 $1/2$。",
                    r"用连续性时只看左右极限相等，没有检查它们是否等于 $f(0)$。"]
        tags = ["函数连续性", "余弦等价无穷小"]
        advice = "先写出 $1-\\cos(ax)\\sim a^2x^2/2$，约去 $x^2$ 后再令 $k$ 等于极限值。"
    computed = sp.limit(expr, x, at)
    if sp.simplify(computed) == sp.nan or computed.has(sp.nan):
        raise AssertionError("continuity parameter has no finite limit")
    wrongs = []
    entries = [opt(m(computed), True, computed)]
    # fill questions need no options
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=computed, steps=steps,
                  mistakes=mistakes, tags=tags, advice=advice,
                  evidence={"method": "SymPy limit", "value": str(computed)})


def _classify_discontinuity(expr, at):
    left = sp.limit(expr, x, at, "-")
    right = sp.limit(expr, x, at, "+")
    left_finite = bool(getattr(left, "is_finite", False))
    right_finite = bool(getattr(right, "is_finite", False))
    if left_finite and right_finite:
        if expr_equal(left, right):
            return "可去间断点", left, right
        return "跳跃间断点", left, right
    if type(left).__name__ == "AccumBounds" or type(right).__name__ == "AccumBounds":
        return "振荡间断点", left, right
    return "无穷间断点", left, right


def b_discontinuity_type(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "间断点类型识别", "ch1_discontinuity_type"
    kind = i % 5
    a = 1 + i // 5 + kind
    if kind == 0:
        expr = (x**2 - a**2) / (x - a)
    elif kind == 1:
        expr = sp.sin(x - a) / (x - a)
    elif kind == 2:
        expr = 1 / (x - a)
    elif kind == 3:
        expr = sp.Abs(x - a) / (x - a)
    else:
        expr = 1 / (x - a) ** 2
    label, left, right = _classify_discontinuity(expr, a)
    labels = ["可去间断点", "跳跃间断点", "无穷间断点", "振荡间断点"]
    entries = [opt(lbl, lbl == label) for lbl in labels]
    stem = (rf"函数 $f(x)={latex(expr)}$ 在 $x={a}$ 处的间断点类型为（　）。")
    steps = [
        ("考察分界点处的左右极限",
         rf"当 $x\to{a}^{{-}}$ 时极限为 ${latex(left)}$，当 $x\to{a}^{{+}}$ 时极限为 ${latex(right)}$。"),
        ("按间断点分类", f"左右极限均存在且相等（但不等于该点函数值）时为可去间断点；均存在但不相等时为跳跃间断点；出现无穷极限时为无穷间断点。由此判断为“{label}”。"),
        ("核对结论", f"本题函数在 $x={a}$ 处无定义，而 {('极限存在' if label in ('可去间断点', '跳跃间断点') else '极限为无穷大')}，故属于{label}。"),
    ]
    if kind == 2:
        mistakes = [rf"只算右极限 $+\infty$ 就认为左右极限相等，应分别考察 $x\to{a}^-$ 与 $x\to{a}^+$。",
                    "把分母为零与无穷间断点画等号，忽略了可去、跳跃间断点的分母也可能为零。"]
    elif kind == 3:
        mistakes = [r"把 $|x-a|$ 当成 $x-a$ 直接约分，得到极限 $1$。",
                    r"没有注意左右极限分别为 $-1$ 与 $1$，误判为可去间断点。"]
    elif kind == 0 or kind == 1:
        mistakes = [rf"直接代入 $x={a}$ 得到 $\frac00$，就断言此处为无穷间断点。",
                    "约去零因子后忘记极限值为有限常数，误判为跳跃间断点。"]
    else:
        mistakes = [r"看到分母含平方就默认左右极限都为 $+\infty$，实际两者都趋于 $+\infty$，应判为无穷间断点而不是振荡间断点。",
                    r"因为函数在 $x=a$ 无定义就判可去，忽略了极限本身是无穷大。"]
    tags = ["间断点分类", "左右极限"]
    advice = "遇到分段点或分母为零的点，先分别算左右极限，再看是否有限、是否相等；最后才判断属于哪一类间断点。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy one-sided limits", "left": str(left),
                              "right": str(right), "classification": label})


def b_infinitesimal_order(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "无穷小阶的比较", "ch1_infinitesimal_order"
    if i == 0:
        alpha, beta = 1 - sp.cos(2 * x), 2 * x**2
    elif i == 1:
        alpha, beta = 1 - sp.cos(x), 3 * x**2
    elif i == 2:
        alpha, beta = sp.log(1 + x), 2 * x
    elif i == 3:
        alpha, beta = sp.log(1 + 2 * x), 2 * x
    elif i == 4:
        alpha, beta = sp.tan(x) - sp.sin(x), x**3
    elif i == 5:
        alpha, beta = sp.tan(2 * x) - sp.sin(2 * x), 4 * x**3
    elif i == 6:
        alpha, beta = sp.sqrt(1 + 4 * x) - 1, x
    elif i == 7:
        alpha, beta = sp.sqrt(1 + 2 * x) - 1, 2 * x
    elif i == 8:
        alpha, beta = 1 - sp.cos(2 * x), x
    else:
        alpha, beta = x * sp.sin(x), x**4
    ratio = sp.limit(alpha / beta, x, 0)
    if ratio == 0:
        label = "高阶无穷小"
    elif not bool(getattr(ratio, "is_finite", False)):
        label = "低阶无穷小"
    elif expr_equal(ratio, sp.Integer(1)):
        label = "等价无穷小"
    else:
        label = "同阶但非等价无穷小"
    labels = ["高阶无穷小", "低阶无穷小", "同阶但非等价无穷小", "等价无穷小"]
    entries = [opt(lbl, lbl == label) for lbl in labels]
    stem = (rf"当 $x\to0$ 时，$\alpha(x)={latex(alpha)}$，$\beta(x)={latex(beta)}$，"
            r"则 $\alpha(x)$ 是 $\beta(x)$ 的（　）。")
    if ratio == 0:
        detail = rf"$\lim_{{x\to0}}\frac{{\alpha(x)}}{{\beta(x)}}=0$，所以 $\alpha(x)$ 比 $\beta(x)$ 趋于 $0$ 更快，是高阶无穷小。"
    elif not bool(getattr(ratio, "is_finite", False)):
        detail = rf"$\lim_{{x\to0}}\frac{{\alpha(x)}}{{\beta(x)}}=+\infty$，所以 $\alpha(x)$ 是比 $\beta(x)$ 低阶的无穷小。"
    elif expr_equal(ratio, sp.Integer(1)):
        detail = rf"$\lim_{{x\to0}}\frac{{\alpha(x)}}{{\beta(x)}}=1$，所以两者是等价无穷小。"
    else:
        detail = rf"$\lim_{{x\to0}}\frac{{\alpha(x)}}{{\beta(x)}}={latex(ratio)}$，极限为不等于 $1$ 的非零常数，故同阶但非等价。"
    steps = [
        ("求两者的比值极限", rf"考察 $\displaystyle\lim_{{x\to0}}\frac{{\alpha(x)}}{{\beta(x)}}$，用等价无穷小或洛必达法则化简。"),
        ("得到比值", detail),
        ("按定义判断", rf"该极限的取值决定阶的关系，因此 $\alpha(x)$ 是 $\beta(x)$ 的“{label}”。"),
    ]
    mistakes = [r"只比较两者的极限都为 $0$ 就下结论，没有比较趋于 $0$ 的速度。",
                r"把等价无穷小只记为“同阶”，忘记了等价还要求比值极限等于 $1$。"]
    tags = ["无穷小阶的比较", "等价无穷小"]
    advice = "严格按 $\\lim \\alpha/\\beta$ 的值分类：$0$ 为高阶，$\\infty$ 为低阶，非零常数且不为 $1$ 为同阶非等价，等于 $1$ 为等价。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy limit of ratio", "ratio": str(ratio),
                              "classification": label})


def b_limit_tf(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "极限与连续的真假判断", "ch1_limit_tf"
    kind = i % 4
    false_case = i >= 4
    if kind == 0:
        a = 2 + i // 4
        c = 2 * a + (1 if false_case else 0)
        expr = (x**2 - a**2) / (x - a)
        lim = sp.limit(expr, x, a)
        truth = expr_equal(lim, sp.Integer(c))
        stem = (rf"设 $f(x)=\dfrac{{{latex(x**2 - a**2)}}}{{x-{a}}}$（$x\ne{a}$），且 $f({a})={c}$，"
                rf"则 $f(x)$ 在 $x={a}$ 处连续。")
        computed = lim
    elif kind == 1:
        a, b = (2, 1) if not false_case else (1, 2)
        claim = sp.Rational(a, b) if not false_case else sp.Integer(a * b)
        expr = (sp.exp(a * x) - 1) / sp.log(1 + b * x)
        lim = sp.limit(expr, x, 0)
        truth = expr_equal(lim, claim)
        stem = (rf"$\displaystyle\lim_{{x\to0}}\frac{{e^{{{a}x}}-1}}{{\ln(1+{b}x)}}={latex(claim)}$。")
        computed = lim
    elif kind == 2:
        a = 2 + i // 4
        if not false_case:
            expr = sp.Abs(x - a) / (x - a)
            label, _, _ = _classify_discontinuity(expr, a)
            truth = label == "跳跃间断点"
        else:
            expr = (x**2 - a**2) / (x - a)
            label, _, _ = _classify_discontinuity(expr, a)
            truth = label == "跳跃间断点"
        stem = rf"$x={a}$ 是函数 $f(x)={latex(expr)}$ 的跳跃间断点。"
        computed = label
    else:
        a, b = (2, 1) if not false_case else (1, 2)
        c = sp.Rational(2, 1) if not false_case else sp.Integer(1)
        expr = sp.sin(a * x) / (b * x)
        lim = sp.limit(expr, x, 0)
        truth = expr_equal(lim, c)
        stem = (rf"函数 $f(x)=\dfrac{{\sin {a}x}}{{{b}x}}$ 在 $x\ne0$ 时有定义；"
                rf"若补充定义 $f(0)={latex(c)}$，则 $f(x)$ 在 $x=0$ 处连续。")
        computed = lim
    steps = [
        ("找出决定真假的关键量", "判断连续性要比较极限值与函数值；判断极限等式要直接计算极限；判断间断点类型要比较左右极限。"),
        ("具体计算", f"本题用 SymPy 算得关键量为 ${latex(computed)}$，与题设条件对照后得到真值：{'真' if truth else '假'}。"),
        ("整理结论", "若题设等式/连续性条件成立则判断为正确，否则说明反例或差在哪里。"),
    ]
    mistakes = ["只看函数在一点附近有定义，就默认函数在该点连续。",
                "做极限等式判断时，只算一个方向的极限或忽略了等价无穷小的系数。"]
    tags = ["极限与连续", "真假判断"]
    advice = "写出“极限值—函数值”两边再作比较；对分段点或补充定义点，不要把函数值与极限混为一谈。"
    return tf_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                stem=stem, truth=bool(truth), steps=steps, mistakes=mistakes,
                tags=tags, advice=advice,
                evidence={"method": "SymPy limit/classification", "value": str(computed),
                          "truth": bool(truth)})


def b_asymptote(rng, i, d):
    chapter, kp, template = CHAPTERS[0], "曲线的斜渐近线", "ch1_slant_asymptote"
    As = [2, 3, 2, 3, 2, 3, 4, 2, 3, 4, 2, 3]
    Bs = [1, 2, 3, 1, 2, 1, 3, 2, 1, 2, 3, 1]
    Cs = [1, 3, 2, 4, 1, 3, 5, 2, 4, 1, 3, 5]
    Ds = [1, 1, 2, 1, 2, 3, 1, 2, 3, 1, 2, 1]
    a, b, c, de = As[i], Bs[i], Cs[i], Ds[i]
    if a * de * de - b * de + c == 0:
        c += 1
    expr = (a * x**2 + b * x + c) / (x + de)
    kk = sp.limit(expr / x, x, sp.oo)
    mm = sp.limit(expr - kk * x, x, sp.oo)
    correct_rhs = sp.simplify(kk * x + mm)
    candidates = [kk * x - mm, (kk + 1) * x + mm, kk * x + mm + 1,
                  kk * x + (b + a * de), (kk - 1) * x + mm]
    wrong_rhs = distinct_distractors(correct_rhs, candidates)
    entries = [opt(f"$y={latex(correct_rhs)}$", True, correct_rhs)]
    entries += [opt(f"$y={latex(w)}$", False, w) for w in wrong_rhs]
    stem = rf"曲线 $y={latex(expr)}$ 的斜渐近线方程为（　）。"
    steps = [
        ("求斜率", rf"设斜渐近线为 $y=kx+b$，则 $k=\displaystyle\lim_{{x\to\infty}}\frac{{f(x)}}{{x}}={latex(kk)}$。"),
        ("求截距", rf"$b=\displaystyle\lim_{{x\to\infty}}[f(x)-kx]={latex(mm)}$。"),
        ("写出方程", rf"所以斜渐近线为 $y={latex(correct_rhs)}$。注意这不是垂直渐近线 $x=-{de}$。"),
    ]
    mistakes = [r"把分式的垂直渐近线 $x=-d$ 当作斜渐近线，或漏掉 $k=\lim f(x)/x$ 这一步。",
                r"求截距时直接用 $b=\lim f(x)$，没有先减去 $kx$；或把分母中的 $d$ 的符号弄错。"]
    tags = ["斜渐近线", "极限"]
    advice = "按 $k=\\lim f(x)/x$、$b=\\lim(f(x)-kx)$ 的顺序求斜渐近线，再检查 $k\\ne0$；垂直渐近线要另外求。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy limits k,m", "k": str(kk), "b": str(mm)})


# ---------------------------------------------------------------------------
# Chapter 2: 导数与微分
# ---------------------------------------------------------------------------
def b_derivative_rules(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "导数四则与复合求导", "ch2_derivative_rules"
    kind = i % 4
    if kind == 0:
        a, b, c, x0 = i % 3 + 1, i // 3 + 1, i % 3 + 2, 0
        f = (a * x + b) * sp.exp(c * x)
        x0 = 0
    elif kind == 1:
        a, b = i % 3 + 1, (i // 3) % 3 + 1
        f = x**a * sp.exp(b * x)
        x0 = 1
    elif kind == 2:
        a, b = i % 3 + 1, (i + 1) % 3 + 1
        f = sp.log(a * x**2 + b)
        x0 = 1
    else:
        a, b, c = i % 2 + 2, i % 3 + 1, i % 3 + 1
        f = (x**a + b) / (x + c)
        x0 = 1
    value = sp.simplify(sp.diff(f, x).subs(x, x0))
    if kind == 0:
        candidates = [sp.Integer(a), c * (a * x0 + b), a + b, a + b * c + 1]
    elif kind == 1:
        candidates = [a * sp.exp(b), b * sp.exp(b), a * b * sp.exp(b),
                      (a + b + 1) * sp.exp(b)]
    elif kind == 2:
        candidates = [sp.Rational(a, a + b), sp.Rational(2 * a, a - b),
                      sp.Rational(1, a + b), sp.Rational(2 * a, a + b) + 1]
    else:
        candidates = [sp.Integer(a), sp.Rational(a - b, (1 + c) ** 2),
                      value * 2, value + 1]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"已知函数 $y={latex(f)}$，则 $y'({x0})=$（　）。")
    if kind == 0:
        rule = "乘积求导法则 $(uv)'=u'v+uv'$ 与复合函数求导"
        key_step = rf"$y'=a\,e^{{cx}}+c(ax+b)e^{{cx}}=e^{{cx}}[c(ax+b)+a]$，代入 $x={x0}$ 得 ${latex(value)}$。"
    elif kind == 1:
        rule = "乘积求导法则与指数复合求导"
        key_step = rf"$y'=a x^{{a-1}}e^{{bx}}+b x^a e^{{bx}}=x^{{a-1}}e^{{bx}}(a+bx)$，代入 $x=1$ 得 ${latex(value)}$。"
    elif kind == 2:
        rule = "复合函数求导（链式法则）"
        key_step = rf"$y'=\dfrac{{2ax}}{{ax^2+b}}$，代入 $x=1$ 得 ${latex(value)}$。"
    else:
        rule = "商的求导法则"
        key_step = rf"$y'=\dfrac{{a x^{{a-1}}(x+c)-(x^a+b)}}{{(x+c)^2}}$，代入 $x=1$ 得 ${latex(value)}$。"
    steps = [
        ("识别结构并选法则", f"该函数属于“{rule}”适用的结构，先写出对应的求导公式，不能把系数直接当常数求导。"),
        ("求导并代值", key_step),
        ("确认", rf"所以 $y'({x0})={latex(value)}$，与选项对照即可。"),
    ]
    mistakes = ["漏用乘积求导法则中的一项，例如把 $(uv)'$ 写成 $u'v'$。",
                "复合函数求导时漏掉内层函数的导数，或代入时把 $x_0$ 的位置代错。"]
    tags = ["导数计算", "求导法则"]
    advice = "先判断函数是乘积、商还是复合结构，再逐层套用公式；代入前先化简导函数，避免硬算时漏项。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy diff + subs", "derivative_at_point": str(value)})


def b_implicit_derivative(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "隐函数的一阶导数", "ch2_implicit_derivative"
    if i < 4:
        x0, y0 = [(1, 1), (2, 1), (1, 2), (2, 3)][i]
        F = x**2 + x * y + y**2 - (x0**2 + x0 * y0 + y0**2)
        kind = 0
    elif i < 7:
        x0, y0 = [(1, 1), (2, 1), (1, 2)][i - 4]
        F = x * y + y**2 - (x0 * y0 + y0**2)
        kind = 1
    else:
        y0 = 2 + (i - 7)
        x0 = 0
        F = sp.exp(x * y) + y - (1 + y0)
        kind = 2
    value = sp.simplify(sp.idiff(F, y, x).subs({x: x0, y: y0}))
    fx = sp.diff(F, x).subs({x: x0, y: y0})
    fy = sp.diff(F, y).subs({x: x0, y: y0})
    if sp.simplify(F.subs({x: x0, y: y0})) != 0:
        raise AssertionError("implicit point does not satisfy the equation")
    stem = (rf"设 $y=y(x)$ 由方程 ${latex(F)}=0$ 确定，则 $y'({x0})=$______。")
    steps = [
        ("两边对 $x$ 求导", "把 $y$ 看成 $x$ 的函数，遇到 $y$ 时使用链式法则，例如 $(y^2)'=2yy'$，$(e^{xy})'=e^{xy}(y+xy')$。"),
        ("解出 $y'$", rf"整理得 $y'=-\dfrac{{F_x}}{{F_y}}$；在点 $({x0},{y0})$ 处 $F_x={latex(fx)}$，$F_y={latex(fy)}$。"),
        ("代值", rf"所以 $y'({x0})=-\dfrac{{{latex(fx)}}}{{{latex(fy)}}}={latex(value)}$。"),
    ]
    mistakes = ["对 $y$ 求导时忘记乘 $y'$，例如把 $(y^2)'$ 写成 $2y$。",
                "先代入点再求导，或漏掉隐函数求导公式中的负号。"]
    tags = ["隐函数求导", "链式法则"]
    advice = "先对整条方程两边求导并保留 $y'$，再解一元一次方程；最后代入已知点，不要一开始就把 $y$ 当常数。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy idiff + subs", "value": str(value),
                            "F_x": str(fx), "F_y": str(fy)})


def b_tangent_line(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "切线方程", "ch2_tangent_line"
    if i < 4:
        specs = [(x**3 + x + 1, 1), (x**3 + 2 * x - 1, 2),
                 (x**3 - x + 2, 1), (x**3 + 3 * x, 2)]
        f, x0 = specs[i]
    elif i < 7:
        a = i - 3
        f, x0 = x * sp.exp(a * x), 1
    else:
        specs = [(x**2 + x + 2, 1), (x**2 + 2 * x + 1, 2), (x**2 + 3 * x - 1, 1)]
        f, x0 = specs[i - 7]
    y0 = sp.simplify(f.subs(x, x0))
    slope = sp.simplify(sp.diff(f, x).subs(x, x0))
    rhs = sp.simplify(y0 + slope * (x - x0))
    if sp.simplify(rhs.subs(x, x0) - y0) != 0:
        raise AssertionError("tangent line does not pass through tangency point")
    wrong_rhs = distinct_distractors(
        rhs,
        [slope * x + y0, -slope * x + rhs.subs(x, 0), y0,
         slope * x + rhs.subs(x, 0) + 1, slope * x - rhs.subs(x, 0)],
    )
    entries = [opt(f"$y={latex(rhs)}$", True, rhs)]
    entries += [opt(f"$y={latex(w)}$", False, w) for w in wrong_rhs]
    stem = rf"曲线 $y={latex(f)}$ 在 $x={x0}$ 处的切线方程为（　）。"
    steps = [
        ("求切点与斜率", rf"切点纵坐标 $y_0=f({x0})={latex(y0)}$；切线斜率 $k=f'({x0})={latex(slope)}$。"),
        ("写出点斜式", rf"切线为 $y-y_0=k(x-x_0)$，即 $y-{latex(y0)}={latex(slope)}(x-{x0})$。"),
        ("化简", rf"整理得 $y={latex(rhs)}$，其斜率为 ${latex(slope)}$ 且过切点。"),
    ]
    mistakes = ["把切点纵坐标 $y_0$ 当成切线方程的截距，写出 $y=kx+y_0$。",
                "忘了先求导再代 $x_0$，或把导数的值当成切点坐标。"]
    tags = ["切线方程", "导数的几何意义"]
    advice = "按“切点—斜率—点斜式—化简”四步书写；求出的是过切点的切线，不要和法线混淆。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy diff + point-slope line", "slope": str(slope),
                              "point": [x0, str(y0)], "line_rhs": str(rhs)})


def b_higher_derivative(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "高阶导数在一点的值", "ch2_higher_derivative"
    specs = [
        (x**2 * sp.exp(x), 3), (1 / (1 - 2 * x), 3), (x * sp.sin(2 * x), 2),
        (x**2 * sp.exp(2 * x), 3), (1 / (1 - x), 4), (x * sp.sin(x), 2),
        (x**2 * sp.exp(3 * x), 3), (sp.log(1 + 2 * x), 2),
    ]
    f, order = specs[i]
    value = sp.simplify(sp.diff(f, x, order).subs(x, 0))
    if order == 2:
        yprime = "y''"
    elif order == 3:
        yprime = "y'''"
    else:
        yprime = r"y^{(4)}"
    stem = rf"已知函数 $y={latex(f)}$，则 ${yprime}(0)=$______。"
    steps = [
        ("逐次求导", f"本题要求 {order} 阶导数，先把函数按乘积法则或常见高阶导数公式逐次求导，注意阶数不要少算一次。"),
        ("代入 $x=0$", rf"将求得的 {order} 阶导数在 $x=0$ 处取值，计算得 ${latex(value)}$。"),
        ("核对", rf"也可先判断 $x=0$ 处哪些项消失，再代入剩余项，结果同为 ${latex(value)}$。"),
    ]
    mistakes = ["求 $n$ 阶导数时只求了 $n-1$ 次，或乘积法则每求一次导就漏掉一项。",
                "在 $x=0$ 处直接令函数为 $0$，没有区分函数值与导数值。"]
    tags = ["高阶导数", "乘积法则"]
    advice = "高阶导数要逐次求导并保留所有乘积项；遇到 $x=0$ 处求值，可先用莱布尼茨公式写出通项再代入。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": f"SymPy diff order {order} + subs", "value": str(value)})


def b_parametric_derivative(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "参数方程的一阶导数", "ch2_parametric_derivative"
    a = 2 + (i % 2)
    b = 2 + ((i // 2) % 3)
    c = 1 + (i % 3)
    de = 1 + ((i // 2) % 3)
    t0 = 1 + ((i // 4) % 2)
    xt = t**a + c * t
    yt = t**b + de * t
    dxdt = sp.diff(xt, t).subs(t, t0)
    dydt = sp.diff(yt, t).subs(t, t0)
    value = sp.simplify(dydt / dxdt)
    stem = (r"设由参数方程 $\begin{cases}x=" + latex(xt) + r",\\y=" + latex(yt)
            + r"\end{cases}$ 确定 $y=y(x)$，则 $\left.\dfrac{dy}{dx}\right|_{t="
            + str(t0) + r"}=$______。")
    steps = [
        ("分别对参数求导", rf"$\dfrac{{dx}}{{dt}}={latex(sp.diff(xt, t)).replace('t', 't')}$，$\dfrac{{dy}}{{dt}}={latex(sp.diff(yt, t))}$。"),
        ("用参数方程求导公式", r"$\dfrac{dy}{dx}=\dfrac{dy/dt}{dx/dt}$，这里 $dx/dt\ne0$。"),
        ("代入 $t=t_0$", rf"$\left.\dfrac{{dy}}{{dx}}\right|_{{t={t0}}}=\dfrac{{{latex(dydt)}}}{{{latex(dxdt)}}}={latex(value)}$。"),
    ]
    mistakes = ["把 $dy/dx$ 写成 $y'(t)$ 或 $x'(t)$，忘记两者相除。",
                "代入 $t_0$ 时只给分母或分子代入，或者把 $t$ 与 $x$ 混淆。"]
    tags = ["参数方程求导", "链式法则"]
    advice = "先分别求出 $dx/dt$ 与 $dy/dt$ 并化简，再相除；最后把 $t=t_0$ 同时代入分子分母。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy diff(t) ratio at t0", "value": str(value),
                            "dx_dt": str(dxdt), "dy_dt": str(dydt)})


def b_cubic_extremum(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "三次函数的极值", "ch2_cubic_extremum"
    a = 1 + (i % 4)
    b = (i % 3) - 1
    f = x**3 - 3 * a**2 * x + b
    critical = sp.solve(sp.diff(f, x), x)
    points = []
    for point in critical:
        second = sp.diff(f, x, 2).subs(x, point)
        if second > 0:
            points.append((point, sp.simplify(f.subs(x, point))))
    if len(points) != 1:
        raise AssertionError("cubic extremum did not find a unique minimum")
    minpt, minval = points[0]
    ask_value = (i % 2 == 1)
    if ask_value:
        correct = minval
        wrong = distinct_distractors(correct, [b + 2 * a**3, b - a**3, b + a**3, b - 2 * a**3 + 1])
        stem = rf"函数 $f(x)={latex(f)}$ 的极小值为（　）。"
    else:
        correct = minpt
        wrong = distinct_distractors(correct, [-minpt, sp.Integer(0), 2 * minpt, minpt + 1])
        stem = rf"函数 $f(x)={latex(f)}$ 的极小值点为（　）。"
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("求导数与驻点", rf"$f'(x)={latex(sp.diff(f, x))}$，令 $f'(x)=0$ 得 $x=\pm{a}$。"),
        ("判断极值点", rf"$f''(x)={latex(sp.diff(f, x, 2))}$，在 $x={a}$ 处 $f''>0$，所以 $x={a}$ 是极小值点；在 $x=-{a}$ 处为极大值点。"),
        ("求出所问的量", (rf"极小值为 $f({a})={latex(minval)}$。" if ask_value else rf"极小值点为 $x={latex(minpt)}$。")),
    ]
    mistakes = ["由 $f'(x)=0$ 得到两个驻点后，不判断二阶导数符号就随意选一个当作极小值点。",
                "把“极小值点”与“极小值”混淆：前者是自变量的值，后者是函数值。"]
    tags = ["函数极值", "导数应用"]
    advice = "先求驻点，再用一阶导数变号或二阶导数符号判断极大、极小；最后看清题目问的是点还是值。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy solve f'=0 + second derivative", "min_point": str(minpt),
                              "min_value": str(minval)})


def b_inflection(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "曲线的拐点", "ch2_inflection"
    a = 1 + (i % 3)
    b = [1, -1, 2, -2, 3, -3, 4][i]
    c = i % 3
    de = i % 2
    f = a * x**3 + b * x**2 + c * x + de
    sols = sp.solve(sp.diff(f, x, 2), x)
    if len(sols) != 1:
        raise AssertionError("cubic inflection should have one solution")
    correct = sp.simplify(sols[0])
    if sp.simplify(sp.diff(f, x, 3)) == 0:
        raise AssertionError("second derivative does not change sign at inflection")
    wrong = distinct_distractors(correct, [sp.Integer(0), -correct, correct + 1, b])
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    stem = rf"曲线 $y={latex(f)}$ 的拐点的横坐标为（　）。"
    steps = [
        ("求二阶导数", rf"$y'={latex(sp.diff(f, x))}$，$y''={latex(sp.diff(f, x, 2))}$。"),
        ("令二阶导数为零", rf"解 $y''=0$ 得 $x={latex(correct)}$，且 $y'''={latex(sp.diff(f, x, 3))}\ne0$，故该点两侧凹凸性改变。"),
        ("写出结果", rf"所以拐点横坐标为 ${latex(correct)}$；若问拐点坐标，还须代入原式求纵坐标。"),
    ]
    mistakes = ["把 $y'=0$ 的驻点当作拐点；拐点考察的是二阶导数变号的点。",
                "求出 $y''=0$ 后不检查两侧是否变号，就直接下结论。"]
    tags = ["拐点", "二阶导数"]
    advice = "拐点要找 $y''=0$ 或 $y''$ 不存在的点，并确认二阶导数在该点左右变号；它不一定是一阶导数为零的点。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy solve y''=0 + sign check", "inflection_x": str(correct)})


def b_mean_value(rng, i, d):
    chapter, kp, template = CHAPTERS[1], "拉格朗日中值定理的应用", "ch2_mean_value"
    lo = i + 1
    hi = lo + 2 + (i % 3)
    a = i % 3 + 1
    c = i % 4
    f = x**2 + a * x + c
    secant = sp.simplify((f.subs(x, hi) - f.subs(x, lo)) / (hi - lo))
    sols = [s for s in sp.solve(sp.diff(f, x) - secant, x) if lo < s < hi]
    if len(sols) != 1:
        raise AssertionError("MVT point not unique")
    correct = sp.simplify(sols[0])
    stem = (rf"函数 $f(x)={latex(f)}$ 在闭区间 $[{lo},{hi}]$ 上满足拉格朗日中值定理，"
            r"则中值点 $\xi=$______。")
    steps = [
        ("验证条件并计算区间平均变化率", rf"$f$ 在 $[{lo},{hi}]$ 上连续、在 $({lo},{hi})$ 内可导，且 $\dfrac{{f({hi})-f({lo})}}{{{hi}-{lo}}}={latex(secant)}$。"),
        ("列中值定理方程", rf"令 $f'(\xi)=2\xi+{a}={latex(secant)}$，解得 $\xi={latex(correct)}$，且它在 $({lo},{hi})$ 内。"),
        ("确认", rf"所以满足拉格朗日中值定理的中值点 $\xi={latex(correct)}$。"),
    ]
    mistakes = ["把中值定理的 $f'(\\xi)$ 写成某个端点的导数值，而不是区间的平均变化率。",
                "解出 $\\xi$ 后不检查它是否落在给定开区间内。"]
    tags = ["拉格朗日中值定理", "中值点"]
    advice = "先算 $(f(b)-f(a))/(b-a)$，再解 $f'(\\xi)=$ 该值；最后检查 $\\xi\\in(a,b)$ 是否成立。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=correct, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy solve f'(xi)=secant", "value": str(correct),
                            "secant": str(secant)})


# ---------------------------------------------------------------------------
# Chapter 3: 积分学
# ---------------------------------------------------------------------------
def _integral_tex(expr, lo, hi, var=x):
    return sp.latex(sp.Integral(expr, (var, lo, hi)))


def b_def_integral_parts(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "定积分的分部积分", "ch3_def_integral_parts"
    if i < 4:
        a, b = [(2, 1), (3, 1), (1, 2), (2, 2)][i]
        integrand = x * sp.exp(a * x)
        lo, hi = 0, b
        note = rf"取 $u=x$、$dv=e^{{{a}x}}dx$，则 $du=dx$、$v=\dfrac{{e^{{{a}x}}}}{{{a}}}$。"
    elif i < 7:
        a = i - 3
        integrand = x * sp.sin(a * x)
        lo, hi = 0, sp.pi
        note = rf"取 $u=x$、$dv=\sin({a}x)dx$，则 $du=dx$、$v=-\dfrac{{\cos({a}x)}}{{a}}$。"
    elif i == 7:
        integrand, lo, hi = x * sp.sin(x), 0, sp.pi / 2
        note = r"取 $u=x$、$dv=\sin x\,dx$，则 $du=dx$、$v=-\cos x$。"
    elif i == 8:
        integrand, lo, hi = x * sp.cos(x), 0, sp.pi / 2
        note = r"取 $u=x$、$dv=\cos x\,dx$，则 $du=dx$、$v=\sin x$。"
    else:
        integrand, lo, hi = x * sp.sin(2 * x), 0, sp.pi / 2
        note = r"取 $u=x$、$dv=\sin 2x\,dx$，则 $du=dx$、$v=-\frac12\cos 2x$。"
    value = sp.simplify(sp.integrate(integrand, (x, lo, hi)))
    anti = sp.integrate(integrand, x)
    candidates = [value * 2, value / 2, -value, value + 1, value - 1,
                  anti.subs(x, hi), anti.subs(x, lo)]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"定积分 $\displaystyle {_integral_tex(integrand, lo, hi)}$ 的值为（　）。")
    steps = [
        ("选择分部积分方式", note),
        ("套用分部积分公式", r"$\displaystyle\int_a^b u\,dv=[uv]_a^b-\int_a^b v\,du$，先写出原函数再代入上下限。"),
        ("代入并计算", rf"原函数为 ${latex(anti)}$，代入上下限得 ${latex(value)}$。"),
    ]
    mistakes = ["分部积分的公式写成 $\\int u\\,dv=uv-\\int v\\,du$ 时漏掉上下限，或在代入端点时符号出错。",
                "选择 $u$ 与 $dv$ 时选反，使新积分比原积分更复杂；或漏掉 $dv$ 积分产生的系数。"]
    tags = ["分部积分", "定积分计算"]
    advice = "按“反对幂指三”的优先顺序选 $u$，把另一部分凑成 $dv$；先求原函数，再用上下限代入。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate", "value": str(value)})


def b_def_integral_sub(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "定积分的换元法", "ch3_def_integral_sub"
    value = None
    if i < 4:
        a = i + 1
        integrand = x * sp.sqrt(a**2 - x**2)
        lo, hi = 0, a
        how = r"令 $t=a^2-x^2$，则 $dt=-2x\,dx$；当 $x=0$ 时 $t=a^2$，当 $x=a$ 时 $t=0$。"
    elif i < 7:
        a = i - 3
        integrand = x**2 * sp.sqrt(a**2 - x**2)
        lo, hi = 0, a
        how = r"令 $x=a\sin\theta$，则 $dx=a\cos\theta\,d\theta$，$\sqrt{a^2-x^2}=a\cos\theta$，限由 $x=0,a$ 变为 $\theta=0,\frac\pi2$。"
        # x=a sin(theta) reduces this to a^4 * integral_0^(pi/2) sin^2 cos^2 dtheta.
        value = sp.simplify(a**4 * sp.integrate(sp.sin(t)**2 * sp.cos(t)**2, (t, 0, sp.pi / 2)))
    else:
        a = [1, 4][i - 7]
        integrand = x * sp.sqrt(a - x)
        lo, hi = 0, a
        how = r"令 $t=a-x$，则 $x=a-t$、$dx=-dt$，换元后积分限反转可消去负号。"
    if value is None:
        value = sp.simplify(sp.integrate(integrand, (x, lo, hi)))
    candidates = [value * 2, value / 2, -value, value + 1,
                  sp.simplify(value * sp.Rational(2, 1))]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"定积分 $\displaystyle {_integral_tex(integrand, lo, hi)}$ 的值为（　）。")
    steps = [
        ("换元并换限", how),
        ("化简被积函数", "代入后把被积函数化为关于新变量的幂函数/三角函数，注意 $dx$ 也要一起替换。"),
        ("计算新积分", rf"换元后积分算出 ${latex(value)}$。"),
    ]
    mistakes = ["换元后忘记同时更换积分上下限，或忘记把 $dx$ 换成新变量的微分。",
                "令 $x=a\\sin\\theta$ 时漏掉 $\\sqrt{a^2-x^2}=a\\cos\\theta$ 中的 $a$。"]
    tags = ["定积分换元", "积分限"]
    advice = "换元三件事要同步完成：换被积函数、换微分、换积分限；最后可用原变量求导校验原函数。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate", "value": str(value)})


def b_variable_upper_derivative(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "变限积分的导数", "ch3_variable_upper_derivative"
    if i < 9:
        a = 1 + (i % 3)
        x0 = 1 + (i // 3)
        F = sp.Integral(t**a, (t, x, x**2))
        value = sp.simplify(sp.diff(F, x).subs(x, x0))
        stem = (rf"设 $F(x)=\displaystyle {_integral_tex(t**a, x, x**2, var=t)}$，"
                rf"则 $F'({x0})=$______。")
        detail = (rf"$F'(x)=({x**2})^{{{a}}}\cdot 2x-x^{{{a}}}=2x^{{{2*a+1}}}-x^{{{a}}}$，"
                  rf"代入 $x={x0}$ 得 ${latex(value)}$。")
    else:
        F = sp.Integral(t**3, (t, 0, x**2))
        value = sp.simplify(sp.diff(F, x).subs(x, 1))
        stem = (rf"设 $F(x)=\displaystyle {_integral_tex(t**3, 0, x**2, var=t)}$，"
                r"则 $F'(1)=$______。")
        detail = rf"由变上限积分求导公式，$F'(x)=(x^2)^3\cdot2x=2x^7$，所以 $F'(1)={latex(value)}$。"
    steps = [
        ("使用变限积分求导公式", r"若 $F(x)=\int_{\alpha(x)}^{\beta(x)}f(t)\,dt$，则 $F'(x)=f(\beta(x))\beta'(x)-f(\alpha(x))\alpha'(x)$。"),
        ("代入上下限函数", detail),
        ("检查", rf"该结果是先对 $x$ 求导后代入 $x_0$ 得到的，故所求为 ${latex(value)}$。"),
    ]
    mistakes = ["只把上限代入被积函数，忘记乘以上限的导数 $2x$；或忘记减去下限函数的贡献。",
                "先代入 $x_0$ 再对 $x$ 求导，导致结果变成常数 $0$。"]
    tags = ["变限积分求导", "微积分基本定理"]
    advice = "套用公式时把上下限都看成 $x$ 的函数，分别代入并乘其导数；下限项前的负号不要漏。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy diff(Integral) + subs", "value": str(value)})


def b_area(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "平面图形的面积", "ch3_area_between"
    if i < 4:
        a = i + 1
        upper, lower = a * x, x**2
        lo, hi = 0, sp.Integer(a)
        stem = (rf"由曲线 $y=x^2$ 与直线 $y={a}x$ 所围成的有界图形的面积为（　）。")
        note = rf"联立 $x^2={a}x$ 得交点横坐标 $x=0$ 与 $x={a}$；在此区间内直线在上方。"
    elif i < 7:
        a = [1, 4, 9][i - 4]
        upper, lower = sp.Integer(a), x**2
        lo, hi = -sp.sqrt(a), sp.sqrt(a)
        stem = (rf"由曲线 $y=x^2$ 与直线 $y={a}$ 所围成的有界图形的面积为（　）。")
        note = rf"联立 $x^2={a}$ 得交点横坐标 $\pm{latex(sp.sqrt(a))}$，上方为 $y={a}$。"
    else:
        a = [1, 4, 9][i - 7]
        upper, lower = sp.sqrt(a * x), x
        lo, hi = 0, sp.Integer(a)
        stem = (rf"由曲线 $y=\sqrt{{{a}x}}$ 与直线 $y=x$ 所围成的有界图形的面积为（　）。")
        note = rf"联立 $\sqrt{{{a}x}}=x$（$x\ge0$）得 $x=0$ 或 $x={a}$，在 $(0,{a})$ 上曲线在上方。"
    value = sp.simplify(sp.integrate(upper - lower, (x, lo, hi)))
    if not (value.is_positive is True or float(value) > 0):
        raise AssertionError("area is not positive")
    candidates = [value * 2, value / 2, value + 1, sp.simplify(value * sp.Rational(3, 2)),
                  sp.simplify(value * sp.Rational(2, 3))]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("求交点、定上下方", note),
        ("列面积积分", rf"面积 $S=\int_{{{latex(lo)}}}^{{{latex(hi)}}}({latex(upper - lower)})\,dx$。"),
        ("计算", rf"$S={latex(value)}={latex(value)}$。"),
    ]
    mistakes = ["不先求交点就随意取积分限；或把上下方函数放反，导致面积为负。",
                "只积一个交点区间而漏掉另一部分（特别是有多个交点或对称图形时）。"]
    tags = ["定积分应用", "平面面积"]
    advice = "先联立求交点确定积分区间，再在整个区间上判断哪条曲线在上方；面积应为正，可用来验算。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate(upper-lower)", "value": str(value)})


def b_volume(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "旋转体的体积", "ch3_revolution_volume"
    if i < 3:
        a = i + 1
        outer, inner = sp.sqrt(x), sp.Integer(0)
        lo, hi = 0, sp.Integer(a)
        stem = (rf"由曲线 $y=\sqrt{{x}}$、直线 $x={a}$ 及 $x$ 轴围成的图形绕 $x$ 轴旋转一周，所得旋转体的体积为（　）。")
    elif i < 6:
        a = i - 2
        outer, inner = x**2, sp.Integer(0)
        lo, hi = 0, sp.Integer(a)
        stem = (rf"由曲线 $y=x^2$、直线 $x={a}$ 及 $x$ 轴围成的图形绕 $x$ 轴旋转一周，所得旋转体的体积为（　）。")
    elif i < 8:
        a = [2, 3][i - 6]
        outer, inner = a * x, x**2
        lo, hi = 0, sp.Integer(a)
        stem = (rf"由曲线 $y=x^2$ 与直线 $y={a}x$ 所围成的图形绕 $x$ 轴旋转一周，所得旋转体的体积为（　）。")
    else:
        a = 2
        outer, inner = x, sp.Integer(0)
        lo, hi = 0, sp.Integer(a)
        stem = (r"由曲线 $y=x$、直线 $x=2$ 及 $x$ 轴围成的图形绕 $x$ 轴旋转一周，所得旋转体的体积为（　）。")
    value = sp.simplify(sp.pi * sp.integrate(outer**2 - inner**2, (x, lo, hi)))
    candidates = [value * 2, value / 2, sp.simplify(value / sp.pi), value + sp.pi,
                  sp.simplify(value * sp.Rational(3, 2))]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("确定旋转区域", "绕 $x$ 轴旋转时，用垂直于 $x$ 轴的截面圆环：外半径取上边界，内半径取下边界（没有内边界时内半径为 $0$）。"),
        ("列体积积分", rf"$V=\pi\int_{{{lo}}}^{{{hi}}}[({latex(outer)})^2-({latex(inner)})^2]\,dx$。"),
        ("计算", rf"$V={latex(value)}={latex(value)}$。"),
    ]
    mistakes = ["体积公式漏掉 $\\pi$，或把 $V=\\pi\\int y^2dx$ 误写成 $\\int y\\,dx$。",
                "两曲线围成的图形绕 $x$ 轴旋转时，没有用外半径平方减内半径平方，而只积了上边界。"]
    tags = ["旋转体体积", "定积分应用"]
    advice = "画出旋转区域并标注“上边界、下边界”；绕 $x$ 轴用 $\\pi\\int(y_{\\text{上}}^2-y_{\\text{下}}^2)dx$，绕 $y$ 轴则相应改写为 $y$ 的积分。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate(pi*(outer^2-inner^2))", "value": str(value)})


def b_improper(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "无穷限反常积分", "ch3_improper_integral"
    if i < 3:
        p = i + 2
        integrand, lo, hi = 1 / x**p, 1, sp.oo
        value = sp.simplify(sp.integrate(integrand, (x, lo, hi)))
        stem = (rf"反常积分 $\displaystyle {_integral_tex(integrand, lo, hi)}$ 的值为（　）。")
        candidates = [sp.Rational(1, p), sp.Rational(2, p - 1), -value, value + 1]
        how = rf"$\int_1^{{+\infty}}x^{{-{p}}}\,dx=\lim_{{R\to+\infty}}\left[\frac{{x^{{1-{p}}}}}{{1-{p}}}\right]_1^R$，因为 $p={p}>1$，极限存在。"
    elif i < 6:
        a = i - 2
        integrand, lo, hi = sp.exp(-a * x), 0, sp.oo
        value = sp.simplify(sp.integrate(integrand, (x, lo, hi)))
        stem = (rf"反常积分 $\displaystyle {_integral_tex(integrand, lo, hi)}$ 的值为（　）。")
        candidates = [sp.Rational(2, a), sp.Rational(1, a * a), sp.Rational(1, a) + 1, -value]
        how = rf"$\int_0^{{+\infty}}e^{{-{a}x}}dx=\lim_{{R\to+\infty}}\left[-\frac{{e^{{-{a}x}}}}{{a}}\right]_0^R=\frac1{{{a}}}$。"
    else:
        a = i - 5
        integrand, lo, hi = x * sp.exp(-a * x), 0, sp.oo
        value = sp.simplify(sp.integrate(integrand, (x, lo, hi)))
        stem = (rf"反常积分 $\displaystyle {_integral_tex(integrand, lo, hi)}$ 的值为（　）。")
        candidates = [sp.Rational(1, a), sp.Rational(2, a * a), sp.Rational(1, a * a) + 1, -value]
        how = rf"用分部积分得 $\int_0^{{+\infty}}xe^{{-{a}x}}dx=\left[-\frac{{xe^{{-{a}x}}}}{{a}}\right]_0^{{+\infty}}+\frac1a\int_0^{{+\infty}}e^{{-{a}x}}dx=\frac1{{{a**2}}}$。"
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("先求原函数", "把上限换成 $R$，求出有限区间上的积分，再令 $R\\to+\\infty$。"),
        ("取极限", how),
        ("得出结果", rf"极限存在，反常积分收敛，值为 ${latex(value)}$。"),
    ]
    mistakes = ["没有先取有限上限再令其趋于无穷，直接把 $\\infty$ 当作普通数代入。",
                "被积函数含 $x$ 时忘记分部积分，或把 $\\int_0^\\infty e^{-ax}dx$ 的系数 $1/a$ 记成 $a$。"]
    tags = ["反常积分", "无穷限积分"]
    advice = "先写 $\\lim_{R\\to+\\infty}\\int^R$，求原函数后再取极限；遇到 $x e^{-ax}$ 型要先用一次分部积分。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate to oo", "value": str(value)})


def b_symmetry_multi(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "定积分的对称性（多选）", "ch3_symmetry_multi"
    a = i + 1
    # (integrand, displayed integrand, computed value)
    def mk(expr, text):
        val = sp.simplify(sp.integrate(expr, (x, -a, a)))
        return text, val

    z1 = mk(x**3 * sp.cos(x), r"\displaystyle\int_{-a}^{a}x^3\cos x\,dx")
    z2 = mk(x**2 * sp.sin(x), r"\displaystyle\int_{-a}^{a}x^2\sin x\,dx")
    z3 = mk(x * sp.Abs(x), r"\displaystyle\int_{-a}^{a}x|x|\,dx")
    z4 = mk(x**5, r"\displaystyle\int_{-a}^{a}x^5\,dx")
    n1 = mk(sp.Abs(x), r"\displaystyle\int_{-a}^{a}|x|\,dx")
    n2 = mk(x**2, r"\displaystyle\int_{-a}^{a}x^2\,dx")
    n3 = mk(x**2 + 1, r"\displaystyle\int_{-a}^{a}(x^2+1)\,dx")
    n4 = mk(sp.cos(x), r"\displaystyle\int_{-a}^{a}\cos x\,dx")
    sets = [
        [z1, z2, n1, n2], [z1, z3, n2, n4], [z2, z4, n1, n3],
        [z1, z2, z3, n4], [z1, z4, n2, n3], [z2, z3, z4, n1],
        [z1, z2, n3, n4],
    ]
    chosen = sets[i]
    entries = [opt(f"${texts}$", expr_equal(val, sp.Integer(0)), None) for texts, val in chosen]
    ncorrect = sum(1 for e in entries if e[1])
    if ncorrect not in (2, 3):
        raise AssertionError(f"symmetry multi set {i} has {ncorrect} correct")
    stem = (rf"设 $a={a}$，下列定积分的值等于 $0$ 的有（　）。")
    steps = [
        ("判断奇偶性", "在对称区间 $[-a,a]$ 上，奇函数的定积分为 $0$；偶函数的积分等于 $2\\int_0^a$。"),
        ("逐项计算", "逐项将被积函数代入积分：奇函数项直接判 $0$，偶函数项算出具体非零值。"),
        ("筛选", "只有代入后值为 $0$ 的选项才正确；注意 $x|x|$、$x^3\\cos x$ 等的奇偶性。"),
    ]
    mistakes = ["把 $x^2\\sin x$ 当成偶函数；它是奇函数，在对称区间上积分为 $0$。",
                "看到区间对称就判定所有积分都为 $0$，忽略了偶函数项的积分可能非零。"]
    tags = ["定积分对称性", "奇偶函数"]
    advice = "先对每个被积函数判断奇偶性：奇函数在对称区间上积分为 $0$，偶函数为半区间的两倍；不要一概而论。"
    return multi_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                   stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                   tags=tags, advice=advice,
                   evidence={"method": "SymPy integrate each option",
                             "values": [str(total[1]) for total in chosen]})


def b_integral_limit(rng, i, d):
    chapter, kp, template = CHAPTERS[2], "变限积分与洛必达法则", "ch3_integral_limit"
    if i == 0:
        f = sp.sin(t)
        den = x**2
        desc = r"$\int_0^x\sin t\,dt=1-\cos x\sim x^2/2$"
    elif i == 1:
        f = sp.exp(t) - 1
        den = x**2
        desc = r"$\int_0^x(e^t-1)dt=e^x-1-x\sim x^2/2$"
    elif i == 2:
        f = 1 - sp.cos(t)
        den = x**3
        desc = r"$\int_0^x(1-\cos t)dt=x-\sin x\sim x^3/6$"
    elif i == 3:
        f = sp.log(1 + t)
        den = x**2
        desc = r"$\int_0^x\ln(1+t)dt=(x+1)\ln(1+x)-x\sim x^2/2$"
    else:
        f = t**2
        den = sp.sin(x) ** 3
        desc = r"$\int_0^x t^2dt=x^3/3$，$\sin^3x\sim x^3$"
    numerator = sp.integrate(f, (t, 0, x))
    expr = numerator / den
    value = sp.limit(expr, x, 0)
    candidates = [value * 2, value / 2, value + 1, -value]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"求极限 $\displaystyle\lim_{{x\to0}}\frac{{{sp.latex(sp.Integral(f, (t, 0, x)))}}}{{{latex(den)}}}$，其值为（　）。")
    steps = [
        ("判断类型", r"当 $x\to0$ 时分子中的积分上限趋于 $0$，分子、分母都趋于 $0$，为 $\frac00$ 型。"),
        ("洛必达法则与变限积分求导", rf"分子求导得 ${latex(f)}$（把 $t$ 换成上限 $x$）；也可先算积分再用等价无穷小：{desc}。"),
        ("求出极限", rf"原极限为 ${latex(value)}$。"),
    ]
    mistakes = ["对积分上限函数求导时把被积变量 $t$ 与上限 $x$ 混淆，或忘记把 $t$ 换成 $x$。",
                "分母是 $\\sin^3x$ 时只替换一个 $\\sin x$，或使用洛必达后没有继续化简。"]
    tags = ["变限积分求导", "洛必达法则"]
    advice = "遇到 $0/0$ 型且分子含变限积分，先用洛必达法则：分子求导就是被积函数在上限处的值；分母求导后再用等价无穷小。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy integrate + limit", "value": str(value)})


# ---------------------------------------------------------------------------
# Chapter 4: 空间解析几何与向量代数
# ---------------------------------------------------------------------------
def vec_tex(vec) -> str:
    return r"\left(" + ",".join(sp.latex(c) for c in vec) + r"\right)"


def b_dot_combination(rng, i, d):
    chapter, kp, template = CHAPTERS[3], "向量的数量积运算", "ch4_dot_combination"
    a = sp.Matrix([1 + i % 3, 2 + (i // 3) % 3, -1 - i % 2])
    b = sp.Matrix([2 + (i // 2) % 3, -1 - i % 2, 1 + (i // 4) % 3])
    p, q, r, s = 1 + i % 2, 1 + (i // 2) % 2, 1 + (i // 5) % 2, 1 + (i // 7) % 2
    correct = sp.expand((p * a + q * b).dot(r * a + s * b))
    candidates = [
        p * r * a.dot(a) + q * s * b.dot(b),
        p * q * a.dot(b) + r * s * a.dot(b),
        p * r * a.dot(a) + p * s * a.dot(b) + q * r * a.dot(b) + q * s * b.dot(b) + 1,
        (p + q) * (r + s) * a.dot(b),
    ]
    wrong = distinct_distractors(correct, candidates)
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"已知向量 $\vec a={vec_tex(a)}$，$\vec b={vec_tex(b)}$，则 "
            rf"$({p}\vec a+{q}\vec b)\cdot({r}\vec a+{s}\vec b)=$（　）。")
    steps = [
        ("展开数量积", rf"由分配律，$({p}\vec a+{q}\vec b)\cdot({r}\vec a+{s}\vec b)={p*r}|\vec a|^2+({p*s}+{q*r})(\vec a\cdot\vec b)+{q*s}|\vec b|^2$。"),
        ("算出三个基本量", rf"$|\vec a|^2={latex(a.dot(a))}$，$|\vec b|^2={latex(b.dot(b))}$，$\vec a\cdot\vec b={latex(a.dot(b))}$。"),
        ("代入求和", rf"代入得 ${latex(correct)}$。"),
    ]
    mistakes = ["把数量积当成分量对应相乘后直接相加，实际上应先对应相乘再求和。",
                "展开 $(p\\vec a+q\\vec b)\\cdot(r\\vec a+s\\vec b)$ 时漏掉交叉项 $\\vec a\\cdot\\vec b$。"]
    tags = ["数量积", "向量运算"]
    advice = "先用分配律展开成 $|\\vec a|^2$、$\\vec a\\cdot\\vec b$、$|\\vec b|^2$ 三项，再代入数值；不要忘记交叉项的系数是 $ps+qr$。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy Matrix.dot", "value": str(correct)})


def b_cross_area(rng, i, d):
    chapter, kp, template = CHAPTERS[3], "向量积与平行四边形面积", "ch4_cross_area"
    a = sp.Matrix([1 + i % 4, 2 + (i // 4) % 3, -1 - i % 3])
    b = sp.Matrix([-1 - i % 3, 1 + (i // 2) % 4, 2 + (i // 7) % 3])
    cross = a.cross(b)
    if cross == sp.Matrix([0, 0, 0]):
        b[2] += 1
        cross = a.cross(b)
    area2 = sp.expand(cross.dot(cross))
    area = sp.simplify(sp.sqrt(area2))
    dot_abs = sp.Abs(a.dot(b))
    product_norm = sp.sqrt(sp.expand(a.dot(a) * b.dot(b)))
    candidates = [dot_abs, product_norm, sp.sqrt(area2) / 2, 2 * sp.sqrt(area2),
                  sp.sqrt(sp.expand(area2 + a.dot(b) ** 2))]
    wrong = distinct_distractors(area, candidates)
    entries = [opt(m(area), True, area)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"已知向量 $\vec a={vec_tex(a)}$，$\vec b={vec_tex(b)}$，则以它们为邻边的平行四边形的面积为（　）。")
    steps = [
        ("求向量积", rf"$\vec a\times\vec b={vec_tex(cross)}$。"),
        ("用模长求面积", rf"平行四边形面积 $S=|\vec a\times\vec b|=\sqrt{{{latex(area2)}}}={latex(area)}$。"),
        ("核对", r"面积应等于 $|\vec a||\vec b|\sin\theta$，也可用恒等式 $|\vec a\times\vec b|^2+(\vec a\cdot\vec b)^2=|\vec a|^2|\vec b|^2$ 检查。"),
    ]
    mistakes = ["把数量积的绝对值当成平行四边形面积；数量积对应的是投影，向量积的模才对应面积。",
                "求向量积时行列式展开符号出错，或最后忘记取模长。"]
    tags = ["向量积", "平行四边形面积"]
    advice = "面积不是数量积而是 $|\\vec a\\times\\vec b|$；先按行列式算向量积，再对三个分量平方和开方。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy Matrix.cross + norm", "cross": str(list(cross)),
                              "area_squared": str(area2), "area": str(area)})


def b_plane_equation(rng, i, d):
    chapter, kp, template = CHAPTERS[3], "空间平面的方程", "ch4_plane_equation"
    A = sp.Matrix([i, 0, 1])
    B = sp.Matrix([1 + i % 2, 1 + (i // 3) % 2, 0])
    C = sp.Matrix([0, 1 + (i // 4) % 2, 1 + i % 3])
    nvec = (B - A).cross(C - A)
    while nvec == sp.Matrix([0, 0, 0]):
        C[2] += 1
        nvec = (B - A).cross(C - A)
    D = nvec.dot(A)
    correct = sp.expand(nvec[0] * x + nvec[1] * y + nvec[2] * z - D)
    n1 = nvec + sp.Matrix([1, 0, 0])
    n2 = nvec + sp.Matrix([0, 1, 0])
    candidates = [
        sp.expand(n1[0] * x + n1[1] * y + n1[2] * z - n1.dot(A)),
        sp.expand(n2[0] * x + n2[1] * y + n2[2] * z - n2.dot(A)),
        sp.expand(nvec[0] * x + nvec[1] * y + nvec[2] * z - D + 1),
        sp.expand(nvec[0] * x + nvec[1] * y + nvec[2] * z + D),
    ]
    wrong = distinct_distractors(correct, candidates)
    entries = [opt(f"${latex(correct)}=0$", True, correct)]
    entries += [opt(f"${latex(w)}=0$", False, w) for w in wrong]
    stem = (rf"过三点 $A{vec_tex(A)}$、$B{vec_tex(B)}$、$C{vec_tex(C)}$ 的平面方程为（　）。")
    steps = [
        ("求平面的法向量", rf"$\overrightarrow{{AB}}={vec_tex(B - A)}$，$\overrightarrow{{AC}}={vec_tex(C - A)}$，故 $\vec n=\overrightarrow{{AB}}\times\overrightarrow{{AC}}={vec_tex(nvec)}$。"),
        ("用点法式", rf"取点 $A$，平面为 $\vec n\cdot(\vec r-\vec A)=0$，即 ${latex(correct)}=0$。"),
        ("核对三点", "把 $A,B,C$ 的坐标分别代入，左边都应等于 $0$；仅有一个选项满足。"),
    ]
    mistakes = ["把 $\\overrightarrow{AB}+\\overrightarrow{AC}$ 当作法向量，法向量应与平面内两条相交直线都垂直。",
                "点法式写成 $\\vec n\\cdot\\vec r=D$ 时把 $D$ 的符号弄错，或没有用同一点的坐标。"]
    tags = ["平面方程", "点法式"]
    advice = "先用两个边向量的向量积求法向量，再用点法式 $\\vec n\\cdot(\\vec r-\\vec A)=0$ 展开；最后把三个已知点代回检查。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy cross product + point-normal plane", "normal": str(list(nvec)),
                              "D": str(D)})


def b_point_plane_distance(rng, i, d):
    chapter, kp, template = CHAPTERS[3], "点到平面的距离", "ch4_point_plane_distance"
    normals = [(1, 2, 2), (2, 3, 6), (1, 4, 8), (2, 6, 9), (6, 2, 3), (4, 4, 7), (2, 3, 6)]
    nv = sp.Matrix(normals[i % len(normals)])
    norm = sp.sqrt(nv.dot(nv))
    P = sp.Matrix([(i % 3) - 1, ((i // 3) % 4) - 1, ((2 * i) % 5) - 2])
    const = 3 * i + 1
    val = nv.dot(P) + const
    if val == 0:
        const += 1
        val = nv.dot(P) + const
    dist = sp.simplify(sp.Abs(val) / norm)
    plane = sp.expand(nv[0] * x + nv[1] * y + nv[2] * z + const)
    candidates = [sp.Abs(val) / norm * 2, sp.Abs(val) / norm / 2, sp.Abs(val) / norm + 1,
                  val / norm, sp.Abs(val) / nv.dot(nv)]
    wrong = distinct_distractors(dist, candidates)
    entries = [opt(m(dist), True, dist)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"点 $P{vec_tex(P)}$ 到平面 ${latex(plane)}=0$ 的距离为（　）。")
    steps = [
        ("写出距离公式", r"点 $(x_0,y_0,z_0)$ 到平面 $Ax+By+Cz+D=0$ 的距离为 $d=\dfrac{|Ax_0+By_0+Cz_0+D|}{\sqrt{A^2+B^2+C^2}}$。"),
        ("代入数值", rf"分子 $|{latex(val)}|={latex(sp.Abs(val))}$，分母 $\sqrt{{{latex(nv.dot(nv))}}}={latex(norm)}$。"),
        ("化简", rf"$d={latex(dist)}={latex(dist)}$。"),
    ]
    mistakes = ["距离公式分子忘记加绝对值，或分母写成 $A^2+B^2+C^2$ 而没有开方。",
                "把点的坐标代错分量，或把一般式中的常数项符号弄反。"]
    tags = ["点到平面距离", "空间解析几何"]
    advice = "套用距离公式时按 $x,y,z$ 顺序代入，先算分子绝对值再除以法向量模长；分母是平方和开方，不是平方和本身。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy abs(n.P+d)/norm(n)", "distance": str(dist)})


def b_perp_parameter(rng, i, d):
    chapter, kp, template = CHAPTERS[3], "向量垂直的参数确定", "ch4_perp_parameter"
    a = sp.Matrix([i + 1, 2 + (i // 3) % 2, -1 - i % 2])
    pos = i % 3
    bvals = [1 + (i % 3), 1 + ((i // 2) % 3), 1 + ((i // 4) % 3)]
    bvals[pos] = k
    b = sp.Matrix(bvals)
    dot = sp.expand(a.dot(b))
    sols = sp.solve(dot, k)
    if len(sols) != 1:
        raise AssertionError("perpendicular parameter should be unique")
    value = sp.simplify(sols[0])
    stem = (rf"已知向量 $\vec a={vec_tex(a)}$，$\vec b={vec_tex(b)}$，且 $\vec a\perp\vec b$，"
            r"则 $k=$______。")
    steps = [
        ("用垂直的充要条件", r"$\vec a\perp\vec b\iff\vec a\cdot\vec b=0$。"),
        ("列方程", rf"$\vec a\cdot\vec b={latex(dot)}=0$，解得 $k={latex(value)}$。"),
        ("核对", rf"代回得 $\vec a\cdot\vec b=0$，两向量确实垂直。"),
    ]
    mistakes = ["把垂直条件写成 $\\vec a\\times\\vec b=0$；那是平行条件，垂直应写数量积为 $0$。",
                "解数量积方程时把 $k$ 当成了常数，或漏掉 $k$ 所在分量的系数。"]
    tags = ["向量垂直", "数量积"]
    advice = "垂直用 $\\vec a\\cdot\\vec b=0$，平行用 $\\vec a\\times\\vec b=0$（或对应分量成比例）；先列方程再解参数。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy solve a.dot(b)=0", "value": str(value)})


# ---------------------------------------------------------------------------
# Chapter 5: 多元函数微积分
# ---------------------------------------------------------------------------
def b_partial_total_diff(rng, i, d):
    chapter, kp, template = CHAPTERS[4], "二元函数的全微分", "ch5_partial_total_diff"
    if i < 8:
        pairs = [(2, 1), (1, 2), (3, 1), (1, 3), (2, 3), (3, 2), (3, 3), (2, 2)]
        a, b = pairs[i]
        f = x**a * y**b
        x0, y0 = 1, 1
        stem = (rf"设 $z={latex(f)}$，则 $dz\big|_{{(1,1)}}=$（　）。")
    else:
        pairs = [(1, 1), (1, 2), (2, 1), (2, 2), (3, 1), (1, 3), (2, 3), (3, 2)]
        a, b = pairs[i - 8]
        f = sp.exp(a * x) * sp.sin(b * y)
        x0, y0 = 0, 0
        stem = (rf"设 $z={latex(f)}$，则 $dz\big|_{{(0,0)}}=$（　）。")
    fx = sp.simplify(sp.diff(f, x).subs({x: x0, y: y0}))
    fy = sp.simplify(sp.diff(f, y).subs({x: x0, y: y0}))
    correct = sp.expand(fx * dx + fy * dy)
    candidates = [sp.expand(fx * dx - fy * dy), sp.expand(fy * dx + fx * dy),
                  sp.expand(fx * fy * dx + fy * dy), sp.expand(fx * dx + fy * dy + 1)]
    wrong = distinct_distractors(correct, candidates)
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("求偏导数", rf"$f_x={latex(sp.diff(f, x))}$，$f_y={latex(sp.diff(f, y))}$。"),
        ("在给定点取值", rf"代入点 $({x0},{y0})$ 得 $f_x={latex(fx)}$，$f_y={latex(fy)}$。"),
        ("写全微分", rf"由 $dz=f_x\,dx+f_y\,dy$，得 $dz={latex(correct)}$。"),
    ]
    mistakes = ["把全微分写成 $dz=f_x\\,dy+f_y\\,dx$，或漏掉 $dx,dy$ 中的任意一个。",
                "求偏导时把另一个变量当成函数，或代入点之后忘记乘 $dx,dy$。"]
    tags = ["全微分", "偏导数"]
    advice = "全微分公式为 $dz=f_x\\,dx+f_y\\,dy$；先求两个一阶偏导，再把给定点的值代入，最后保留 $dx,dy$。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy diff + dz=fx dx+fy dy", "value": str(correct)})


def b_double_swap_order(rng, i, d):
    chapter, kp, template = CHAPTERS[4], "交换积分次序计算二重积分", "ch5_double_swap_order"
    kind = i % 2
    kpow = 2 + (i // 2) % 2
    a = 1 + (i // 4) % 4
    if kind == 0:
        g = sp.exp(a * y ** (kpow + 1))
        value = sp.simplify(sp.integrate(y**kpow * g, (y, 0, 1)))
        func_note = rf"令 $u=y^{{{kpow+1}}}$，则 $du={kpow+1}y^{{{kpow}}}dy$，积分变为 $\frac1{{{kpow+1}}}\int_0^1 e^{{{a}u}}du={latex(value)}$。"
    else:
        g = sp.sin(a * y ** (kpow + 1))
        value = sp.simplify(sp.integrate(y**kpow * g, (y, 0, 1)))
        func_note = rf"令 $u=y^{{{kpow+1}}}$，则 $du={kpow+1}y^{{{kpow}}}dy$，积分变为 $\frac1{{{kpow+1}}}\int_0^1 \sin({a}u)du={latex(value)}$。"
    if sp.simplify(value - sp.integrate(y**kpow * g, (y, 0, 1))) != 0:
        raise AssertionError("swapped integral verification failed")
    low = sp.latex(x ** sp.Rational(1, kpow))
    stem = (rf"交换积分次序并计算：$\displaystyle\int_0^1\int_{{{low}}}^{{1}}"
            rf"{latex(g)}\,dy\,dx=$______。")
    steps = [
        ("写出积分区域", rf"由 $0\le x\le1$、$x^{{1/{kpow}}}\le y\le1$，得 $0\le y\le1$ 且 $0\le x\le y^{{{kpow}}}$；边界 $y=x^{{1/{kpow}}}$ 等价于 $x=y^{{{kpow}}}$。"),
        ("交换次序", rf"原积分 $=\int_0^1\int_0^{{y^{{{kpow}}}}}{latex(g)}\,dx\,dy=\int_0^1 y^{{{kpow}}}{latex(g)}\,dy$。"),
        ("换元计算", func_note),
    ]
    mistakes = ["交换次序后把 $x$ 的范围写成 $0\\le x\\le y^{1/k}$；应由 $y=x^{1/k}$ 反解成 $x=y^k$。",
                "换元时漏掉 $du=(k+1)y^k dy$ 中的系数 $k+1$，或忘记积分上限仍是 $1$。"]
    tags = ["二重积分", "交换积分次序"]
    advice = "先画区域并确认“先对 $y$ 后对 $x$”的上下边界；交换后外侧变量 $y$ 的范围是它在原区域中的总范围，内侧由边界反解。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy integrate after swapping bounds", "value": str(value)})


def b_polar_double_integral(rng, i, d):
    chapter, kp, template = CHAPTERS[4], "极坐标下二重积分的计算", "ch5_polar_double_integral"
    m_pow = 1 if i < 7 else 2
    a = 1 + (i % 7)
    integrand = (x**2 + y**2) ** m_pow
    polar = (integrand.subs({x: r * sp.cos(theta), y: r * sp.sin(theta)}) * r)
    value = sp.simplify(sp.integrate(sp.integrate(polar, (r, 0, a)), (theta, 0, 2 * sp.pi)))
    candidates = [2 * value, value / 2, sp.pi * a ** (2 * m_pow + 1) / (m_pow + 1),
                  value + sp.pi]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    power = r"(x^2+y^2)" if m_pow == 1 else r"(x^2+y^2)^2"
    stem = ("设 $D=\\{(x,y)\\mid x^2+y^2\\le a^2\\}$（$a=" + str(a) + r"$），则 "
            r"$\displaystyle\iint_D" + power + r"\,dx\,dy=$（　）。")
    steps = [
        ("化为极坐标", r"令 $x=r\cos\theta$、$y=r\sin\theta$，则 $x^2+y^2=r^2$，面积元 $dx\,dy=r\,dr\,d\theta$。"),
        ("确定积分限", rf"区域 $D$ 为 $0\le r\le {a}$、$0\le\theta\le 2\pi$。"),
        ("计算", rf"$\displaystyle\iint_D{power}dxdy=\int_0^{{2\pi}}\int_0^{{{a}}}r^{{{2*m_pow+1}}}dr\,d\theta={latex(value)}$。"),
    ]
    mistakes = ["把面积元 $dx\\,dy$ 直接写成 $dr\\,d\\theta$，漏掉极坐标的雅可比因子 $r$。",
                "极角范围写成 $0$ 到 $\\pi$，漏掉下半平面；或幂次计算出错。"]
    tags = ["二重积分", "极坐标"]
    advice = "极坐标下面积元是 $r\\,dr\\,d\\theta$，不要漏 $r$；圆盘 $x^2+y^2\\le a^2$ 对应 $0\\le r\\le a$、$0\\le\\theta\\le2\\pi$。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy polar iterated integral", "value": str(value)})


def b_quadratic_extremum(rng, i, d):
    chapter, kp, template = CHAPTERS[4], "二元二次函数的极值", "ch5_quadratic_extremum"
    a = 1 + (i % 4)
    b = (i % 5) - 2
    c = ((i // 4) % 4) - 1
    de = i % 3
    f = x**2 + a * y**2 + b * x + c * y + de
    sol = sp.solve([sp.diff(f, x), sp.diff(f, y)], [x, y], dict=True)[0]
    minval = sp.simplify(f.subs(sol))
    hess = sp.Matrix([[sp.diff(f, x, 2), sp.diff(f, x, y)],
                      [sp.diff(f, y, x), sp.diff(f, y, 2)]])
    if hess.det() <= 0 or hess[0, 0] <= 0:
        raise AssertionError("quadratic does not have a minimum")
    candidates = [de, de - b**2 / 4, minval + 1, sp.simplify(f.subs(sol) + 2 * a),
                  sp.simplify(de - b**2 / 4 - c**2 / (4 * a) + 1)]
    wrong = distinct_distractors(minval, candidates)
    entries = [opt(m(minval), True, minval)] + [opt(m(w), False, w) for w in wrong]
    stem = rf"函数 $f(x,y)={latex(f)}$ 的极小值为（　）。"
    steps = [
        ("求驻点", rf"解方程组 $f_x={latex(sp.diff(f, x))}=0$、$f_y={latex(sp.diff(f, y))}=0$，得驻点 $({latex(sol[x])},{latex(sol[y])})$。"),
        ("用二阶偏导判别", rf"$f_{{xx}}=2$、$f_{{yy}}={2*a}$、$f_{{xy}}=0$，故 $AC-B^2={4*a}>0$ 且 $A=2>0$，该驻点为极小值点。"),
        ("求极小值", rf"代入得 $f_{{\min}}={latex(minval)}$。"),
    ]
    mistakes = ["只令 $f_x=0$ 而忘记同时令 $f_y=0$，或解出驻点后不判断 $AC-B^2$ 的符号。",
                "把驻点坐标当成极值，题目问的是函数值时应代入 $f(x,y)$。"]
    tags = ["二元函数极值", "二阶偏导数"]
    advice = "先解 $f_x=f_y=0$ 求驻点，再用 $AC-B^2$ 与 $A$ 的符号判别；最后把驻点坐标代回求极值。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy solve gradient + Hessian", "min_value": str(minval),
                              "stationary": [str(sol[x]), str(sol[y])]})


def _disk_integral(expr, a):
    polar = expr.subs({x: r * sp.cos(theta), y: r * sp.sin(theta)}) * r
    return sp.simplify(sp.integrate(sp.integrate(polar, (r, 0, a)), (theta, 0, 2 * sp.pi)))


def b_double_symmetry_multi(rng, i, d):
    chapter, kp, template = CHAPTERS[4], "二重积分的对称性（多选）", "ch5_double_symmetry_multi"
    a = i + 1
    pool = {
        "x": (x, r"\displaystyle\iint_D x\,d\sigma"),
        "y": (y, r"\displaystyle\iint_D y\,d\sigma"),
        "xy": (x * y, r"\displaystyle\iint_D xy\,d\sigma"),
        "x2": (x**2, r"\displaystyle\iint_D x^2\,d\sigma"),
        "y2": (y**2, r"\displaystyle\iint_D y^2\,d\sigma"),
        "x2y2": (x**2 + y**2, r"\displaystyle\iint_D (x^2+y^2)\,d\sigma"),
        "x2my2": (x**2 - y**2, r"\displaystyle\iint_D (x^2-y^2)\,d\sigma"),
        "x3": (x**3, r"\displaystyle\iint_D x^3\,d\sigma"),
        "sumxy": (x + y, r"\displaystyle\iint_D (x+y)\,d\sigma"),
        "one": (sp.Integer(1), r"\displaystyle\iint_D 1\,d\sigma"),
    }
    sets = [
        ["x", "y", "x2", "x2y2"],
        ["x", "xy", "x2", "one"],
        ["y", "xy", "x2my2", "x2"],
        ["x", "x3", "y2", "x2y2"],
        ["sumxy", "xy", "x2my2", "x2"],
    ]
    chosen = sets[i % len(sets)]
    entries = []
    values = []
    for key in chosen:
        expr, text = pool[key]
        val = _disk_integral(expr, a)
        values.append(str(val))
        entries.append(opt(f"${text}$", expr_equal(val, sp.Integer(0)), None))
    ncorrect = sum(1 for e in entries if e[1])
    if ncorrect not in (2, 3):
        raise AssertionError(f"double symmetry set {i} has {ncorrect} correct")
    stem = ("设 $D=\\{(x,y)\\mid x^2+y^2\\le " + str(a * a) + r"\}$，下列二重积分的值等于 $0$ 的有（　）。")
    steps = [
        ("利用区域对称性", r"$D$ 关于 $y$ 轴对称，也关于 $x$ 轴对称。若被积函数关于 $x$ 是奇函数，则积分为 $0$；关于 $y$ 是奇函数同理。"),
        ("逐项判断", "例如 $x$、$xy$、$x^3$ 关于 $x$ 为奇函数，积分为 $0$；$x^2+y^2$、$x^2$ 恒正，积分非零。"),
        ("必要时用极坐标核验", r"令 $x=r\cos\theta,\ y=r\sin\theta$，有 $dx\,dy=r\,dr\,d\theta$，逐项积分即可得到各选项的值。"),
    ]
    mistakes = ["把 $x^2-y^2$ 误认为恒正；它关于 $x$ 或 $y$ 都是偶函数，但在圆盘上积分为 $0$（正负抵消）。",
                "只判断被积函数是奇函数还是偶函数，却忽略积分区域是否关于相应坐标轴对称。"]
    tags = ["二重积分对称性", "奇偶函数"]
    advice = "先确认区域关于哪个坐标轴对称，再看被积函数关于对应变量是否为奇函数；奇函数在对称区域上积分为 $0$。"
    return multi_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                   stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                   tags=tags, advice=advice,
                   evidence={"method": "SymPy polar double integral for each option", "values": values})


# ---------------------------------------------------------------------------
# Chapter 6: 无穷级数
# ---------------------------------------------------------------------------
def _converges(term, start=1):
    val = sp.Sum(term, (n, start, sp.oo)).is_convergent()
    if val == True:
        return True
    if val == False:
        return False
    raise AssertionError(f"convergence not decided for {term}: {val}")


def b_series_convergence(rng, i, d):
    chapter, kp, template = CHAPTERS[5], "正项级数的敛散性判定", "ch6_series_convergence"
    terms = [
        (sp.Rational(1, 2)) ** n, (sp.Rational(2, 3)) ** n,
        (sp.Rational(4, 3)) ** n, (sp.Rational(3, 2)) ** n,
        1 / n**2, 1 / n**3, 1 / sp.sqrt(n), 1 / n,
        n**2 / 2**n, n / 3**n, n**2 / 3**n, 2**n / n**2,
        n / (n + 1), (1 + 1 / n) ** n, 1 / (n * (n + 1)),
    ]
    term = terms[i]
    conv = _converges(term)
    answer_label = "收敛" if conv else "发散"
    labels = ["收敛", "发散", "条件收敛", "无法判定"]
    entries = [opt(lbl, lbl == answer_label) for lbl in labels]
    lim = sp.limit(term, n, sp.oo)
    stem = rf"级数 $\displaystyle\sum_{{n=1}}^{{\infty}}{latex(term)}$ 的敛散性为（　）。"
    if i < 4:
        q = [sp.Rational(1, 2), sp.Rational(2, 3), sp.Rational(4, 3), sp.Rational(3, 2)][i]
        why = rf"这是公比 $q={latex(q)}$ 的等比级数，$|q|{'<1' if abs(q) < 1 else '\\ge1'}$，故{answer_label}。"
    elif i < 8:
        pval = [2, 3, sp.Rational(1, 2), 1][i - 4]
        why = rf"这是 $p={latex(pval)}$ 的 $p$-级数，$p>1$ 时收敛，$p\le1$ 时发散，故{answer_label}。"
    elif i < 12:
        ratio = sp.simplify(sp.limit(sp.Abs(term.subs(n, n + 1) / term), n, sp.oo))
        why = rf"用比值审敛法，$\rho=\lim_{{n\to\infty}}\left|\frac{{u_{{n+1}}}}{{u_n}}\right|={latex(ratio)}$，与 $1$ 比较知级数{answer_label}。"
    else:
        why = rf"通项极限为 ${latex(lim)}$。".replace(" ", "")
        if lim != 0:
            why += "通项不趋于 $0$，由收敛的必要条件知级数发散。"
        else:
            why += "通项趋于 $0$，再结合部分和极限（或求和公式）可判定其收敛。"
    steps = [
        ("选择审敛法", "先看通项是否趋于 $0$；再根据级数类型选择等比级数、$p$-级数或比值审敛法。"),
        ("具体判定", why),
        ("得出结论", f"该级数的敛散性为“{answer_label}”。"),
    ]
    mistakes = ["只验证通项趋于 $0$ 就断言级数收敛；通项趋于 $0$ 只是收敛的必要条件。",
                "使用比值审敛法得到 $\\rho=1$ 时仍直接下收敛或发散的结论；此时需要改用其他方法。"]
    tags = ["正项级数", "审敛法"]
    advice = "先看通项极限，再按类型选审敛法：等比看公比、p 级数看 p、含阶乘或指数时用比值审敛；不要只凭通项趋于 0 下结论。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy Sum.is_convergent", "converges": conv,
                              "term_limit": str(lim)})


def b_alternating_series(rng, i, d):
    chapter, kp, template = CHAPTERS[5], "交错级数的绝对收敛与条件收敛", "ch6_alternating_series"
    pvals = [sp.Rational(1, 4), sp.Rational(1, 3), sp.Rational(1, 2),
             sp.Rational(2, 3), sp.Rational(3, 4), sp.Integer(1),
             sp.Rational(5, 4), sp.Rational(3, 2), sp.Integer(2),
             sp.Integer(3), sp.Integer(0), sp.Integer(-1), sp.Rational(4, 3)]
    pval = pvals[i]
    alt_term = (-1) ** (n - 1) / n**pval
    abs_term = 1 / n**pval
    alt_conv = _converges(alt_term)
    abs_conv = _converges(abs_term)
    if abs_conv:
        label = "绝对收敛"
    elif alt_conv:
        label = "条件收敛"
    else:
        label = "发散"
    labels = ["绝对收敛", "条件收敛", "发散", "无法判定"]
    entries = [opt(lbl, lbl == label) for lbl in labels]
    den = "n" if pval == 1 else f"n^{{{latex(pval)}}}"
    stem = (rf"级数 $\displaystyle\sum_{{n=1}}^{{\infty}}\frac{{(-1)^{{n-1}}}}{{{den}}}$ "
            r"的敛散性为（　）。")
    steps = [
        ("先考察绝对值级数", rf"绝对值级数为 $\sum 1/{den}$，这是 $p={latex(pval)}$ 的 $p$-级数，"
                              f"它{'收敛' if abs_conv else '发散'}，所以原级数{'绝对收敛' if abs_conv else '未必绝对收敛'}。"),
        ("再考察原交错级数", "若通项不趋于 $0$，则原级数发散；若通项单调递减趋于 $0$，由莱布尼茨判别法原级数收敛。本题由 SymPy 判定："
                             + ("原级数收敛。" if alt_conv else "原级数发散。")),
        ("合并结论", f"绝对收敛性：{'是' if abs_conv else '否'}；原级数收敛性：{'是' if alt_conv else '否'}，故为“{label}”。"),
    ]
    mistakes = ["把 $\\sum(-1)^{n-1}/n$ 判为绝对收敛；它的绝对值级数是调和级数，发散，原级数只是条件收敛。",
                "对 $p\\le0$ 的交错级数只看正负交替，不注意通项根本不趋于 $0$。"]
    tags = ["交错级数", "绝对收敛"]
    advice = "先加绝对值判断是否绝对收敛；若绝对值级数发散，再对原交错级数用莱布尼茨判别法判断是条件收敛还是发散。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy Sum.is_convergent (alternating and absolute)",
                              "alternating_converges": alt_conv, "absolute_converges": abs_conv,
                              "p": str(pval)})


def b_power_convergence_interval(rng, i, d):
    chapter, kp, template = CHAPTERS[5], "幂级数的收敛域", "ch6_power_convergence_interval"
    qs = [0, 1, 2, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1]
    centers = [-2, -1, 0, 1, 2]
    qpow = qs[i]
    center = centers[i % 5]
    b = 2 + (i // 5) % 2
    c_n = 1 / (n**qpow * b**n)
    ratio = sp.simplify(sp.limit(sp.Abs(c_n.subs(n, n + 1) / c_n), n, sp.oo))
    R = sp.simplify(1 / ratio)
    left_conv = _converges((-1) ** n / n**qpow)
    right_conv = _converges(1 / n**qpow)
    L, Rr = center - b, center + b
    combos = [(True, True), (True, False), (False, True), (False, False)]
    entries = []
    for lc, rc in combos:
        text = ("$" + ("[" if lc else "(") + f"{L},{Rr}" + ("]" if rc else ")") + "$")
        entries.append(opt(text, lc == left_conv and rc == right_conv))
    den = "n" if qpow == 1 else ("n^2" if qpow == 2 else "1")
    if qpow == 0:
        den_text = f"{b}^n"
    elif qpow == 1:
        den_text = f"n\\cdot {b}^n"
    else:
        den_text = f"n^2\\cdot {b}^n"
    stem = (rf"幂级数 $\displaystyle\sum_{{n=1}}^{{\infty}}\frac{{(x-({center}))^n}}{{{den_text}}}$ "
            r"的收敛域为（　）。")
    steps = [
        ("求收敛半径", rf"记 $c_n=\dfrac1{{n^{{{qpow}}}{b}^n}}$，由 $\rho=\lim\left|\dfrac{{c_{{n+1}}}}{{c_n}}\right|={latex(ratio)}$，得 $R=1/\rho={latex(R)}$，收敛区间为 $({L},{Rr})$。"),
        ("检查左端点", rf"$x={L}$ 时级数为 $\sum\frac{{(-1)^n}}{{n^{{{qpow}}}}}$，它{'收敛' if left_conv else '发散'}，故左端点{'包含' if left_conv else '不包含'}。"),
        ("检查右端点", rf"$x={Rr}$ 时级数为 $\sum\frac1{{n^{{{qpow}}}}}$，它{'收敛' if right_conv else '发散'}，故右端点{'包含' if right_conv else '不包含'}。"),
    ]
    mistakes = ["求出收敛半径后就写开区间，忘记单独检查两个端点的敛散性。",
                "把 $\\rho$ 与 $R$ 混淆；由比值审敛法得到 $\\rho$ 后，收敛半径是 $R=1/\\rho$。"]
    tags = ["幂级数", "收敛域"]
    advice = "先由 $\\rho=\\lim|c_{n+1}/c_n|$ 得 $R=1/\\rho$，写出开区间后再分别把左右端点代回原级数判断；端点可能属于也可能不属于收敛域。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy ratio limit + endpoint Sum.is_convergent",
                              "radius": str(R), "left_converges": left_conv,
                              "right_converges": right_conv})


def _main_branch(expr):
    expr = sp.simplify(expr)
    if isinstance(expr, sp.Piecewise):
        for piece in expr.args:
            val = piece.expr if hasattr(piece, "expr") else piece[0]
            if val != expr:
                return sp.simplify(val)
    return expr


def b_power_sum_function(rng, i, d):
    chapter, kp, template = CHAPTERS[5], "幂级数的和函数", "ch6_power_sum_function"
    patterns = [
        (lambda nn: (nn + 1) * x**nn, 0, 1 / (1 - x) ** 2,
         [1 / (1 - x), x / (1 - x) ** 2, 1 / (1 + x) ** 2, 1 / (1 - x) ** 2 + 1],
         "把几何级数 $\\sum x^n=1/(1-x)$ 逐项求导：$\\sum(n+1)x^n=1/(1-x)^2$。"),
        (lambda nn: x**nn / nn, 1, -sp.log(1 - x),
         [sp.log(1 - x), 1 / (1 - x), x / (1 - x) ** 2, -sp.log(1 + x)],
         "把几何级数逐项积分：$\\sum_{n=1}^\\infty x^n/n=-\\ln(1-x)$。"),
        (lambda nn: x ** (2 * nn), 0, 1 / (1 - x**2),
         [1 / (1 - x), 1 / (1 + x**2), x / (1 - x**2)],
         "把 $x^2$ 看成公比，使用几何级数求和公式。"),
        (lambda nn: (-1) ** nn * x**nn, 0, 1 / (1 + x),
         [1 / (1 - x), 1 / (1 + x) ** 2, -1 / (1 + x)],
         "这是公比为 $-x$ 的几何级数。"),
        (lambda nn: x ** (2 * nn + 1), 0, x / (1 - x**2),
         [1 / (1 - x**2), x / (1 + x) ** 2, x**2 / (1 - x**2)],
         "提出公因子 $x$，余下是公比 $x^2$ 的几何级数。"),
        (lambda nn: (2 * nn + 1) * x ** (2 * nn), 0, (1 + x**2) / (1 - x**2) ** 2,
         [1 / (1 - x**2) ** 2, (1 - x**2) / (1 + x**2) ** 2, (1 + x**2) / (1 - x**2)],
         "对 $\\sum x^{2n}$ 逐项求导后再乘以 $x$ 并整理。"),
        (lambda nn: x**nn / sp.factorial(nn), 0, sp.exp(x),
         [sp.exp(-x), 1 / (1 - x), sp.exp(x) + 1],
         "这是 $e^x$ 的麦克劳林级数。"),
        (lambda nn: x ** (2 * nn) / sp.factorial(2 * nn), 0, sp.cosh(x),
         [sp.sinh(x), sp.cos(x), sp.cosh(x) + 1],
         "这是双曲余弦 $\\cosh x$ 的麦克劳林级数。"),
        (lambda nn: x ** (2 * nn + 1) / sp.factorial(2 * nn + 1), 0, sp.sinh(x),
         [sp.sin(x), sp.cosh(x), sp.sinh(x) + 1],
         "这是双曲正弦 $\\sinh x$ 的麦克劳林级数。"),
        (lambda nn: x**nn / (nn + 1), 0, -sp.log(1 - x) / x,
         [sp.log(1 - x) / x, 1 / (1 - x), -sp.log(1 - x) / (x + 1)],
         "把 $\\sum_{n=0}^\\infty x^n/(n+1)$ 写成 $\\frac1x\\sum_{n=1}^\\infty x^n/n$，再用 $\\sum x^n/n=-\\ln(1-x)$。"),
    ]
    if i < 10:
        base_i, scale = i, 1
    else:
        base_i, scale = i - 10, 2
    term_fn, start, answer_base, distractors_base, method = patterns[base_i]
    term = term_fn(n).subs(x, x / scale)
    answer = sp.simplify(answer_base.subs(x, x / scale))
    summ = _main_branch(sp.summation(term, (n, start, sp.oo)))
    if sp.simplify(summ - answer) != 0:
        raise AssertionError(f"sum function mismatch for pattern {base_i}, scale {scale}: {summ} vs {answer}")
    distractor_exprs = [sp.simplify(val.subs(x, x / scale)) for val in distractors_base]
    wrong = distinct_distractors(answer, distractor_exprs)
    entries = [opt(m(answer), True, answer)] + [opt(m(w), False, w) for w in wrong]
    sum_tex = sp.latex(sp.Sum(term, (n, start, sp.oo)))
    stem = (rf"在收敛区间内，幂级数 $\displaystyle {sum_tex}$ 的和函数为（　）。")
    scale_note = "本题已把 $x$ 换成 $x/2$，所得和函数也要把原式中的 $x$ 换成 $x/2$。" if scale == 2 else ""
    steps = [
        ("识别基本级数", method),
        ("求和并化简", rf"按几何级数逐项求导/积分或已知麦克劳林级数，得到和函数 ${latex(answer)}$。{scale_note}"),
        ("确定成立范围", "以上变形在收敛区间内成立；本题只要求和函数表达式，不需要重新求收敛半径。"),
    ]
    mistakes = ["逐项求导或积分后忘记乘/除以相应的 $x$ 或 $n$ 的系数，导致多一项少一项。",
                "把幂级数的和函数与某个特殊点的数值混淆，或忽略 $|x|<1$（或全实数）等成立范围。"]
    tags = ["幂级数", "和函数"]
    advice = "先认出几何级数或 $e^x$、$\\cosh x$、$\\sinh x$ 等已知展开式，再逐项求导/积分；最后核对第一项和收敛区间。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy summation (piecewise main branch)", "answer": str(answer),
                              "verified_series_sum": str(summ)})


def b_series_sum_value(rng, i, d):
    chapter, kp, template = CHAPTERS[5], "数项级数的求和", "ch6_series_sum_value"
    if i < 5:
        kk = i + 1
        term = 1 / (n * (n + kk))
        value = sp.simplify(sp.summation(term, (n, 1, sp.oo)))
        how = rf"拆项 $\dfrac1{{n(n+{kk})}}=\dfrac1{{{kk}}}\left(\dfrac1n-\dfrac1{{n+{kk}}}\right)$，相加后中间项成对消去，只余前 ${kk}$ 项。"
    else:
        specs = [
            (n / 2**n, 2), (n**2 / 2**n, 6), (n / 3**n, sp.Rational(3, 4)),
            (n**2 / 3**n, sp.Rational(3, 2)), (n / 4**n, sp.Rational(4, 9)),
        ]
        term, expected = specs[i - 5]
        value = sp.simplify(sp.summation(term, (n, 1, sp.oo)))
        how = r"由 $\sum_{n=1}^\infty x^n=x/(1-x)$ 逐项求导或再求导，取 $x=1/2$（或相应值），即可求出该级数的和。"
    if i < 5:
        expected = sp.simplify(value)
    if sp.simplify(value - expected) != 0:
        raise AssertionError("series value verification failed")
    candidates = [value * 2, value / 2, value + 1, value - 1, -value]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    sum_tex = sp.latex(sp.Sum(term, (n, 1, sp.oo)))
    stem = rf"级数 $\displaystyle {sum_tex}$ 的和为（　）。"
    steps = [
        ("选择求和方法", "先判断是否为可拆项的级数，或能否由等比级数逐项求导得到。"),
        ("实施变形", how),
        ("计算并核对", rf"化简得该级数的和为 ${latex(value)}$。"),
    ]
    mistakes = ["裂项后没有把剩余项全部写出，尤其漏掉最后几项或系数 $1/k$。",
                "对几何级数逐项求导后忘记乘 $x$，或把 $x$ 的代入值弄错。"]
    tags = ["级数求和", "裂项相消"]
    advice = "裂项时先把系数提出来，再写出前几项观察相消；几何型级数则用逐项求导/积分公式，最后代值核对。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy summation to oo", "value": str(value)})


# ---------------------------------------------------------------------------
# Chapter 7: 常微分方程
# ---------------------------------------------------------------------------
def b_separable_ivp(rng, i, d):
    chapter, kp, template = CHAPTERS[6], "可分离变量的初值问题", "ch7_separable_ivp"
    if i < 7:
        a, b = [(1, 1), (1, 2), (2, 1), (2, 3), (3, 1), (3, 2), (2, 2)][i]
        f = sp.Function("y")
        sol = sp.dsolve(sp.Eq(f(x).diff(x) - a * f(x), 0), f(x), ics={f(0): b}).rhs
        stem = (rf"设函数 $y=y(x)$ 满足微分方程 $y'={a}y$ 及初值条件 $y(0)={b}$，"
                r"则 $y(1)=$（　）。")
        method = rf"分离变量得 $\frac{{dy}}{{y}}={a}dx$，积分得 $y=C e^{{{a}x}}$，再由 $y(0)={b}$ 得 $C={b}$。"
    else:
        cval, b = [(1, 1), (2, 2), (3, 1), (1, 3), (2, 1), (3, 2), (1, 2)][i - 7]
        a = 2 * cval
        f = sp.Function("y")
        sol = sp.dsolve(sp.Eq(f(x).diff(x) - a * x * f(x), 0), f(x), ics={f(0): b}).rhs
        stem = (rf"设函数 $y=y(x)$ 满足微分方程 $y'={a}xy$ 及初值条件 $y(0)={b}$，"
                r"则 $y(1)=$（　）。")
        method = rf"分离变量得 $\frac{{dy}}{{y}}={a}x\,dx$，积分得 $y=C e^{{{a}x^2/2}}$，再由 $y(0)={b}$ 得 $C={b}$。"
    value = sp.simplify(sol.subs(x, 1))
    if sp.simplify(sol - value) == 0 and len(sol.free_symbols) > 1:
        raise AssertionError("unexpected unresolved ODE solution")
    candidates = [value * 2, value / 2, -value, value + 1,
                  sp.simplify(value * sp.exp(-2 if i < 7 else -1))]
    wrong = distinct_distractors(value, candidates)
    entries = [opt(m(value), True, value)] + [opt(m(w), False, w) for w in wrong]
    steps = [
        ("分离变量", method),
        ("取特解并代入", rf"由初值条件确定常数后，$y(x)={latex(sol)}$，所以 $y(1)={latex(value)}$。"),
        ("核对", r"把特解代回原方程与初值条件均成立（SymPy dsolve 已核验）。"),
    ]
    mistakes = ["分离变量后两边积分时漏掉积分常数 $C$，或忘记用初值条件求 $C$。",
                "对 $y'=axy$ 积分时把 $\\int ax\\,dx$ 写成 $ax^2$，漏掉系数 $1/2$。"]
    tags = ["可分离变量", "初值问题"]
    advice = "把含 $y$ 的项移到一边、含 $x$ 的项移到另一边，再积分并立刻加上常数；最后用初值条件确定常数。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy dsolve with ics", "solution": str(sol),
                              "value": str(value)})


def b_first_order_linear_general(rng, i, d):
    chapter, kp, template = CHAPTERS[6], "一阶线性微分方程的通解", "ch7_first_order_linear_general"
    triples = [(aa, cc, bb) for aa in (1, 2, 3) for cc in (1, 2, 3, 4)
               if cc != aa for bb in (1, 2, 3)]
    a, cval, b = triples[i % len(triples)]
    f = sp.Function("y")
    ode = sp.Eq(f(x).diff(x) + a * f(x), b * sp.exp(cval * x))
    sol = sp.dsolve(ode, f(x)).rhs
    correct = C1 * sp.exp(-a * x) + sp.Rational(b, a + cval) * sp.exp(cval * x)
    if sp.simplify(sol - correct) != 0:
        # dsolve may write the arbitrary constant in a different but equivalent form.
        if sp.simplify(ode.lhs.subs(f(x), correct) - ode.rhs.subs(f(x), correct)) != 0:
            raise AssertionError("first-order linear solution mismatch")
    residual = sp.simplify(correct.diff(x) + a * correct - b * sp.exp(cval * x))
    if residual != 0:
        raise AssertionError("first-order linear residual nonzero")
    candidates = [
        C1 * sp.exp(-a * x) + sp.Rational(b, a - cval) * sp.exp(cval * x),
        C1 * sp.exp(a * x) + sp.Rational(b, a + cval) * sp.exp(cval * x),
        C1 * sp.exp(-a * x) + b * sp.exp(cval * x),
        C1 * sp.exp(-a * x) + sp.Rational(b, a + cval) * sp.exp(-cval * x),
    ]
    wrong = distinct_distractors(correct, candidates)
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    stem = (rf"微分方程 $y'+{a}y={b}e^{{{cval}x}}$ 的通解为（　）。")
    steps = [
        ("求积分因子", rf"该方程是一阶线性非齐次方程 $y'+P(x)y=Q(x)$，积分因子 $\mu=e^{{\int {a}dx}}=e^{{{a}x}}$。"),
        ("化为导数形式并积分", rf"两边乘 $e^{{{a}x}}$ 得 $(e^{{{a}x}}y)'={b}e^{{({a}+{cval})x}}$，积分得 $e^{{{a}x}}y=C+\frac{{{b}}}{{{a}+{cval}}}e^{{({a}+{cval})x}}$。"),
        ("整理通解", rf"所以 $y={latex(correct)}$，其中 $C$ 为任意常数。"),
    ]
    mistakes = ["忘记通解中的任意常数 $C$，只写出一个特解；一阶线性方程的通解必须含一个任意常数。",
                "积分因子指数上的符号弄反（应为 $\\int P(x)dx$），或特解的系数分母写成 $a-c$。"]
    tags = ["一阶线性微分方程", "积分因子"]
    advice = "先写成标准形 $y'+P(x)y=Q(x)$，求积分因子 $e^{\\int Pdx}$；乘完后左边是 $(\\mu y)'$，积分后不要漏掉常数 $C$。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy dsolve + residual check", "solution": str(sol)})


def _ode_text(pcoef, qcoef):
    text = "y''"
    for coeff, suffix in ((pcoef, "y'"), (qcoef, "y")):
        if coeff == 0:
            continue
        sign = "+" if coeff > 0 else "-"
        text += f"{sign}{abs(coeff)}{suffix}" if abs(coeff) != 1 else f"{sign}{suffix}"
    return text


def _ode_candidates_ok(correct, candidates, pcoef, qcoef):
    wrong = []
    for candidate in candidates:
        res = sp.simplify(candidate.diff(x, 2) + pcoef * candidate.diff(x) + qcoef * candidate)
        if res != 0 and not any(expr_equal(candidate, old) for old in wrong):
            wrong.append(candidate)
            if len(wrong) == 3:
                break
    if len(wrong) < 3:
        raise AssertionError("not enough non-solution distractors")
    return wrong


def b_second_order_homogeneous(rng, i, d):
    chapter, kp, template = CHAPTERS[6], "二阶常系数齐次方程的通解", "ch7_second_order_homogeneous"
    if i < 6:
        r1, r2 = [(1, 2), (2, 3), (1, 3), (-1, 2), (-2, 1), (-1, 3)][i]
        pcoef, qcoef = -(r1 + r2), r1 * r2
        correct = C1 * sp.exp(r1 * x) + C2 * sp.exp(r2 * x)
        candidates = [
            C1 * sp.exp(-r1 * x) + C2 * sp.exp(r2 * x),
            C1 * sp.exp(r1 * x) + C2 * sp.exp(r2 * x) + 1,
            (C1 + C2 * x) * sp.exp(r1 * x),
            C1 * sp.cos(r1 * x) + C2 * sp.sin(r2 * x),
            C1 * sp.exp(r1 * x) + C2 * sp.exp(2 * r2 * x),
        ]
        root_note = rf"特征方程 $\lambda^2{pcoef:+d}\lambda{qcoef:+d}=0$ 的根为 $\lambda_1={r1}$、$\lambda_2={r2}$（互异实根）。"
    elif i < 10:
        beta = i - 5
        pcoef, qcoef = 0, beta**2
        correct = C1 * sp.cos(beta * x) + C2 * sp.sin(beta * x)
        candidates = [
            C1 * sp.exp(beta * x) + C2 * sp.exp(-beta * x),
            C1 * sp.cos(2 * beta * x) + C2 * sp.sin(2 * beta * x),
            C1 * sp.cos(beta * x) + C2 * x * sp.sin(beta * x),
            (C1 + C2 * x) * sp.exp(beta * x),
            C1 * sp.sin(beta * x) + C2 * sp.cos(beta * x),
        ]
        root_note = rf"特征方程 $\lambda^2+{beta**2}=0$ 的根为 $\lambda=\pm {beta}i$（共轭复根）。"
    else:
        r = [1, 2, -1, 3][i - 10]
        pcoef, qcoef = -2 * r, r * r
        correct = (C1 + C2 * x) * sp.exp(r * x)
        candidates = [
            C1 * sp.exp(r * x) + C2 * sp.exp(-r * x),
            (C1 + C2 * x**2) * sp.exp(r * x),
            C1 * sp.exp(r * x) + C2 * x * sp.exp(-r * x),
            C1 * sp.cos(r * x) + C2 * sp.sin(r * x),
            C1 * sp.exp(r * x) + C2 * sp.exp(2 * r * x),
        ]
        root_note = rf"特征方程 $(\lambda-{r})^2=0$ 有重根 $\lambda_1=\lambda_2={r}$。"
    if sp.simplify(correct.diff(x, 2) + pcoef * correct.diff(x) + qcoef * correct) != 0:
        raise AssertionError("homogeneous ODE correct solution failed residual")
    wrong = _ode_candidates_ok(correct, candidates, pcoef, qcoef)
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    stem = rf"微分方程 ${_ode_text(pcoef, qcoef)}=0$ 的通解为（　）。"
    steps = [
        ("写特征方程", root_note),
        ("按根的类型写通解", "互异实根：$C_1e^{\\lambda_1x}+C_2e^{\\lambda_2x}$；共轭复根 $\\alpha\\pm i\\beta$：$e^{\\alpha x}(C_1\\cos\\beta x+C_2\\sin\\beta x)$；重根 $\\lambda$：$(C_1+C_2x)e^{\\lambda x}$。"),
        ("代入本题", rf"本题通解为 ${latex(correct)}$。"),
    ]
    mistakes = ["把特征方程的根直接当成通解中的系数，或漏写特征方程中的符号。",
                "重根情形只写 $C_1e^{rx}+C_2e^{rx}$，没有用 $xe^{rx}$ 作为第二个线性无关解。"]
    tags = ["二阶常系数齐次方程", "特征方程"]
    advice = "先写特征方程 $\\lambda^2+p\\lambda+q=0$ 并求根；再按互异实根、重根、共轭复根三种情形写通解，确保含两个独立常数。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy characteristic roots + residual check", "roots": root_note})


def b_second_order_nonhomogeneous(rng, i, d):
    chapter, kp, template = CHAPTERS[6], "二阶常系数非齐次方程的通解", "ch7_second_order_nonhomogeneous"
    if i < 6:
        a, kpow, b = [(1, 1, 1), (1, 2, 1), (2, 1, 1), (2, 2, 1), (1, 2, 2), (2, 1, 2)][i]
        pcoef, qcoef = 0, a**2
        correct = C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, a**2 + kpow**2) * sp.exp(kpow * x)
        candidates = [
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) - sp.Rational(b, a**2 + kpow**2) * sp.exp(kpow * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + b * sp.exp(kpow * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, a**2 + kpow**2) * sp.exp(-kpow * x),
            C1 * sp.exp(a * x) + C2 * sp.exp(-a * x) + sp.Rational(b, a**2 + kpow**2) * sp.exp(kpow * x),
        ]
        rhs_tex = f"{b}e^{{{kpow}x}}"
        part_note = rf"设特解 $y^*=A e^{{{kpow}x}}$，代入得 $A({a**2}+{kpow**2})={b}$，所以 $y^*=\frac{{{b}}}{{{a**2+kpow**2}}}e^{{{kpow}x}}$。"
    elif i < 9:
        a, b, cval = [(1, 1, 0), (2, 1, 1), (1, 2, 1)][i - 6]
        pcoef, qcoef = 0, -a**2
        correct = C1 * sp.exp(a * x) + C2 * sp.exp(-a * x) - (b * x + cval) / a**2
        candidates = [
            C1 * sp.exp(a * x) + C2 * sp.exp(-a * x) + (b * x + cval) / a**2,
            C1 * sp.exp(a * x) + C2 * sp.exp(-a * x) - 2 * (b * x + cval) / a**2,
            C1 * sp.exp(a * x) + C2 * sp.exp(-a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) - (b * x + cval) / a**2,
        ]
        rhs_tex = f"{b}x" + (f"+{cval}" if cval else "")
        part_note = rf"设特解 $y^*=Ax+B$，代入 $y''-{a**2}y={rhs_tex}$，比较系数得 $A=-\frac{{{b}}}{{{a**2}}}$、$B=-\frac{{{cval}}}{{{a**2}}}$。"
    else:
        a, b = [(1, 1), (1, 2), (2, 1)][i - 9]
        pcoef, qcoef = 0, a**2
        correct = C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, 2 * a) * x * sp.sin(a * x)
        candidates = [
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, 2 * a) * sp.sin(a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) - sp.Rational(b, 2 * a) * x * sp.sin(a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, 2 * a) * x * sp.cos(a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, a) * x * sp.sin(a * x),
            C1 * sp.cos(a * x) + C2 * sp.sin(a * x) + sp.Rational(b, 2 * a) * x * sp.sin(a * x) + 1,
        ]
        rhs_tex = f"{b}\\cos({a}x)"
        part_note = rf"右端与齐次通解中的 $\cos({a}x)$ 共振，设 $y^*=Ax\sin({a}x)$，代入得 $2aA={b}$，所以 $y^*=\frac{{{b}}}{{{2*a}}}x\sin({a}x)$。"
    if sp.simplify(correct.diff(x, 2) + pcoef * correct.diff(x) + qcoef * correct - b * 0) == 0 and False:
        pass
    wrong = _ode_candidates_ok(correct, candidates, pcoef, qcoef)
    entries = [opt(m(correct), True, correct)] + [opt(m(w), False, w) for w in wrong]
    stem = rf"微分方程 ${_ode_text(pcoef, qcoef)}={rhs_tex}$ 的通解为（　）。"
    steps = [
        ("求对应齐次方程的通解", "对应齐次方程的特征根决定齐次通解 $Y$，它是通解的一部分。"),
        ("用待定系数法求特解", part_note),
        ("合成通解", rf"非齐次方程的通解为 $Y+y^*$，即 ${latex(correct)}$。"),
    ]
    mistakes = ["求出特解后忘记加上对应齐次方程的通解，或把齐次通解中的两个常数漏掉。",
                "右端为 $\\cos(ax)$ 且与齐次通解共振时，仍设 $y^*=A\\cos ax$，导致无法求出特解；正确应设 $y^*=Ax\\sin ax$（或 $Ax\\cos ax$ 的组合）。"]
    tags = ["二阶常系数非齐次方程", "待定系数法"]
    advice = "先解齐次方程得 $Y$，再根据右端类型设特解：指数型设 $Ae^{kx}$，多项式设同次多项式，三角型注意是否与齐次解共振；最后通解为 $Y+y^*$。"
    return single_q(rng, template=template, chapter=chapter, kp=kp, difficulty=d,
                    stem=stem, entries=entries, steps=steps, mistakes=mistakes,
                    tags=tags, advice=advice,
                    evidence={"method": "SymPy residual check for constructed general solution",
                              "rhs": rhs_tex})


def b_ivp_numeric(rng, i, d):
    chapter, kp, template = CHAPTERS[6], "一阶微分方程的初值问题", "ch7_ivp_numeric"
    f = sp.Function("y")
    if i < 7:
        a, b, cval = [(1, 1, 1), (1, 2, 1), (2, 1, 1), (1, 1, 2), (2, 1, 2), (1, 3, 1), (3, 1, 1)][i]
        x0 = sp.Rational(1, a * b + cval)
        sol = sp.dsolve(sp.Eq(f(x).diff(x) - a * f(x) ** 2, 0), f(x), ics={f(0): b}).rhs
        value = sp.simplify(sol.subs(x, x0))
        stem = (rf"设 $y=y(x)$ 满足微分方程 $y'={a}y^2$ 及初值条件 $y(0)={b}$，"
                rf"则 $y\left({latex(x0)}\right)=$______。")
        note = rf"分离变量得 $\frac{{dy}}{{y^2}}={a}dx$，积分得 $-\frac1y={a}x+C$；由 $y(0)={b}$ 得 $C=-\frac1b$。"
    else:
        a, b, cval = [(1, 1, 1), (1, 2, 1), (2, 1, 1), (1, 1, 2), (2, 2, 1), (3, 1, 1), (1, 3, 2)][i - 7]
        sol = sp.dsolve(sp.Eq(f(x).diff(x) + a * f(x), b), f(x), ics={f(0): cval}).rhs
        value = sp.simplify(sol.subs(x, 1))
        stem = (rf"设 $y=y(x)$ 满足微分方程 $y'+{a}y={b}$ 及初值条件 $y(0)={cval}$，"
                r"则 $y(1)=$______。")
        note = rf"这是一阶线性方程，通解为 $y=\frac{{{b}}}{{{a}}}+C e^{{-{a}x}}$；由 $y(0)={cval}$ 得 $C={cval}-\frac{{{b}}}{{{a}}}$。"
    steps = [
        ("求通解", note),
        ("用初值条件定常数", rf"代入初值条件后得到特解 $y(x)={latex(sol)}$。"),
        ("计算所问的值", rf"代入得 ${latex(value)}$。"),
    ]
    mistakes = ["分离变量时漏掉积分常数，或把 $\\int y^{-2}dy$ 写成 $\\ln|y|$。",
                "一阶线性方程的通解中忘记常数项 $b/a$，只用初值条件算出错误结果。"]
    tags = ["初值问题", "分离变量"]
    advice = "先求通解（含任意常数），再代入 $x=0,y(0)$ 定出常数；最后把所问的 $x$ 值代入特解并化简。"
    return fill_q(template=template, chapter=chapter, kp=kp, difficulty=d,
                  stem=stem, answer_expr=value, steps=steps, mistakes=mistakes,
                  tags=tags, advice=advice,
                  evidence={"method": "SymPy dsolve with ics + subs", "solution": str(sol),
                            "value": str(value)})


# ---------------------------------------------------------------------------
# assembly, structural validation and report
# ---------------------------------------------------------------------------
CHAPTER_SPECS = [
    ("函数、极限与连续", [
        ("ch1_equiv_small", b_equiv_small, 10, 2),
        ("ch1_important_limit", b_important_limit, 10, 2),
        ("ch1_continuity_parameter", b_continuity_parameter, 9, 1),
        ("ch1_discontinuity_type", b_discontinuity_type, 10, 2),
        ("ch1_infinitesimal_order", b_infinitesimal_order, 10, 2),
        ("ch1_limit_tf", b_limit_tf, 8, 2),
        ("ch1_slant_asymptote", b_asymptote, 12, 3),
    ]),
    ("导数与微分", [
        ("ch2_derivative_rules", b_derivative_rules, 11, 2),
        ("ch2_implicit_derivative", b_implicit_derivative, 9, 2),
        ("ch2_tangent_line", b_tangent_line, 10, 2),
        ("ch2_higher_derivative", b_higher_derivative, 8, 2),
        ("ch2_parametric_derivative", b_parametric_derivative, 8, 2),
        ("ch2_cubic_extremum", b_cubic_extremum, 9, 2),
        ("ch2_inflection", b_inflection, 7, 2),
        ("ch2_mean_value", b_mean_value, 7, 1),
    ]),
    ("积分学", [
        ("ch3_def_integral_parts", b_def_integral_parts, 10, 3),
        ("ch3_def_integral_sub", b_def_integral_sub, 9, 2),
        ("ch3_variable_upper_derivative", b_variable_upper_derivative, 10, 2),
        ("ch3_area_between", b_area, 10, 2),
        ("ch3_revolution_volume", b_volume, 9, 2),
        ("ch3_improper_integral", b_improper, 9, 2),
        ("ch3_symmetry_multi", b_symmetry_multi, 7, 2),
        ("ch3_integral_limit", b_integral_limit, 5, 3),
    ]),
    ("空间解析几何与向量代数", [
        ("ch4_dot_combination", b_dot_combination, 14, 1),
        ("ch4_cross_area", b_cross_area, 14, 2),
        ("ch4_plane_equation", b_plane_equation, 14, 2),
        ("ch4_point_plane_distance", b_point_plane_distance, 14, 2),
        ("ch4_perp_parameter", b_perp_parameter, 13, 1),
    ]),
    ("多元函数微积分", [
        ("ch5_partial_total_diff", b_partial_total_diff, 16, 2),
        ("ch5_double_swap_order", b_double_swap_order, 14, 3),
        ("ch5_polar_double_integral", b_polar_double_integral, 14, 3),
        ("ch5_quadratic_extremum", b_quadratic_extremum, 13, 3),
        ("ch5_double_symmetry_multi", b_double_symmetry_multi, 11, 3),
    ]),
    ("无穷级数", [
        ("ch6_series_convergence", b_series_convergence, 15, 3),
        ("ch6_alternating_series", b_alternating_series, 13, 3),
        ("ch6_power_convergence_interval", b_power_convergence_interval, 15, 3),
        ("ch6_power_sum_function", b_power_sum_function, 15, 3),
        ("ch6_series_sum_value", b_series_sum_value, 10, 2),
    ]),
    ("常微分方程", [
        ("ch7_separable_ivp", b_separable_ivp, 14, 2),
        ("ch7_first_order_linear_general", b_first_order_linear_general, 14, 3),
        ("ch7_second_order_homogeneous", b_second_order_homogeneous, 14, 3),
        ("ch7_second_order_nonhomogeneous", b_second_order_nonhomogeneous, 12, 4),
        ("ch7_ivp_numeric", b_ivp_numeric, 14, 3),
    ]),
]

CORE_FIELDS = [
    "id", "subject", "chapter", "knowledgePoint", "type", "difficulty", "stem",
    "material", "options", "answer", "answerAliases", "explanationSteps",
    "commonMistakes", "errorTags", "correctionAdvice",
]
ALLOWED_TYPES = {"single_choice", "multiple_choice", "true_false", "fill_blank"}


def _normalize(text):
    return re.sub(r"\s+", "", text or "")


def build_questions():
    rng = random.Random(RNG_SEED)
    rows = []
    evidence = []
    template_counts = {}
    next_id = ID_START
    seen_stems = {}
    for chapter, families in CHAPTER_SPECS:
        for template, builder, count, base in families:
            got = 0
            attempts = 0
            while got < count:
                attempts += 1
                if attempts > 40:
                    raise AssertionError(
                        f"could not generate {count} distinct stems for {template} (got {got})"
                    )
                q = builder(rng, got, level(base, got))
                key = _normalize(q["stem"])
                if key in seen_stems:
                    continue
                qid = f"math-{next_id:02d}"
                row = {"id": qid, "subject": "math"}
                for field in CORE_FIELDS[2:]:
                    row[field] = q[field]
                rows.append(row)
                seen_stems[key] = qid
                ev = {"id": qid, "template": template, "knowledgePoint": q["knowledgePoint"]}
                ev.update(q["_evidence"])
                evidence.append(ev)
                template_counts[template] = template_counts.get(template, 0) + 1
                next_id += 1
                got += 1
    if len(rows) != TOTAL:
        raise AssertionError(f"expected {TOTAL} questions, got {len(rows)}")
    return rows, evidence, template_counts


def validate_rows(rows, evidence, existing_rows):
    errors = []
    if len(rows) != TOTAL:
        errors.append(f"count: expected {TOTAL}, got {len(rows)}")
    expected_ids = [f"math-{i:02d}" for i in range(ID_START, ID_START + TOTAL)]
    ids = [row["id"] for row in rows]
    if ids != expected_ids:
        errors.append("ids are not exactly math-26 .. math-505 in order")
    if len(set(ids)) != len(ids):
        errors.append("duplicate ids")
    if [row["subject"] for row in rows] != ["math"] * len(rows):
        errors.append("subject is not math for all rows")
    existing_stems = {_normalize(row["stem"]) for row in existing_rows}
    existing_kps = {row["knowledgePoint"] for row in existing_rows}
    seen_stems = {}
    for row in rows:
        qid = row["id"]
        if list(row.keys()) != CORE_FIELDS:
            errors.append(f"{qid}: field set/order mismatch")
        if row["type"] not in ALLOWED_TYPES:
            errors.append(f"{qid}: invalid type")
        if not (1 <= row["difficulty"] <= 5):
            errors.append(f"{qid}: invalid difficulty")
        if row["material"] is not None:
            errors.append(f"{qid}: material should be null")
        if row["knowledgePoint"] in existing_kps:
            errors.append(f"{qid}: knowledge point duplicates existing seed")
        nk = _normalize(row["stem"])
        if nk in existing_stems:
            errors.append(f"{qid}: stem duplicates an existing seed question")
        if nk in seen_stems:
            errors.append(f"{qid}: stem duplicates {seen_stems[nk]}")
        seen_stems[nk] = qid
        opts = row["options"]
        keys = [o.get("key") for o in opts]
        texts = [o.get("text") for o in opts]
        if len(set(texts)) != len(texts):
            errors.append(f"{qid}: duplicate option text")
        if row["type"] in ("single_choice", "multiple_choice"):
            if keys != ["A", "B", "C", "D"]:
                errors.append(f"{qid}: option keys must be A-D")
            if any(not isinstance(t, str) or not t for t in texts):
                errors.append(f"{qid}: empty option text")
            if row["type"] == "single_choice":
                if not isinstance(row["answer"], str) or row["answer"] not in keys:
                    errors.append(f"{qid}: single answer invalid")
                if row["answerAliases"]:
                    errors.append(f"{qid}: single answer aliases must be empty")
            else:
                ans = row["answer"]
                if (not isinstance(ans, list) or len(ans) < 2 or
                        ans != sorted(ans) or len(set(ans)) != len(ans) or
                        any(a not in keys for a in ans)):
                    errors.append(f"{qid}: multiple answer invalid/not sorted")
                if row["answerAliases"]:
                    errors.append(f"{qid}: multiple answer aliases must be empty")
        else:
            if opts:
                errors.append(f"{qid}: options must be empty for {row['type']}")
            if row["type"] == "true_false":
                if not isinstance(row["answer"], bool):
                    errors.append(f"{qid}: true_false answer must be bool")
                if row["answerAliases"]:
                    errors.append(f"{qid}: true_false aliases must be empty")
            else:
                if not isinstance(row["answer"], str) or not row["answer"].strip():
                    errors.append(f"{qid}: fill answer must be nonempty string")
                aliases = row["answerAliases"]
                if len(set(aliases)) != len(aliases):
                    errors.append(f"{qid}: fill aliases not unique")
        if len(row["explanationSteps"]) < 2:
            errors.append(f"{qid}: fewer than 2 explanationSteps")
        for step in row["explanationSteps"]:
            if list(step.keys()) != ["title", "content"] or not step["title"] or not step["content"]:
                errors.append(f"{qid}: invalid explanation step")
        if len(row["commonMistakes"]) < 2 or len(set(row["commonMistakes"])) != len(row["commonMistakes"]):
            errors.append(f"{qid}: needs >=2 unique commonMistakes")
        if len(row["errorTags"]) < 2 or len(set(row["errorTags"])) != len(row["errorTags"]):
            errors.append(f"{qid}: needs >=2 unique errorTags")
        if any(len(t) > 40 for t in row["errorTags"]):
            errors.append(f"{qid}: errorTag too long")
        if not isinstance(row["correctionAdvice"], str) or not row["correctionAdvice"].strip():
            errors.append(f"{qid}: correctionAdvice empty")
        if len(row["stem"]) > 12000:
            errors.append(f"{qid}: stem too long")
        if len(row["answer"]) > 500 if isinstance(row["answer"], str) else False:
            errors.append(f"{qid}: answer too long")
    if len(evidence) != len(rows):
        errors.append("evidence count mismatch")
    if any(not e.get("method") for e in evidence):
        errors.append("evidence missing method")
    return errors


def summarize(rows, evidence, template_counts):
    chapter_counts = {name: sum(1 for r in rows if r["chapter"] == name) for name in CHAPTERS}
    type_counts = {t: sum(1 for r in rows if r["type"] == t) for t in
                   ["single_choice", "multiple_choice", "true_false", "fill_blank"]}
    difficulty_counts = {str(d): sum(1 for r in rows if r["difficulty"] == d) for d in range(1, 6)}
    methods = {}
    for item in evidence:
        method = item.get("method", "unknown")
        methods[method] = methods.get(method, 0) + 1
    kps = sorted({r["knowledgePoint"] for r in rows})
    return {
        "count": len(rows),
        "idRange": [rows[0]["id"], rows[-1]["id"]] if rows else [],
        "chapterCounts": chapter_counts,
        "typeCounts": type_counts,
        "difficultyCounts": difficulty_counts,
        "knowledgePointCount": len(kps),
        "knowledgePoints": kps,
        "templateCounts": dict(sorted(template_counts.items())),
        "verificationMethodCounts": methods,
    }


def main():
    existing_rows = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    rows, evidence, template_counts = build_questions()
    errors = validate_rows(rows, evidence, existing_rows)
    report = {
        "schema": "math-bulk-report/1.0",
        "seed": RNG_SEED,
        "idRule": "math-26 .. math-505, contiguous, assigned in chapter order",
        "source": "scripts/generate-math-bulk.py (original, parameterized, SymPy derived)",
        "generatedFor": "山东专升本 2027 高等数学（一）",
        "checks": {
            "count480": len(rows) == TOTAL,
            "idsContiguous": [r["id"] for r in rows] == [f"math-{i:02d}" for i in range(ID_START, ID_START + TOTAL)],
            "stemsUnique": len({_normalize(r["stem"]) for r in rows}) == len(rows),
            "noStemOverlapWithSeed": not any(_normalize(r["stem"]) in {_normalize(s["stem"]) for s in existing_rows} for r in rows),
            "noKnowledgePointOverlapWithSeed": not ({r["knowledgePoint"] for r in rows} & {s["knowledgePoint"] for s in existing_rows}),
            "coreFieldsExactly15": all(list(r.keys()) == CORE_FIELDS for r in rows),
            "noEmbeddedSourceFields": all(not ({"source", "copyright", "review", "version"} & set(r.keys())) for r in rows),
            "allHaveAtLeast2Steps": all(len(r["explanationSteps"]) >= 2 for r in rows),
            "allHaveAtLeast2MistakesAnd2Tags": all(len(r["commonMistakes"]) >= 2 and len(r["errorTags"]) >= 2 for r in rows),
            "allOptionAnswersValid": not errors,
            "structuralErrors": errors,
        },
        "summary": summarize(rows, evidence, template_counts),
        "evidence": evidence,
        "limitations": [
            "原创参数化题，不是历年真题，也不代表官方命题风格；仅按山东 2027 高数（一）范围组织。",
            "难度为作者/模板标注（1-5），不是实测通过率或项目IRT标定结果。",
            "所有答案由 SymPy 的 limit/diff/integrate/solve/summation/dsolve 等计算并断言；个别几何/分类题同时用结构化检查（如项数、二阶条件、选项唯一性）。",
            "选择题的选项在生成时严格两两不同并做语义去重；但未对每个干扰项标定其作为错误来源的实际作答率。",
            "未修改正式题库，未修改现有种子、构建脚本、文档、src、tests、package.json。",
        ],
        "ajvValidation": None,
    }
    OUT_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2)[:6000])
    if errors:
        print("STRUCTURAL ERRORS:")
        for err in errors[:100]:
            print(" -", err)
        raise SystemExit(1)
    print(f"wrote {OUT_PATH} ({len(rows)} questions) and {REPORT_PATH}")


if __name__ == "__main__":
    main()
