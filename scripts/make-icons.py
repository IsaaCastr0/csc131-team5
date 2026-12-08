#!/usr/bin/env python3
"""Make the app icons from Lacey's vector paths (the same frame the app draws).

  python3 scripts/make-icons.py            # writes assets/icon.png, android-icon-*.png, favicon.png

Source: frame(0, POSE_T, DEFAULT_CFG) from src/onboarding/lace/timeline.ts: the wink pose
from src/ui/lacey.tsx (mood 'wink'), with its ground shadow, same art as the old icon.
Never touches the splash images: launch.tsx needs those exactly as they are.

Needs: node + the repo's typescript (to run the .ts), rsvg-convert, Python Pillow + numpy.
"""
import io
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets')
LACE = os.path.join(ROOT, 'src', 'onboarding', 'lace')

INK = '#0B0B0C'
SHADOW = '#E2E2E6'  # theme fill2, as in lacey.tsx
SHADOW_ELLIPSE = (201, 620, 78, 8)  # cx, cy, rx, ry, lacey.tsx

POSE_T = 1.30  # the held wink-and-wave; matched the old icon's silhouette (IoU 0.998)
IOS_WIDTH = 0.80     # Lacey's ink width as a share of the 1024 iOS icon
IOS_LIFT = 0.01      # optical: sit a hair above the true middle
ANDROID_R = 33 / 108  # 66dp safe-zone circle on the 108dp adaptive canvas (radius, share of width)
ANDROID_PAD = 0.985   # keep a sliver inside the circle for antialiasing

DUMP_JS = r"""
import { registerHooks, createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const dir = process.argv[2];
const ts = createRequire(dir + '/')('typescript');
registerHooks({
  resolve(spec, ctx, next) { if (spec.startsWith('.') && !/\.\w+$/.test(spec)) spec += '.ts'; return next(spec, ctx); },
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    const src = readFileSync(fileURLToPath(url), 'utf8');
    const out = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
    return { format: 'module', source: out, shortCircuit: true };
  },
});
const tl = await import(pathToFileURL(dir + '/timeline.ts').href);
const sc = await import(pathToFileURL(dir + '/scenes.ts').href);
const f = tl.frame(0, Number(process.argv[3]), tl.DEFAULT_CFG);
console.log(JSON.stringify({ d: f.d, k: f.k, styles: sc.charStyles(0) }));
"""


def lacey_frame(t=POSE_T):
    out = subprocess.run(['node', '--input-type=module', '-', LACE, str(t)], input=DUMP_JS, text=True,
                         capture_output=True, cwd=ROOT, check=True)
    return json.loads(out.stdout)


def layers_svg(fr, ink=INK, paper='#FFFFFF', shadow=True):
    parts = []
    if shadow:
        cx, cy, rx, ry = SHADOW_ELLIPSE
        parts.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{SHADOW}"/>')
    col = lambda c: ink if c == INK else paper if c == '#FFFFFF' else c
    for d, (fill, stroke, w) in zip(fr['d'], fr['styles']):
        parts.append(f'<path d="{d}" fill="{col(fill)}" stroke="{col(stroke)}" stroke-width="{w * fr["k"]}" '
                     'stroke-linecap="round" stroke-linejoin="round"/>')
    return ''.join(parts)


def render(body, size, cx, cy, scale, bg=None):
    """Render with Lacey point (cx, cy) at the canvas center, `scale` px per point."""
    vw = size / scale
    vb = f'{cx - vw / 2} {cy - vw / 2} {vw} {vw}'
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="{vb}">'
    if bg:
        svg += f'<rect x="-10000" y="-10000" width="20000" height="20000" fill="{bg}"/>'
    svg += body + '</svg>'
    png = subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size)], input=svg.encode(),
                         capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')


def measure(fr):
    """Ink bbox, ink centroid and shadow-inclusive bbox, in Lacey points; plus ink+shadow points."""
    S, cx, cy, size = 8, 201, 520, 4096  # 8 px per point, a 512-point view around her
    im = np.array(render(layers_svg(fr, shadow=True), size, cx, cy, S))
    a = im[..., 3] > 8
    # features (white) count as body mass for the centroid and the circle fit
    filled = render(layers_svg(fr, paper=INK, shadow=False), size, cx, cy, S)
    body = np.array(filled)[..., 3] > 8
    to_pt = lambda xs, ys: ((xs + 0.5) / S + cx - size / S / 2, (ys + 0.5) / S + cy - size / S / 2)
    ys, xs = np.where(body)
    assert xs.min() > 0 and ys.min() > 0 and xs.max() < size - 1 and ys.max() < size - 1, 'render clipped'
    bx0, by0 = to_pt(xs.min(), ys.min())
    bx1, by1 = to_pt(xs.max() + 1, ys.max() + 1)
    px, py = to_pt(xs, ys)
    cxm, cym = px.mean(), py.mean()
    ys2, xs2 = np.where(a)
    ax, ay = to_pt(xs2, ys2)
    return dict(ink=(bx0, by0, bx1, by1), centroid=(cxm, cym),
                all=(ax.min(), ay.min(), ax.max(), ay.max()), pts=(ax, ay))


def optical_center(m):
    """Halfway between the bbox middle (ink + shadow) and the body's centroid."""
    x0, y0, x1, y1 = m['all']
    return ((x0 + x1) / 2 + m['centroid'][0]) / 2, ((y0 + y1) / 2 + m['centroid'][1]) / 2


def main():
    fr = lacey_frame()
    m = measure(fr)
    ocx, ocy = optical_center(m)
    ink_w = m['ink'][2] - m['ink'][0]

    # iOS: 1024, opaque white, no alpha, no corners
    s_ios = IOS_WIDTH * 1024 / ink_w
    lift = IOS_LIFT * 1024 / s_ios
    ios = render(layers_svg(fr), 1024, ocx, ocy + lift, s_ios, bg='#FFFFFF').convert('RGB')
    ios.save(os.path.join(ASSETS, 'icon.png'), optimize=True)

    # Android adaptive: largest scale that keeps every drawn pixel inside the 66dp circle
    ax, ay = m['pts']
    rmax = np.sqrt((ax - ocx) ** 2 + (ay - ocy) ** 2).max()
    s_and = ANDROID_PAD * ANDROID_R * 1024 / rmax
    fg = render(layers_svg(fr), 1024, ocx, ocy, s_and)
    fg.save(os.path.join(ASSETS, 'android-icon-foreground.png'), optimize=True)
    # android-icon-background.png stays as is: plain white 1024 (backgroundColor in app.json too)

    # Monochrome: ink only (no shadow), the white face cut out as holes
    mono = np.array(render(layers_svg(fr, ink='#000000', paper='#FFFFFF', shadow=False), 1024, ocx, ocy, s_and, bg='#FFFFFF'))
    alpha = 255 - mono[..., :3].astype(int).mean(2).round().astype(np.uint8)
    out = np.zeros((1024, 1024, 4), np.uint8)
    out[..., 3] = alpha
    Image.fromarray(out, 'RGBA').save(os.path.join(ASSETS, 'android-icon-monochrome.png'), optimize=True)

    # Web favicon: the iOS layout, drawn straight at 48
    render(layers_svg(fr), 48, ocx, ocy + lift, s_ios * 48 / 1024, bg='#FFFFFF').convert('RGB').save(
        os.path.join(ASSETS, 'favicon.png'), optimize=True)

    print(f'ink width: iOS {ink_w * s_ios / 1024:.1%}, Android {ink_w * s_and / 1024:.1%} of the canvas')


if __name__ == '__main__':
    sys.exit(main())
