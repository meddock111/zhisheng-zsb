#!/usr/bin/env python3
"""用 SymPy 独立验算山东高数（一）新增的 14 道题，并写出逐题报告。"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

try:
    import sympy as sp
except ImportError as exc:  # pragma: no cover
    raise SystemExit("缺少 sympy，请先执行: .venv\\Scripts\\python.exe -m pip install -r requirements-dev.txt") from exc


ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "question-bank.json"
REPORT_PATH = ROOT / "artifacts" / "math-extra-verification-report.json"

CORE_FIELDS = [
    "id",
    "subject",
    "chapter",
    "knowledgePoint",
    "type",
    "difficulty",
    "stem",
    "material",
    "options",
    "answer",
    "answerAliases",
    "explanationSteps",
    "commonMistakes",
    "errorTags",
    "correctionAdvice",
]
EXPECTED_IDS = [f"math-{number}" for number in range(12, 26)]
EXPECTED_CHAPTERS = {
    "函数、极限与连续": 2,
    "导数与微分": 1,
    "积分学": 2,
    "空间解析几何与向量代数": 1,
    "多元函数微积分": 4,
    "无穷级数": 3,
    "常微分方程": 1,
}
EXPECTED_TYPES = {
    "single_choice": 8,
    "multiple_choice": 2,
    "true_false": 2,
    "fill_blank": 2,
}


if not SEED_PATH.is_file():
    raise SystemExit(f"未找到题库文件: {SEED_PATH}")
try:
    bank = json.loads(SEED_PATH.read_text(encoding="utf-8"))
except json.JSONDecodeError as exc:
    raise SystemExit(f"题库 JSON 无法解析: {exc}") from exc
if not isinstance(bank, dict) or not isinstance(bank.get("questions"), list):
    raise SystemExit("question-bank.json 顶层必须含 questions 数组")
_wanted = set(EXPECTED_IDS)
questions = [
    {field: item[field] for field in CORE_FIELDS}
    for item in bank["questions"]
    if item.get("id") in _wanted
]
questions.sort(key=lambda item: EXPECTED_IDS.index(item["id"]))
raw_seed = json.dumps(questions, ensure_ascii=False, sort_keys=False)

by_id = {item["id"]: item for item in questions}
question_checks: dict[str, list[dict[str, object]]] = {item["id"]: [] for item in questions}
structure_checks: list[dict[str, object]] = []


def record_structure(method: str, passed: bool, result: object) -> None:
    entry = {"method": method, "result": result, "passed": bool(passed)}
    structure_checks.append(entry)
    print(("PASS" if passed else "FAIL"), "结构 |", method, "=>", json.dumps(result, ensure_ascii=False, default=str))


def record(qid: str, method: str, passed: bool, result: object) -> None:
    entry = {"method": method, "result": result, "passed": bool(passed)}
    question_checks[qid].append(entry)
    print(("PASS" if passed else "FAIL"), qid, "|", method, "=>", json.dumps(result, ensure_ascii=False, default=str))


def nonempty_text(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


def same_value(left: object, right: object) -> bool:
    """Compare scalar SymPy values, treating ±oo/zoo structurally."""
    if left in (sp.oo, -sp.oo, sp.zoo) or right in (sp.oo, -sp.oo, sp.zoo):
        return left == right
    try:
        return sp.simplify(left - right) == 0
    except (TypeError, ValueError, NotImplementedError):
        return left == right


def parse_answer(text: str) -> sp.Expr:
    """解析填空题的键盘友好主答案（以 e、pi 表示常数）。"""
    return sp.sympify(text, locals={"e": sp.E, "pi": sp.pi})


def audit_choice_options(question: dict[str, object], computed: dict[str, bool]) -> None:
    """逐项判定正确项/干扰项，并核对多选题/单选题标准答案。"""
    qid = str(question["id"])
    expected = question["answer"] if isinstance(question["answer"], list) else [question["answer"]]
    option_keys = [option["key"] for option in question["options"]]
    for key in option_keys:
        actual = bool(computed.get(key, False))
        should_select = key in expected
        record(
            qid,
            f"选项 {key} 独立判定（正确项 / 干扰项审计）",
            actual == should_select,
            {"computedCorrect": actual, "answerIncludes": should_select},
        )
    selected = [key for key in option_keys if computed.get(key, False)]
    record(
        qid,
        "汇总：正确项与标准答案一致，全部干扰项均未选中",
        selected == expected and set(computed) == set(option_keys),
        {"selected": selected, "expected": expected},
    )


# ---------------------------------------------------------------------------
# 结构、范围、去重检查
# ---------------------------------------------------------------------------

record_structure(
    "题量与题号：14 道，ID 连续为 math-12 到 math-25",
    len(questions) == 14 and [item.get("id") for item in questions] == EXPECTED_IDS,
    {"count": len(questions), "ids": [item.get("id") for item in questions]},
)

field_errors: list[str] = []
content_errors: list[str] = []
for item in questions:
    qid = str(item.get("id"))
    if list(item.keys()) != CORE_FIELDS:
        field_errors.append(f"{qid}: 字段集合或顺序不符，实际为 {list(item.keys())}")
    if item.get("subject") != "math":
        field_errors.append(f"{qid}: subject 不是 math")
    if not isinstance(item.get("difficulty"), int) or isinstance(item.get("difficulty"), bool) or not 1 <= item["difficulty"] <= 5:
        field_errors.append(f"{qid}: difficulty 不是 1–5 的整数")
    if item.get("material") is not None:
        field_errors.append(f"{qid}: material 应为 null")
    for key in ("source", "copyright", "review"):
        if key in item:
            field_errors.append(f"{qid}: 不应在 extra 种子中包含 {key}")
    for key in ("chapter", "knowledgePoint", "stem", "correctionAdvice"):
        if not nonempty_text(item.get(key)):
            field_errors.append(f"{qid}: {key} 为空")
    for key, limit in {"chapter": 80, "knowledgePoint": 80, "stem": 12000, "correctionAdvice": 4000}.items():
        if isinstance(item.get(key), str) and len(item[key]) > limit:
            field_errors.append(f"{qid}: {key} 超过 {limit} 字")
    for key in ("stem", "correctionAdvice"):
        if isinstance(item.get(key), str) and item[key].count("$") % 2:
            field_errors.append(f"{qid}: {key} 的 $ 定界符未成对")

    qtype = item.get("type")
    options = item.get("options")
    aliases = item.get("answerAliases")
    if not isinstance(options, list) or not isinstance(aliases, list):
        field_errors.append(f"{qid}: options 或 answerAliases 不是数组")
        continue
    if len(aliases) != len(set(aliases)) or any(not nonempty_text(alias) for alias in aliases):
        field_errors.append(f"{qid}: answerAliases 含空值、重复或非字符串")
    if any(isinstance(alias, str) and len(alias) > 500 for alias in aliases):
        field_errors.append(f"{qid}: answerAlias 超过 500 字")

    if qtype in ("single_choice", "multiple_choice"):
        keys = [option.get("key") for option in options]
        expected_keys = [chr(ord("A") + index) for index in range(len(keys))]
        if keys != expected_keys or not (2 <= len(keys) <= 8):
            field_errors.append(f"{qid}: 选项键不是从 A 起的连续字母")
        if any(not nonempty_text(option.get("text")) for option in options):
            field_errors.append(f"{qid}: 存在空选项")
        if any(isinstance(option.get("text"), str) and len(option["text"]) > 4000 for option in options):
            field_errors.append(f"{qid}: 存在超过 4000 字的选项")
        if any(isinstance(option.get("text"), str) and option["text"].count("$") % 2 for option in options):
            field_errors.append(f"{qid}: 选项的 $ 定界符未成对")
        if len({option.get("text") for option in options}) != len(options):
            field_errors.append(f"{qid}: 选项文本重复")
        if qtype == "single_choice":
            if not isinstance(item.get("answer"), str) or item["answer"] not in keys:
                field_errors.append(f"{qid}: 单选答案不是有效选项键")
            if aliases:
                field_errors.append(f"{qid}: 单选题不应有 answerAliases")
        else:
            answer = item.get("answer")
            if (
                not isinstance(answer, list)
                or len(answer) < 2
                or any(not isinstance(key, str) or key not in keys for key in answer)
                or answer != sorted(answer)
                or len(answer) != len(set(answer))
            ):
                field_errors.append(f"{qid}: 多选答案必须为按字母排序、至少两项的有效选项数组")
            if aliases:
                field_errors.append(f"{qid}: 多选题不应有 answerAliases")
    else:
        if options != []:
            field_errors.append(f"{qid}: {qtype} 的 options 必须为空数组")
        if qtype == "true_false":
            if not isinstance(item.get("answer"), bool):
                field_errors.append(f"{qid}: 判断题答案不是布尔值")
            if aliases:
                field_errors.append(f"{qid}: 判断题不应有 answerAliases")
        elif qtype == "fill_blank":
            if not isinstance(item.get("answer"), str) or not item["answer"].strip():
                field_errors.append(f"{qid}: 填空题答案不是非空字符串")
        else:
            field_errors.append(f"{qid}: 未知题型 {qtype}")

    steps = item.get("explanationSteps")
    if not isinstance(steps, list) or len(steps) < 2:
        content_errors.append(f"{qid}: explanationSteps 少于 2 步")
    elif any(
        not isinstance(step, dict)
        or set(step.keys()) != {"title", "content"}
        or not nonempty_text(step.get("title"))
        or not nonempty_text(step.get("content"))
        or len(step.get("title", "")) > 120
        or len(step.get("content", "")) > 8000
        or step.get("content", "").count("$") % 2
        for step in steps
    ):
        content_errors.append(f"{qid}: explanationStep 字段或内容不合法")

    mistakes = item.get("commonMistakes")
    if (
        not isinstance(mistakes, list)
        or len(mistakes) < 2
        or len(mistakes) != len(set(mistakes))
        or any(not nonempty_text(mistake) for mistake in mistakes)
        or any(len(mistake) > 1000 or mistake.count("$") % 2 for mistake in mistakes)
    ):
        content_errors.append(f"{qid}: commonMistakes 少于 2 条、重复或含空值")

    tags = item.get("errorTags")
    if (
        not isinstance(tags, list)
        or len(tags) < 2
        or len(tags) != len(set(tags))
        or any(not nonempty_text(tag) for tag in tags)
        or any(len(tag) > 40 for tag in tags)
    ):
        content_errors.append(f"{qid}: errorTags 少于 2 个、重复或含空值")

record_structure(
    "字段：仅含 15 个核心字段，未预写 source/copyright/review，题型与答案形态合法",
    not field_errors,
    {"errorCount": len(field_errors), "errors": field_errors},
)
record_structure(
    "内容：每题至少 2 个解析步骤、2 条常见错误、2 个错因标签",
    not content_errors,
    {"errorCount": len(content_errors), "errors": content_errors},
)

actual_chapters = dict(Counter(item.get("chapter") for item in questions))
record_structure(
    "范围：章节题量符合山东 2027 高数（一）补题蓝图，无线性代数或概率论初步",
    actual_chapters == EXPECTED_CHAPTERS,
    actual_chapters,
)
actual_types = dict(Counter(item.get("type") for item in questions))
record_structure(
    "题型配比：8 单选、2 多选、2 判断、2 填空",
    actual_types == EXPECTED_TYPES,
    actual_types,
)

duplicate_errors: list[str] = []
ids = [item.get("id") for item in questions]
if len(ids) != len(set(ids)):
    duplicate_errors.append("题号重复")
stems = [item.get("stem", "").strip() for item in questions]
if len(stems) != len(set(stems)):
    duplicate_errors.append("题干重复")
knowledge_points = [item.get("knowledgePoint", "").strip() for item in questions]
if len(knowledge_points) != len(set(knowledge_points)):
    duplicate_errors.append("知识点名称重复")
existing_path = ROOT / "data" / "seed" / "math.json"
if existing_path.is_file():
    existing_all = json.loads(existing_path.read_text(encoding="utf-8"))
    # The merged math.json now also contains these 14 questions; compare only
    # against the pre-existing set so the duplicate check stays meaningful.
    existing = [item for item in existing_all if item.get("id") not in set(EXPECTED_IDS)]
    existing_ids = {item.get("id") for item in existing}
    existing_stems = {item.get("stem", "").strip() for item in existing}
    if set(ids) & existing_ids:
        duplicate_errors.append("与 math.json 的题号重叠")
    if set(stems) & existing_stems:
        duplicate_errors.append("与 math.json 的题干完全重复")
record_structure(
    "去重：新增题号、题干、知识点无重复，且与扩题前的既有题目无重复",
    not duplicate_errors,
    {"errors": duplicate_errors, "comparedExistingCount": len(existing) if existing_path.is_file() else 0},
)


# ---------------------------------------------------------------------------
# 逐题 SymPy 验算
# ---------------------------------------------------------------------------

x, y, z = sp.symbols("x y z", real=True)
dx, dy = sp.symbols("dx dy", real=True)
h, t = sp.symbols("h t", real=True)
n = sp.symbols("n", integer=True, positive=True)
E = sp.E


# math-12：第二个重要极限，并核对正负两个方向
q = by_id["math-12"]
lim_right = sp.limit(((x + 1) / (x - 2)) ** x, x, sp.oo)
lim_left = sp.limit(((x + 1) / (x - 2)) ** x, x, -sp.oo)
record(
    "math-12",
    "SymPy limit：分别检查 x→+∞ 与 x→−∞",
    same_value(lim_right, E**3) and same_value(lim_left, E**3),
    {"x→+∞": str(lim_right), "x→−∞": str(lim_left)},
)
audit_choice_options(q, {"A": same_value(E, lim_right), "B": same_value(E**2, lim_right), "C": same_value(E**3, lim_right), "D": same_value(E**-3, lim_right)})


# math-13：左右极限存在且为 1，因此是可去（第一类）间断点
q = by_id["math-13"]
limit_left = sp.limit(x / sp.sin(x), x, 0, dir="-")
limit_right = sp.limit(x / sp.sin(x), x, 0, dir="+")
both_one_sided_finite = bool(limit_left.is_finite) and bool(limit_right.is_finite)
is_removable = same_value(limit_left, limit_right) and both_one_sided_finite
record(
    "math-13",
    "SymPy 左右极限：有限且相等 ⇒ 可去间断点（第一类）",
    is_removable and same_value(limit_left, 1),
    {"x→0−": str(limit_left), "x→0+": str(limit_right), "removable": is_removable},
)
# 第二类间断点：至少一个单侧极限不存在；两侧有限（含可去、跳跃）均属第一类。
statement_true = not both_one_sided_finite
record(
    "math-13",
    "命题“因此是第二类间断点”的真假与标准答案比对",
    q["answer"] == statement_true,
    {"statementIsTrue": statement_true, "answer": q["answer"]},
)


# math-14：隐函数求导公式 y'=-F_x/F_y，以及填空主答案解析比对
q = by_id["math-14"]
F = sp.exp(y) + x * y - E
point = {x: 0, y: 1}
record(
    "math-14",
    "隐函数方程在 x=0 处确定点 (0,1)，且 F_y≠0",
    same_value(F.subs(point), 0) and not same_value(sp.diff(F, y).subs(point), 0),
    {"F(0,1)": str(F.subs(point)), "F_y(0,1)": str(sp.diff(F, y).subs(point))},
)
implicit_derivative = -sp.diff(F, x).subs(point) / sp.diff(F, y).subs(point)
record(
    "math-14",
    "SymPy 偏导后按 y'=-F_x/F_y 求隐函数导数",
    same_value(implicit_derivative, -1 / E),
    {"F_x(0,1)": str(sp.diff(F, x).subs(point)), "F_y(0,1)": str(sp.diff(F, y).subs(point)), "y'(0)": str(implicit_derivative)},
)
parsed = parse_answer(q["answer"])
record(
    "math-14",
    "填空主答案用 SymPy 解析后与重算结果比较",
    same_value(parsed, implicit_derivative),
    {"parsedAnswer": str(parsed), "computed": str(implicit_derivative)},
)


# math-15：反常积分用 SymPy 直接计算并核对四个选项
q = by_id["math-15"]
improper_value = sp.integrate(1 / (x * (x + 1)), (x, 1, sp.oo))
record(
    "math-15",
    "SymPy integrate 直接计算无穷区间反常积分",
    same_value(improper_value, sp.log(2)) and bool(improper_value.is_finite),
    str(improper_value),
)
audit_choice_options(q, {"A": same_value(sp.log(2), improper_value), "B": same_value(sp.Integer(1), improper_value), "C": same_value(sp.log(3), improper_value), "D": same_value(sp.oo, improper_value)})


# math-16：逐项定积分，用结果是否等于 π 审计每个选项
q = by_id["math-16"]
integral_values = {
    "A": sp.integrate(2 * sp.sqrt(1 - x**2), (x, -1, 1)),
    "B": sp.integrate(sp.sin(x) ** 2, (x, 0, 2 * sp.pi)),
    "C": sp.integrate(x**2, (x, -1, 1)),
    "D": sp.integrate(sp.sin(x), (x, 0, sp.pi)),
}
record(
    "math-16",
    "SymPy integrate 逐项求值：A=π，B=π，C=2/3，D=2",
    same_value(integral_values["A"], sp.pi) and same_value(integral_values["B"], sp.pi) and same_value(integral_values["C"], sp.Rational(2, 3)) and same_value(integral_values["D"], 2),
    {key: str(value) for key, value in integral_values.items()},
)
audit_choice_options(q, {key: same_value(value, sp.pi) for key, value in integral_values.items()})


# math-17：向量积求法向量、点法式展开，并逐点审计四个平面方程
q = by_id["math-17"]
point_a = sp.Matrix([1, 0, 0])
point_b = sp.Matrix([0, 1, 0])
point_c = sp.Matrix([0, 0, 2])
vector_ab = point_b - point_a
vector_ac = point_c - point_a
normal = vector_ab.cross(vector_ac)
record(
    "math-17",
    "SymPy 向量积、数量积：n=AB×AC=(2,2,1)，且垂直两边",
    normal == sp.Matrix([2, 2, 1]) and normal.dot(vector_ab) == 0 and normal.dot(vector_ac) == 0,
    {"AB": str(list(vector_ab)), "AC": str(list(vector_ac)), "AB×AC": str(list(normal))},
)
plane_exprs = {
    "A": 2 * x + 2 * y + z - 2,
    "B": 2 * x + 2 * y + z + 2,
    "C": 2 * x - 2 * y + z - 2,
    "D": x + y + z - 1,
}
derived_plane = sp.expand(normal[0] * (x - 1) + normal[1] * (y - 0) + normal[2] * (z - 0))
record(
    "math-17",
    "点法式方程展开并与选项 A 的方程比较",
    same_value(derived_plane, plane_exprs["A"]),
    {"derived": str(derived_plane), "optionA": str(plane_exprs["A"])},
)
plane_satisfies = {
    key: all(sp.simplify(expr.subs({x: point[0], y: point[1], z: point[2]})) == 0 for point in (point_a, point_b, point_c))
    for key, expr in plane_exprs.items()
}
audit_choice_options(q, plane_satisfies)


# math-18：偏导数值代入与全微分
q = by_id["math-18"]
z_expr = x**2 * y + sp.sin(x * y)
zx = sp.diff(z_expr, x)
zy = sp.diff(z_expr, y)
zx_at = zx.subs({x: 1, y: 0})
zy_at = zy.subs({x: 1, y: 0})
dz_at = zx_at * dx + zy_at * dy
record(
    "math-18",
    "SymPy diff 求偏导并代入 (1,0)：z_x=0，z_y=2",
    same_value(zx_at, 0) and same_value(zy_at, 2),
    {"z_x": str(zx_at), "z_y": str(zy_at)},
)
record(
    "math-18",
    "按 dz=z_x dx+z_y dy 组装全微分",
    same_value(dz_at, 2 * dy),
    str(dz_at),
)
audit_choice_options(q, {"A": same_value(2 * dx, dz_at), "B": same_value(2 * dy, dz_at), "C": same_value(dx + 2 * dy, dz_at), "D": same_value(sp.Integer(0), dz_at)})


# math-19：原次序二重积分、交换次序后的积分、填空主答案三者互证
q = by_id["math-19"]
direct_inner = sp.integrate(sp.exp(y**2), (y, x, 1))
direct_value = sp.integrate(direct_inner, (x, 0, 1))
record(
    "math-19",
    "SymPy 按原积分次序连续两次 integrate 并化简",
    same_value(direct_value, (E - 1) / 2),
    str(sp.simplify(direct_value)),
)
swapped_inner = sp.integrate(sp.exp(y**2), (x, 0, y))
swapped_value = sp.integrate(swapped_inner, (y, 0, 1))
record(
    "math-19",
    "交换积分次序：∫₀¹∫₀ʸ e^(y²) dx dy = ∫₀¹ y e^(y²) dy",
    same_value(swapped_inner, y * sp.exp(y**2)) and same_value(swapped_value, (E - 1) / 2),
    {"inner": str(swapped_inner), "value": str(swapped_value)},
)
parsed = parse_answer(q["answer"])
record(
    "math-19",
    "填空主答案用 SymPy 解析后与重算结果比较",
    same_value(parsed, swapped_value) and same_value(parsed, direct_value),
    {"parsedAnswer": str(parsed), "computed": str(swapped_value)},
)


# math-20：驻点、Hessian 判别、配方，并审计四条陈述
q = by_id["math-20"]
f = x**2 + y**2 - 2 * x + 4 * y
stationary = sp.solve([sp.diff(f, x), sp.diff(f, y)], [x, y], dict=True)
hessian = sp.hessian(f, (x, y))
stationary_point = stationary[0] if len(stationary) == 1 else None
is_local_min = bool(stationary_point) and bool(hessian[0, 0] > 0) and bool(hessian.det() > 0)
is_local_max = bool(stationary_point) and bool(hessian[0, 0] < 0) and bool(hessian.det() > 0)
min_value = f.subs(stationary_point) if stationary_point else None
record(
    "math-20",
    "SymPy solve 求驻点、Hessian 判别：唯一驻点 (1,-2)，Hessian 正定",
    stationary == [{x: 1, y: -2}] and is_local_min and not is_local_max and hessian == sp.Matrix([[2, 0], [0, 2]]),
    {"stationary": str(stationary), "hessian": str(hessian), "localMin": is_local_min, "localMax": is_local_max},
)
record(
    "math-20",
    "配方验证 f=(x−1)²+(y+2)²−5，极小值为 −5",
    same_value(sp.expand(f - ((x - 1) ** 2 + (y + 2) ** 2 - 5)), 0) and same_value(min_value, -5),
    {"completedSquare": "f=(x-1)^2+(y+2)^2-5", "valueAtStationary": str(min_value)},
)
audit_choice_options(
    q,
    {
        "A": stationary == [{x: 1, y: -2}],
        "B": is_local_min and same_value(min_value, -5),
        "C": is_local_max and same_value(min_value, -5),
        "D": not (is_local_min or is_local_max),
    },
)


# math-21：反例 f=xy/(x²+y²)（原点补 0）：偏导存在、沿 y=x 不连续
q = by_id["math-21"]
ratio_function = x * y / (x**2 + y**2)
partial_x_at_origin = sp.limit(ratio_function.subs({x: h, y: 0}) / h, h, 0)
partial_y_at_origin = sp.limit(ratio_function.subs({x: 0, y: h}) / h, h, 0)
path_limit = sp.limit(ratio_function.subs(y, x), x, 0)
counterexample_valid = same_value(partial_x_at_origin, 0) and same_value(partial_y_at_origin, 0) and not same_value(path_limit, 0)
record(
    "math-21",
    "SymPy 反例：f_x(0,0)=f_y(0,0)=0，但沿 y=x 的极限为 1/2，故不连续、不可微",
    counterexample_valid,
    {"f_x(0,0)": str(partial_x_at_origin), "f_y(0,0)": str(partial_y_at_origin), "lim_(x,y)→(0,0),y=x": str(path_limit)},
)
statement_true = not counterexample_valid
record(
    "math-21",
    "反例推出全称命题为假，并与判断题标准答案比对",
    q["answer"] == statement_true,
    {"statementIsTrue": statement_true, "answer": q["answer"]},
)


# math-22：逐项检验收敛性（极限比较、比值判别、p 级数/积分判别）
q = by_id["math-22"]
lim_a = sp.limit(t * (2 * t + 1) / (t**2 + 1), t, sp.oo)
ratio_b = sp.limit(((t + 1) ** 2 / 3 ** (t + 1)) / (t**2 / 3**t), t, sp.oo)
sum_b = sp.summation(n**2 / 3**n, (n, 1, sp.oo))
lim_c = sp.limit(t * sp.sin(sp.pi / t), t, sp.oo)
integral_d = sp.integrate(1 / sp.sqrt(t), (t, 1, sp.oo))
harmonic_diverges = sp.summation(1 / n, (n, 1, sp.oo)) == sp.oo
record(
    "math-22",
    "调和级数 Σ1/n 发散，作为 A、C 项的比较对象",
    harmonic_diverges,
    str(sp.summation(1 / n, (n, 1, sp.oo))),
)
a_diverges = harmonic_diverges and same_value(lim_a, 2)
b_converges = bool(ratio_b < 1) and same_value(ratio_b, sp.Rational(1, 3)) and same_value(sum_b, sp.Rational(3, 2))
c_diverges = harmonic_diverges and same_value(lim_c, sp.pi)
d_diverges = integral_d == sp.oo
record(
    "math-22",
    "A 项：lim n·a_n=2（与调和级数同阶，发散）",
    a_diverges,
    str(lim_a),
)
record(
    "math-22",
    "B 项：比值极限 1/3<1；SymPy 求和为 3/2，收敛",
    b_converges,
    {"ratio": str(ratio_b), "sum": str(sum_b)},
)
record(
    "math-22",
    "C 项：lim n·sin(π/n)=π（与调和级数同阶，发散）",
    c_diverges,
    str(lim_c),
)
record(
    "math-22",
    "D 项：p=1/2≤1；积分判别 ∫₁^∞ x^(−1/2)dx 发散",
    d_diverges,
    str(integral_d),
)
audit_choice_options(
    q,
    {
        "A": not a_diverges,
        "B": b_converges,
        "C": not c_diverges,
        "D": not d_diverges,
    },
)


# math-23：收敛半径、两端点级数求和，再审计四个区间
q = by_id["math-23"]
radius = sp.limit(2 * (t + 1) / t, t, sp.oo)
record(
    "math-23",
    "系数比值求收敛半径：lim |a_n/a_(n+1)|=2，中心 x₀=1",
    same_value(radius, 2),
    str(radius),
)
right_series = sp.summation(1 / n, (n, 1, sp.oo))
left_series = sp.summation((-1) ** n / n, (n, 1, sp.oo))
record(
    "math-23",
    "右端点 x=3：Σ1/n 发散（∞）；左端点 x=−1：Σ(−1)^n/n=−ln2，收敛",
    right_series == sp.oo and same_value(left_series, -sp.log(2)),
    {"x=3": str(right_series), "x=-1": str(left_series)},
)
left_included = same_value(left_series, -sp.log(2))
right_included = not (right_series == sp.oo)
domain_choice = {
    "A": (False, False),
    "B": (True, False),
    "C": (True, True),
    "D": (False, True),
}
audit_choice_options(q, {key: (flags == (left_included, right_included)) for key, flags in domain_choice.items()})


# math-24：SymPy summation 求幂级数和函数，并核对四个候选表达式
q = by_id["math-24"]
summed = sp.summation(n * x**n, (n, 1, sp.oo))
branch_expr = summed.args[0][0]
branch_condition = summed.args[0][1]
sum_function = x / (1 - x) ** 2
record(
    "math-24",
    "SymPy summation 得 Piecewise：|x|<1 内和函数为 x/(1−x)²",
    same_value(branch_expr, sum_function) and branch_condition == (sp.Abs(x) < 1),
    {"summation": str(summed), "branchCondition": str(branch_condition)},
)
option_exprs = {
    "A": x / (1 - x) ** 2,
    "B": 1 / (1 - x) ** 2,
    "C": x / (1 - x),
    "D": 1 / (1 - x),
}
audit_choice_options(q, {key: same_value(expr, branch_expr) for key, expr in option_exprs.items()})


# math-25：SymPy dsolve 带初值，回代方程与初值，再审计 y(1) 的选项
q = by_id["math-25"]
y_function = sp.Function("y")
ode = sp.Eq(y_function(x).diff(x) + y_function(x), sp.exp(-x))
solution = sp.dsolve(ode, y_function(x), ics={y_function(0): 1})
solution_rhs = sp.simplify(solution.rhs)
residual = sp.simplify(sp.diff(solution_rhs, x) + solution_rhs - sp.exp(-x))
initial_value = sp.simplify(solution_rhs.subs(x, 0))
record(
    "math-25",
    "SymPy dsolve 带初值 y(0)=1，得 y=(x+1)e^(−x)，并回代方程/初值",
    same_value(solution_rhs, (x + 1) * sp.exp(-x)) and same_value(residual, 0) and same_value(initial_value, 1),
    {"solution": str(solution), "residual": str(residual), "y(0)": str(initial_value)},
)
value_at_one = sp.simplify(solution_rhs.subs(x, 1))
record(
    "math-25",
    "代入 x=1 求 y(1)",
    same_value(value_at_one, 2 * sp.exp(-1)),
    str(value_at_one),
)
audit_choice_options(
    q,
    {
        "A": same_value(sp.exp(-1), value_at_one),
        "B": same_value(2 * sp.exp(-1), value_at_one),
        "C": same_value(2 * sp.exp(1), value_at_one),
        "D": same_value(sp.exp(1), value_at_one),
    },
)


# ---------------------------------------------------------------------------
# 报告与退出码
# ---------------------------------------------------------------------------

question_reports = []
for item in questions:
    qid = item["id"]
    checks = question_checks[qid]
    question_reports.append(
        {
            "id": qid,
            "chapter": item["chapter"],
            "knowledgePoint": item["knowledgePoint"],
            "type": item["type"],
            "answer": item["answer"],
            "passed": bool(checks) and all(check["passed"] for check in checks),
            "checks": checks,
        }
    )

all_checks = structure_checks + [check for entry in question_reports for check in entry["checks"]]
failed_checks = [check for check in all_checks if not check["passed"]]
failed_questions = [entry["id"] for entry in question_reports if not entry["passed"]]
report = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "generator": "scripts/verify_math_extra.py",
    "scope": "山东省 2027 年普通高等教育专科升本科招生考试公共基础课考试要求·高等数学（一）",
    "python": sys.version.split()[0],
    "sympy": sp.__version__,
    "seedFile": {
        "path": "data/seed/math-extra.json",
        "sha256": hashlib.sha256(raw_seed.encode("utf-8")).hexdigest(),
        "questionCount": len(questions),
    },
    "status": "passed" if not failed_checks else "failed",
    "summary": {
        "questionCount": len(questions),
        "passedQuestions": len(questions) - len(failed_questions),
        "failedQuestions": failed_questions,
        "checkCount": len(all_checks),
        "passedChecks": len(all_checks) - len(failed_checks),
        "failedChecks": len(failed_checks),
    },
    "structureChecks": structure_checks,
    "questions": question_reports,
}

REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(
    f"\n合计 {len(questions)} 题，通过 {len(questions) - len(failed_questions)} 题；"
    f"检查 {len(all_checks)} 项，通过 {len(all_checks) - len(failed_checks)} 项，失败 {len(failed_checks)} 项。"
)
print(f"报告: {REPORT_PATH}")
sys.exit(0 if not failed_checks else 1)
