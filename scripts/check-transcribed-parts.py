#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""校验 agents 写入的 data/transcribed-parts/*.json（结构、分值、答案形态）。
用法：python scripts/check-transcribed-parts.py data/transcribed-parts/*.json
"""
import json
import sys
from pathlib import Path

KINDS = {'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'subjective'}
SUBJECTS = {'math', 'english', 'computer', 'chinese'}
errors = []
ids = set()
paper_ids = set()
for arg in sys.argv[1:]:
    path = Path(arg)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except Exception as exc:
        errors.append(f'{path}: JSON 解析失败 {exc}')
        continue
    papers = data.get('papers') if isinstance(data, dict) else None
    if not isinstance(papers, list) or not papers:
        errors.append(f'{path}: 顶层需为 {{"papers":[...]}} 且非空')
        continue
    for p in papers:
        pid = str(p.get('id') or '')
        tag = f'{path.name}:{pid or "?"}'
        if not pid.startswith('builtin-') or not __import__('re').fullmatch(r'builtin-[a-z0-9-]+', pid):
            errors.append(f'{tag}: id 必须匹配 builtin-[a-z0-9-]+')
        if pid in paper_ids:
            errors.append(f'{tag}: paper id 重复')
        paper_ids.add(pid)
        subject = p.get('subject')
        if subject not in SUBJECTS:
            errors.append(f'{tag}: subject 不合法 {subject!r}')
        if not str(p.get('title') or '').strip():
            errors.append(f'{tag}: 缺少 title')
        if not str(p.get('sourceTitle') or '').strip():
            errors.append(f'{tag}: 缺少 sourceTitle')
        if not str(p.get('license') or '').strip():
            errors.append(f'{tag}: 缺少 license')
        sections = p.get('sections')
        if not isinstance(sections, list) or not sections:
            errors.append(f'{tag}: 缺少 sections')
            continue
        total = 0.0
        qcount = 0
        for si, s in enumerate(sections):
            qs = s.get('questions') if isinstance(s, dict) else None
            if not isinstance(qs, list) or not qs:
                errors.append(f'{tag}: 第{si + 1}大题没有 questions')
                continue
            for qi, q in enumerate(qs):
                qcount += 1
                qtag = f'{tag}:第{si + 1}大题第{qi + 1}题'
                qid = str(q.get('id') or '')
                if not qid or qid in ids:
                    errors.append(f'{qtag}: id 缺失或重复 {qid!r}')
                ids.add(qid)
                kind = q.get('kind')
                if kind not in KINDS:
                    errors.append(f'{qtag}: kind 不合法 {kind!r}')
                if not str(q.get('number') or '').strip():
                    errors.append(f'{qtag}: 缺少 number')
                if not str(q.get('typeLabel') or '').strip():
                    errors.append(f'{qtag}: 缺少 typeLabel')
                if not str(q.get('stem') or '').strip():
                    errors.append(f'{qtag}: 缺少 stem')
                score = q.get('score')
                if not isinstance(score, (int, float)) or score <= 0:
                    errors.append(f'{qtag}: score 必须为正数')
                else:
                    total += score
                ans = q.get('answer')
                if ans is None or (isinstance(ans, str) and not ans.strip()) or (isinstance(ans, (list, dict)) and not ans):
                    errors.append(f'{qtag}: answer 为空')
                if kind in ('single_choice', 'multiple_choice'):
                    opts = q.get('options') or []
                    keys = [str(o.get('key')) for o in opts if isinstance(o, dict)]
                    if len(keys) < 2 or len(set(keys)) != len(keys):
                        errors.append(f'{qtag}: 选择题选项 keys 不合法 {keys}')
                    if kind == 'single_choice':
                        if not isinstance(ans, str) or ans.upper() not in keys:
                            errors.append(f'{qtag}: 单选答案 {ans!r} 不在 {keys}')
                    else:
                        vals = ans if isinstance(ans, list) else list(str(ans))
                        if len(vals) < 2 or any(str(v).upper() not in keys for v in vals) or len(set(vals)) != len(vals):
                            errors.append(f'{qtag}: 多选答案 {ans!r} 不合法')
                elif kind == 'true_false':
                    if not isinstance(ans, bool):
                        errors.append(f'{qtag}: 判断答案必须 bool')
                elif kind == 'fill_blank':
                    if not isinstance(ans, str):
                        errors.append(f'{qtag}: 填空答案必须 string')
                    if '$' in ans:
                        errors.append(f'{qtag}: 填空答案不要带 $（自动判分按纯文本比较）: {ans!r}')
                elif kind == 'subjective':
                    if not isinstance(ans, str):
                        errors.append(f'{qtag}: 主观题参考答案必须 string')
                if not str(q.get('explanation') or '').strip():
                    errors.append(f'{qtag}: explanation 为空')
        if abs(float(p.get('totalScore') or 0) - total) > 0.001:
            errors.append(f'{tag}: totalScore={p.get("totalScore")} != 题目分值合计 {total}')
        if int(p.get('durationMinutes') or 0) <= 0:
            errors.append(f'{tag}: durationMinutes 不合法')
        print(f'{path.name}: {pid} | {subject} | {p.get("year")} | {qcount} 题 | {total:g} 分')

if errors:
    print('\nERRORS:')
    for err in errors:
        print(' -', err)
    sys.exit(1)
print(f'\nOK: {len(paper_ids)} 套 | {len(ids)} 题 | 0 errors')
