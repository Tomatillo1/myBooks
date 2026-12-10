# Génère les icônes et écrans de démarrage iOS de myBooks (HTML -> PNG avec Chromium headless).
# Sur le VPS de Thomas : chrome-local.sh (voir ~/.local/bin). Usage : python3 scripts/build-assets.py
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TMP = ROOT / 'scripts' / '.assets-tmp'
TMP.mkdir(exist_ok=True)
FONT = (ROOT / 'static/fonts/InterVariable.woff2').as_uri()


def mark(size: float) -> str:
    """Trois livres debout sur une étagère, dessinés pour un carré de `size` px."""
    u = size / 100
    return f'''<div style="position:relative;width:{56 * u}px;height:{52 * u}px">
      <div style="position:absolute;left:{3 * u}px;bottom:{4 * u}px;width:{13 * u}px;height:{42 * u}px;background:#5B7A99;border-radius:{1.6 * u}px"></div>
      <div style="position:absolute;left:{18 * u}px;bottom:{4 * u}px;width:{13 * u}px;height:{48 * u}px;background:#E8C77A;border-radius:{1.6 * u}px"></div>
      <div style="position:absolute;left:{33 * u}px;bottom:{4 * u}px;width:{13 * u}px;height:{38 * u}px;background:#5F7F5A;border-radius:{1.6 * u}px;transform:rotate(10deg);transform-origin:bottom left"></div>
      <div style="position:absolute;left:0;right:0;bottom:0;height:{2.6 * u}px;background:#3A4862;border-radius:{1.3 * u}px"></div>
    </div>'''


def shot(html: str, w: int, h: int, out: Path):
    f = TMP / 'page.html'
    f.write_text(f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Inter;src:url({FONT})}}
html,body{{margin:0;width:{w}px;height:{h}px;overflow:hidden;background:#0E1521}}
</style></head><body>{html}</body></html>''')
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['chrome-local.sh', f'--screenshot={out}', f'--window-size={w},{h}', '--force-device-scale-factor=1',
                    '--virtual-time-budget=2000', f.as_uri()], capture_output=True, timeout=60)
    assert out.exists(), out


def icon(size: int, out: Path, pad=1.0):
    inner = size * 0.85 * pad
    shot(f'<div style="width:{size}px;height:{size}px;display:grid;place-items:center">{mark(inner)}</div>', size, size, out)


icon(512, ROOT / 'static/icons/icon-512.png')
icon(192, ROOT / 'static/icons/icon-192.png')
icon(180, ROOT / 'static/icons/apple-touch-icon.png')
icon(512, ROOT / 'static/icons/maskable-512.png', pad=0.7)  # zone sûre des icônes masquables
icon(48, ROOT / 'static/favicon.png', pad=1.25)

app_html = (ROOT / 'src/app.html').read_text()
for name in sorted(set(re.findall(r'/splash/([^"]+)\.png', app_html))):
    m = re.match(r'(\d+)x(\d+)@(\d)x', name)
    w, h, k = (int(x) for x in m.groups())
    W, H = w * k, h * k
    short = min(W, H)
    html = f'''<div style="width:{W}px;height:{H}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{short * 0.05}px">
      {mark(short * 0.3)}
      <div style="font:700 {short * 0.075}px Inter;color:#F2EBDD;letter-spacing:-0.02em">myBooks</div></div>'''
    shot(html, W, H, ROOT / f'static/splash/{name}.png')
    print(name)
for f in TMP.iterdir():
    f.unlink()
TMP.rmdir()
