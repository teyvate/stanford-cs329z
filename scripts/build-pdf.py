#!/usr/bin/env python3
"""Build a compact, publication-grade PDF of Stanford CS329Z via Pandoc + Typst."""

import glob
import os
import re
import shutil
import subprocess
import time
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / ".vitepress" / "dist"
BUILD_DIR = ROOT / ".pdf-build"
IMG_DIR = BUILD_DIR / "img"
OUTPUT_PDF = DIST_DIR / "stanford-cs329z.pdf"

MAX_IMG_WIDTH = 1500
JPEG_QUALITY = 84


def convert_png_to_jpeg(src_rel: str) -> str:
    """Convert a referenced slide PNG to an optimized JPEG in .pdf-build/img/."""
    src_path = ROOT / src_rel
    if not src_path.exists():
        return src_rel

    safe_name = src_rel.replace("/", "_").replace("\\", "_")
    dst_name = Path(safe_name).with_suffix(".jpg").name
    dst_path = IMG_DIR / dst_name

    if not dst_path.exists():
        with Image.open(src_path) as im:
            if im.mode in ("RGBA", "LA", "P"):
                bg = Image.new("RGB", im.size, (255, 255, 255))
                if im.mode == "P":
                    im = im.convert("RGBA")
                bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
                im = bg
            elif im.mode != "RGB":
                im = im.convert("RGB")

            if im.width > MAX_IMG_WIDTH:
                new_h = int(im.height * (MAX_IMG_WIDTH / im.width))
                im = im.resize((MAX_IMG_WIDTH, new_h), Image.Resampling.LANCZOS)

            im.save(dst_path, format="JPEG", quality=JPEG_QUALITY, optimize=True)

    return str(dst_path.relative_to(ROOT)).replace("\\", "/")


def main() -> None:
    t0 = time.time()
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    IMG_DIR.mkdir(parents=True, exist_ok=True)

    chapters = sorted(glob.glob(str(ROOT / "[0-9][0-9]-*.md")))
    if not chapters:
        raise RuntimeError("No chapter Markdown files found.")

    img_pattern = re.compile(r'(!\[[^\]]*\]\()\./(lec\d+/slides_png/slide_\d+\.png)(\))')

    parts: list[str] = []
    converted = 0

    for idx, ch_path in enumerate(chapters):
        text = Path(ch_path).read_text(encoding="utf-8").strip()

        def _repl(match: re.Match) -> str:
            nonlocal converted
            converted += 1
            jpg_rel = convert_png_to_jpeg(match.group(2))
            return f"{match.group(1)}{jpg_rel}{match.group(3)}"

        text = img_pattern.sub(_repl, text)

        if idx > 0:
            parts.append("\n```{=typst}\n#pagebreak()\n```\n")
        parts.append(text)

    merged_md = BUILD_DIR / "book.md"
    merged_md.write_text("\n\n".join(parts) + "\n", encoding="utf-8")

    t_img = time.time()
    print(f"Prepared {len(chapters)} chapters and {converted} compressed JPEG slides in {t_img - t0:.1f}s")

    cmd = [
        "pandoc",
        str(merged_md),
        "--from=markdown+tex_math_dollars+pipe_tables+fenced_code_blocks+backtick_code_blocks+task_lists+raw_attribute",
        "--pdf-engine=typst",
        "--include-in-header",
        str(ROOT / "scripts" / "typst-header.typ"),
        "--toc",
        "--toc-depth=2",
        "--metadata",
        "title=Stanford CS329Z: Engineering AI Agents (Fall 2026)",
        "--metadata",
        "subtitle=完整中文精编课程书稿（全 19 讲）",
        "--metadata",
        "author=Diyi Yang · John Yang · Michael Ryan 及客座嘉宾",
        "-o",
        str(OUTPUT_PDF),
    ]

    print("Running Pandoc + Typst...")
    subprocess.run(cmd, cwd=str(ROOT), check=True)

    size_mb = OUTPUT_PDF.stat().st_size / (1024 * 1024)
    print(f"Generated {OUTPUT_PDF} ({size_mb:.2f} MB) in {time.time() - t0:.1f}s total")

    shutil.rmtree(BUILD_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
