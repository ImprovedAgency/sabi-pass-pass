"""L'envoi automatique : dans un dossier choisi sur ce PC, chaque vidéo ou photo terminée part vers les téléphones.

Le plus délicat est de savoir qu'un logiciel a fini d'écrire. On attend que le fichier ne change plus, que personne ne
l'ait ouvert en écriture, qu'aucun brouillon du même nom ne bouge à côté, et que la vidéo se lise. Ce qui était déjà là
quand on a choisi le dossier ne part pas ; ce qui y est arrivé pendant que l'appli était fermée part à son réveil.
"""
import asyncio
import ctypes
import json
import os
import stat
import time
from ctypes import wintypes
from pathlib import Path

from medias import lire_fiche, sorte_de
from outils import BRUTES, IMAGES, VIDEOS, ecrire, journal

CALME = float(os.environ.get("SPP_CALME", 4))  # secondes sans changement avant de croire le fichier fini
PATIENCE = float(os.environ.get("SPP_PATIENCE", 180))  # au-delà, une vidéo fermée mais toujours illisible est abandonnée
# Un brouillon, un fichier caché, ou un fichier resté en ligne : le lire le ferait télécharger.
ECARTES = stat.FILE_ATTRIBUTE_HIDDEN | stat.FILE_ATTRIBUTE_SYSTEM | stat.FILE_ATTRIBUTE_TEMPORARY | stat.FILE_ATTRIBUTE_OFFLINE | 0x400000
ACCEPTES = (IMAGES | VIDEOS) - BRUTES


def regarder(dossier, vus={}):
    """Les photos et vidéos du dossier : nom -> [taille, date]."""
    ici = {}
    with os.scandir(dossier) as liste:
        for e in liste:
            if Path(e.name).suffix.lower() in ACCEPTES and not e.name.startswith((".", "~")) and e.is_file():
                s = e.stat()
                if not s.st_file_attributes & ECARTES:
                    ici[e.name] = [s.st_size, s.st_mtime_ns]
                    if vus.get(e.name) != ici[e.name]:  # tant qu'un fichier est ouvert, Windows liste sa taille d'avant : on la demande au fichier
                        s = os.stat(e.path)
                        ici[e.name] = [s.st_size, s.st_mtime_ns]
    return ici


def libre(chemin):
    """Vrai si aucun programme n'a ce fichier ouvert en écriture. Lire pendant ce temps reste permis aux autres."""
    k = ctypes.WinDLL("kernel32")
    k.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    k.CreateFileW.restype = ctypes.c_void_p
    poignee = k.CreateFileW(str(chemin), 0x80000000, 1, None, 3, 0, None)
    if poignee == ctypes.c_void_p(-1).value:
        return False
    k.CloseHandle(ctypes.c_void_p(poignee))
    return True


def fini(chemin):
    """« oui », « ouvert » si un programme écrit encore, « illisible » si la vidéo n'est pas complète."""
    if not libre(chemin):
        return "ouvert"
    if not chemin.stat().st_size:
        return "illisible"
    return "oui" if sorte_de(chemin.name) != "video" or lire_fiche(chemin) else "illisible"


def proposer(connus, exclus):
    """Jusqu'à trois dossiers où des vidéos sont apparues récemment, le plus actif en tête."""
    maison = Path.home()
    pistes = [*connus, maison / "Videos", maison / "Desktop"]
    try:
        pistes += [d for d in (maison / "Videos").iterdir() if d.is_dir()][:40]
    except OSError:
        pass
    trouves = {}
    for d in dict.fromkeys(pistes):
        try:
            dates = [date for nom, (_, date) in regarder(d).items() if sorte_de(nom) == "video"]
        except OSError:
            continue
        # Pas les téléchargements : chaque image prise sur le Web partirait aussi.
        if dates and d != maison / "Downloads" and not any(d == x or x in d.parents for x in exclus):
            trouves[str(d)] = max(dates)
    return [{"chemin": d, "nom": Path(d).name or d} for d in sorted(trouves, key=trouves.get, reverse=True)[:3]]


