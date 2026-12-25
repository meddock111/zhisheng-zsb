#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""按用户截图题（e^x-e^-x / ln(1+sin x)）加入题库，并设计 10 道同类独立题。
只改 data/seed/math.json，随后由 build-qbank.mjs 生成正式题库。
"""
import json
from pathlib import Path
import sympy as sp

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / 'data' / 'seed' / 'math.json'

x = sp.symbols('x')
ITEMS = [
    {
        'id': 'math-add-1801',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{x}-e^{-x}}{\ln(1+\sin x)}$。',
        'answer': '2', 'aliases': ['2'], 'difficulty': 2,
        'sym': (sp.exp(x) - sp.exp(-x)) / sp.log(1 + sp.sin(x)),
        'kp': '等价无穷小代换（指数对数型）',
        'steps': [
            ('分子与分母分别等价代换', r'当 $x\to 0$ 时，$e^{x}-e^{-x}=e^{x}(1-e^{-2x})\sim e^{x}\cdot 2x\sim 2x$，且 $\ln(1+\sin x)\sim\sin x\sim x$。'),
            ('代入求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{x}=2$。')
        ],
        'mistakes': [r'把 $e^{x}-e^{-x}$ 误写成 $e^{x}-1$，或忘记提取 $e^{x}$ 后 $1-e^{-2x}\sim 2x$ 的系数 2；分母忘记先化 $\ln(1+\sin x)\sim\sin x\sim x$。'],
        'tags': ['等价无穷小代换', '指数差', '对数代换'],
        'advice': r'先写成标准形式：$e^u-1\sim u$（把 $e^x-e^{-x}$ 提公因式）、$\ln(1+u)\sim u$、$\sin u\sim u$；再逐项替换并核对系数。',
        'note': '用户截图提供题（高数一 等价无穷小代换（指数对数型））；按用户要求加入题库，答案经 SymPy 验算；解析为项目整理；非官方真题。',
        'copyrightNote': '题干来自用户提供的课程视频截图；解析与录入整理为项目撰写；非官方真题。'
    },
    {
        'id': 'math-add-1802',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{2x}-e^{-2x}}{\ln(1+\sin 3x)}$。',
        'answer': '4/3', 'aliases': ['4/3'], 'difficulty': 3,
        'sym': (sp.exp(2*x) - sp.exp(-2*x)) / sp.log(1 + sp.sin(3*x)),
        'kp': '等价无穷小代换：指数差与对数正弦',
        'steps': [
            ('分子提公因式', r'$e^{2x}-e^{-2x}=e^{2x}(1-e^{-4x})\sim 1\cdot 4x=4x$。'),
            ('分母与结果', r'$\ln(1+\sin 3x)\sim\sin 3x\sim 3x$，故原式 $=\displaystyle\lim_{x\to 0}\frac{4x}{3x}=\dfrac{4}{3}$。')
        ],
        'mistakes': [r'把 $1-e^{-4x}$ 的等价量写成 $4x$ 后忘记分子还有系数 1；分母把 $\sin 3x$ 直接当作 $x$，漏掉系数 3。'],
        'tags': ['等价无穷小代换', '指数差', '系数遗漏'],
        'advice': r'看到 $e^{ax}-e^{-ax}$ 先提 $e^{ax}$，化为 $e^{ax}(1-e^{-2ax})$；分母 $\ln(1+\sin bx)\sim bx$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1803',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{\ln(1+\sin 2x)}{e^{3x}-1}$。',
        'answer': '2/3', 'aliases': ['2/3'], 'difficulty': 2,
        'sym': sp.log(1 + sp.sin(2*x)) / (sp.exp(3*x) - 1),
        'kp': '等价无穷小代换：对数与指数型',
        'steps': [
            ('分别等价代换', r'$\ln(1+\sin 2x)\sim\sin 2x\sim 2x$，$e^{3x}-1\sim 3x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{3x}=\dfrac{2}{3}$。')
        ],
        'mistakes': [r'分母 $e^{3x}-1$ 漏掉系数 3，算成 2；或把 $\ln(1+\sin 2x)$ 只换成 $\ln(1+2x)$ 后忘记再等价为 $2x$。'],
        'tags': ['等价无穷小代换', '对数代换', '指数代换'],
        'advice': r'先确认当 $x\to 0$ 时 $\sin 2x\to 0$，可连续使用 $\ln(1+u)\sim u$、$\sin u\sim u$；分母用 $e^u-1\sim u$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1804',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{x}-1}{\ln(1+3x)}$。',
        'answer': '1/3', 'aliases': ['1/3'], 'difficulty': 2,
        'sym': (sp.exp(x) - 1) / sp.log(1 + 3*x),
        'kp': '等价无穷小代换：e^x-1 与 ln(1+3x)',
        'steps': [
            ('标准等价无穷小', r'$e^{x}-1\sim x$，$\ln(1+3x)\sim 3x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{x}{3x}=\dfrac{1}{3}$。')
        ],
        'mistakes': [r'把 $\ln(1+3x)$ 直接写成 $x$，忘记系数 3；或把 $e^x-1$ 当成 $e^x$。'],
        'tags': ['等价无穷小代换', '基础公式', '系数遗漏'],
        'advice': r'牢记 $e^u-1\sim u$、$\ln(1+u)\sim u$；这里的 $u$ 分别是 $x$ 和 $3x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1805',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{\ln(1+2x)}{\sin 5x}$。',
        'answer': '2/5', 'aliases': ['2/5', '0.4'], 'difficulty': 2,
        'sym': sp.log(1 + 2*x) / sp.sin(5*x),
        'kp': '等价无穷小代换：对数与正弦',
        'steps': [
            ('分别等价代换', r'$\ln(1+2x)\sim 2x$，$\sin 5x\sim 5x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{5x}=\dfrac{2}{5}$。')
        ],
        'mistakes': [r'只把 $\ln(1+2x)$ 换成 $2x$，却忘记把 $\sin 5x$ 换成 $5x$；或把分子分母的系数约错。'],
        'tags': ['等价无穷小代换', '对数代换', '正弦代换'],
        'advice': r'分子用 $\ln(1+u)\sim u$（$u=2x$），分母用 $\sin u\sim u$（$u=5x$），再约去 $x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1806',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{2x}-1}{\tan 3x}$。',
        'answer': '2/3', 'aliases': ['2/3'], 'difficulty': 2,
        'sym': (sp.exp(2*x) - 1) / sp.tan(3*x),
        'kp': '等价无穷小代换：指数与正切',
        'steps': [
            ('分别等价代换', r'$e^{2x}-1\sim 2x$，$\tan 3x\sim 3x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{3x}=\dfrac{2}{3}$。')
        ],
        'mistakes': [r'把 $\tan 3x$ 当成 $\sin x$ 或漏掉系数 3；或者把 $e^{2x}-1$ 的系数 2 漏掉。'],
        'tags': ['等价无穷小代换', '正切代换', '系数遗漏'],
        'advice': r'遇到 $\tan u$ 用 $\tan u\sim u$；本题两个标准形式分别是 $e^{2x}-1$ 与 $\tan 3x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1807',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{3x}-e^{x}}{\ln(1+\sin 2x)}$。',
        'answer': '1', 'aliases': ['1'], 'difficulty': 3,
        'sym': (sp.exp(3*x) - sp.exp(x)) / sp.log(1 + sp.sin(2*x)),
        'kp': '等价无穷小代换：指数差提取公因式',
        'steps': [
            ('分子提公因式', r'$e^{3x}-e^{x}=e^{x}(e^{2x}-1)\sim 1\cdot 2x=2x$。'),
            ('分母与结果', r'$\ln(1+\sin 2x)\sim\sin 2x\sim 2x$，故原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{2x}=1$。')
        ],
        'mistakes': [r'把 $e^{3x}-e^x$ 直接写成 $3x-x=2x$ 是可以的，但误写成 $e^{3x}-e^x\sim 3x$（漏掉另一项）；分母忘记 $\ln(1+\sin 2x)\sim 2x$。'],
        'tags': ['等价无穷小代换', '指数差', '公因式'],
        'advice': r'指数相减先提公因式：$e^{3x}-e^x=e^x(e^{2x}-1)$；再用 $e^u-1\sim u$，两个因子中 $e^x\to1$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1808',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{\ln(1+\tan 2x)}{e^{4x}-1}$。',
        'answer': '1/2', 'aliases': ['1/2', '0.5'], 'difficulty': 2,
        'sym': sp.log(1 + sp.tan(2*x)) / (sp.exp(4*x) - 1),
        'kp': '等价无穷小代换：ln(1+tan 2x)',
        'steps': [
            ('分别等价代换', r'$\ln(1+\tan 2x)\sim\tan 2x\sim 2x$，$e^{4x}-1\sim 4x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{4x}=\dfrac{1}{2}$。')
        ],
        'mistakes': [r'把 $\ln(1+\tan 2x)$ 只换成 $\tan 2x$ 后停止，但下一步还需 $\tan 2x\sim 2x$；或分母 $e^{4x}-1$ 漏掉系数 4。'],
        'tags': ['等价无穷小代换', '对数代换', '正切代换'],
        'advice': r'复合嵌套时逐层换：$\ln(1+\tan 2x)\sim\tan 2x\sim 2x$；分母用 $e^{4x}-1\sim 4x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1809',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{\sin 3x-\sin x}{e^{2x}-1}$。',
        'answer': '1', 'aliases': ['1'], 'difficulty': 3,
        'sym': (sp.sin(3*x) - sp.sin(x)) / (sp.exp(2*x) - 1),
        'kp': '等价无穷小代换：正弦差',
        'steps': [
            ('分子拆项等价', r'$\sin 3x-\sin x\sim 3x-x=2x$（因为 $\sin 3x\sim 3x$，$\sin x\sim x$）。'),
            ('分母与结果', r'$e^{2x}-1\sim 2x$，故原式 $=\displaystyle\lim_{x\to 0}\frac{2x}{2x}=1$。')
        ],
        'mistakes': [r'把 $\sin 3x-\sin x$ 误当成 $\sin(3x-x)=\sin 2x$，虽然本题两者都等价于 $2x$，但写法不对；或忘记 $\sin 3x$ 的系数 3。'],
        'tags': ['等价无穷小代换', '正弦差', '拆项'],
        'advice': r'$\sin ax-\sin bx$ 可直接分别等价：$ax-bx=(a-b)x$；不要使用错误的 $\sin A-\sin B=\sin(A-B)$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1810',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{e^{3x}-1}{\ln(1+\sin 4x)}$。',
        'answer': '3/4', 'aliases': ['3/4', '0.75'], 'difficulty': 2,
        'sym': (sp.exp(3*x) - 1) / sp.log(1 + sp.sin(4*x)),
        'kp': '等价无穷小代换：指数与 ln(1+sin 4x)',
        'steps': [
            ('分别等价代换', r'$e^{3x}-1\sim 3x$，$\ln(1+\sin 4x)\sim\sin 4x\sim 4x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{3x}{4x}=\dfrac{3}{4}$。')
        ],
        'mistakes': [r'分母只化到 $\sin 4x$ 就停止，或漏掉 $\sin 4x\sim 4x$ 的系数 4；分子幂次 3 与系数 3 混淆成 $3^3$。'],
        'tags': ['等价无穷小代换', '指数代换', '对数正弦'],
        'advice': r'$e^{3x}-1\sim 3x$（不是 $3^x-1$）；分母 $\ln(1+\sin 4x)\sim\sin 4x\sim 4x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    },
    {
        'id': 'math-add-1811',
        'stem': r'求极限 $\displaystyle\lim_{x\to 0}\frac{\ln(1+\sin 4x)}{e^{2x}-e^{-2x}}$。',
        'answer': '1', 'aliases': ['1'], 'difficulty': 2,
        'sym': sp.log(1 + sp.sin(4*x)) / (sp.exp(2*x) - sp.exp(-2*x)),
        'kp': '等价无穷小代换：对数正弦与指数差',
        'steps': [
            ('分子分母分别等价', r'$\ln(1+\sin 4x)\sim\sin 4x\sim 4x$，$e^{2x}-e^{-2x}=e^{2x}(1-e^{-4x})\sim 4x$。'),
            ('求极限', r'原式 $=\displaystyle\lim_{x\to 0}\frac{4x}{4x}=1$。')
        ],
        'mistakes': [r'把分母 $e^{2x}-e^{-2x}$ 误当成 $e^{2x}-e^x$（指数不同），等价量会变成 $x$ 而非 $4x$；或分子忘记 $\sin 4x\sim4x$。'],
        'tags': ['等价无穷小代换', '对数正弦', '指数差'],
        'advice': r'指数差先提公因式：$e^{2x}-e^{-2x}=e^{2x}(1-e^{-4x})\sim 4x$；分子 $\ln(1+\sin 4x)\sim4x$。',
        'note': '按用户截图题型设计的同类独立原创题；答案经 SymPy 验算；解析为项目撰写。'
    }
]

def main():
    rows = json.loads(SEED.read_text(encoding='utf-8'))
    # 幂等：先移除本脚本维护的 ID，再追加
    ids = {item['id'] for item in ITEMS}
    rows = [r for r in rows if r.get('id') not in ids]
    existing = {r['stem'] for r in rows}
    for item in ITEMS:
        val = sp.limit(item['sym'], x, 0)
        expected = sp.sympify(item['answer'])
        if sp.simplify(val - expected) != 0:
            raise SystemExit(f"SymPy mismatch {item['id']}: {val} != {expected}")
        if item['stem'] in existing:
            raise SystemExit(f"Duplicate stem: {item['id']}")
        rows.append({
            'id': item['id'], 'subject': 'math', 'chapter': '极限',
            'knowledgePoint': item['kp'], 'type': 'fill_blank', 'difficulty': item['difficulty'],
            'stem': item['stem'], 'material': None, 'options': [],
            'answer': item['answer'], 'answerAliases': item['aliases'],
            'explanationSteps': [{'title': title, 'content': body} for title, body in item['steps']],
            'commonMistakes': item['mistakes'], 'errorTags': item['tags'],
            'correctionAdvice': item['advice'], 'version': 1,
            'reviewNote': item['note'],
            'copyrightNote': item.get('copyrightNote', '题干与解析为项目按用户要求设计的同类原创题；非官方真题。')
        })
    SEED.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'math.json rows: {len(rows)}; added/replaced {len(ITEMS)}; SymPy verified all')

if __name__ == '__main__':
    main()
