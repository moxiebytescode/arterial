# /// script
# requires-python = ">=3.11"
# dependencies = ["skia-python==144.1", "imageio-ffmpeg==0.8.2", "fonttools==4.69.1", "pillow>=11"]
# ///
"""Generate the README illustration with uv run film/hero.py."""

import itertools
from math import cos, sin
from pathlib import Path

import skia as s
from render import display as ANTON
from render import mono as PLEX

OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "arterial.svg"
W, H = 800, 752
RED, INK, ROSE, BG = "#dc1f3a", "#f1eeea", "#ff8088", "#090909"


def svg(p):
    def n(v):
        return f"{v:.1f}".removesuffix(".0")

    o = ""
    for v, pts in p:
        name = str(v).split(".")[-1]
        c = {
            "kMove_Verb": "M",
            "kLine_Verb": "L",
            "kQuad_Verb": "Q",
            "kCubic_Verb": "C",
            "kClose_Verb": "Z",
        }.get(name)
        if c is None:
            break
        if c != "Z":
            o += c + " ".join(
                n(q) for u in pts[0 if c == "M" else 1 :] for q in (u.x(), u.y())
            )
        else:
            o += "Z"
    return o


def text(st, cx, base, size, fill, face=PLEX, track=0):
    f = s.Font(face, size)
    f.setSubpixel(True)
    f.setHinting(s.FontHinting.kNone)
    out = s.Path()
    x = 0
    for ch in st:
        g = f.unicharToGlyph(ord(ch))
        assert g, ch
        p = f.getPath(g)
        if p and not p.isEmpty():
            p.offset(x, 0)
            out.addPath(p)
        x += f.measureText(ch) + track
    b = out.computeTightBounds()
    out.offset(cx - (b.left() + b.right()) / 2, base)  # optical centring
    b = out.computeTightBounds()
    print(f"{st:46} x {b.left():.0f}-{b.right():.0f}")
    assert b.left() >= 36 and b.right() <= W - 36
    return f'<path fill="{fill}" d="{svg(out)}"/>'


def waves(t=0.47, n=44, k=W / 1920):
    o = []
    phase = t * 0.92 + 0.4

    def y(x, f):
        v = (x - 960) / 960
        return -34 - 0.8 * (
            (160 + 90 * f) * sin(v * 3.2 + phase + f * 1.4)
            + 175 * (f - 0.5) * cos(v * 2.9 + phase + f * 2.6)
            + 110 * f
        )

    N = 9
    for j in range(n):
        f = j / (n - 1)
        xs = [-20 + 1960 * i / N for i in range(N + 1)]
        h = xs[1] - xs[0]

        def d(x, f=f):
            return (y(x + 1, f) - y(x - 1, f)) / 2

        a = f"M{xs[0] * k:.1f} {y(xs[0], f) * k:.1f}"
        for p, q in itertools.pairwise(xs):
            a += f"C{(p + h / 3) * k:.1f} {(y(p, f) + d(p) * h / 3) * k:.1f} {(q - h / 3) * k:.1f} {(y(q, f) - d(q) * h / 3) * k:.1f} {q * k:.1f} {y(q, f) * k:.1f}"
        o.append(a)
    return (
        f'<path fill="none" stroke="url(#blood)" stroke-width="1.15" d="{"".join(o)}"/>'
    )


L, R = 212, 588


MOTION = """
<style>
  /* The static drawing is complete when motion is disabled or unsupported. */
  .packet, .ping, .intro { opacity: 0 }
  @media (prefers-reduced-motion: no-preference) {
    .intro { animation: introduce 6s linear infinite }
    .direct .packet { animation: direct 6s linear infinite }
    .tor .packet { animation: relayed 6s linear infinite }
    .ping { animation: ping 6s ease-out infinite }
    .direct .receive { animation-delay: 2.04s }
    .tor .send { animation-delay: 2.58s }
    .tor .receive { animation-delay: 5.28s }
  }
  @keyframes introduce {
    0%, 14% { opacity: 1 }
    19%, 100% { opacity: 0 }
  }
  @keyframes direct {
    0%, 4% { transform: translateX(-84px); opacity: 0 }
    7% { transform: translateX(-68px); opacity: 1 }
    13%, 18% { transform: translateX(0); opacity: 1 }
    30% { transform: translateX(68px); opacity: 1 }
    34%, 100% { transform: translateX(84px); opacity: 0 }
  }
  @keyframes relayed {
    0%, 46% { transform: translateX(-84px); opacity: 0 }
    49% { transform: translateX(-68px); opacity: 1 }
    55%, 58% { transform: translateX(-40px); opacity: 1 }
    66%, 69% { transform: translateX(0); opacity: 1 }
    77%, 80% { transform: translateX(40px); opacity: 1 }
    86% { transform: translateX(68px); opacity: 1 }
    90%, 100% { transform: translateX(84px); opacity: 0 }
  }
  @keyframes ping {
    0%, 16%, 100% { opacity: 0 }
    4% { opacity: 1 }
  }
</style>
"""


