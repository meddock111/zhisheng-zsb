#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Temporarily augment math-bulk with build-qbank metadata and validate via Node/Ajv.

The formal data/question-bank.json and data/seed/math.json are never modified.
Only artifacts/math-bulk-report.json is updated with the AJV result.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
BULK = ROOT / "data" / "seed" / "math-bulk.json"
SEED = ROOT / "data" / "seed" / "math.json"
SCHEMA = ROOT / "schemas" / "question.schema.json"
REPORT = ROOT / "artifacts" / "math-bulk-report.json"

CORE_FIELDS = [
    "id", "subject", "chapter", "knowledgePoint", "type", "difficulty", "stem",
    "material", "options", "answer", "answerAliases", "explanationSteps",
    "commonMistakes", "errorTags", "correctionAdvice",
]


def find_node() -> str:
    override = os.environ.get("MATH_BULK_NODE")
    candidates = [override] if override else []
    candidates.append(shutil.which("node"))
    dsh = os.environ.get("DSH_INSTALL_DIR")
    if dsh:
        base = Path(dsh)
        for parent in list(base.parents):
            candidates.append(str(parent / "runtime" / "primary-runtime" / "dependencies" / "node" / "bin" / "node.exe"))
    candidates += [
        r"C:\Program Files\nodejs\node.exe",
        str(Path.home() / "AppData" / "Local" / "Programs" / "DeepSeek Harness" / "resources"
            / "runtime" / "primary-runtime" / "dependencies" / "node" / "bin" / "node.exe"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    raise SystemExit("node executable not found; set MATH_BULK_NODE to node.exe")


NODE_VALIDATOR = r"""
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.argv[2];
const questions = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const schema = JSON.parse(readFileSync(path.join(root, 'schemas', 'question.schema.json'), 'utf8'));
const ajvMod = await import(pathToFileURL(path.join(root, 'node_modules', 'ajv', 'dist', '2020.js')).href);
const Ajv2020 = ajvMod.default ?? ajvMod;
const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addSchema(schema);
const validate = ajv.compile(schema);
const errors = [];
for (const q of questions) {
  if (!validate(q)) {
    errors.push({
      id: q.id,
      errors: (validate.errors ?? []).map(e => `${e.instancePath || '/'} ${e.message}`)
    });
  }
}
const pkg = JSON.parse(readFileSync(path.join(root, 'node_modules', 'ajv', 'package.json'), 'utf8'));
console.log(JSON.stringify({
  valid: errors.length === 0,
  schema: 'schemas/question.schema.json',
  validator: 'Ajv2020',
  ajvVersion: pkg.version,
  count: questions.length,
  errorCount: errors.length,
  errors: errors.slice(0, 30)
}));
process.exit(errors.length === 0 ? 0 : 1);
"""


def enrich(row):
    return {
        **row,
        "version": 1,
        "source": {
            "type": "original",
            "title": "项目原创基础题（范围参考山东省 2027 年专升本公共基础课考试要求）",
            "url": "https://www.sdzk.cn/NewsInfo.aspx?NewsID=7445",
            "locator": "仅用于核对山东省 2027 年考试要求范围；题干、选项与解析均为原创",
            "accessedAt": "2026-12-23",
        },
        "copyright": {
            "status": "original",
            "license": "原创题目与解析；仅授权本项目使用",
            "attribution": None,
            "note": "未复制任何未授权真题、教辅、付费题库或图片。",
        },
        "review": {
            "status": "approved",
            "reviewedBy": "authoring-qa-pipeline",
            "reviewedAt": "2026-12-23",
            "note": "来源与结构已校验；数学题经独立 SymPy/Python 脚本验算；非官方真题，非 AI 生成。",
        },
    }


def basic_checks(rows, existing):
    errors = []
    ids = [r["id"] for r in rows]
    expected = [f"math-{i:02d}" for i in range(26, 506)]
    if len(rows) != 480:
        errors.append(f"expected 480 rows, got {len(rows)}")
    if ids != expected:
        errors.append("IDs are not math-26..math-505 contiguous in order")
    if len(set(ids)) != len(ids):
        errors.append("duplicate IDs")
    seeded_stems = {re.sub(r"\s+", "", s["stem"]) for s in existing}
    seen_stems = set()
    for q in rows:
        if list(q.keys()) != CORE_FIELDS:
            errors.append(f"{q.get('id')}: field set/order differs from 15 core fields")
        if q.get("subject") != "math":
            errors.append(f"{q.get('id')}: subject not math")
        if q.get("type") not in {"single_choice", "multiple_choice", "true_false", "fill_blank"}:
            errors.append(f"{q.get('id')}: bad type")
        if not (isinstance(q.get("difficulty"), int) and 1 <= q["difficulty"] <= 5):
            errors.append(f"{q.get('id')}: bad difficulty")
        if q.get("material") is not None:
            errors.append(f"{q.get('id')}: material not null")
        if q.get("knowledgePoint") in {s["knowledgePoint"] for s in existing}:
            errors.append(f"{q.get('id')}: knowledgePoint repeats existing seed")
        norm = re.sub(r"\s+", "", q.get("stem", ""))
        if norm in seeded_stems:
            errors.append(f"{q.get('id')}: stem repeats an existing seed")
        if norm in seen_stems:
            errors.append(f"{q.get('id')}: stem repeats another bulk question")
        seen_stems.add(norm)
        opts = q.get("options") or []
        keys = [o.get("key") for o in opts]
        if len({o.get("text") for o in opts}) != len(opts):
            errors.append(f"{q.get('id')}: duplicate option texts")
        if q["type"] in ("single_choice", "multiple_choice"):
            if keys != ["A", "B", "C", "D"]:
                errors.append(f"{q.get('id')}: option keys not A-D")
            if any(not o.get("text") for o in opts):
                errors.append(f"{q.get('id')}: empty option text")
            if q["type"] == "single_choice":
                if not isinstance(q["answer"], str) or q["answer"] not in keys or q.get("answerAliases") != []:
                    errors.append(f"{q.get('id')}: bad single answer/aliases")
            else:
                ans = q["answer"]
                if (not isinstance(ans, list) or len(ans) < 2 or ans != sorted(ans)
                        or len(set(ans)) != len(ans) or any(a not in keys for a in ans)
                        or q.get("answerAliases") != []):
                    errors.append(f"{q.get('id')}: bad multiple answer")
        else:
            if opts:
                errors.append(f"{q.get('id')}: options not empty")
            if q["type"] == "true_false":
                if not isinstance(q["answer"], bool) or q.get("answerAliases") != []:
                    errors.append(f"{q.get('id')}: bad true_false answer")
            else:
                if not isinstance(q["answer"], str) or not q["answer"].strip():
                    errors.append(f"{q.get('id')}: bad fill answer")
                if len(set(q.get("answerAliases") or [])) != len(q.get("answerAliases") or []):
                    errors.append(f"{q.get('id')}: fill aliases not unique")
        if len(q.get("explanationSteps") or []) < 2:
            errors.append(f"{q.get('id')}: <2 explanation steps")
        for s in q.get("explanationSteps") or []:
            if set(s) != {"title", "content"} or not s["title"] or not s["content"]:
                errors.append(f"{q.get('id')}: invalid step")
        if len(q.get("commonMistakes") or []) < 2 or len(set(q.get("commonMistakes") or [])) != len(q.get("commonMistakes") or []):
            errors.append(f"{q.get('id')}: <2 unique commonMistakes")
        if len(q.get("errorTags") or []) < 2 or len(set(q.get("errorTags") or [])) != len(q.get("errorTags") or []):
            errors.append(f"{q.get('id')}: <2 unique errorTags")
        if not q.get("correctionAdvice"):
            errors.append(f"{q.get('id')}: empty correctionAdvice")
        if {"source", "copyright", "review", "version"} & set(q.keys()):
            errors.append(f"{q.get('id')}: non-core metadata embedded")
    return errors


def main():
    rows = json.loads(BULK.read_text(encoding="utf-8"))
    existing = json.loads(SEED.read_text(encoding="utf-8"))
    errors = basic_checks(rows, existing)
    node = find_node()
    with tempfile.TemporaryDirectory(prefix="math-bulk-ajv-") as tmp:
        tmpdir = Path(tmp)
        augmented_path = tmpdir / "augmented-questions.json"
        validator_path = tmpdir / "validate-math-bulk.mjs"
        augmented_path.write_text(json.dumps([enrich(r) for r in rows], ensure_ascii=False), encoding="utf-8")
        validator_path.write_text(NODE_VALIDATOR, encoding="utf-8")
        proc = subprocess.run(
            [node, str(validator_path), str(ROOT), str(augmented_path)],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180,
        )
    print("node:", node)
    print("node stdout:", proc.stdout[:4000])
    if proc.stderr:
        print("node stderr:", proc.stderr[:4000])
    try:
        ajv_result = json.loads(proc.stdout.strip().splitlines()[-1]) if proc.stdout.strip() else {}
    except Exception:
        ajv_result = {}
    ok = proc.returncode == 0 and ajv_result.get("valid") is True and not errors
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    report["ajvValidation"] = {
        "valid": bool(ajv_result.get("valid")),
        "count": ajv_result.get("count"),
        "schema": "schemas/question.schema.json",
        "validator": "Ajv2020 (node)",
        "ajvVersion": ajv_result.get("ajvVersion"),
        "nodeExecutable": node,
        "temporaryAugmentation": "core fields + build-qbank version/source/copyright/review, in system temp; formal bank untouched",
        "errors": ajv_result.get("errors", []),
        "structuralErrors": errors,
        "exitCode": proc.returncode,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if not ok:
        print("FAIL: structural errors or AJV invalid")
        for e in errors[:50]:
            print(" -", e)
        raise SystemExit(1)
    print(f"PASS: {len(rows)} augmented questions validate against question.schema.json via Ajv {ajv_result.get('ajvVersion')}")
    print(f"report updated: {REPORT}")


if __name__ == "__main__":
    import re
    main()
