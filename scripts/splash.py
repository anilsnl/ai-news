# Renders the iOS launch images (apple-touch-startup-image) into public/splash/v2/.
# Usage: python3 scripts/splash.py  (needs Pillow and the Inter font).
# The size list is read from src/splash.js (SPLASH), which render.js also uses for the <link> tags.
# The design: the app icon, large, over a soft blue glow, with the "AI Haber" wordmark under it,
# so the launch screen is clearly visible and not mistaken for a blank black screen.
import math, re, pathlib
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'splash' / 'v2'
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf'
BG = (10, 12, 17)

src = (ROOT / 'src' / 'splash.js').read_text()
SPLASH = [tuple(map(int, m)) for m in re.findall(r'\[(\d+),\s*(\d+),\s*(\d+)\]', src)]


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def grad_color(t):
    # #9a86ff -> #5aa8ff -> #3de0d0, the icon's own gradient
    c0, c1, c2 = (0x9a, 0x86, 0xff), (0x5a, 0xa8, 0xff), (0x3d, 0xe0, 0xd0)
    return lerp(c0, c1, t / 0.5) if t < 0.5 else lerp(c1, c2, (t - 0.5) / 0.5)


def quad(p0, p1, p2, n=24):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in (i / n for i in range(n + 1))]


def icon(size):
    """Draws public/favicon.svg (64x64 units) at `size` px, with 4x supersampling."""
    S = size * 4
    k = S / 64
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=15 * k, fill=(13, 16, 32, 255))
    border = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(border).rounded_rectangle([0.75 * k, 0.75 * k, S - 0.75 * k, S - 0.75 * k], radius=14.3 * k,
                                             outline=(255, 255, 255, 31), width=max(1, round(1.5 * k)))
    img = Image.alpha_composite(img, border)
    # Mask of the star and the two arcs, coloured with the diagonal gradient.
    mask = Image.new('L', (S, S), 0)
    m = ImageDraw.Draw(mask)
    pts = (quad((25, 25), (27.4, 36.6), (39, 39)) + quad((39, 39), (27.4, 41.4), (25, 53))
           + quad((25, 53), (22.6, 41.4), (11, 39)) + quad((11, 39), (22.6, 36.6), (25, 25)))
    m.polygon([(x * k, y * k) for x, y in pts], fill=255)
    cx, cy, w = 25 * k, 39 * k, 4.6 * k
    for r in (20, 28):
        R = r * k
        m.arc([cx - R - w / 2, cy - R - w / 2, cx + R + w / 2, cy + R + w / 2], -80, 10, fill=255, width=round(w))
        for a in (-80, 10):
            x, y = cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))
            m.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=255)
    # Gradient axis from (10,54) to (54,10), drawn at 256 px and scaled up (it is linear).
    G = 256
    grad = Image.new('RGBA', (G, G))
    gp = grad.load()
    for y in range(G):
        for x in range(G):
            u, v = x * 64 / G, y * 64 / G
            t = ((u - 10) * 44 + (v - 54) * -44) / (2 * 44 * 44)
            gp[x, y] = grad_color(min(1, max(0, t))) + (255,)
    grad = grad.resize((S, S), Image.BILINEAR)
    img.paste(grad, (0, 0), mask)
    return img.resize((size, size), Image.LANCZOS)


def splash(W, H, ico_cache):
    short = min(W, H)
    size = round(short * (0.34 if H > W else 0.26))
    if size not in ico_cache:
        ico_cache[size] = icon(size)
    ico = ico_cache[size]
    font_px = round(size * 0.30)
    font = ImageFont.truetype(FONT, font_px)
    gap = round(size * 0.20)
    text = 'AI Haber'
    tb = ImageDraw.Draw(Image.new('L', (1, 1))).textbbox((0, 0), text, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    block = size + gap + th
    top = round((H - block) / 2)
    x = round((W - size) / 2)

    # Background: base colour plus a soft blue-violet glow behind the icon (small, blurred, then scaled up).
    s = 8
    small = Image.new('RGB', (max(1, W // s), max(1, H // s)), BG)
    g = Image.new('RGBA', small.size, (0, 0, 0, 0))
    gc = ((x + size / 2) / s, (top + size / 2) / s)
    gr = size * 1.15 / s
    ImageDraw.Draw(g).ellipse([gc[0] - gr, gc[1] - gr, gc[0] + gr, gc[1] + gr], fill=(70, 90, 220, 100))
    g = g.filter(ImageFilter.GaussianBlur(gr * 0.6))
    small = Image.alpha_composite(small.convert('RGBA'), g)
    bg = small.resize((W, H), Image.BICUBIC)

    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([x, top + size * 0.04, x + size, top + size * 1.04],
                                             radius=size * 15 / 64, fill=(0, 0, 0, 110))
    bg = Image.alpha_composite(bg, shadow.filter(ImageFilter.GaussianBlur(size * 0.06)))
    bg.alpha_composite(ico, (x, top))
    d = ImageDraw.Draw(bg)
    d.text(((W - tw) / 2 - tb[0], top + size + gap - tb[1]), text, font=font, fill=(236, 240, 250, 255))
    # 256-colour palette with dithering keeps the files small without visible banding.
    return bg.convert('RGB').quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)


OUT.mkdir(parents=True, exist_ok=True)
cache = {}
for w, h, dpr in SPLASH:
    for landscape in (False, True):
        W, H = ((h, w) if landscape else (w, h))
        W, H = W * dpr, H * dpr
        splash(W, H, cache).save(OUT / f'{W}x{H}.png', optimize=True)
print('done', len(SPLASH) * 2)
