"""把数学合并章节“函数、极限与连续”拆成“函数 / 极限 / 连续”三个学习章节。

- 只改种子数据中旧合并章节的题，不改题干/答案/解析；
- 函数：斜渐近线、函数值/直接代入；
- 连续：连续性、间断点；
- 极限：其余极限计算题（含新补的 105 道入门题中的极限题）。
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OLD = "函数、极限与连续"
FILES = [ROOT / "data" / "seed" / "math.json", ROOT / "data" / "seed" / "math-bulk.json", ROOT / "data" / "seed" / "math-bulk2.json"]


def classify(q: dict) -> str:
    kp = str(q.get("knowledgePoint") or "")
    if "连续" in kp or "间断点" in kp:
        return "连续"
    if "渐近线" in kp or "函数值" in kp:
        return "函数"
    return "极限"


counts = {"函数": 0, "极限": 0, "连续": 0}
changed = 0
for path in FILES:
    rows = json.loads(path.read_text(encoding="utf-8"))
    for q in rows:
        if q.get("subject") == "math" and q.get("chapter") == OLD:
            target = classify(q)
            q["chapter"] = target
            counts[target] += 1
            changed += 1
    path.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"changed": changed, "counts": counts}, ensure_ascii=False))
