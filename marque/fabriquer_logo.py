"""Dessine le logo de Sabi Pass Pass et en tire toutes les icônes.

Deux personnages se passent la balle, et leur étreinte dessine un S. Sous 40 pixels, les yeux
disparaissent et la balle grossit : le S reste net jusque dans la barre des tâches.
"""
import io
import math
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ICI = Path(__file__).resolve().parent
PROJET = ICI.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def point(cx, cy, r, angle):
    a = math.radians(angle)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def crochet(cy, r, debut, fin):
    (x0, y0), (x1, y1) = point(256, cy, r, debut), point(256, cy, r, fin)
    return f"M{x0:.1f} {y0:.1f}A{r} {r} 0 {int((debut - fin) % 360 > 180)} 0 {x1:.1f} {y1:.1f}"


def signe(petit=False):
    r, w, b, trou, debut = (87, 84, 60, 66, -20) if petit else (83, 94, 50, 70, -20)
    haut, bas = crochet(256 - r, r, debut, 90 + trou), crochet(256 + r, r, debut + 180, 270 + trou)
    yeux = ""
    if not petit:
        x, y = point(256, 256 - r, r, -66)
        for ox, oy, sens in ((x, y, 1), (512 - x, 512 - y, -1)):
            yeux += "".join(f'<rect x="{ox + d - 8 - 3 * sens:.1f}" y="{oy - 17:.1f}" width="16" height="35" rx="8"/>' for d in (-17, 17))
    return f'''<g fill="none" stroke-linecap="round" stroke-width="{w}"><path d="{haut}" stroke="url(#bleu)"/><path d="{bas}" stroke="url(#corail)"/></g>
<circle cx="256" cy="256" r="{b + 11}" fill="#1f1a4c"/><circle cx="256" cy="256" r="{b}" fill="url(#balle)"/><g fill="#17143a">{yeux}</g>'''


ENCRES = '''<linearGradient id="nuit" x2="0" y2="1"><stop stop-color="#352e80"/><stop offset="1" stop-color="#14112f"/></linearGradient>
<linearGradient id="bleu" gradientUnits="userSpaceOnUse" x1="160" y1="60" x2="340" y2="260"><stop stop-color="#bcc6ff"/><stop offset="1" stop-color="#7d8efb"/></linearGradient>
<linearGradient id="corail" gradientUnits="userSpaceOnUse" x1="170" y1="260" x2="350" y2="450"><stop stop-color="#ffb799"/><stop offset="1" stop-color="#ff8159"/></linearGradient>
<radialGradient id="balle" cx=".36" cy=".28" r=".8"><stop stop-color="#fff0b8"/><stop offset=".45" stop-color="#ffcd45"/><stop offset="1" stop-color="#f2a30f"/></radialGradient>'''


def svg(petit=False, coins=116, fond=True):
    carre = f'<rect width="512" height="512" rx="{coins}" fill="url(#nuit)"/>' if fond else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Sabi Pass Pass</title><defs>{ENCRES}</defs>{carre}{signe(petit)}</svg>\n'


def peindre(source, cote):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        page, image = Path(d, "p.html"), Path(d, "i.png")
        page.write_text(f'<style>*{{margin:0}}svg{{display:block;width:{cote}px;height:{cote}px}}</style>{source}', "utf-8")
        subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={d}\\profil", "--default-background-color=00000000",
                        f"--screenshot={image}", f"--window-size={cote},{cote}", page.as_uri()], check=True, capture_output=True, timeout=60)
        return Image.open(io.BytesIO(image.read_bytes())).convert("RGBA")


def main():
    (ICI / "logo.svg").write_text(svg(), "utf-8")
    (ICI / "logo-petit.svg").write_text(svg(petit=True), "utf-8")
    (ICI / "logo-sans-fond.svg").write_text(svg(fond=False), "utf-8")
    grand, petit, plein = peindre(svg(), 1024), peindre(svg(petit=True), 1024), peindre(svg(coins=0), 1024)
    reduire = lambda im, c: im.resize((c, c), Image.LANCZOS)
    reduire(grand, 512).save(ICI / "logo-512.png", optimize=True)
    # iOS arrondit lui-même les coins : l'icône de l'écran d'accueil doit être pleine.
    reduire(plein, 180).convert("RGB").save(PROJET / "ecrans" / "icone-180.png", optimize=True)
    reduire(plein, 512).convert("RGB").save(PROJET / "ecrans" / "icone-512.png", optimize=True)
    tailles = [16, 20, 24, 32, 40, 48, 64, 128, 256]
    images = [reduire(petit if c < 40 else grand, c) for c in tailles]
    images[-1].save(PROJET / "sabi-pass-pass.ico", sizes=[(c, c) for c in tailles], append_images=images[:-1])
    if "--planche" in sys.argv:
        planche = Image.new("RGB", (900, 340), "white")
        x = 20
        for c in (300, 180, 96, 48, 32, 24, 16):
            im = reduire(petit if c < 40 else grand, c)
            planche.paste(im, (x, 20), im)
            x += c + 22
        planche.save(sys.argv[-1])


if __name__ == "__main__":
    main()
