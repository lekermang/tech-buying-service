#!/usr/bin/env python3
"""Encode original ATOM artwork into public/atom-ai.

Source JPEGs come from ATOM_ASSET_SRC. This script does not draw the old
procedural blob set and does not call MiniMax, Polza, or other paid image APIs.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "atom-ai"
SRC = Path(os.environ.get("ATOM_ASSET_SRC", "/opt/cursor/artifacts/assets"))
ORIGIN = (
    "original ATOM artwork from the built-in image generator; "
    "no MiniMax, Polza, or other ATOM provider account was billed; "
    "no third-party brand marks and no fake product UI screenshots"
)

ITEMS: list[tuple] = []


def add(folder, name, role, w, h, source, anchor=0.5):
    ITEMS.append((folder, name, role, w, h, source, anchor))


for folder in (
    "life",
    "business",
    "image",
    "video",
    "music",
    "dev",
    "research",
    "office",
    "academy",
    "vision",
    "memory",
):
    add(folder, f"direction-{folder}", "direction", 960, 540, f"direction-{folder}.jpg")
add("agents", "direction-agents", "direction", 960, 540, "direction-agents-3.jpg")
add("hero", "hero-atom", "hero", 1280, 720, "hero-atom.jpg")

caps = [
    "vision",
    "memory",
    "image",
    "video",
    "music",
    "dev",
    "agents",
    "research",
    "office",
    "academy",
    "life",
    "business",
]
for folder in caps:
    if folder == "dev":
        a = "capability-dev-a-2.jpg"
    elif folder == "agents":
        a = "capability-agents-a-2.jpg"
    else:
        a = f"capability-{folder}-a.jpg"
    add(folder, f"capability-{folder}-a", "capability", 800, 800, a)
    add(folder, f"capability-{folder}-b", "capability", 800, 800, f"capability-{folder}-b.jpg")

demo_src = {
    1: "demo-01-2.jpg",
    16: "demo-16-2.jpg",
    19: "demo-19-2.jpg",
    21: "demo-21-2.jpg",
    22: "demo-22-2.jpg",
    26: "demo-26-2.jpg",
    27: "demo-27-2.jpg",
    30: "demo-30-2.jpg",
}
for i in range(1, 31):
    add("showcase", f"demo-{i:02d}", "demo", 960, 540, demo_src.get(i, f"demo-{i:02d}.jpg"))

banners = [
    ("banner-01.jpg", 1.0),
    ("banner-02.jpg", 0.0),
    ("banner-03-3.jpg", 0.85),
    ("banner-04-3.jpg", 0.5),
    ("banner-05.jpg", 0.5),
    ("banner-06.jpg", 1.0),
    ("banner-07-4.jpg", 0.5),
    ("banner-08.jpg", 1.0),
    ("banner-09-2.jpg", 0.45),
    ("banner-10.jpg", 0.5),
    ("banner-11-2.jpg", 0.5),
    ("banner-12.jpg", 0.5),
]
for i, (src, anchor) in enumerate(banners, start=1):
    add("marketing", f"banner-{i:02d}", "ad-banner", 1200, 400, src, anchor)

for i in range(1, 9):
    src = "mobile-08-2.jpg" if i == 8 else f"mobile-{i:02d}.jpg"
    add("mobile", f"mobile-{i:02d}", "mobile", 540, 960, src)

for i in range(1, 9):
    add("business", f"business-{i:02d}", "business", 800, 600, f"business-{i:02d}.jpg")

for i in range(1, 9):
    add("hero", f"background-{i:02d}", "background", 1280, 720, f"background-{i:02d}.jpg")

for i in range(1, 11):
    add("brand", f"icon-{i:02d}", "icon", 256, 256, f"icon-{i:02d}.jpg")


def cover(im: Image.Image, tw: int, th: int, anchor: float) -> Image.Image:
    im = im.convert("RGB")
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = max(0, (nw - tw) // 2)
    top = int(round((nh - th) * anchor))
    top = max(0, min(top, nh - th))
    return im.crop((left, top, left + tw, top + th))


def encode(img: Image.Image, folder: Path, name: str) -> tuple[Path, str, int]:
    webp = folder / f"{name}.webp"
    avif = folder / f"{name}.avif"
    img.save(webp, "WEBP", quality=78, method=6)
    img.save(avif, "AVIF", quality=52)
    if avif.stat().st_size <= webp.stat().st_size:
        webp.unlink()
        return avif, "avif", avif.stat().st_size
    avif.unlink()
    return webp, "webp", webp.stat().st_size


def main():
    missing_src = [item[5] for item in ITEMS if not (SRC / item[5]).exists()]
    if missing_src:
        raise SystemExit(
            "Source artwork is missing. Set ATOM_ASSET_SRC to the generated JPEG folder. "
            f"Missing: {missing_src}"
        )
    assert len(ITEMS) == 113, len(ITEMS)

    for path in OUT.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".avif", ".webp", ".jpg", ".png"}:
            path.unlink()

    files = []
    total = 0
    for folder, name, role, w, h, source, anchor in ITEMS:
        dest_dir = OUT / folder
        dest_dir.mkdir(parents=True, exist_ok=True)
        img = cover(Image.open(SRC / source), w, h, anchor)
        chosen, fmt, size = encode(img, dest_dir, name)
        total += size
        files.append(
            {
                "path": f"/atom-ai/{folder}/{chosen.name}",
                "role": role,
                "width": w,
                "height": h,
                "format": fmt,
                "origin": ORIGIN,
                "bytes": size,
            }
        )

    manifest = {
        "target": 113,
        "created": len(files),
        "missing": [],
        "totalBytes": total,
        "formats": sorted({f["format"] for f in files}),
        "files": files,
    }
    (OUT / "assets-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({"created": len(files), "totalBytes": total, "formats": manifest["formats"]}))


if __name__ == "__main__":
    main()
