# /// script
# requires-python = ">=3.11"
# dependencies = ["skia-python==144.1", "imageio-ffmpeg==0.8.2", "fonttools==4.69.1", "pillow>=11"]
# ///
"""Render the silent 4K 60 fps picture master with uv run film/render.py [output.mp4].

Pass --poster to regenerate the README thumbnail or --preview for a contact sheet at /tmp/film-preview.jpg. On headless
Ubuntu, Skia requires libegl1 and libgl1. First run fetches the OFL fonts
Anton, IBM Plex Mono and Manrope from Google Fonts and verifies their hashes.
"""

import hashlib
import subprocess
import sys
import urllib.request
from functools import lru_cache
from math import cos, pi, sin
from pathlib import Path

import imageio_ffmpeg
import skia as s
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image


def face(filename, url, sha, weight=None):
    root = Path.home() / ".cache" / "arterial-film"
    root.mkdir(parents=True, exist_ok=True)
    path = root / filename
    if not path.exists():
        urllib.request.urlretrieve(
            "https://raw.githubusercontent.com/google/fonts/main/ofl/" + url, path
        )
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Unexpected font revision at {path}")
    if weight:
        variant = root / f"{weight}-{filename}"
        instantiateVariableFont(TTFont(path), {"wght": weight}).save(variant)
        path = variant
    return s.Typeface.MakeFromFile(str(path))


sans = face(
    "Manrope.ttf",
    "manrope/Manrope%5Bwght%5D.ttf",
    "3ae11c49db0455a3cc33e37d380f20fdb8c7f8b41dc07625c177e3d87a9d6ae6",
    760,
)
display = face(
    "Anton.ttf",
    "anton/Anton-Regular.ttf",
    "a4ba3a92350ebb031da0cb47630ac49eb265082ca1bc0450442f4a83ab947cab",
)
mono = face(
    "Plex.ttf",
    "ibmplexmono/IBMPlexMono-Medium.ttf",
    "a9b4c49bb299e05b5f6c481e7fb5e78943d2793249a0c8874ab574a2d1ea6755",
)
K = "090909"
W = "E3E1DD"
P = "DC1F3A"
M = "FF4258"
G = "FFDDD4"
V = "CBC8C3"
FPS = 60
DURATION = 58
CUTS = (4, 11, 19, 27, 35, 45, 52)
SCALE = 1 if "--preview" in sys.argv else 2
WIDTH, HEIGHT = 1920 * SCALE, 1080 * SCALE
surface = s.Surface(WIDTH, HEIGHT)
c = surface.getCanvas()
c.scale(SCALE, SCALE)


def clip(x):
    return min(1, max(0, x))


def ease(x):
    x = clip(x)
    return x * x * x * (10 + x * (-15 + 6 * x))


def e(t, d=0.55):
    return ease((T - t) / d)


def mix(a, b, f):
    return a + (b - a) * f


def rgb(h, a=1):
    return (round(255 * clip(a)) << 24) | int(h, 16)


def paint(col, w=0, a=1):
    p = s.Paint(AntiAlias=True)
    if isinstance(col, str):
        p.setColor(rgb(col, a))
    else:
        p.setShader(col)
        p.setAlphaf(clip(a))
    if w:
        p.setStyle(s.Paint.kStroke_Style)
        p.setStrokeWidth(w)
        p.setStrokeCap(s.Paint.kRound_Cap)
    return p


def grad(x, y, u, v, *colors):
    return s.GradientShader.MakeLinear([(x, y), (u, v)], [rgb(h) for h in colors])


def box(x, y, w, h, r, col, st=0, a=1):
    c.drawRoundRect(
        s.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h), r, r, paint(col, st, a)
    )


def dot(x, y, r, col, a=1, st=0):
    c.drawCircle(x, y, r, paint(col, st, a))


def line(x, y, u, v, h, w=2, a=1):
    c.drawLine(x, y, u, v, paint(h, w, a))