class Exports:
    # envoyer(chemins) : fait partir ces fichiers ; rend faux si personne ne peut les recevoir pour l'instant.
    def __init__(self, etat, donnees, envoyer):
        self.etat, self.fichier, self.envoyer = etat, donnees / "exports.json", envoyer
        self.vus, self.attente = {}, {}  # nom -> [taille, date] ; nom -> {signe, depuis, bouge}
        self.absent, self.finissent = False, []
        try:
            lu = json.loads(self.fichier.read_text("utf-8"))
            if self.reglage and lu["dossier"] == self.reglage["dossier"]:
                self.vus = lu["vus"]
        except (OSError, ValueError, KeyError):
            pass

    @property
    def reglage(self):
        return self.etat.reglages.get("exports")

    def garder(self):
        ecrire(self.fichier, json.dumps({"dossier": self.reglage["dossier"], "vus": self.vus}, ensure_ascii=False))

    async def choisir(self, dossier):
        """Surveille ce dossier. Ce qui s'y trouve déjà ne part pas."""
        self.vus = await asyncio.to_thread(regarder, dossier)
        self.attente, self.absent, self.finissent = {}, False, []
        self.etat.reglages["exports"] = {"dossier": str(dossier), "pour": (self.reglage or {}).get("pour", [])}
        self.garder()

    def arreter(self):
        self.etat.reglages["exports"] = None
        self.vus, self.attente, self.absent, self.finissent = {}, {}, False, []
        self.fichier.unlink(missing_ok=True)

    def decrire(self):
        r = self.reglage
        return r and {"dossier": r["dossier"], "nom": Path(r["dossier"]).name or r["dossier"], "pour": r["pour"], "absent": self.absent, "finissent": self.finissent}

    def _rapprocher(self, ici):
        """Oublie les fichiers partis du dossier, et reconnaît celui qui a seulement changé de nom."""
        partis = [n for n in self.vus if n not in ici]
        for nom in [n for n in ici if n not in self.vus]:
            ancien = next((a for a in partis if self.vus[a] == ici[nom]), None)
            if ancien:
                partis.remove(ancien)
                self.vus[nom] = self.vus.pop(ancien)
        for n in partis:
            del self.vus[n]
        self.attente = {n: a for n, a in self.attente.items() if n in ici}

    async def tour(self):
        """Un regard dans le dossier. Rend les noms partis."""
        reglage, maintenant = self.reglage, time.monotonic()
        if not reglage:
            return []
        try:
            ici = await asyncio.to_thread(regarder, reglage["dossier"], self.vus)
        except OSError:  # disque débranché : on se souvient de tout, et on reprendra
            self.absent, self.attente, self.finissent = True, {}, []
            return []
        if self.reglage is not reglage:
            return []
        avant, self.absent = json.dumps(self.vus), False
        self._rapprocher(ici)
        for nom, signe in ici.items():
            if self.vus.get(nom) == signe:
                self.attente.pop(nom, None)
            elif (a := self.attente.get(nom)) is None or a["signe"] != signe:
                self.attente[nom] = {"signe": signe, "depuis": maintenant, "bouge": a is not None}
        remuants = {Path(n).stem for n, a in self.attente.items() if maintenant - a["depuis"] < CALME}
        prets = []
        for nom, a in list(self.attente.items()):
            if Path(nom).stem in remuants:
                continue
            try:
                verdict = await asyncio.to_thread(fini, Path(reglage["dossier"]) / nom)
            except OSError:  # parti entre-temps
                continue
            if verdict == "oui":
                prets.append(nom)
            elif verdict == "ouvert":
                a["bouge"] = True
            elif maintenant - a["depuis"] > PATIENCE:
                journal.info("envoi automatique : une vidéo illisible est laissée de côté")
                self.vus[nom] = a["signe"]
                del self.attente[nom]
        if self.reglage is not reglage:
            return []
        if prets and self.envoyer([Path(reglage["dossier"]) / n for n in prets]):
            for n in prets:
                self.vus[n] = self.attente.pop(n)["signe"]
        else:
            prets = []
        self.finissent = sorted(n for n, a in self.attente.items() if a["bouge"])
        if json.dumps(self.vus) != avant:
            self.garder()
        return prets
