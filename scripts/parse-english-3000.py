# -*- coding: utf-8 -*-
"""Turn the OCR boxes of 《高职高专英语》3000词 into cleaned word/definition rows."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OCR = ROOT / "artifacts" / "english-3000-source" / "ocr-boxes.json"
ECDICT = ROOT / "artifacts" / "ecdict-core-full.json"
OUT = ROOT / "artifacts" / "english-3000-source" / "parsed.json"
REPORT = ROOT / "artifacts" / "english-3000-source" / "parse-report.json"
POS_ONLY = set("n v a ad adj adv prep conj pron num int aux interj modal pl vt vi".split())
POS_RE = re.compile(r"(vt|vi|adj|adv|prep|conj|pron|num|int|aux|interj|modal|pl|ad|n|v|a)\.?$", re.I)
FOOTER_HINTS = ("山东专升本资料", "智博", "网课", "分享", "微信号", "微信", "公众号", "QQ", "24年师大", "库课", "必刷", "押题卷", "学霸笔记", "免费领取")


def strip_variants(prefix: str) -> str:
    value = prefix.strip().replace("*", "").replace("#", "").strip()
    value = value.replace("（", "(").replace("）", ")")
    value = re.sub(r"\([^)]*\)", "", value)
    if "/" in value:
        value = value.split("/")[0]
    return value.strip(" .,;:：；“”\"'()（）[]【】").replace("’", "'").lower()


def split_prefix(text: str) -> tuple[str, str]:
    match = re.search(r"[\u4e00-\u9fff]", text)
    prefix = text[: match.start()].strip() if match else text.strip()
    rest = text[match.start() :].strip() if match else ""
    return prefix.replace("*", "").strip(), rest


def canonical(prefix: str, rest: str, known: set[str]) -> tuple[str, str]:
    for _ in range(3):
        match = POS_RE.search(prefix)
        if not match:
            break
        candidate = prefix[: match.start()].strip()
        if not candidate:
            break
        words = candidate.split()
        if candidate.lower() in known or (words and all(word.lower() in known for word in words)):
            prefix = candidate
            rest = match.group(0) + " " + rest
            continue
        break
    return prefix.strip(), rest.strip()


def segment_concatenated(word: str, known: set[str]) -> str:
    """Recover spaces in OCR-merged idioms, e.g. standupto → stand up to."""
    if " " in word or word in known or len(word) < 6:
        return word
    n = len(word)
    dp: list[list[str] | None] = [None] * (n + 1)
    dp[0] = []
    tiny = {"a", "i", "to", "of", "in", "on", "up", "at", "as", "or", "by", "no", "an", "be", "do", "it", "is", "if"}
    for i in range(n):
        if dp[i] is None:
            continue
        for j in range(i + 1, min(n, i + 16) + 1):
            part = word[i:j]
            if part in known or part in tiny:
                candidate = [*dp[i], part]
                if dp[j] is None or len(candidate) < len(dp[j]):
                    dp[j] = candidate
    if dp[n] and len(dp[n]) >= 2:
        return " ".join(dp[n])
    return word


def pos_from_definition(definition: str) -> tuple[list[str], str]:
    labels = {
        "n": "名词", "v": "动词", "vt": "动词", "vi": "动词", "a": "形容词", "adj": "形容词",
        "ad": "副词", "adv": "副词", "prep": "介词", "conj": "连词", "pron": "代词",
        "num": "数词", "int": "感叹词", "interj": "感叹词", "aux": "助动词", "modal": "情态动词", "pl": "复数"
    }
    codes = []
    for match in re.finditer(r"(?i)(vt|vi|adj|adv|prep|conj|pron|num|int|aux|interj|modal|pl|ad|n|v|a)\.\s*(?=[\u4e00-\u9fff])", definition):
        code = match.group(1).lower()
        if code not in codes:
            codes.append(code)
    for match in re.finditer(r"(?i)(?:^|\s)(vt|vi|adj|adv|prep|conj|pron|num|int|aux|interj|modal|pl|ad|n|v|a)\s*(?=[\u4e00-\u9fff])", definition):
        code = match.group(1).lower()
        if code not in codes:
            codes.append(code)
    labels_out = []
    for code in codes:
        if labels[code] not in labels_out:
            labels_out.append(labels[code])
    return labels_out or ["其他"], " ".join(code + "." for code in codes)


def main():
    ecdict = json.loads(ECDICT.read_text(encoding="utf-8"))
    known = {row[0].lower() for row in ecdict if row and isinstance(row[0], str)}
    ocr = json.loads(OCR.read_text(encoding="utf-8"))
    entries = []
    for page in ocr["pages"]:
        for col in (0, 1):
            lines = [line for line in page["lines"] if (line["x"] < 500 if col == 0 else line["x"] >= 500) and line["text"].strip()]
            lines.sort(key=lambda line: (line["y"], line["x"]))
            starts = []
            start_indices = set()
            for idx, line in enumerate(lines):
                text = line["text"].strip()
                limit = 240 if col == 0 else 680
                if line["x"] < limit and re.match(r"[A-Za-z]", text):
                    prefix, rest = split_prefix(text)
                    prefix, rest = canonical(prefix, rest, known)
                    word = strip_variants(prefix)
                    if word and word.lower() not in POS_ONLY and re.fullmatch(r"[a-z][a-z'\- ]*", word):
                        starts.append({"idx": idx, "y": line["y"], "word": word, "parts": [rest]})
                        start_indices.add(idx)
            for idx, line in enumerate(lines):
                if idx in start_indices:
                    continue
                text = line["text"].strip()
                if not text or re.fullmatch(r"\d+", text) or "大纲词汇表" in text or "说明：" in text or "A级词汇" in text:
                    continue
                candidates = [start for start in starts if start["y"] <= line["y"] + 20]
                if not candidates:
                    continue
                candidates[-1]["parts"].append(text)
            for start in starts:
                parts = []
                for part in start["parts"]:
                    if not part:
                        continue
                    if any(hint in part for hint in FOOTER_HINTS) or re.search(r"24年|资料免费|最新.+网课|QQ群", part):
                        continue
                    parts.append(part)
                word = segment_concatenated(start["word"], known)
                word = {
                    "appetizinga": "appetizing", "concermn": "concern", "indino": "output",
                    "oianp": "owing to", "ppo": "odd", "rn": "power", "tourn": "tour",
                    "turmto": "turn to", "upto": "up to", "voltn": "volt", "voyagen": "voyage",
                    "worshipn": "worship", "predeterminev": "predetermine",
                    "informsbofsth": "inform sb of sth",
                }.get(word, word)
                entries.append({
                    "page": page["page"], "col": col, "word": word, "rawWord": start["word"],
                    "definition": " ".join(parts).strip(),
                })
    merged: dict[str, dict] = {}
    for entry in entries:
        key = entry["word"]
        if key not in merged:
            merged[key] = {**entry}
        else:
            if len(entry["definition"]) > len(merged[key]["definition"]):
                merged[key]["definition"] = entry["definition"]
            merged[key]["pages"] = sorted({merged[key].get("page", 0), entry["page"]})
    rows = list(merged.values())
    for row in rows:
        pos, pos_raw = pos_from_definition(row["definition"])
        row["partOfSpeech"] = pos
        row["posRaw"] = pos_raw
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    unknown = sorted(row["word"] for row in rows if row["word"] not in known and " " not in row["word"])
    REPORT.write_text(json.dumps({
        "rawEntries": len(entries), "uniqueWords": len(rows),
        "withDefinition": sum(1 for row in rows if row["definition"]),
        "phrases": sum(1 for row in rows if " " in row["word"]),
        "unknownSingleWords": unknown, "unknownCount": len(unknown),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"rawEntries": len(entries), "uniqueWords": len(rows), "phrases": sum(1 for row in rows if " " in row["word"])}, ensure_ascii=False))
    print("unknown", len(unknown), unknown[:50])
    print("no def", [(row["word"], row.get("page")) for row in rows if not row["definition"]][:20])
    print("pos missing", [(row["word"], row["definition"][:50]) for row in rows if row["partOfSpeech"] == ["其他"]][:15])


if __name__ == "__main__":
    main()
