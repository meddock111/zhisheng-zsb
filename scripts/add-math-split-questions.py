"""拆分章节后，把“函数”“连续”各补到至少 25 道题：新增 14 道难度1独立原创题。

函数 9 道（定义域/函数值/复合/奇偶/反函数），连续 5 道（连续条件/间断点类型）。
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "data" / "seed" / "math.json"
rows = json.loads(SEED.read_text(encoding="utf-8"))
assert not any(q["id"].startswith("math-split-") for q in rows), "split questions already added"
existing_stems = {re.sub(r"\s+", "", q["stem"]) for q in rows}
NEW = []


def steps(*items):
    return [{"title": a, "content": b} for a, b in items]


def single(kp, stem, options, answer, explanation, mistakes, tags, advice, chapter):
    assert len(options) == 4 and answer in "ABCD"
    assert len(set(options)) == 4
    key = re.sub(r"\s+", "", stem)
    assert key not in existing_stems, stem
    existing_stems.add(key)
    NEW.append({
        "id": f"math-split-{len(NEW) + 1:03d}",
        "subject": "math", "chapter": chapter, "knowledgePoint": kp,
        "type": "single_choice", "difficulty": 1, "stem": stem, "material": None,
        "options": [{"key": "ABCD"[i], "text": t} for i, t in enumerate(options)],
        "answer": answer, "answerAliases": [], "explanationSteps": explanation,
        "commonMistakes": mistakes, "errorTags": tags, "correctionAdvice": advice, "version": 1,
    })


def fill(kp, stem, answer, explanation, mistakes, tags, advice, chapter, aliases=None):
    key = re.sub(r"\s+", "", stem)
    assert key not in existing_stems, stem
    existing_stems.add(key)
    NEW.append({
        "id": f"math-split-{len(NEW) + 1:03d}",
        "subject": "math", "chapter": chapter, "knowledgePoint": kp,
        "type": "fill_blank", "difficulty": 1, "stem": stem, "material": None,
        "options": [], "answer": answer, "answerAliases": aliases or [],
        "explanationSteps": explanation, "commonMistakes": mistakes,
        "errorTags": tags, "correctionAdvice": advice, "version": 1,
    })


# ---------------- 函数 (9) ----------------
single("分式函数的定义域", r"函数 $f(x)=\dfrac{1}{x-2}$ 的定义域为（　）。",
       [r"$x\ne 2$", r"$x>2$", r"$x\ne 0$", r"$x\ge 2$"], "A",
       steps(("分母不能为 0", "分式要有意义，必须 $x-2\\ne0$。"), ("解得", "$x\\ne2$，定义域为 $(-\\infty,2)\\cup(2,+\\infty)$。")),
       ["把分母不等于 0 记成 $x>2$，或误以为定义域只能是正数。"], ["函数定义域", "分式"], "分式函数先看分母，令分母不为 0。", "函数")
single("根式函数的定义域", r"函数 $f(x)=\sqrt{x-3}$ 的定义域为（　）。",
       [r"$x\ge 3$", r"$x>3$", r"$x\le 3$", r"$x\ne 3$"], "A",
       steps(("根号内非负", "偶次根式要有意义，必须 $x-3\\ge0$。"), ("解得", "$x\\ge3$，定义域为 $[3,+\\infty)$。")),
       ["把“非负”写成 $x>3$，漏掉端点 3。"], ["函数定义域", "根式"], "偶次根号内 ≥0；等号要保留。", "函数")
fill("对数函数的定义域", r"函数 $f(x)=\ln(x+1)$ 的定义域为______。", "x>-1",
     steps(("真数大于 0", "对数要有意义，必须 $x+1>0$。"), ("解得", "$x>-1$，定义域为 $(-1,+\\infty)$。")),
     ["把真数大于 0 写成 $\\ge0$。"], ["函数定义域", "对数"], "对数真数必须严格大于 0。", "函数", aliases=["x > -1", "(-1,+∞)"])
fill("直接代入求函数值", r"已知 $f(x)=x^2+1$，则 $f(2)=$______。", "5",
     steps(("代入", "把 $x=2$ 代入 $f(x)=x^2+1$。"), ("计算", "$2^2+1=4+1=5$。")),
     ["把 $2^2$ 算成 4 之后忘记加 1。"], ["函数值", "代入"], "先算平方，再加常数。", "函数")
single("直接代入求函数值", r"已知 $f(x)=2x-3$，则 $f(1)=$（　）。",
       [r"$-1$", r"$1$", r"$-3$", r"$5$"], "A",
       steps(("代入", "把 $x=1$ 代入。"), ("计算", "$2\\times1-3=-1$。")),
       ["把 $2\\times1-3$ 算成 $1-3=-2$。"], ["函数值", "代入"], "代入后按顺序计算。", "函数")
single("复合函数求值", r"已知 $f(x)=x^2+1$，则 $f(f(1))=$（　）。",
       [r"$5$", r"$2$", r"$4$", r"$3$"], "A",
       steps(("先算内层", "$f(1)=1^2+1=2$。"), ("再算外层", "$f(2)=2^2+1=5$。")),
       ["直接算成 $f(1)=2$，忘记再代入一次。"], ["复合函数", "由内到外"], "从最内层的 $f(1)$ 开始，一层一层向外算。", "函数")
single("函数的奇偶性", r"函数 $f(x)=x^3+x$ 的奇偶性是（　）。",
       ["奇函数", "偶函数", "非奇非偶函数", "既奇又偶函数"], "A",
       steps(("定义域", "定义域为 $\\mathbb{R}$，关于原点对称。"), ("判断", "$f(-x)=(-x)^3+(-x)=-x^3-x=-f(x)$，所以为奇函数。")),
       ["只检查定义域，没有比较 $f(-x)$ 与 $f(x)$。"], ["函数奇偶性", "定义域对称"], "先看定义域是否关于原点对称，再算 $f(-x)$。", "函数")
single("函数的奇偶性", r"函数 $f(x)=x^2+2$ 的奇偶性是（　）。",
       ["偶函数", "奇函数", "非奇非偶函数", "既奇又偶函数"], "A",
       steps(("定义域", "定义域为 $\\mathbb{R}$，关于原点对称。"), ("判断", "$f(-x)=(-x)^2+2=x^2+2=f(x)$，所以为偶函数。")),
       ["把偶函数误记成奇函数。"], ["函数奇偶性", "定义域对称"], "若 $f(-x)=f(x)$ 为偶函数；若 $f(-x)=-f(x)$ 为奇函数。", "函数")
single("求反函数", r"函数 $y=2x+1$ 的反函数为（　）。",
       [r"$y=\dfrac{x-1}{2}$", r"$y=\dfrac{x+1}{2}$", r"$y=2x-1$", r"$y=\dfrac{1}{2}x+1$"], "A",
       steps(("解出 x", "由 $y=2x+1$ 得 $2x=y-1$，即 $x=\\frac{y-1}{2}$。"), ("交换变量", "交换 $x,y$，得反函数 $y=\\frac{x-1}{2}$。")),
       ["没有交换 $x,y$，或把移项符号写错。"], ["反函数", "解方程"], "先从原式解出 $x$，再交换 $x$ 与 $y$。", "函数")

# ---------------- 连续 (5) ----------------
fill("连续性与待定常数", r"设 $f(x)=\begin{cases}\dfrac{x^2-4}{x-2},&x\ne2,\\ a,&x=2\end{cases}$ 在 $x=2$ 处连续，则 $a=$______。", "4",
     steps(("求极限", "$\\lim_{x\\to2}\\frac{x^2-4}{x-2}=\\lim_{x\\to2}(x+2)=4$。"), ("连续条件", "连续要求 $a=\\lim_{x\\to2}f(x)=4$。")),
     ["直接代入得到 $\\frac00$ 后没有约分。"], ["连续", "待定常数", "约分"], "连续 ⇔ 极限值等于该点函数值；先约分求极限。", "连续")
single("间断点类型", r"函数 $f(x)=\dfrac{1}{x-2}$ 在 $x=2$ 处为（　）。",
       ["无穷间断点", "可去间断点", "跳跃间断点", "振荡间断点"], "A",
       steps(("看极限", "当 $x\\to2$ 时，分母趋于 0，函数值趋于无穷。"), ("判断", "极限为无穷，所以是无穷间断点。")),
       ["以为分母为 0 就是可去间断点。"], ["间断点", "无穷间断点"], "先看 $x$ 趋近该点时函数是否趋于无穷。", "连续")
single("间断点类型", r"函数 $f(x)=\dfrac{|x|}{x}$ 在 $x=0$ 处为（　）。",
       ["跳跃间断点", "可去间断点", "无穷间断点", "振荡间断点"], "A",
       steps(("求左右极限", "$\\lim_{x\\to0^-}\\frac{|x|}{x}=-1$，$\\lim_{x\\to0^+}\\frac{|x|}{x}=1$。"), ("判断", "左右极限都存在但不相等，所以是跳跃间断点。")),
       ["把左右极限算成相等，误判为可去间断点。"], ["间断点", "左右极限", "绝对值"], "遇到绝对值先分左右极限。", "连续")
single("间断点类型", r"函数 $f(x)=\dfrac{x^2-1}{x-1}$ 在 $x=1$ 处为（　）。",
       ["可去间断点", "跳跃间断点", "无穷间断点", "振荡间断点"], "A",
       steps(("求极限", "$\\lim_{x\\to1}\\frac{x^2-1}{x-1}=\\lim_{x\\to1}(x+1)=2$，极限存在。"), ("判断", "极限存在但函数在 $x=1$ 无定义，所以为可去间断点。")),
       ["看到分母为 0 就直接判为无穷间断点。"], ["间断点", "约分", "可去间断点"], "先求极限；极限存在但无定义，属于可去间断点。", "连续")
single("连续的定义", r"设函数 $f(x)$ 在 $x=a$ 的某邻域内有定义，若 $\displaystyle\lim_{x\to a}f(x)=f(a)$，则称 $f(x)$ 在 $x=a$ 处（　）。",
       ["连续", "可导", "取得极大值", "间断"], "A",
       steps(("连续定义", "若 $\\lim_{x\\to a}f(x)=f(a)$，则称 $f(x)$ 在 $x=a$ 处连续。"), ("结论", "选“连续”。")),
       ["把连续与可导混为一谈：可导一定连续，但连续不一定可导。"], ["连续的定义"], "连续要求极限值等于函数值；可导还需要左右导数存在且相等。", "连续")

assert len(NEW) == 14
rows.extend(NEW)
SEED.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"added": len(NEW), "mathSeedTotal": len(rows)}, ensure_ascii=False))