def path(points, h, w=2, a=1):
    p = s.Path()
    p.moveTo(*points[0])
    for pt in points[1:]:
        p.lineTo(*pt)
    c.drawPath(p, paint(h, w, a))


def begin(x, y, z=1, ang=0):
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    c.scale(z, z)


end = c.restore


@lru_cache(None)
def font(sz, code):
    f = s.Font(display if code == "ink" else mono if code else sans, sz)
    f.setSubpixel(True)
    f.setHinting(s.FontHinting.kNone)
    f.setLinearMetrics(True)
    return f


def label(st, x, y, sz, h=K, align=0.5, a=1, code=False, track=None, start=None):
    ink = (
        (88 <= sz <= 120 and st != "Hello, Ruby!")
        or sz in (325, 42, 62)
        and (st == "Arterial" or sz != 42)
    )
    if ink:
        code = "ink"
        track = -0.008 * sz
        st = st.upper()
    f = font(sz, code)
    if track is None:
        track = (0.025 if code else -0.052) * sz
    ws = [
        f.measureText(ch) + track + (0.065 * sz if ch == " " and not code else 0)
        for ch in st
    ]
    x -= (sum(ws) - track) * align
    for i, (ch, w) in enumerate(zip(st, ws)):
        k = 1 if start is None else e(start + 0.19 * i / len(st), 0.43)
        if ink and k * a > 0:
            p = f.getPath(f.unicharToGlyph(ord(ch)))
            if p:
                pen = paint(h, a=a * k)
                begin(x, y + sz * 0.428 + sz * 0.65 * (1 - k))
                c.drawPath(p, pen)
                end()
        elif k * a > 0:
            c.drawString(
                ch, x, y + 0.355 * sz + sz * 0.72 * (1 - k), f, paint(h, a=a * k)
            )
        x += w


def tag(st, x, y, h=K, sz=26, **kw):
    label(st, x, y, sz, h, code=True, **kw)


def tick(x, y, h, z=1):
    begin(x, y, z)
    path([(-17, 0), (-4, 13), (20, -14)], h, 6)
    end()


backdrops = {}


def grid(dark=False):
    if dark in backdrops:
        c.save()
        c.resetMatrix()
        c.drawImage(backdrops[dark], 0, 0)
        c.restore()
        return
    h = W if dark else K
    c.clear(rgb(K if dark else W))
    if dark:
        glow = s.GradientShader.MakeRadial((1280, 530), 1040, [rgb("331316"), rgb(K)])
        c.drawPaint(paint(glow))
    for x in range(0, 1950, 48):
        for y in range(12, 1080, 48):
            dot(x, y, 1.45, h, 0.14 if dark else 0.115)

    backdrops[dark] = surface.makeImageSnapshot()


def frame(num, st, dark=True):
    h = W if dark else K
    col = M if dark else P
    box(106, 88, 56, 56, 3, col)
    label("A", 106, 89, 36, K if dark else W)
    label("Arterial", 234, 86, 42, h)
    tag(st, 1838, 88, h, align=1)
    line(80, 978, 1840, 978, h, 1, 0.22)
    line(80, 978, 80 + 1760 * T / DURATION, 978, col, 4)
    for t in CUTS:
        x = 80 + t * 1760 / DURATION
        line(x, 969, x, 987, h, 2, 0.7)
    tag("BLOOD  /  WEBASSEMBLY", 80, 1018, h, 21, align=0)
    tag(f"{num:02d} / 06", 1840, 1018, h, 21, align=1)


def stream(y, phase, flip):
    # Sample the moving ribbon on a fixed character grid, like a terminal.
    ramp = " .:;+=xX#%@"
    f = font(28, True)
    for row in range(9):
        line_y = y - flip * row * 27
        chars = []
        for col in range(116):
            u = col / 115
            center = 2.4 + 2.25 * sin(6.5 * u + phase) + 1.3 * sin(13 * u - phase)
            spread = 2.6 + 1.5 * cos(8 * u + phase * 1.5)
            density = clip(1 - abs(row - center) / spread)
            grain = 0.74 + 0.25 * cos(col * 0.23 - phase * 3 + row * 0.8)
            chars.append(ramp[round(density * grain * (len(ramp) - 1))])
        c.drawString(
            "".join(chars), -14, line_y + 10, f, paint(M, a=0.86 - row * 0.055)
        )


