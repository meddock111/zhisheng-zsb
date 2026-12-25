#!/usr/bin/env python3
"""独立验算四科题库中所有数值/符号结论，结果写入 artifacts/answer-verification-report.json。"""
from __future__ import annotations

import io
import json
import math
import re
import sys
from contextlib import redirect_stdout
from datetime import datetime, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

try:
    import sympy as sp
except ImportError as exc:  # pragma: no cover
    raise SystemExit("缺少 sympy，请先执行: python -m pip install -r requirements-dev.txt") from exc

ROOT = Path(__file__).resolve().parent.parent
bank = json.loads((ROOT / "data" / "question-bank.json").read_text(encoding="utf-8"))
by_id = {item["id"]: item for item in bank["questions"]}
checks: list[dict[str, object]] = []


def record(question_id: str, method: str, passed: bool, actual: object, expected: object) -> None:
    checks.append(
        {
            "id": question_id,
            "method": method,
            "passed": bool(passed),
            "actual": str(actual),
            "expected": str(expected),
        }
    )
    print(("PASS" if passed else "FAIL"), question_id, method, "=>", actual)


def option_text(question_id: str, key: str) -> str:
    item = by_id[question_id]
    return next(option["text"] for option in item["options"] if option["key"] == key)


# math-01：直接求极限，并核对选项 A 的表达式
x = sp.symbols("x", real=True)
value = sp.limit((1 - sp.cos(x)) / (x * sp.sin(3 * x)), x, 0)
record("math-01", "SymPy limit", value == sp.Rational(1, 6) and by_id["math-01"]["answer"] == "A", value, "1/6")

# math-02：求导后代入 x=1
y = x**2 * sp.log(x)
value = sp.diff(y, x).subs(x, 1)
record("math-02", "SymPy diff + subs", value == 1 and by_id["math-02"]["answer"] == "B", value, "1")

# math-03：定积分
value = sp.integrate(x * sp.exp(x), (x, 0, 1))
record("math-03", "SymPy integrate", value == 1 and by_id["math-03"]["answer"] == "B", value, "1")

# math-04：解初值问题，并回代验证
t = sp.symbols("t", real=True)
yf = sp.Function("y")
ode_solution = sp.dsolve(sp.Eq(yf(t).diff(t) - 2 * yf(t), 0), yf(t), ics={yf(0): 3})
solution_expr = ode_solution.rhs
value = sp.simplify(solution_expr.subs(t, 1))
residual = sp.simplify(sp.diff(solution_expr, t) - 2 * solution_expr)
record(
    "math-04",
    "SymPy dsolve + 回代",
    value == 3 * sp.E**2 and residual == 0 and by_id["math-04"]["answer"] == "B",
    value,
    "3*exp(2)",
)

# math-05：对变上限积分直接求导
F = sp.Integral(sp.sin(t), (t, 0, x**2))
value = sp.simplify(sp.diff(F, x))
expected = 2 * x * sp.sin(x**2)
record("math-05", "SymPy diff(Integral)", sp.simplify(value - expected) == 0 and by_id["math-05"]["answer"] == "B", value, expected)

# math-06：曲线在切点处的导数与切线（山东高数一：导数几何意义）
curve = x**3 - 3 * x + 1
tangent_slope = sp.diff(curve, x).subs(x, 1)
tangent_line = curve.subs(x, 1) + tangent_slope * (x - 1)
tangent_factor = sp.factor(curve - tangent_line)
record(
    "math-06",
    "SymPy 导数斜率 + 切点回代 + 切触重根",
    tangent_slope == 0
    and sp.simplify(tangent_line + 1) == 0
    and tangent_factor == (x - 1) ** 2 * (x + 2)
    and by_id["math-06"]["answer"] == "A",
    f"slope={tangent_slope}, tangent={tangent_line}, f(x)-tangent={tangent_factor}",
    "slope=0, y=-1, (x-1)^2(x+2)",
)

# math-07：向量点积
a = sp.Matrix([1, 2, -1])
b = sp.Matrix([2, -1, 1])
value = a.dot(b)
record("math-07", "SymPy Matrix.dot", value == -1 and by_id["math-07"]["answer"] == "A", value, "-1")

