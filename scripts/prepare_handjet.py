"""Rebuild the web face from public/fonts/Handjet.ttf in web commit 924cee4.

Requires fonttools 4.69.1 and brotli 1.2.1. Run from the web root with
  python scripts/prepare_handjet.py PATH_TO_ORIGINAL_TTF OUTPUT.woff2
The existing copyright and SIL Open Font License ship with the web face.
"""

import argparse
from hashlib import sha256
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates
from fontTools.varLib.instancer import instantiateVariableFont

SOURCE_SHA256 = "6252ce3ead8943610ffdeb84b1c43ab1d0b727540042e6347e202097b4ef8b2f"


def single_contour(values):
    """Remove only coincident copies, including their identical weight deltas."""
    if len(values) != 192 or any(
        values[i : i + 48] != values[:48] for i in (48, 96, 144)
    ):
        raise ValueError("Handjet pixel contours do not match")
    return values[:48]


def build(source):
    if sha256(source).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the original Handjet.ttf from 924cee4")
    font = TTFont(BytesIO(source), recalcTimestamp=False)
    cmap = font.getBestCmap().copy()
    metrics = font["hmtx"].metrics.copy()

    # The site uses the square grid at its default shape and varies only weight.
    instantiateVariableFont(font, {"ELGR": 1, "ELSH": 2}, inplace=True)
    pixel = font["glyf"]["pixel"]
    if pixel.endPtsOfContours != [47, 95, 143, 191]:
        raise ValueError("Unexpected pixel structure")
    for variation in font["gvar"].variations["pixel"]:
        # Retain sparse deltas and the four phantom points used for metrics.
        deltas = variation.coordinates
        variation.coordinates = single_contour(deltas[:-4]) + deltas[-4:]
    pixel.coordinates = GlyphCoordinates(single_contour(pixel.coordinates))
    pixel.flags = single_contour(pixel.flags)
    pixel.endPtsOfContours = [47]
    pixel.numberOfContours = 1
    pixel.recalcBounds(font["glyf"])

    output = BytesIO()
    font.flavor = "woff2"
    font.save(output)
    result = TTFont(BytesIO(output.getvalue()))
    axes = [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in result["fvar"].axes]
    if (
        result.getBestCmap() != cmap
        or result["hmtx"].metrics != metrics
        or axes != [("wght", 100, 400, 900)]
        or result["glyf"]["pixel"].numberOfContours != 1
    ):
        raise ValueError("Unexpected change in character coverage, weights or metrics")
    return output.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    binary = build(args.source.read_bytes())
    with args.output.open("xb") as dest:
        dest.write(binary)
    print(f"{len(binary)} bytes written")
