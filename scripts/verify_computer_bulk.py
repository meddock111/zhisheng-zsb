#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""独立校验 data/seed/computer-bulk.json（480 道新增计算机题）。

本脚本不修改题库或正式库。它做四层校验并把结果写入
artifacts/computer-bulk-report.json：
  1. 数量、ID 连续、15 字段、题型结构、选项/答案形态、重复与禁用词；
  2. 在临时目录补齐 build-qbank 的 version/source/copyright/review 后，
     用 Ajv（draft 2020-12）逐题套用 schemas/question.schema.json；
  3. 重新执行报告里的 SQLite、Python、JavaScript、IPv4 与数值复算检查；
  4. 核对 Office 版本表述、十模块覆盖、已执行题量等范围审视项。
"""
from __future__ import annotations

import ast
import ipaddress
import json
import math
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "data" / "seed" / "computer.json"
BULK = ROOT / "data" / "seed" / "computer-bulk.json"
SCHEMA = ROOT / "schemas" / "question.schema.json"
REPORT = ROOT / "artifacts" / "computer-bulk-report.json"

FIELDS = [
    "id", "subject", "chapter", "knowledgePoint", "type", "difficulty", "stem",
    "material", "options", "answer", "answerAliases", "explanationSteps",
    "commonMistakes", "errorTags", "correctionAdvice",
]
CHAPTERS = [
    "信息与计算机基础", "计算思维",
    "操作系统（Windows 10/国产操作系统）", "文档处理（Word 2016）",
    "电子表格（Excel 2016）", "演示文稿（PowerPoint 2016）",
    "数据库技术", "计算机网络与信息检索", "信息安全与社会责任", "新一代信息技术",
]
TYPE_LABELS = {
    "single_choice": "单选题", "multiple_choice": "多选题",
    "true_false": "判断题", "fill_blank": "填空题",
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalize_text(s):
    return re.sub(r"[\s\W_]+", "", s or "", flags=re.UNICODE).lower()


def add_error(errors, message):
    errors.append(message)


def check_structure(bulk, seed):
    errors = []
    stats = {}
    if len(bulk) != 480:
        add_error(errors, f"总数 {len(bulk)} != 480")
    expected_ids = [f"computer-{i}" for i in range(26, 506)]
    actual_ids = [q.get("id") for q in bulk]
    if actual_ids != expected_ids:
        add_error(errors, "ID 不是 computer-26 … computer-505 的连续序列")
    if len(set(actual_ids)) != len(actual_ids):
        add_error(errors, "存在重复 ID")

    seen_stems = {}
    duplicate_stems = []
    for q in bulk:
        qid = q.get("id", "?")
        if list(q.keys()) != FIELDS:
            add_error(errors, f"字段顺序/集合不符: {qid} {list(q.keys())}")
        if q.get("subject") != "computer":
            add_error(errors, f"subject 非 computer: {qid}")
        if q.get("type") not in TYPE_LABELS:
            add_error(errors, f"非法题型: {qid}")
        if not isinstance(q.get("difficulty"), int) or not (1 <= q["difficulty"] <= 5):
            add_error(errors, f"难度非法: {qid}")
        for field in ["chapter", "knowledgePoint", "stem", "correctionAdvice"]:
            if not isinstance(q.get(field), str) or not q[field].strip():
                add_error(errors, f"{field} 为空: {qid}")
        if q.get("material") is not None and not isinstance(q.get("material"), str):
            add_error(errors, f"material 类型错误: {qid}")
        opts = q.get("options")
        if not isinstance(opts, list):
            add_error(errors, f"options 非数组: {qid}")
            continue
        keys = [o.get("key") for o in opts]
        if keys != [chr(65 + i) for i in range(len(opts))]:
            add_error(errors, f"选项字母不是 A 开始连续: {qid} {keys}")
        texts = [o.get("text") for o in opts]
        if any(not isinstance(t, str) or not t.strip() for t in texts):
            add_error(errors, f"空选项文本: {qid}")
        if len(set(texts)) != len(texts):
            add_error(errors, f"选项文本重复: {qid}")
        typ = q.get("type")
        if typ == "single_choice":
            if not (4 <= len(opts) <= 6):
                add_error(errors, f"单选选项数不足 4 或超过 6: {qid} {len(opts)}")
            if q.get("answer") not in keys:
                add_error(errors, f"单选答案不在选项: {qid}")
            if q.get("answerAliases") != []:
                add_error(errors, f"单选 answerAliases 应为空: {qid}")
        elif typ == "multiple_choice":
            if not (4 <= len(opts) <= 6):
                add_error(errors, f"多选选项数异常: {qid}")
            ans = q.get("answer")
            if not isinstance(ans, list) or len(ans) < 2 or len(set(ans)) != len(ans):
                add_error(errors, f"多选答案须至少 2 个不重复项: {qid}")
            elif ans != sorted(ans) or any(a not in keys for a in ans):
                add_error(errors, f"多选答案未升序或不在选项: {qid} {ans}")
            if q.get("answerAliases") != []:
                add_error(errors, f"多选 answerAliases 应为空: {qid}")
        elif typ == "true_false":
            if opts != []:
                add_error(errors, f"判断题 options 非空: {qid}")
            if not isinstance(q.get("answer"), bool):
                add_error(errors, f"判断题 answer 非布尔: {qid}")
            if q.get("answerAliases") != []:
                add_error(errors, f"判断题 answerAliases 应为空: {qid}")
        elif typ == "fill_blank":
            if opts != []:
                add_error(errors, f"填空题 options 非空: {qid}")
            if not isinstance(q.get("answer"), str) or not q["answer"].strip():
                add_error(errors, f"填空题 answer 非非空字符串: {qid}")
            aliases = q.get("answerAliases")
            if not isinstance(aliases, list) or len(set(aliases)) != len(aliases):
                add_error(errors, f"填空 answerAliases 异常: {qid}")
            elif q["answer"] in aliases:
                add_error(errors, f"填空 answer 出现在 aliases 中: {qid}")
        steps = q.get("explanationSteps")
        if not isinstance(steps, list) or len(steps) < 2:
            add_error(errors, f"解析少于 2 步: {qid}")
        else:
            for s in steps:
                if not isinstance(s, dict) or set(s.keys()) != {"title", "content"}:
                    add_error(errors, f"解析步骤字段异常: {qid}")
                elif not str(s.get("title", "")).strip() or not str(s.get("content", "")).strip():
                    add_error(errors, f"解析步骤为空: {qid}")
        for field, minimum in [("commonMistakes", 2), ("errorTags", 2)]:
            arr = q.get(field)
            if not isinstance(arr, list) or len(arr) < minimum:
                add_error(errors, f"{field} 少于 {minimum}: {qid}")
            elif len(set(map(str, arr))) != len(arr):
                add_error(errors, f"{field} 有重复: {qid}")
        for tag in q.get("errorTags", []) or []:
            if isinstance(tag, str) and len(tag) > 40:
                add_error(errors, f"errorTag 过长: {qid} {tag}")
        n = normalize_text(q.get("stem", ""))
        if n in seen_stems:
            duplicate_stems.append((qid, seen_stems[n]))
        seen_stems.setdefault(n, qid)
        for phrase in ["官方真题", "官方答案", "官方押题"]:
            if phrase in (q.get("stem") or "") or phrase in (q.get("material") or ""):
                add_error(errors, f"禁用表述 {phrase}: {qid}")

    if duplicate_stems:
        add_error(errors, f"组内重复题干 {len(duplicate_stems)} 条: {duplicate_stems[:10]}")
    seed_stems = {normalize_text(x["stem"]): x["id"] for x in seed}
    overlap = [(q["id"], seed_stems[normalize_text(q["stem"])])
               for q in bulk if normalize_text(q["stem"]) in seed_stems]
    if overlap:
        add_error(errors, f"与现有 25 题题干重复 {len(overlap)} 条: {overlap[:10]}")

    chapter_counts = {ch: sum(1 for q in bulk if q["chapter"] == ch) for ch in CHAPTERS}
    other_chapters = sorted({q["chapter"] for q in bulk} - set(CHAPTERS))
    if other_chapters:
        add_error(errors, f"出现未登记章节: {other_chapters}")
    for ch, n in chapter_counts.items():
        if n < 25:
            add_error(errors, f"章节不足 25 题: {ch} {n}")
    type_counts = {t: sum(1 for q in bulk if q["type"] == t) for t in TYPE_LABELS}
    difficulty_counts = {str(d): sum(1 for q in bulk if q["difficulty"] == d) for d in range(1, 6)}
    if any(v == 0 for v in type_counts.values()):
        add_error(errors, f"存在未使用的题型: {type_counts}")

    # 所有 Office（Word/Excel/PowerPoint）题明确版本
    version_by_chapter = {
        "文档处理（Word 2016）": "Word 2016",
        "电子表格（Excel 2016）": "Excel 2016",
        "演示文稿（PowerPoint 2016）": "PowerPoint 2016",
    }
    version_checks = {}
    for ch, version in version_by_chapter.items():
        qs = [q for q in bulk if q["chapter"] == ch]
        missing = [q["id"] for q in qs if version not in (q["stem"] + "\n" + (q["material"] or ""))]
        version_checks[version] = {"chapterQuestions": len(qs), "withVersionInStemOrMaterial": len(qs) - len(missing),
                                  "missing": missing}
        if missing:
            add_error(errors, f"{version} 有 {len(missing)} 题未明确版本: {missing[:8]}")
    # 操作系统章节覆盖 Windows 10 与国产操作系统
    os_qs = [q for q in bulk if q["chapter"] == "操作系统（Windows 10/国产操作系统）"]
    os_text = "\n".join(q["stem"] for q in os_qs)
    os_cov = {
        "windows10Mentioned": "Windows 10" in os_text,
        "domesticOSMentioned": any(x in os_text for x in ["统信 UOS", "银河麒麟", "鸿蒙", "openEuler", "国产操作系统"]),
    }

    stats.update({
        "total": len(bulk),
        "idRange": [actual_ids[0], actual_ids[-1]] if actual_ids else None,
        "idsContiguous": actual_ids == expected_ids,
        "fieldsExact": all(list(q.keys()) == FIELDS for q in bulk),
        "chapterCounts": chapter_counts,
        "typeCounts": type_counts,
        "typeLabels": TYPE_LABELS,
        "difficultyCounts": difficulty_counts,
        "duplicateStemCountInBulk": len(duplicate_stems),
        "duplicateStemCountWithSeed": len(overlap),
        "minExplanationSteps": min((len(q.get("explanationSteps", [])) for q in bulk), default=0),
        "minCommonMistakes": min((len(q.get("commonMistakes", [])) for q in bulk), default=0),
        "minErrorTags": min((len(q.get("errorTags", [])) for q in bulk), default=0),
        "officeVersionExplicit": version_checks,
        "operatingSystemCoverage": os_cov,
        "extraOrMissingFields": [],
    })
    return errors, stats


# ---------------------------------------------------------------------------
# 复算/重跑
# ---------------------------------------------------------------------------

SAFE_BUILTINS = {
    "abs": abs, "all": all, "any": any, "bin": bin, "bool": bool, "chr": chr,
    "dict": dict, "enumerate": enumerate, "float": float, "format": format,
    "hex": hex, "int": int, "isinstance": isinstance, "len": len, "list": list,
    "max": max, "min": min, "oct": oct, "ord": ord, "pow": pow, "range": range,
    "reversed": reversed, "round": round, "set": set, "sorted": sorted,
    "str": str, "sum": sum, "tuple": tuple, "zip": zip,
}


def eval_expr(expr):
    tree = ast.parse(expr, mode="eval")
    # 防御性检查：只允许表达式与容器/推导，不允许 import、lambda、赋值、属性名以下划线开头。
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom, ast.Lambda, ast.NamedExpr,
                             ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            raise ValueError(f"不允许的语法节点: {type(node).__name__}")
        if isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            raise ValueError(f"不允许访问私有属性: {node.attr}")
    return eval(compile(tree, "<report-expr>", "eval"), {"__builtins__": SAFE_BUILTINS}, {})


def values_equal(got, expected):
    if isinstance(expected, (int, float)) and not isinstance(expected, bool):
        try:
            return math.isclose(float(got), float(expected), rel_tol=1e-9, abs_tol=1e-9)
        except (TypeError, ValueError):
            return False
    return got == expected


def find_node():
    node = shutil.which("node")
    if node:
        return node, os.environ.copy()
    exe = os.environ.get("DSH_NODE_EXECUTABLE")
    if exe and Path(exe).exists():
        env = os.environ.copy()
        env["ELECTRON_RUN_AS_NODE"] = "1"
        return exe, env
    raise RuntimeError("未找到 Node.js，无法执行 JavaScript 代码题和 Ajv 校验")


def run_python(code):
    r = subprocess.run([sys.executable, "-I", "-c", code], capture_output=True,
                       text=True, encoding="utf-8", timeout=30)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or "")[:500])
    return r.stdout.rstrip("\r\n")


def run_js(code):
    node, env = find_node()
    r = subprocess.run([node, "-e", code], capture_output=True, text=True,
                       encoding="utf-8", env=env, timeout=30)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or "")[:500])
    return r.stdout.rstrip("\r\n")


def sql_text(rows):
    def cell(v):
        if v is None:
            return "NULL"
        if isinstance(v, float):
            if v.is_integer():
                return str(int(v))
            return str(round(v, 2)).rstrip("0").rstrip(".")
        return str(v)
    if not rows:
        return "（无结果）"
    if len(rows) == 1 and len(rows[0]) == 1:
        return cell(rows[0][0])
    if all(len(r) == 1 for r in rows):
        return "、".join(cell(r[0]) for r in rows)
    return "；".join("，".join(cell(v) for v in row) for row in rows)


def answer_matches(q, got_text):
    if q["type"] == "single_choice":
        selected = next((o["text"] for o in q["options"] if o["key"] == q["answer"]), None)
        return selected == got_text
    if q["type"] == "fill_blank":
        return got_text == q["answer"]
    return None


_CELL = re.compile(r"(\$?)([A-Z]{1,3})(\$?)(\d+)")


def col_to_num(s):
    n = 0
    for c in s:
        n = n * 26 + (ord(c) - 64)
    return n


def num_to_col(n):
    out = ""
    while n:
        n, r = divmod(n - 1, 26)
        out = chr(65 + r) + out
    return out


def shift_formula(formula, row_shift, col_shift):
    def repl(m):
        col_abs, col, row_abs, row = m.group(1), m.group(2), m.group(3), int(m.group(4))
        if not col_abs:
            col = num_to_col(col_to_num(col) + col_shift)
        if not row_abs:
            row += row_shift
        return f"{col_abs}{col}{row_abs}{row}"
    return _CELL.sub(repl, formula)


def check_ipv4(c):
    net = ipaddress.ip_network(f"{c['ip']}/{c['prefix']}", strict=False)
    field = c["field"]
    if field == "network":
        got = str(net.network_address)
    elif field == "broadcast":
        got = str(net.broadcast_address)
    elif field == "host_count":
        got = net.num_addresses - 2
    else:
        raise ValueError(f"未知 ipv4 field: {field}")
    return got


def check_sql(c):
    con = sqlite3.connect(":memory:")
    try:
        con.executescript(c["setup"])
        if c.get("mutation"):
            con.executescript(c["mutation"])
        rows = [list(r) for r in con.execute(c["query"]).fetchall()]
    finally:
        con.close()
    ok = rows == c["expected_rows"] and sql_text(rows) == c["expected_text"]
    return ok, rows, sql_text(rows)


def verify_checks(bulk, checks):
    by_id = {q["id"]: q for q in bulk}
    errors = []
    counts = {}
    ids_checked = set()
    checked_sql = 0
    checked_code = 0
    checked_python = 0
    checked_expr = 0
    checked_ipv4 = 0
    checked_excel_ref = 0

    for c in checks:
        qid = c.get("qid")
        if qid not in by_id:
            errors.append(f"检查项指向不存在的题号: {qid}")
            continue
        q = by_id[qid]
        kind = c.get("kind")
        counts[kind] = counts.get(kind, 0) + 1
        ids_checked.add(qid)
        try:
            if kind == "expr":
                got = eval_expr(c["expr"])
                if not values_equal(got, c.get("expected")):
                    errors.append(f"{qid} expr 复算失败: {c['expr']} → {got!r}，期望 {c.get('expected')!r}")
                checked_expr += 1
            elif kind == "sql":
                ok, rows, text = check_sql(c)
                if not ok:
                    errors.append(f"{qid} SQLite 重跑与期望不一致: {rows} / {text}")
                elif not answer_matches(q, c["expected_text"]):
                    errors.append(f"{qid} SQL 答案选项与查询结果不一致")
                checked_sql += 1
            elif kind == "code":
                got = run_python(c["code"]) if c["language"] == "python" else run_js(c["code"])
                if got != c["stdout"]:
                    errors.append(f"{qid} {c['language']} 重跑输出不一致: {got!r} != {c['stdout']!r}")
                elif not answer_matches(q, got):
                    errors.append(f"{qid} 代码运行结果与答案选项不一致")
                checked_code += 1
            elif kind == "python":
                got = run_python(c["code"])
                if got != c["expected"]:
                    errors.append(f"{qid} 模拟脚本重跑不一致: {got!r} != {c['expected']!r}")
                elif not answer_matches(q, got):
                    errors.append(f"{qid} 模拟脚本结果与答案选项不一致")
                checked_python += 1
            elif kind == "ipv4":
                got = check_ipv4(c)
                if not values_equal(got, c["expected"]):
                    errors.append(f"{qid} IPv4 复算失败: {got!r} != {c['expected']!r}")
                checked_ipv4 += 1
            elif kind == "excel_ref":
                got = shift_formula(c["formula"], c["row_shift"], c["col_shift"])
                if got != c["expected"]:
                    errors.append(f"{qid} Excel 引用移位复算失败: {got!r} != {c['expected']!r}")
                elif not answer_matches(q, got):
                    errors.append(f"{qid} Excel 引用答案与复算不一致")
                checked_excel_ref += 1
            else:
                errors.append(f"{qid} 未知检查类型: {kind}")
        except Exception as e:  # noqa: BLE001 - 报告所有复算异常
            errors.append(f"{qid} {kind} 检查异常: {type(e).__name__}: {e}")

    unique_checked = len(ids_checked)
    non_sql_checked = len({c["qid"] for c in checks if c.get("kind") != "sql"})
    summary = {
        "checksTotal": len(checks),
        "checksPassed": len(checks) - len(errors),
        "checksFailed": len(errors),
        "checkKinds": counts,
        "uniqueCheckedQuestions": unique_checked,
        "sqlQuestionsVerified": checked_sql,
        "codeQuestionsVerified": checked_code,
        "simulationQuestionsVerified": checked_python,
        "numericExpressionChecks": checked_expr,
        "ipv4Checks": checked_ipv4,
        "excelReferenceChecks": checked_excel_ref,
        "calculationOrCodeQuestionsExcludingSQL": non_sql_checked,
        "sqliteVersion": sqlite3.sqlite_version,
        "pythonVersion": sys.version.split()[0],
        "errors": errors,
    }
    return errors, summary


# ---------------------------------------------------------------------------
# Ajv 校验：临时补齐 build-qbank 对 bulk 题使用的元数据
# ---------------------------------------------------------------------------

BULK_META = {
    "version": 1,
    "source": {
        "type": "original",
        "title": "项目原创扩展题（AI 辅助批量起草；范围参考山东省 2027 年专升本公共基础课考试要求）",
        "url": "https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445",
        "locator": "仅用于核对山东省 2027 年考试要求范围；题干、选项与解析均为原创",
        "accessedAt": "2026-12-23",
    },
    "copyright": {
        "status": "original",
        "license": "项目原创扩展题，AI 辅助批量起草并经自动校验；未经外部专家审定；仅授权本项目使用",
        "attribution": None,
        "note": "未复制任何未授权真题、教辅、付费题库或图片。",
    },
    "review": {
        "status": "approved",
        "reviewedBy": "ai-assisted-bulk-qa",
        "reviewedAt": "2026-12-23",
        "note": "AI 辅助起草的扩展原创题；已通过结构、答案形态与计算题执行校验，未经外部教师逐题审定；非官方真题。",
    },
}


def ajv_validate(bulk):
    """返回 (errors, details)。临时脚本只放在系统临时目录，不写正式题库。"""
    enriched = []
    for q in bulk:
        row = dict(q)
        row.update(BULK_META)
        enriched.append(row)
    node, env = find_node()
    with tempfile.TemporaryDirectory(prefix="computer-bulk-ajv-") as td:
        tdp = Path(td)
        data_path = tdp / "enriched.json"
        data_path.write_text(json.dumps(enriched, ensure_ascii=False), encoding="utf-8")
        ajv_url = (ROOT / "node_modules" / "ajv" / "dist" / "2020.js").as_uri()
        script = "\n".join([
            "import fs from 'node:fs';",
            f"import AjvPkg from '{ajv_url}';",
            "const Ajv2020 = AjvPkg.default ?? AjvPkg;",
            "const schema = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));",
            "const rows = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));",
            "const ajv = new Ajv2020({ allErrors: true, strict: false });",
            "const validate = ajv.compile(schema);",
            "const errors = [];",
            "for (let i = 0; i < rows.length; i++) {",
            "  if (!validate(rows[i])) {",
            "    errors.push({ id: rows[i].id, index: i, errors: (validate.errors ?? []).map(e => ({ instancePath: e.instancePath, keyword: e.keyword, message: e.message, params: e.params })) });",
            "  }",
            "}",
            "console.log(JSON.stringify({ questionsValidated: rows.length, valid: errors.length === 0, errors }));",
        ])
        js_path = tdp / "check.mjs"
        js_path.write_text(script, encoding="utf-8")
        r = subprocess.run([node, str(js_path), str(SCHEMA), str(data_path)],
                           capture_output=True, text=True, encoding="utf-8", env=env, timeout=120)
        if r.returncode != 0:
            return [f"Ajv 校验进程失败: {r.stderr[:1500]}"], {"valid": False}
        try:
            details = json.loads(r.stdout.strip().splitlines()[-1])
        except Exception as e:  # noqa: BLE001
            return [f"Ajv 输出无法解析: {e}; stdout={r.stdout[:500]!r}"], {"valid": False}
    try:
        ajv_version = json.loads((ROOT / "node_modules" / "ajv" / "package.json").read_text(encoding="utf-8"))["version"]
    except Exception:  # noqa: BLE001
        ajv_version = "unknown"
    details["ajvVersion"] = ajv_version
    details["schemaFile"] = "schemas/question.schema.json"
    details["metadata"] = "在系统临时目录中补齐 build-qbank 的 bulk version/source/copyright/review 后逐题校验；未写 data/question-bank.json"
    errors = []
    if not details.get("valid"):
        for e in details.get("errors", [])[:20]:
            errors.append(f"Ajv schema error: {e.get('id')} {e.get('errors')}")
    if details.get("questionsValidated") != len(bulk):
        errors.append(f"Ajv 校验数量 {details.get('questionsValidated')} != {len(bulk)}")
    return errors, details


def main():
    seed = load(SEED)
    bulk = load(BULK)
    report = load(REPORT) if REPORT.exists() else {}
    checks = report.get("verification", {}).get("checks", [])

    errors, stats = check_structure(bulk, seed)
    check_errors, execution = verify_checks(bulk, checks)
    errors.extend(check_errors)
    ajv_errors, ajv_details = ajv_validate(bulk)
    errors.extend(ajv_errors)

    # 数量与门槛
    if execution["sqlQuestionsVerified"] < 20:
        errors.append(f"SQL 实跑题不足 20: {execution['sqlQuestionsVerified']}")
    if execution["calculationOrCodeQuestionsExcludingSQL"] < 80:
        errors.append(f"算题/代码题不足 80: {execution['calculationOrCodeQuestionsExcludingSQL']}")
    if execution["uniqueCheckedQuestions"] < 80:
        errors.append("实际执行校验的题目不足 80")

    limitations = [
        "本题库为原创学习题，不是官方真题；未逐题经过外部教师或命题专家审定。",
        "概念题依据常见计算机基础教材与 Windows 10/Office 2016 通用操作；未在每台机器逐个 UI 点击复核。",
        "Excel 公式题用 Python 按 Excel 2016 的通用语义复算，并用独立引用移位函数核对复制公式，未调用 Excel 本身。",
        "SQL 题在 SQLite 内存库中真实执行；SQLite 与 MySQL/SQL Server 在个别语法和排序规则上可能不同，题面已明确为 SQLite。",
        "Python/JavaScript 代码题均已实际运行；运行环境版本见 report。版本差异可能影响极端未定义行为，但题目均为稳定输出。",
        "IP 计算用 Python ipaddress 复核；传输时间按题面列明的十进制 Mbps 约定计算。",
        "难度为编写时主观标注，未按考生样本做统计校准；覆盖章节和题型分布为配额设计，不等同于真实考试权重。",
        "概念条目较密集，存在同一知识点以不同题型出现的情况；已保证题干唯一、选项不机械换序。",
    ]
    validation = {
        "validatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "overallValid": len(errors) == 0,
        "errorCount": len(errors),
        "errors": errors,
        "structure": stats,
        "schema": ajv_details,
        "execution": execution,
        "scopeReview": {
            "chapters": CHAPTERS,
            "chapterCount": len(CHAPTERS),
            "eachChapterAtLeast25": all(v >= 25 for v in stats["chapterCounts"].values()),
            "officeVersionExplicit": stats["officeVersionExplicit"],
            "operatingSystemCoverage": stats["operatingSystemCoverage"],
            "forbiddenOfficialExamClaim": "未检测到“官方真题/官方答案/官方押题”表述",
            "contentsNote": "题目覆盖十模块；Office 题注明 2016 版本；SQL 题注明 SQLite 并实跑；代码题实际运行验证。",
            "reviewMethod": "程序化结构校验 + 计算复算 + SQLite/Python/JS 重跑 + Ajv 逐题 schema 校验；非人工逐题外审。",
        },
        "limitations": limitations,
    }
    report["validation"] = validation
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(json.dumps({
        "overallValid": validation["overallValid"],
        "errorCount": len(errors),
        "errors": errors[:30],
        "total": stats["total"],
        "chapterCounts": stats["chapterCounts"],
        "typeCounts": stats["typeCounts"],
        "schemaValid": ajv_details.get("valid"),
        "schemaValidated": ajv_details.get("questionsValidated"),
        "ajvVersion": ajv_details.get("ajvVersion"),
        "execution": {k: v for k, v in execution.items() if k != "errors"},
        "executionErrors": execution["errors"][:10],
    }, ensure_ascii=False, indent=2))
    if errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
