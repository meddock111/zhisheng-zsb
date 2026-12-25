# -*- coding: utf-8 -*-
"""登记用户提供的《山东专升本·历年真题合集.zip》里的 35 份 PDF。

只做来源登记和原样复制，不对 PDF 自动转写内容。供“真题原卷库”在系统 PDF
阅读器中打开；个人学习使用，不再分发。
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "artifacts" / "real-exam-source"
DST = ROOT / "data" / "real-exam-pdfs"
OUT = ROOT / "data" / "real-exam-sources.json"
REPORT = ROOT / "artifacts" / "real-exam-sources-report.json"


def d(kind, label, stem):
    return {"kind": kind, "label": label, "fileName": stem + ".pdf"}


papers = []


def add(pid, year, subject, variant, title, docs, note=""):
    papers.append({
        "id": pid, "year": year, "subject": subject, "variant": variant,
        "title": title, "documents": docs, "note": note,
    })


# 2021 — 均为扫描原卷；英语另有答案解析，其余学科资料中只见到原卷。
add("2021-english", 2021, "english", None, "2021 山东专升本英语真题", [
    d("paper", "真题原卷", "1741762870331_2569"), d("answer", "参考答案及解析", "1741762870327_8186")], "扫描版；答案与解析另附")
add("2021-math1", 2021, "math", "1", "2021 山东专升本高等数学（一）真题", [d("combined", "原卷及参考答案解析", "1741762870328_4116")], "扫描版，PDF 内附答案/解析")
add("2021-math2", 2021, "math", "2", "2021 山东专升本高等数学（二）真题", [d("combined", "原卷及参考答案解析", "1741762870329_1924")], "扫描版，PDF 内附答案/解析")
add("2021-math3", 2021, "math", "3", "2021 山东专升本高等数学（三）真题", [d("combined", "原卷及参考答案解析", "1741762870330_4708")], "扫描版，PDF 内附答案/解析")
add("2021-chinese", 2021, "chinese", None, "2021 山东专升本大学语文真题", [d("combined", "原卷及参考答案解析", "1741762870330_9608")], "扫描版，PDF 内附答案/解析")
add("2021-computer", 2021, "computer", None, "2021 山东专升本计算机真题", [d("combined", "原卷及参考答案解析", "1741762870332_7434")], "扫描版，PDF 内附答案/解析")
# 2022
add("2022-chinese", 2022, "chinese", None, "2022 山东专升本大学语文真题及答案解析", [d("combined", "原卷及答案解析", "1741762919763_4027")], "PDF 内含答案与解析")
add("2022-english", 2022, "english", None, "2022 山东专升本英语真题", [d("combined", "原卷及答案解析", "1741762919764_8413")], "扫描版，PDF 内附参考答案及解析")
add("2022-math1", 2022, "math", "1", "2022 山东专升本高等数学（一）真题", [d("combined", "原卷及解答", "1741762919769_2465")], "PDF 内含参考解答，公式部分以原卷为准")
add("2022-math2", 2022, "math", "2", "2022 山东专升本高等数学（二）真题", [d("combined", "原卷及解答", "1741762919765_3103")], "PDF 内含参考解答，公式部分以原卷为准")
add("2022-math3", 2022, "math", "3", "2022 山东专升本高等数学（三）真题", [d("combined", "原卷及解答", "1741762919767_7472")], "PDF 内含参考解答，公式部分以原卷为准")
add("2022-computer", 2022, "computer", None, "2022 山东专升本计算机真题", [d("combined", "原卷及参考答案", "1741762952716_3433")], "PDF 内含参考答案")
# 2023 — 全部为原卷+参考答案合订
add("2023-english", 2023, "english", None, "2023 山东专升本大学英语真题", [d("combined", "原卷及参考答案", "1741763004507_7133")], "PDF 内含参考答案与参考范文")
add("2023-chinese", 2023, "chinese", None, "2023 山东专升本大学语文真题", [d("combined", "原卷及参考答案", "1741763004525_1247")], "PDF 内含参考答案")
add("2023-math1", 2023, "math", "1", "2023 山东专升本高等数学（一）真题", [d("combined", "原卷及参考答案", "1741763004525_6382")], "PDF 内含参考答案")
add("2023-math2", 2023, "math", "2", "2023 山东专升本高等数学（二）真题", [d("combined", "原卷及参考答案", "1741763004526_6710")], "PDF 内含参考答案")
add("2023-math3", 2023, "math", "3", "2023 山东专升本高等数学（三）真题", [d("combined", "原卷及参考答案", "1741763004531_9802")], "PDF 内含参考答案")
add("2023-computer", 2023, "computer", None, "2023 山东专升本计算机真题", [d("combined", "原卷及参考答案", "1741763004532_1524")], "PDF 内含参考答案")
# 2024
add("2024-math1", 2024, "math", "1", "2024 山东专升本高等数学（一）真题", [
    d("paper", "真题试卷（回忆版）", "1741763043778_5018"), d("answer", "参考答案", "1741763043778_2423")], "原卷与答案分文件")
add("2024-math2", 2024, "math", "2", "2024 山东专升本高等数学（二）真题", [
    d("paper", "真题试卷（回忆版）", "1741763043779_9255"), d("answer", "参考答案", "1741763043779_6833")], "原卷与答案分文件")
add("2024-math3", 2024, "math", "3", "2024 山东专升本高等数学（三）真题", [
    d("paper", "真题试卷（回忆版）", "1741763043780_4562"), d("answer", "参考答案", "1741763043781_6425")], "原卷与答案分文件")
add("2024-english", 2024, "english", None, "2024 山东专升本公共英语真题", [
    d("paper", "真题试卷", "1741763043783_3098"), d("answer", "参考答案", "1741763043784_6222")], "原卷与答案分文件")
add("2024-chinese", 2024, "chinese", None, "2024 山东专升本大学语文真题", [d("combined", "原卷及参考答案", "1741763043785_1836")], "扫描版，PDF 内附参考答案")
add("2024-computer", 2024, "computer", None, "2024 山东专升本计算机文化基础真题（回忆版）", [d("combined", "原卷及答案解析", "1755564766460_5495")], "回忆版，PDF 内含答案解析")
# 2025 — 回忆版、页数较少；具体完整性以原卷为准
add("2025-chinese", 2025, "chinese", None, "2025 山东专升本大学语文真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639374_2144")], "回忆版，PDF 内含参考答案")
add("2025-math1", 2025, "math", "1", "2025 山东专升本高等数学（一）真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639375_4076")], "回忆版，公式与图为扫描/图片")
add("2025-math2", 2025, "math", "2", "2025 山东专升本高等数学（二）真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639376_6869")], "回忆版，公式与图为扫描/图片")
add("2025-math3", 2025, "math", "3", "2025 山东专升本高等数学（三）真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639377_6600")], "回忆版，公式与图为扫描/图片")
add("2025-computer", 2025, "computer", None, "2025 山东专升本计算机真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639378_2954")], "回忆版，PDF 内含参考答案")
add("2025-english", 2025, "english", None, "2025 山东专升本英语真题（回忆版）", [d("combined", "回忆版原卷及参考答案", "1743662639379_8121")], "回忆版，资料收录的题量可能不完整")


def main():
    DST.mkdir(parents=True, exist_ok=True)
    files = {p.name for p in SRC.glob("*.pdf")}
    referenced = {doc["fileName"] for paper in papers for doc in paper["documents"]}
    missing = sorted(referenced - files)
    extra = sorted(files - referenced)
    if missing or extra:
        raise SystemExit(f"missing={missing} extra={extra}")
    for name in sorted(files):
        target = DST / name
        if not target.exists() or target.stat().st_size != (SRC / name).stat().st_size:
            shutil.copy2(SRC / name, target)
    manifest = {
        "schemaVersion": 1,
        "sourceArchive": "课程讲义_山东专升本·历年真题合集.zip",
        "addedAt": "2026-12-24",
        "notice": "由用户提供并明确要求加入本应用的历年真题资料；仅限本机个人学习，请不要再次分发。PDF 中有扫描版/回忆版，题目完整度与答案完整度以原 PDF 为准。",
        "paperCount": len(papers),
        "fileCount": len(referenced),
        "papers": papers,
    }
    OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT.write_text(json.dumps({
        "papers": len(papers), "files": len(referenced), "bytes": sum((DST / n).stat().st_size for n in referenced),
        "subjects": {s: sum(1 for p in papers if p["subject"] == s) for s in ["math", "english", "computer", "chinese"]},
        "mathVariants": {v: sum(1 for p in papers if p["subject"] == "math" and p["variant"] == v) for v in ["1", "2", "3"]},
        "note": "PDF 仅原样登记/复制；没有自动将扫描卷转成结构化题库。",
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"papers": len(papers), "files": len(referenced), "bytes": sum((DST / n).stat().st_size for n in referenced)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
