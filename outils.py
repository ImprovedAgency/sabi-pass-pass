"""Outils communs au serveur et à la boîte à médias : noms de fichiers, place, QR codes."""
import logging
import mimetypes
import os
import re
import shutil
import socket
import time

import qrcode
from aiohttp import web

BLOC = 1024 * 1024  # doit rester égal à BLOC dans iphone.js et boite.js
PAS = 64 * 1024

journal = logging.getLogger("sabi-pass-pass")

for ext, mime in {
    ".heic": "image/heic", ".heif": "image/heif", ".webp": "image/webp", ".avif": "image/avif",
    ".mov": "video/quicktime", ".mp4": "video/mp4", ".m4v": "video/x-m4v", ".m4a": "audio/mp4", ".aac": "audio/aac",
    ".flac": "audio/flac", ".ogg": "audio/ogg", ".opus": "audio/ogg", ".caf": "audio/x-caf", ".qta": "audio/mp4", ".dng": "image/x-adobe-dng",
    ".js": "text/javascript", ".woff2": "font/woff2",
}.items():
    mimetypes.add_type(mime, ext)

IMAGES = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif", ".avif", ".bmp", ".tif", ".tiff"}
HEIC = {".heic", ".heif"}
VIDEOS = {".mp4", ".mov", ".m4v", ".webm"}
BRUTES = {".dng", ".cr2", ".cr3", ".nef", ".arw", ".raf"}  # photos brutes, d'un iPhone Pro ou d'un appareil
SONS = {".m4a", ".mp3", ".wav", ".aac", ".aif", ".aiff", ".flac", ".ogg", ".opus", ".caf", ".amr", ".qta"}
# Seuls ces formats s'affichent dans Safari ; tout le reste part en téléchargement.
AFFICHABLES = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif", ".avif", ".mp4", ".mov", ".m4v"}
NOMS_RESERVES = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}


def nom_propre(nom):
    nom = re.split(r"[\\/]", nom)[-1]
    nom = re.sub(r'[<>:"|?*\x00-\x1f]', "_", nom).strip().rstrip(". ")
    base, ext = os.path.splitext(nom)
    if base.split(".")[0].upper() in NOMS_RESERVES:
        base = "_" + base
    return (base[:150] + ext[:20]) or "fichier"


def nom_libre(dossier, nom):
    base, ext = os.path.splitext(nom)
    essai, n = nom, 2
    while (dossier / essai).exists():
        essai, n = f"{base} ({n}){ext}", n + 1
    return essai


# Un antivirus ou l'aperçu de Windows ouvre parfois un fichier à l'instant où il vient d'être écrit : le déplacer est alors
# refusé, le plus souvent pour quelques dixièmes de seconde.

def _patienter(faire):
    for essai in range(40):
        try:
            return faire()
        except PermissionError:
            if essai == 39:
                raise
            time.sleep(.05)


def poser(source, dossier, nom):
    """Donne à un fichier sa place définitive, sans jamais en remplacer un autre. Rend son chemin."""
    if source.stat().st_dev != dossier.stat().st_dev:  # d'un disque à l'autre, on copie d'abord sous son nom provisoire
        source = Path(shutil.move(source, dossier / source.name))
    return _patienter(lambda: source.rename(dossier / nom_libre(dossier, nom)))


def ecrire(fichier, texte):
    """Remplace un fichier d'un coup : une coupure de courant laisse l'ancien ou le nouveau, jamais une moitié."""
    temporaire = fichier.with_suffix(".tmp")
    temporaire.write_text(texte, "utf-8")
    _patienter(lambda: temporaire.replace(fichier))


def verifier_place(dossier, taille, marge=500):
    try:
        dossier.mkdir(parents=True, exist_ok=True)
        libre = shutil.disk_usage(dossier).free
    except OSError:  # une clé USB retirée, par exemple
        raise web.HTTPInsufficientStorage(text="Le dossier de réception est introuvable sur le PC. Choisis-en un autre dans les réglages.") from None
    if taille > libre - marge * 1024 * 1024:
        raise web.HTTPInsufficientStorage(text="Pas assez de place sur le disque du PC.")


def adresse_box():
    # Aucun paquet n'est envoyé : connect() en UDP choisit seulement la carte réseau active.
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
        except OSError:
            return None


def qr_svg(texte):
    q = qrcode.QRCode(border=0, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(texte)
    q.make(fit=True)
    m = q.get_matrix()
    trace = "".join(f"M{x} {y}h1v1h-1z" for y, l in enumerate(m) for x, plein in enumerate(l) if plein)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(m)} {len(m)}" shape-rendering="crispEdges"><path d="{trace}"/></svg>'
