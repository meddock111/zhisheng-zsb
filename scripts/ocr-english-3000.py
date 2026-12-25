# -*- coding: utf-8 -*-
"""OCR the user-provided 《高职高专英语》3000词 PDF and keep box coordinates."""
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

PDF = Path(r"C:\Users\<用户>\Documents\xwechat_files\<微信ID>\business\favorite\temp\高职高专英语3000词.pdf")
OUT = ROOT / "artifacts" / "english-3000-source" / "ocr-boxes.json"


def main():
    doc = pymupdf.open(str(PDF))
    ocr = RapidOCR()
    pages = []
    started = time.time()
    for i, page in enumerate(doc):
        pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2))
        image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        result, _ = ocr(np.array(image))
        lines = []
        for box, text, score in result or []:
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            lines.append({"text": text, "score": float(score), "x": float(min(xs)), "y": float(min(ys)), "x2": float(max(xs)), "y2": float(max(ys))})
        pages.append({"page": i + 1, "width": pix.width, "height": pix.height, "lines": lines})
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(json.dumps({"source": str(PDF), "pages": pages}, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"page {i + 1}/{len(doc)} lines={len(lines)} elapsed={time.time() - started:.1f}s", flush=True)
    print("DONE", len(pages))


if __name__ == "__main__":
    main()