# math-08：分段点处的极限
value = sp.limit((x**2 - 1) / (x - 1), x, 1)
record("math-08", "SymPy limit", value == 2 and by_id["math-08"]["answer"] == "C", value, "2")

# math-09：逐项计算 f(x)/x 的极限，确认哪些等于 1
ratios = {
    "A": sp.limit(sp.sin(x) / x, x, 0),
    "B": sp.limit(sp.tan(x) / x, x, 0),
    "C": sp.limit((1 - sp.cos(x)) / x, x, 0),
    "D": sp.limit(sp.log(1 + x) / x, x, 0),
}
equivalent_keys = [key for key, val in ratios.items() if sp.simplify(val - 1) == 0]
record(
    "math-09",
    "SymPy 逐项计算 f(x)/x 的极限",
    equivalent_keys == by_id["math-09"]["answer"] == ["A", "B", "D"],
    equivalent_keys,
    ["A", "B", "D"],
)

# math-10：用可导定义推导连续（符号化核对导数存在时增量之积的极限）
h = sp.symbols("h")
delta_y = h * sp.Symbol("k")  # k 表示有限导数 f'(a)
record(
    "math-10",
    "极限证明结构核对：lim(h*k)=0",
    sp.limit(delta_y, h, 0) == 0 and by_id["math-10"]["answer"] is True,
    sp.limit(delta_y, h, 0),
    "0（命题为真）",
)

# math-11：幂函数求导并代入
y = x**3
value = sp.diff(y, x).subs(x, 2)
record("math-11", "SymPy diff + subs", value == 12 and str(value) == by_id["math-11"]["answer"], value, "12")

# computer-03：复算 Excel 公式的数值结果
value = sum([10, 20, 30]) * 5
record("computer-03", "算术复算 SUM(A1:A3)*B1", value == 300 and by_id["computer-03"]["answer"] == "C", value, "300")

# computer-04：实际模拟标准二分查找并求最坏比较次数
def binary_search_comparisons(size: int) -> int:
    def search(target: int) -> int:
        low, high, count = 0, size - 1, 0
        while low <= high:
            mid = (low + high) // 2
            count += 1
            if mid == target:
                return count
            if mid < target:
                low = mid + 1
            else:
                high = mid - 1
        raise AssertionError("not found")

    return max(search(target) for target in range(size))


worst = binary_search_comparisons(1000)
bound_ok = 2**9 < 1000 <= 2**10
record(
    "computer-04",
    "穷举标准二分查找目标 + 2^k 界",
    worst == 10 and bound_ok and by_id["computer-04"]["answer"] == "A",
    f"worst={worst}, 2^9={2**9}, 2^10={2**10}",
    "worst=10",
)

# computer-05：从题目 material 提取并实际执行 Python 程序
material = by_id["computer-05"]["material"]
match = re.search(r"```python\n(.*?)\n```", material, flags=re.S)
assert match, "computer-05 缺少 Python 代码块"
buffer = io.StringIO()
with redirect_stdout(buffer):
    exec(compile(match.group(1), "computer-05.py", "exec"), {})  # noqa: S102 - 本项目自编的无输入小程序
value = buffer.getvalue().strip()
record("computer-05", "实际 exec 题目程序并捕获 stdout", value == "9" and by_id["computer-05"]["answer"] == "C", value, "9")

# computer-09：IPv4 位数 = 4 段 × 8 位
value = 4 * 8
record("computer-09", "算术复算 4×8", value == 32 and by_id["computer-09"]["answer"] == "32", value, "32")

failed = [item for item in checks if not item["passed"]]
report = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "generator": "scripts/verify_math.py",
    "python": sys.version.split()[0],
    "sympy": sp.__version__,
    "total": len(checks),
    "passed": len(checks) - len(failed),
    "failed": len(failed),
    "checks": checks,
}
out = ROOT / "artifacts" / "answer-verification-report.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"\n合计 {len(checks)} 项，通过 {len(checks) - len(failed)} 项，失败 {len(failed)} 项")
print(f"报告: {out}")
sys.exit(1 if failed else 0)
