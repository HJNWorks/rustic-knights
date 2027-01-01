"""Draw the README banner (assets/banner.png): a riveted rust knight on a chessboard, the title and the game modes.

Everything is drawn from code; the only third-party asset is the DejaVu font shipped with matplotlib
(Bitstream Vera / DejaVu licence, free to use in images).

    python scripts/make_banner.py
"""

from pathlib import Path

import matplotlib
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

S = 2  # supersampling factor
W, H = 1600, 520
FONTS = Path(matplotlib.get_data_path()) / "fonts/ttf"
BG, BG2 = (30, 24, 22), (40, 31, 27)
CREAM, SAND, RUST, RUST_DARK, INK = (243, 234, 215), (214, 190, 160), (204, 85, 0), (140, 52, 12), (18, 13, 11)
MODES = ["Hot-seat", "Vs Stockfish", "Online", "Desktop"]

# Knight silhouette facing left, in a unit box (x 0..0.92, y 0..1.30).
HEAD = [(0.62, 1.00), (0.71, 0.76), (0.73, 0.50), (0.67, 0.28), (0.56, 0.14), (0.51, 0.00), (0.44, 0.12),
        (0.36, 0.15), (0.19, 0.33), (0.07, 0.50), (0.07, 0.61), (0.16, 0.67), (0.27, 0.63), (0.37, 0.58),
        (0.35, 0.71), (0.28, 0.86), (0.26, 1.00)]
COLLAR = [(0.18, 1.00), (0.74, 1.00), (0.76, 1.07), (0.16, 1.07)]
BASE = [(0.12, 1.07), (0.80, 1.07), (0.90, 1.22), (0.02, 1.22)]
PLINTH = [(0.00, 1.22), (0.92, 1.22), (0.92, 1.30), (0.00, 1.30)]


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size * S)


def to_px(points, x0, y0, scale):
    return [((x0 + x * scale) * S, (y0 + y * scale) * S) for x, y in points]


def floor(img):
    """A chessboard in perspective, fading into the background towards the horizon."""
    d = ImageDraw.Draw(img, "RGBA")
    horizon, near, cx = 250, H + 120, W / 2
    rows, cols = 7, 16
    for r in range(rows):
        t0, t1 = (r / rows) ** 1.8, ((r + 1) / rows) ** 1.8
        y0, y1 = horizon + (near - horizon) * t0, horizon + (near - horizon) * t1
        alpha = int(18 + 60 * (r + 1) / rows)
        for c in range(-cols // 2, cols // 2):
            if (r + c) % 2:
                continue
            xs = [cx + (c + k) * 150 * (0.15 + 0.85 * t) for t in (t0, t1) for k in (0, 1)]
            d.polygon([(xs[0] * S, y0 * S), (xs[1] * S, y0 * S), (xs[3] * S, y1 * S), (xs[2] * S, y1 * S)],
                      fill=(*RUST_DARK, alpha))


def knight(img, x0, y0, scale):
    parts = [HEAD, COLLAR, BASE, PLINTH]
    mask = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(mask)
    for part in parts:
        md.polygon(to_px(part, x0, y0, scale), fill=255)
    img.paste(INK, mask=mask.filter(ImageFilter.MaxFilter(13)))  # dark outline

    # Body: horizontal rust bands, like riveted metal plates.
    body = Image.new("RGB", img.size, RUST)
    bd = ImageDraw.Draw(body)
    for i, y in enumerate(range(int(y0 * S), int((y0 + 1.30 * scale) * S), 26 * S)):
        bd.rectangle([0, y, W * S, y + 13 * S], fill=(196, 80, 4) if i % 2 else (214, 96, 12))
    img.paste(body, mask=mask)

    # Mane: a comb of cream teeth along the back of the neck, clipped to the silhouette.
    mane = Image.new("L", img.size, 0)
    mane_draw = ImageDraw.Draw(mane)
    for k in range(9):
        t = k / 8
        bx, by = 0.58 + 0.13 * t, 0.17 + 0.70 * t
        if t > 0.5:
            bx = 0.645 - 0.10 * (t - 0.5)
        pts = [(bx - 0.045, by), (bx + 0.08, by + 0.035), (bx - 0.025, by + 0.075)]
        mane_draw.polygon(to_px(pts, x0, y0, scale), fill=255)
    img.paste(CREAM, mask=ImageChops.darker(mane, mask))

    d = ImageDraw.Draw(img)
    # Plate seams on base and collar.
    for part in (COLLAR, BASE, PLINTH):
        d.polygon(to_px(part, x0, y0, scale), outline=RUST_DARK, width=4 * S)
    # Eye and nostril.
    ex, ey = to_px([(0.31, 0.33)], x0, y0, scale)[0]
    er = 0.045 * scale * S
    d.ellipse([ex - er, ey - er, ex + er, ey + er], fill=INK)
    d.ellipse([ex - er * 0.35, ey - er * 0.7, ex + er * 0.25, ey - er * 0.1], fill=CREAM)
    nx, ny = to_px([(0.12, 0.55)], x0, y0, scale)[0]
    d.ellipse([nx - er * 0.5, ny - er * 0.5, nx + er * 0.5, ny + er * 0.5], fill=RUST_DARK)
    # Rivets along the collar and the base.
    for part, n in ((COLLAR, 7), (BASE, 9)):
        (ax, ay), (bx, by) = to_px([part[0], part[1]], x0, y0, scale)
        yy = ay + (14 if part is COLLAR else 24) * S
        for k in range(n):
            rx = ax + (bx - ax) * (k + 0.5) / n
            r = 5 * S
            d.ellipse([rx - r, yy - r, rx + r, yy + r], fill=SAND, outline=RUST_DARK, width=2 * S)


def text_block(img, x0):
    d = ImageDraw.Draw(img)
    title = font("DejaVuSans-Bold.ttf", 112)
    d.text((x0 * S, 92 * S), "Rustic", font=title, fill=CREAM)
    d.text((x0 * S + d.textlength("Rustic ", font=title), 92 * S), "Knights", font=title, fill=RUST)
    d.text((x0 * S, 240 * S), "3D chess in the browser. Play a friend, Stockfish or the world.",
           font=font("DejaVuSans.ttf", 30), fill=SAND)
    f, x, y = font("DejaVuSansMono-Bold.ttf", 26), x0 * S, 322 * S
    for name in MODES:  # brass plaques
        w = d.textlength(name, font=f) + 44 * S
        d.rounded_rectangle([x, y, x + w, y + 58 * S], radius=12 * S, fill=CREAM, outline=RUST, width=3 * S)
        d.text((x + 22 * S, y + 13 * S), name, font=f, fill=INK)
        x += w + 18 * S


def main(out=Path(__file__).resolve().parents[1] / "assets/banner.png"):
    img = Image.new("RGB", (W * S, H * S), BG)
    bg = ImageDraw.Draw(img)
    bg.rectangle([0, 0, W * S, 24 * S], fill=BG2)
    bg.rectangle([0, (H - 24) * S, W * S, H * S], fill=BG2)
    floor(img)
    knight(img, 150, 60, 330)
    text_block(img, 560)
    img.resize((W, H), Image.LANCZOS).save(out, optimize=True)
    print(out)


if __name__ == "__main__":
    main()