def route(cx, tor):
    # Absolute coordinates keep the animated glyphs on the same grid as the tabs.
    parts = [f'<g class="{"tor" if tor else "direct"}">']
    parts.append(text("-----------", cx, 421, 24, RED))
    parts.append('<g class="relays">' if tor else '<g class="intro">')
    for offset in (-40, 0, 40):
        parts.append(
            f'<rect x="{cx + offset - 18}" y="398" width="36" height="28" fill="{BG}"/>'
        )
        parts.append(text("(o)", cx + offset, 419, 20, ROSE))
    parts.append("</g>")
    parts.extend(
        [
            '<g class="packet">',
            f'<rect x="{cx - 17}" y="399" width="34" height="26" fill="{RED}" rx="2"/>',
            text(">>", cx, 420, 23, INK),
            "</g>",
        ]
    )
    for offset, phase in [(-117, "send"), (117, "receive")]:
        x = cx + offset
        parts.append(f'<use href="#tab" x="{x}" y="412"/>')
        parts.append(
            f'<rect class="ping {phase}" x="{x - 36}" y="385" width="72" height="54" rx="5" fill="none" stroke="{ROSE}" stroke-width="4"/>'
        )
    return "".join(parts) + "</g>"


b = [
    MOTION,
    waves(),
    '<g transform="translate(0 10)">',
    text("ARTERIAL", 400, 205, 168, RED, ANTON, -1.3),
    text("Browser OS  /  Alpha on main", 400, 252, 32, INK),
    text("Blood → WebAssembly · One HTML file", 400, 290, 24, ROSE),
    text("Each community chooses its route", 400, 358, 24, INK),
    route(L, 0),
    route(R, 1),
    text("STANDARD", L, 498, 44, INK, ANTON, 0.6),
    text("TOR", R, 498, 44, INK, ANTON, 0.6),
    text("Tor can introduce peers", L, 531, 22, INK),
    text("Then direct WebRTC", L, 563, 22, INK),
    text("Tor inside the tab", R, 531, 22, INK),
    text("For the whole session", R, 563, 22, INK),
    text("or", 400, 420, 24, ROSE),
    text("More routes planned", 400, 614, 24, ROSE),
    '<path d="M48 640H752" stroke="#4a3034" stroke-width="2"/>',
    text("Post-quantum message encryption by default", 400, 677, 26, INK),
    text("ML-KEM-768 + X25519", 400, 710, 24, ROSE),
    "</g>",
]
artwork = (
    f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="title desc">
<title id="title">Arterial. An experimental browser OS. Alpha on main.</title>
<desc id="desc">Written in Blood, compiled to WebAssembly and shipped as one HTML file. Each community chooses its route: Standard can introduce devices via a temporary onion service before switching to direct WebRTC. Tor communities use in-tab Tor for the entire session. More routes are planned. Messages use experimental hybrid post-quantum encryption by default, combining ML-KEM-768 and X25519.</desc>
<defs>
<linearGradient id="blood" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="{W}" y2="0"><stop stop-color="#8a1023"/><stop offset=".25" stop-color="{RED}"/><stop offset=".5" stop-color="#ff5960"/><stop offset=".75" stop-color="#dc1f3a"/><stop offset="1" stop-color="#8a1023"/></linearGradient>
<g id="tab" stroke="{INK}" stroke-width="3" stroke-linejoin="round">
<rect x="-36" y="-27" width="72" height="54" rx="5" fill="#171313"/>
<path d="M-35-12H35" stroke-width="2"/>
<path d="M-28-19H-9" stroke="{RED}" stroke-width="4"/>
<path d="M-18-3L-8 6L-18 15M-3 15H13" fill="none" stroke-width="3"/></g>
</defs>
<rect width="{W}" height="{H}" fill="{BG}"/>
'''
    + "\n".join(b)
    + "\n</svg>\n"
)

OUTPUT.write_text(artwork)
OUTPUT.with_name("arterial-still.svg").write_text(
    artwork.replace(MOTION, "<style>.packet,.ping,.intro {display:none}</style>")
)
