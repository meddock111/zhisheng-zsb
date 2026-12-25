#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 data/transcribed-parts/*.json 合并成 data/transcribed-real-papers.json。
保留 2026-12 两份 + 2021–2025 二十套（高数一/英语/计算机/语文各5套）。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PARTS = ROOT / 'data' / 'transcribed-parts'
OUT = ROOT / 'data' / 'transcribed-real-papers.json'


def main():
    papers = []
    seen = set()
    for path in sorted(PARTS.glob('*.json')):
        data = json.loads(path.read_text(encoding='utf-8'))
        for paper in data.get('papers', []):
            pid = paper.get('id')
            if pid in seen:
                raise SystemExit(f'duplicate paper id {pid} in {path.name}')
            seen.add(pid)
            papers.append(paper)
    # 2026-12 两套排前面；其余按年份倒序、科目（数学一/英语/计算机/语文）稳定排列
    subject_order = {'math': 0, 'english': 1, 'computer': 2, 'chinese': 3}
    papers.sort(key=lambda p: (0 if str(p.get('id', '')).startswith('builtin-2026-12') else 1, -int(p.get('year', 0)), subject_order.get(p.get('subject'), 9), str(p.get('id', ''))))
    bundle = {'version': 'all-real-exams-v3', 'papers': papers}
    OUT.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'wrote {OUT} ({OUT.stat().st_size} bytes)')
    for p in papers:
        qs = [q for s in p['sections'] for q in s['questions']]
        print(f"{p['id']} | {p['subject']} | {p['year']} | {len(qs)} 题 | {sum(q['score'] for q in qs):g} 分")


if __name__ == '__main__':
    main()