def cover(out=False):
    c.clear(rgb(K))
    t = T - CUTS[-1] if out else T
    a = 1 if out else e(-0.08, 0.68)
    b = 0 if out else e(3.65, 0.35)
    z = 1 + 0.022 * t + 0.85 * (1 - a) + b * 2
    begin(960, 540, z)
    c.translate(-960, -540)
    stream(20, t * 0.92 + 0.4, -1)
    stream(1060, t * 0.92 + 3.5, 1)
    end()
    begin(960, 520, 1 + 0.009 * t + b * 0.45)
    label("Arterial", 0, -48, 325, P, start=None if out else -0.13, track=-20)
    tag(
        "BROWSER OS   /   ALPHA   /   MAIN" if not out else "WRITTEN IN BLOOD",
        0,
        168,
        W,
        34,
        a=1 if out else e(0.15, 0.3),
        track=4,
    )
    end()


def head(lines, sub, at, y=410, sz=111):
    for j, st in enumerate(lines):
        label(
            st, 105, y + j * sz * 1.03, sz, W if j == 0 else M, 0, start=at + 0.075 * j
        )
    for j, st in enumerate(sub):
        label(
            st,
            109,
            y + len(lines) * sz * 1.03 + 42 + j * 57,
            37,
            V,
            0,
            a=e(at + 0.24, 0.35),
            track=-0.9,
            code=True,
        )


def layers():
    grid(True)
    frame(1, "RUNTIME   /   arterial.html")
    head(
        ["Written", "in Blood."],
        [
            "The desktop compiles",
            "to WebAssembly. A small",
            "JavaScript adapter links",
            "it to the browser.",
        ],
        3.95,
        328,
    )
    x = 1320
    for i, name in enumerate(("Blood source", "WebAssembly", "Browser tab")):
        start = 4.05 + 1.25 * i
        y = 300 + 232 * i
        reveal = e(start, 0.3)
        for dy in (-59, 59):
            tag("+------------------+", x, y + dy, M, 60, track=0, a=reveal)
        tag("|                  |", x, y, M, 60, track=0, a=reveal)
        tag(name, x, y, W, 61, track=0, start=start)
        if i < 2:
            tag("v", x, y + 116, M, 52, a=e(start + 0.75, 0.35))
        elif T >= 7.15 and int((T - 7.15) * 2.5) % 2 == 0:
            box(x + 232, y + 22, 30, 6, 0, M)


def tab(x, y, z, name, mail=False):
    begin(x, y, z)
    box(0, 0, 350, 232, 18, K)
    box(0, 0, 350, 232, 18, W, 3)
    for i in range(3):
        dot(-143 + 22 * i, -84, 6, M)
    tag(name, 146, -84, W, 30, align=1)
    line(-174, -56, 174, -56, W, 2)
    if mail:
        tag("+-------+", 0, -15, M, 43, track=0)
        tag(r"| >_    |", 0, 29, W, 43, track=0)
        tag("+-------+", 0, 73, M, 43, track=0)
    end()


