# Builds the Alibi logo files in docs/img from the geometry of the Figma logo sheet.
#   python3 scripts/make-logo.py <familjen-grotesk-latin-600-normal.woff2>
# The font is Familjen Grotesk SemiBold (SIL Open Font License), from the @fontsource/familjen-grotesk npm package.
# The letters are turned into outlines, so the files need no font. The two i-dots are drawn: one solid, one hollow.
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
import uharfbuzz as hb

INK, VIO, VIO_L, WHITE = "#17142A", "#5B2EE6", "#8C6BFF", "#FFFFFF"


def symbol(stroke, dot, ring):
    """The mark on its 512 grid: a tick through 3 solid points, and a hollow fourth point left alone."""
    return (f'<path d="M136 268 L224 356 L376 156" stroke="{stroke}" stroke-width="44" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
            f'<circle cx="136" cy="268" r="36" fill="{dot}"/><circle cx="224" cy="356" r="36" fill="{dot}"/>'
            f'<circle cx="376" cy="156" r="36" fill="{dot}"/><circle cx="136" cy="156" r="29" fill="none" stroke="{ring}" stroke-width="14"/>')


def wordmark(font_path, size=200, tracking=-0.02):
    """Outlines of "alibi" without the i-dots, and the two dot centres and diameter, in a box whose top is the ascender line."""
    tt = TTFont(font_path)
    tt.flavor = None  # harfbuzz reads plain TrueType, not WOFF2
    import io
    raw = io.BytesIO()
    tt.save(raw)
    data = raw.getvalue()
    tt = TTFont(io.BytesIO(data))
    upem = tt["head"].unitsPerEm
    face = hb.Face(data)
    hbfont = hb.Font(face)
    buf = hb.Buffer()
    buf.add_str("alibi")
    buf.guess_segment_properties()
    hb.shape(hbfont, buf, {"kern": True, "liga": False})
    gs = tt.getGlyphSet()
    order = tt.getGlyphOrder()
    scale = size / upem
    asc = tt["hhea"].ascent
    xhgt = tt["OS/2"].sxHeight or 500
    paths, dots, x = [], [], 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = order[info.codepoint]
        rec = DecomposingRecordingPen(gs)
        gs[name].draw(rec)
        # split into contours; an i's dot is the contour that sits wholly above the x-height
        contours, cur = [], []
        for op, args in rec.value:
            cur.append((op, args))
            if op in ("closePath", "endPath"):
                contours.append(cur)
                cur = []
        keep = []
        for c in contours:
            bp = BoundsPen(gs)
            for op, args in c:
                getattr(bp, op)(*args)
            b = bp.bounds
            if name.startswith("i") and b and b[1] > xhgt:
                dots.append(((x + pos.x_offset + (b[0] + b[2]) / 2), (b[1] + b[3]) / 2, b[2] - b[0]))
            else:
                keep.append(c)
        sp = SVGPathPen(gs)
        for c in keep:
            for op, args in c:
                getattr(sp, op)(*args)
        d = sp.getCommands()
        if d:
            tx, ty = (x + pos.x_offset) * scale, asc * scale
            paths.append(f'<path transform="translate({tx:.2f} {ty:.2f}) scale({scale:.5f} {-scale:.5f})" d="{d}"/>')
        x += pos.x_advance + tracking * upem
    width = (x - tracking * upem) * scale
    height = (asc - tt["hhea"].descent) * scale
    dots = [(cx * scale, (asc - cy) * scale, w * scale) for cx, cy, w in dots]
    return paths, dots, width, height


def wordmark_svg(paths, dots, ink, dot):
    d = round(dots[0][2] * 1.1, 2)  # a touch larger than the stem, as on the sheet
    (x1, y1, _), (x2, y2, _) = dots
    return (f'<g fill="{ink}">{"".join(paths)}</g>'
            f'<circle cx="{x1:.2f}" cy="{y1:.2f}" r="{d / 2:.2f}" fill="{dot}"/>'
            f'<circle cx="{x2:.2f}" cy="{y2:.2f}" r="{d / 2 - 4:.2f}" fill="none" stroke="{ink}" stroke-width="8"/>')


def write(path, w, h, body, title="Alibi"):
    open(path, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.2f} {h:.2f}" role="img" aria-label="{title}">{body}</svg>\n')
    print("wrote", path)


def main():
    paths, dots, ww, wh = wordmark(sys.argv[1])
    # Symbol alone, on its 512 grid, and trimmed to its ink with one dot of clear space (72 px) each side, for the README
    write("docs/img/alibi-symbol.svg", 512, 512, symbol(INK, VIO, INK))
    write("docs/img/mark.svg", 456, 416, f'<g transform="translate(-28 -48)">{symbol(INK, VIO, INK)}</g>')
    # App icon: reversed symbol on an ink rounded square
    write("docs/img/alibi-icon.svg", 512, 512, f'<rect width="512" height="512" rx="116" fill="{INK}"/><g transform="translate(0 6)">{symbol(WHITE, VIO_L, WHITE)}</g>')
    # Lockups: trimmed symbol (312 x 272) at 0.78 so its height sits with the wordmark, then the wordmark
    s, gap = 0.78, 44
    sw, sh = 312 * s, 272 * s
    top = (wh - sh) / 2 - 6
    for name, ink, dot, stroke in (("alibi-lockup.svg", INK, VIO, INK), ("alibi-lockup-dark.svg", WHITE, VIO_L, WHITE)):
        body = (f'<g transform="translate(0 {top:.2f}) scale({s}) translate(-100 -120)">{symbol(stroke, dot, stroke)}</g>'
                f'<g transform="translate({sw + gap:.2f} 0)">{wordmark_svg(paths, dots, ink, dot)}</g>')
        write(f"docs/img/{name}", sw + gap + ww, wh, body)


main()
