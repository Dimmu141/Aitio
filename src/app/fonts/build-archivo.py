"""Derive what the server needs from the two Archivo web fonts in this folder.

    pip install fonttools brotli && python3 src/app/fonts/build-archivo.py

- src/lib/poster/glyphs.json: advance widths of every letter at six widths, and its ink box,
  at the posters' weight (800). The server fits titles with it, without a browser.
- og/archivo-*.ttf: static cuts for the share images (next/og reads neither woff2 nor axes).
"""
import json
from pathlib import Path

from fontTools.merge import Merger
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
SOURCES = [HERE / "archivo-latin.woff2", HERE / "archivo-latin-ext.woff2"]
WIDTHS = [62, 75, 87.5, 100, 112.5, 125]
OG_CUTS = [(62, 800), (80, 800), (100, 800), (125, 800), (100, 500), (100, 700)]


def cut(path, width, weight):
    return instantiateVariableFont(TTFont(path), {"wdth": width, "wght": weight})


glyphs = {}
for index, width in enumerate(WIDTHS):
    for path in reversed(SOURCES):
        font = cut(path, width, 800)
        shapes, metrics = font.getGlyphSet(), font["hmtx"]
        for code, name in font.getBestCmap().items():
            if not chr(code).isprintable() or 0x300 <= code <= 0x36F or code == 0x20:
                continue
            row = glyphs.setdefault(chr(code), [0] * 10)
            advance = metrics[name][0]
            row[index] = advance
            if width == 100:
                pen = BoundsPen(shapes)
                shapes[name].draw(pen)
                left, bottom, right, top = pen.bounds or (0, 0, advance, 0)
                row[6:10] = [round(top), round(-bottom), round(left), round(advance - right)]
space = [cut(SOURCES[0], width, 800)["hmtx"]["space"][0] for width in WIDTHS]
glyphs[" "] = [*space, 0, 0, 0, 0]

out = HERE.parents[1] / "lib/poster/glyphs.json"
rows = ",\n".join(f"{json.dumps(char, ensure_ascii=False)}:{json.dumps(row, separators=(',', ':'))}" for char, row in sorted(glyphs.items()))
out.write_text("{\n" + rows + "\n}\n")

for width, weight in OG_CUTS:
    parts = []
    for path in SOURCES:
        font = cut(path, width, weight)
        font.flavor = None
        for table in ("GSUB", "GPOS", "GDEF", "STAT"):
            if table in font:
                del font[table]
        part = HERE / "og" / f"part-{path.stem}.ttf"
        font.save(part)
        parts.append(str(part))
    merged = Merger().merge(parts)
    merged.save(HERE / "og" / f"archivo-{width}-{weight}.ttf")
    for part in parts:
        Path(part).unlink()
