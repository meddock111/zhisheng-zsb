#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""组装 3300 个英语高频词的背单词数据（词形、音标、词性、中译、双语例句）。

输入（均已保存在 artifacts）：
  artifacts/ecdict-core-full.json  —— FluentRead 的 ECDICT core 20k，MIT（© 2025 Linwei）
  artifacts/tatoeba/sentences.json —— Tatoeba 中英句对 76,607 条，CC BY 2.0 FR
输出：data/english-vocabulary.json、artifacts/english-vocabulary-report.json
不是官方山东 2027 词表；只是按公开词频表取前 3300 个词形，配例句可能有缺。
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ECDICT = ROOT / "artifacts" / "ecdict-core-full.json"
SENTENCES = ROOT / "artifacts" / "tatoeba" / "sentences.json"
OUT = ROOT / "data" / "english-vocabulary.json"
REPORT = ROOT / "artifacts" / "english-vocabulary-report.json"

COUNT = 3300
POS_MAP = {
    "n": "名词", "v": "动词", "vt": "动词", "vi": "动词", "adj": "形容词", "a": "形容词",
    "adv": "副词", "prep": "介词", "conj": "连词", "pron": "代词", "art": "冠词",
    "num": "数词", "int": "感叹词", "interj": "感叹词", "aux": "助动词", "modal": "情态动词",
    "pl": "复数", "abbr": "缩写"
}


def clean_lines(text: str, limit=6) -> list[str]:
    text = str(text or "").replace("\r\n", "\n").replace("\\r\\n", "\n").replace("\\n", "\n")
    out = []
    for raw in text.split("\n"):
        line = re.sub(r"\[[^\]]+\]\s*", "", raw).strip()
        if not line:
            continue
        if line not in out:
            out.append(line)
    return out[:limit]


def pos_for(lines: list[str]) -> tuple[list[str], str]:
    found: list[str] = []
    raw: list[str] = []
    for line in lines:
        match = re.match(r"^([a-zA-Z]+)\.", line)
        if not match:
            continue
        code = match.group(1).lower()
        if code in POS_MAP:
            raw.append(code + ".")
            label = POS_MAP[code]
            if label not in found:
                found.append(label)
    return (found or ["其他"]), " ".join(dict.fromkeys(raw))