def peer_net():
    grid(True)
    frame(2, "PEER NETWORK   /   UNLOCKED TABS")
    head(
        ["Each tab", "is a mailbox."],
        ["Unlocked tabs help", "deliver messages."],
        10.94,
        298,
    )
    tag("Hybrid post-quantum message", 109, 725, G, 35, align=0, a=e(13.75))
    tag("keys by default", 109, 775, G, 35, align=0, a=e(13.75))
    tag("ML-KEM-768 + X25519", 109, 844, M, 39, align=0, a=e(14.3))
    pts = []
    for i in range(3):
        r = i * 2 * pi / 3 - pi / 2 + 0.085 * sin(T * 1.3)
        pts.append((1322 + 354 * cos(r), 575 + 290 * sin(r)))
    for i, (x, y) in enumerate(pts):
        u, v = pts[(i + 1) % 3]
        k = e(11.58 + 0.32 * i)
        line(x, y, mix(x, u, k), mix(y, v, k), W, 3, 0.65)
        f = ((T - 12.05) * 0.41 + 0.24 * i) % 1
        px, py = mix(x, u, f), mix(y, v, f)
        box(px, py, 106, 50, 3, P, a=k)
        tag("[::]", px, py, W, 37, a=k)
    for i, (x, y) in enumerate(pts):
        f = e(10.96 + 0.31 * i)
        if f:
            tab(x, y, 0.98 * f, ["RUBY", "SCARLET", "CARMINE"][i], True)


def routes():
    grid()
    frame(3, "TOR-CONFIGURED BUILDS", False)
    label("Two ways to use Tor", 960, 222, 100, K, start=18.94)
    line(960, 333, 960, 748, K, 2, 0.22)
    for i, x in enumerate((521, 1399)):
        f = e(19.13 + 1.55 * i)
        begin(x, 80 * (1 - f))
        label(["Standard", "Tor"][i], 0, 385, 88, P, a=f)
        tag("-----------------", 0, 556, K, 39, a=f, track=0)
        handoff = e(22.45, 0.42) if not i else 0
        if i or handoff < 1:
            for j in range(-1, 2):
                box(105 * j, 556, 80, 52, 0, W, a=f * (1 - handoff))
                tag("(o)", 105 * j, 556, P, 42, a=f * (1 - handoff), track=0)
        q = ((T - 19.5 - 1.55 * i) / 2.55) % 1
        box(mix(-260, 260, q), 556, 55, 47, 3, P, a=f)
        tag(">>", mix(-260, 260, q), 556, W, 36, a=f, track=0)
        for u in [-283, 283]:
            if f:
                tab(u, 556, 0.72 * f, "RUBY" if u < 0 else "SCARLET", True)
        if i:
            label("Tor for the whole session", 0, 710, 50, K, a=f)
        else:
            label("Temporary onion service", 0, 710, 50, K, a=f * (1 - handoff))
            label("Direct WebRTC", 0, 710, 50, K, a=handoff)
        end()
    line(170, 796, 1750, 796, K, 2, 0.25 * e(21.65))
    tag(
        "Standard closes Tor once the direct link opens.",
        960,
        866,
        K,
        33,
        a=e(22.15),
    )


def files():
    grid(True)
    frame(4, "PEER-TO-PEER FILE SHARING")
    label("Files move on request.", 960, 228, 96, W, start=26.91)
    z = 0.9 + 0.08 * e(27, 0.7)
    begin(960, 535, z)
    for side in [-1, 1]:
        x = 601 * side
        tab(x, 0, 1.34, "OWNER" if side < 0 else "READER")
        tag("sketch.svg", x, -26, W, 30)
        for i in range(6):
            box(x - 155 + i * 62, 62, 47, 75, 4, V, 2)
            if side < 0 or T >= 29.95 + 0.68 * i:
                box(x - 155 + i * 62, 62, 47, 75, 4, M if side < 0 else G)
                if side > 0:
                    tick(x - 155 + i * 62, 62, K, 0.62)
    tag("-" * 33, 0, 62, V, 36, track=0, a=0.6)
    q = e(28.18, 1.15)
    if q < 1:
        box(255 - q * 510, 62, 205, 72, 4, P)
        tag("ACCEPT", 255 - q * 510, 62, W, 29)
    else:
        for j in range(6):
            f = clip((T - 29.33 - j * 0.68) / 0.62)
            if 0 < f < 1:
                x = mix(-352, 352, f)
                box(x, 62, 47, 75, 4, M)
                tag(f"{j + 1:02d}", x, 62, K, 20)
    end()
    tag(
        "The owner sends parts. The reader checks each hash.",
        960,
        834,
        G,
        36,
        a=e(27.55),
    )
    tag("256 KiB  /  SHA-256", 960, 455, M, 34, a=e(29.13))
    received = sum(T >= 29.95 + i * 0.68 for i in range(6))
    tag(
        "[" + "#" * received + "." * (6 - received) + f"]  {received}/6",
        960,
        724,
        W,
        36,
        a=e(28.36),
    )


