"""Ce qu'on lit dans une photo, une vidéo ou un son : un aperçu, et la fiche technique d'une vidéo.

Ces fichiers viennent parfois d'inconnus : tout échec de lecture veut seulement dire « pas d'aperçu ».
"""
import array
import asyncio
import io
from pathlib import Path

from aiohttp import web

from outils import BRUTES, IMAGES, SONS, VIDEOS, journal

FOND, BARRE = (42, 36, 104), (255, 201, 60)
TETE_BRUTE = 24 * 1024 * 1024  # l'aperçu d'une photo brute se trouve au début du fichier
SECONDES = 120  # au-delà, le dessin d'un son n'en dirait pas plus
_vignettes = {}


def sorte_de(nom):
    ext = Path(nom).suffix.lower()
    return "image" if ext in IMAGES | BRUTES else "video" if ext in VIDEOS else "son" if ext in SONS else None


# ---------------------------------------------------------------- la fiche d'une vidéo

def lire_fiche(chemin):
    """Définition, images par seconde, format et durée, tels qu'ils sont écrits dans le fichier. None s'il est illisible ou inachevé."""
    try:
        import av
        with av.open(str(chemin)) as film:
            piste = film.streams.video[0]
            c, duree = piste.codec_context, (film.duration or 0) / 1e6
            if not c.width or duree <= 0:
                return None
            # 16 et 18 : les deux courbes de lumière du HDR, celle du Dolby Vision et du HDR10, et celle de l'iPhone.
            return {"l": c.width, "h": c.height, "ips": round(float(piste.average_rate or 0), 2), "format": c.codec.canonical_name,
                    "hdr": c.color_trc in (16, 18), "duree": round(duree, 1)}
    except Exception as e:
        journal.info("vidéo illisible (%s)", type(e).__name__)
        return None


# ---------------------------------------------------------------- les aperçus

def _image_de_video(chemin):
    import av
    with av.open(str(chemin)) as film:
        piste = film.streams.video[0]
        piste.thread_type = "AUTO"
        film.seek(min(1_000_000, (film.duration or 0) // 2))  # en microsecondes : la toute première image est souvent noire
        trame = next(film.decode(piste))
        return trame.to_image().rotate(trame.rotation, expand=True)  # un téléphone filme couché et note le sens à part


def _image_de_brute(chemin):
    """Une photo brute contient déjà une ou plusieurs images JPEG : on prend la plus grande."""
    from PIL import Image, ImageOps
    with open(chemin, "rb") as f:
        tete = f.read(TETE_BRUTE)
    trouvees, i = [], tete.find(b"\xff\xd8\xff")
    while i >= 0 and len(trouvees) < 12:
        try:
            with Image.open(io.BytesIO(tete[i:])) as im:
                if im.format == "JPEG" and im.mode in ("RGB", "L"):
                    trouvees.append((im.width * im.height, i))
        except Exception:  # ces trois octets se rencontrent aussi par hasard
            pass
        i = tete.find(b"\xff\xd8\xff", i + 3)
    for _, i in sorted(trouvees, reverse=True):
        try:
            im = Image.open(io.BytesIO(tete[i:]))
            im.load()
            return ImageOps.exif_transpose(im).convert("RGB")
        except Exception:
            continue
    raise ValueError("pas d'aperçu dans cette photo brute")


def _image_de_son(chemin, cote):
    """Le dessin de ses hauts et de ses bas."""
    import av
    from PIL import Image, ImageDraw
    pcm, n = array.array("h"), 26
    with av.open(str(chemin)) as son:
        conv = av.AudioResampler(format="s16", layout="mono", rate=8000)
        for trame in son.decode(son.streams.audio[0]):
            for t in conv.resample(trame):
                pcm.frombytes(bytes(t.planes[0])[:t.samples * 2])
            if len(pcm) > 8000 * SECONDES:
                break
    if len(pcm) < n:
        raise ValueError("son vide")
    pas = len(pcm) // n
    hauts = [max(max(p), -min(p)) for p in (pcm[i * pas:(i + 1) * pas] for i in range(n))]
    plus = max(hauts) or 1
    grand = cote * 2  # dessiné en double puis réduit : des bords doux
    im = Image.new("RGB", (grand, grand), FOND)
    trait, large = ImageDraw.Draw(im), grand * .8 / n
    for i, h in enumerate(hauts):
        x, demi = grand * .1 + (i + .5) * large, max(large * .3, h / plus * grand * .27)
        trait.rounded_rectangle((x - large * .3, grand / 2 - demi, x + large * .3, grand / 2 + demi), large * .3, fill=BARRE)
    return im.resize((cote, cote), Image.LANCZOS)


def _fabriquer_vignette(chemin, cote):
    from PIL import Image, ImageOps
    ext = chemin.suffix.lower()
    if ext in SONS:
        im = _image_de_son(chemin, min(cote, 720))
    elif ext in VIDEOS:
        im = _image_de_video(chemin)
    elif ext in BRUTES:
        im = _image_de_brute(chemin)
    else:
        try:
            import pillow_heif
            pillow_heif.register_heif_opener()
        except ImportError:
            pass
        with Image.open(chemin) as source:
            source.draft("RGB", (cote * 2, cote * 2))
            im = ImageOps.exif_transpose(source).convert("RGB")
    im.thumbnail((cote, cote))
    sortie = io.BytesIO()
    im.convert("RGB").save(sortie, "JPEG", quality=78)
    return sortie.getvalue()


async def vignette(chemin, cote):
    if not sorte_de(chemin.name) or not chemin.is_file():
        raise web.HTTPNotFound()
    cle = (str(chemin), chemin.stat().st_mtime_ns, cote)
    if cle not in _vignettes:
        try:
            donnees = await asyncio.to_thread(_fabriquer_vignette, chemin, cote)
        except Exception as e:  # image abîmée ou format inconnu : l'écran montre l'extension
            journal.info("pas de vignette (%s)", type(e).__name__)
            donnees = None
        if len(_vignettes) > 300:
            _vignettes.clear()
        _vignettes[cle] = donnees
    if _vignettes[cle] is None:
        raise web.HTTPNotFound()
    return web.Response(body=_vignettes[cle], content_type="image/jpeg",
                        headers={"Cache-Control": "private, max-age=86400"})