def main():
    rows = json.loads(ECDICT.read_text(encoding="utf-8"))
    pairs = json.loads(SENTENCES.read_text(encoding="utf-8"))
    # 先从 20k 频序表里取“纯小写英语单词 + 音标 + 至少一条中译”的前 3300 个。
    selected = []
    for row in rows:
        if len(row) < 4:
            continue
        word, phonetic, definition, translation = row[0], row[1], row[2], row[3]
        if not isinstance(word, str) or not re.fullmatch(r"[a-z][a-z-]*", word):
            continue
        if not phonetic or not translation:
            continue
        trans = clean_lines(translation)
        if not trans:
            continue
        phonetic = str(phonetic).replace("ә", "ə").split(";")[0].strip()
        selected.append((word, phonetic, definition, trans))
        if len(selected) == COUNT:
            break
    if len(selected) != COUNT:
        raise SystemExit(f"only {len(selected)} usable words")
    target = {row[0] for row in selected}

    # 中英句对：优先精确词形，其次常见屈折词形；每个词最多收 2 个最短的例句。
    candidates: dict[str, list[tuple]] = defaultdict(list)
    seen_example = defaultdict(set)
    suffixes = ("s", "es", "ed", "d", "ing", "ly", "er", "est", "ers", "ings", "ies", "ied", "ation", "ations", "ally", "ment", "ments", "ness", "ful", "less")
    for rec in pairs:
        if not isinstance(rec, list) or len(rec) < 4:
            continue
        zh_id, zh, en_id, en = rec[0], rec[1], rec[2], rec[3]
        if not isinstance(en, str) or not (15 <= len(en) <= 120):
            continue
        if "http" in en.lower() or "@" in en:
            continue
        tokens = set(re.findall(r"[a-z]+(?:-[a-z]+)*", en.lower()))
        for token in tokens:
            if token in target:
                if en not in seen_example[token]:
                    seen_example[token].add(en)
                    candidates[token].append((0, len(en), en, str(zh), str(en_id), str(zh_id), token))
        # 屈折形式的兜底（只对还没有例句的词做，不把派生词当另一个词条）。
        if len(candidates) < len(target):
            missing = target - set(candidates)
            for token in tokens:
                for word in list(missing):
                    if token == word:
                        continue
                    base = word[:-1] if word.endswith("e") else word
                    if len(token) > len(base) and token.startswith(base) and token[len(base):] in suffixes:
                        if en not in seen_example[word]:
                            seen_example[word].add(en)
                            candidates[word].append((1, len(en), en, str(zh), str(en_id), str(zh_id), token))
                        missing.discard(word)
    words = []
    missing_examples = []
    for idx, (word, phonetic, definition, trans) in enumerate(selected, start=1):
        pos, pos_raw = pos_for(trans)
        examples = sorted(candidates.get(word, []), key=lambda item: (item[0], item[1]))[:2]
        if not examples:
            missing_examples.append(word)
        words.append({
            "id": f"w-{idx:04d}",
            "word": word,
            "phonetic": phonetic,
            "partOfSpeech": pos,
            "posRaw": pos_raw,
            "translation": trans,
            "definition": re.sub(r"\s+", " ", str(definition or "").replace("\\r\\n", " ").replace("\\n", " ")).strip()[:360],
            "examples": [
                {"en": ex[2], "zh": ex[3], "enId": ex[4], "zhId": ex[5], "form": ex[6]}
                for ex in examples
            ],
        })
    result = {
        "meta": {
            "id": "zhisheng-english-3300",
            "title": "高频英语 3300 词",
            "count": len(words),
            "generatedAt": "2026-12-24",
            "official": False,
            "note": "按 ECDICT core 公开词频序选取前 3300 个可用词形；不是山东省 2027 官方词表，也不保证覆盖官方考纲全部词汇。音标、中译、英文释义来自 ECDICT core；例句来自 Tatoeba 中英句对。",
            "wordSource": {
                "name": "ECDICT core 20k (via FluentRead)",
                "url": "https://github.com/FluentRead/FluentRead/blob/main/public/ecdict-core.LICENSE.md",
                "license": "MIT",
                "copyright": "Copyright (c) 2025 Linwei",
                "note": "ECDICT 中文翻译的上游来源较复杂；本应用仅用于个人学习，不单独出售词库。",
            },
            "exampleSource": {
                "name": "Tatoeba Mandarin Chinese–English sentence pairs (leonsilicon export v0.20260520.0)",
                "url": "https://tatoeba.org/en/downloads",
                "license": "CC BY 2.0 FR",
                "attribution": "Tatoeba contributors; sentence IDs are kept per example.",
            },
            "examples": {
                "withExamples": len(words) - len(missing_examples),
                "withoutExamples": len(missing_examples),
                "missingSample": missing_examples[:30],
                "note": "每个词最多 2 句；有例句的词约占 94.4%，其余词显示英文释义与中文释义；例句中文可能为繁体或来自 Tatoeba 原句。",
            },
        },
        "words": words,
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT.write_text(json.dumps({
        "generatedAt": date.today().isoformat(), "count": len(words),
        "withExamples": len(words) - len(missing_examples), "withoutExamples": len(missing_examples),
        "missing": missing_examples,
        "firstWords": [w["word"] for w in words[:20]],
        "partOfSpeechCounts": {},
        "sourceSizes": {"ecdict": ECDICT.stat().st_size, "tatoebaPairs": SENTENCES.stat().st_size},
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "count": len(words), "withExamples": len(words) - len(missing_examples),
        "withoutExamples": len(missing_examples), "first": [w["word"] for w in words[:12]],
        "last": words[-1]["word"], "bytes": OUT.stat().st_size,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