def apps():
    grid()
    frame(5, "BLOOD APPS   /   OFFLINE EDITOR", False)
    label("Write an app in the tab.", 960, 223, 98, K, start=34.94)
    begin(960, 562, 0.96 + 0.04 * e(34.94))
    box(0, 0, 1630, 452, 24, K)
    line(140, -225, 140, 225, V, 2, 0.46)
    f = e(39.55, 0.8)
    changed = T >= 40.85
    button = "Add" if T < 39.55 else "More"[: min(4, int((T - 39.55) * 5) + 1)]
    for j, st in enumerate(
        [
            "fn app(state: u64, event: u64) -> u64 {",
            "  let n = state",
            "  if event == 1u64 { n += 1u64 }",
            "  ui.number(n)",
            '  ui.button("' + button + '", 1u64)',
            "  n",
            "}",
        ]
    ):
        y = -155 + j * 52
        if j == 4:
            box(-457, y, 100, 45, 2, P, a=0.34 * sin(pi * f))
        tag(
            st,
            -754,
            y,
            G if j != 4 else M,
            33,
            align=0,
            a=e(35.12 + j * 0.13, 0.48),
            track=0,
        )
    val = int(T >= 37.1) + int(T >= 38.1) + int(T >= 42.65)
    label(str(val), 470, -75, 154, W)
    down = sum(sin(clip((T - t + 0.1) / 0.2) * pi) for t in [37.1, 38.1, 42.65])
    k = e(40.8, 0.56)
    begin(470, 85, 1 - 0.08 * down)
    box(0, 0, 310, 116, 5, M if not changed else G)
    label("More" if changed else "Add", 0, 0, 54, K)
    end()
    end()
    label(
        "Hot reload passes the current count to the new code.",
        960,
        884,
        48,
        P,
        a=e(38.47),
    )
    if 0 < k < 1:
        line(1099 + k * 655, 353, 1099 + k * 655, 771, M, 6)


def update():
    grid(True)
    frame(6, "SIGNED UPDATES   /   CONFIGURED BUILDS")
    head(
        ["Live update.", "Same draft."],
        ["With an update feed,", "compatible releases", "keep the session open."],
        44.94,
        370,
    )
    f = e(47.1, 2.22)
    x = 1347
    begin(x, 530, 0.955 + 0.055 * f)
    box(0, 0, 796, 493, 32, K)
    for i in range(2):
        c.save()
        if i:
            c.clipRect(s.Rect.MakeLTRB(-400, -251, -400 + 800 * f, 251))
        h = M if not i else G
        box(0, 0, 796, 493, 32, "2E1B1B" if not i else "272625")
        box(0, 0, 796, 493, 32, h, 4)
        tag(
            "DESKTOP    /    " + ("v2" if i else "v1"),
            -334,
            -183,
            h,
            34,
            align=0,
        )
        line(-395, -125, 395, -125, h, 2)
        tag("CHAT   /   #general", -322, -52, W, 32, align=0)
        box(0, 96, 680, 142, 11, W)
        end()
    if 0 < f < 1:
        u = -400 + 800 * f
        line(u, -275, u, 275, W, 6)
    draft = "Hello, Ruby!"[: max(0, int((T - 45.34) * 10))]
    label(draft, -294, 98, 65, K, align=0)
    if (T * 2) % 1 < 0.68:
        caret = -283 + sum(
            font(65, False).measureText(ch)
            - 0.052 * 65
            + (0.065 * 65 if ch == " " else 0)
            for ch in draft
        )
        line(caret, 65, caret, 129, P, 5)
    end()
    tag("DRAFT PRESERVED", x, 877, G, 31, a=e(49.35))


