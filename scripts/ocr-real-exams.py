# -*- coding: utf-8 -*-
"""OCR scanned true-exam PDFs with RapidOCR. Output is a working transcript,
not a publication-quality transcription: formulas/layout may need manual review.

Usage: python scripts/ocr-real-exams.py [--all]
Default: only PDFs whose PyMuPDF text has < 1000 chars (the scanned bundle files).
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "artifacts" / "pylibs"))

import pymupdf  # type: ignore  # noqa: E402
import numpy as np  # type: ignore  # noqa: E402
from PIL import Image  # type: ignore  # noqa: E402
from rapidocr_onnxruntime import RapidOCR  # type: ignore  # noqa: E402

SRC = ROOT / "artifacts" / "real-exam-source"
OUT = ROOT / "artifacts" / "real-exam-ocr"
OUT.mkdir(exist_ok=True)


def main() -> None:
    include_all = "--all" in sys.argv
    inventory = json.loads((ROOT / "artifacts" / "real-exam-inventory.json").read_text(encoding="utf-8"))
    targets = [row["file"] for row in inventory if include_all or row["chars"] < 1000]
    if "--all" not in sys.argv:
        # Also allow choosing a single stem on the command line.
        for arg in sys.argv[1:]:
            if not arg.startswith("--"):
                targets = [row["file"] for row in inventory if Path(row["file"]).stem == arg]
    ocr = RapidOCR()
    for name in targets:
        pdf = SRC / name
        out = OUT / (pdf.stem + ".txt")
        done_marker = OUT / (pdf.stem + ".done")
        if done_marker.exists() and out.exists():
            print("skip", pdf.stem, flush=True)
            continue
        doc = pymupdf.open(str(pdf))
        chunks = []
        started = time.time()
        for i, page in enumerate(doc):
            pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2))
            image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            result, _ = ocr(np.array(image))
            text = "\n".join(item[1] for item in result) if result else ""
            chunks.append(f"\n===== PAGE {i + 1} =====\n{text}\n")
            out.write_text("".join(chunks), encoding="utf-8")
            print(f"{pdf.stem} page {i + 1}/{len(doc)} lines={len(result) if result else 0} elapsed={time.time() - started:.1f}s", flush=True)
        out.write_text("".join(chunks), encoding="utf-8")
        done_marker.write_text("ok", encoding="utf-8")
        print("DONE", pdf.stem, flush=True)


if __name__ == "__main__":
    main()