def render(i):
    global T
    T = i / FPS
    if T < CUTS[0]:
        cover()
        label(
            "One HTML file   /   Written in Blood",
            960,
            774,
            44,
            G,
            a=e(0.29, 0.31) * (1 - e(3.52, 0.22)),
        )
    elif T < CUTS[1]:
        layers()
    elif T < CUTS[2]:
        peer_net()
    elif T < CUTS[3]:
        routes()
    elif T < CUTS[4]:
        files()
    elif T < CUTS[5]:
        apps()
    elif T < CUTS[6]:
        update()
    else:
        cover(True)
        label("Roadmap    /    Host distributed apps", 960, 770, 52, G, a=e(52.25))
        tag("First-class Blood support", 960, 844, W, 37, a=e(53.04))
    for cut in CUTS:
        if abs(T - cut) < 0.21:
            begin(960, 540, 1, -13)
            for j, h in enumerate((K, P, M)):
                f = e(cut - 0.21 + 0.024 * j, 0.366)
                box(3500 * f - 1750, 0, 850, 1820, 0, h)
            end()
    if T > DURATION - 0.85:
        box(960, 540, 1920, 1080, 0, K, a=e(DURATION - 0.85, 0.8))
    return surface.makeImageSnapshot().tobytes()


def poster():
    grid(True)
    dot(213, 204, 104, P)
    triangle = s.Path()
    triangle.moveTo(189, 154)
    triangle.lineTo(266, 204)
    triangle.lineTo(189, 254)
    triangle.close()
    c.drawPath(triangle, paint(W))
    label("Inside Arterial", 400, 149, 104, W, align=0)
    tag("00:58   /   4K   /   MP4", 404, 280, M, 42, align=0)
    line(1310, 204, 1640, 204, W, 3)
    tab(1310, 204, 0.67, "RUBY", True)
    tab(1640, 204, 0.67, "SCARLET", True)
    box(1475, 204, 68, 52, 3, P)
    tag(">>", 1475, 204, W, 38, track=0)
    im = Image.frombytes(
        "RGBA", (WIDTH, HEIGHT), surface.makeImageSnapshot().tobytes(), "raw", "BGRA"
    )
    out = Path(__file__).resolve().parents[1] / "assets" / "reel.png"
    im.crop((0, 0, WIDTH, 408 * SCALE)).resize(
        (1600, 340), Image.Resampling.LANCZOS
    ).convert("RGB").save(out, optimize=True)


if __name__ == "__main__":
    if "--poster" in sys.argv:
        poster()
    elif "--preview" in sys.argv:
        times = [
            2,
            5.2,
            9,
            12.8,
            16,
            23,
            28.45,
            31.3,
            34,
            38.6,
            40.5,
            43.55,
            48.2,
            51,
            55,
        ]
        page = Image.new("RGB", (1536, 288 * ((len(times) + 2) // 3)))
        for j, t in enumerate(times):
            im = Image.frombytes(
                "RGBA", (1920, 1080), render(round(t * FPS)), "raw", "BGRA"
            )
            page.paste(im.resize((512, 288)), (j % 3 * 512, j // 3 * 288))
        page.save("/tmp/film-preview.jpg", quality=95)
    else:
        dst = sys.argv[1] if len(sys.argv) > 1 else "/tmp/arterial-4k.mp4"
        cmd = [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pixel_format",
            "bgra",
            "-video_size",
            f"{WIDTH}x{HEIGHT}",
            "-framerate",
            str(FPS),
            "-i",
            "-",
            "-an",
            "-vf",
            "scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,setsar=1",
            "-colorspace",
            "bt709",
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            "libx264",
            "-crf",
            "14",
            "-preset",
            "veryfast",
            "-movflags",
            "+faststart",
            dst,
        ]
        with subprocess.Popen(cmd, stdin=subprocess.PIPE) as enc:
            for i in range(DURATION * FPS):
                enc.stdin.write(render(i))
        if enc.returncode:
            raise SystemExit(enc.returncode)
