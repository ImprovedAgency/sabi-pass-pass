"""Sabi Pass Pass : un PC et plusieurs iPhones se passent des fichiers, comme dans une conversation.

Trois portes dans le même processus :
- PORT_PC, sur 127.0.0.1 seulement : la fenêtre affichée sur le PC ;
- PORT_TEL, sur le réseau local : la page ouverte par les iPhones. Chaque adresse y
  contient un code secret, transmis par le QR code, et chaque appareil un identifiant
  à lui, accepté sur le PC (entree.py). Un iPhone ne voit que ce qui lui est adressé
  et ce qu'il a envoyé ;
  La boîte à médias (boite.py) y a aussi son adresse, pour des invités qui ne voient rien d'autre ;
- PORT_SUR : la même page en https, pour les iPhones qui ont installé le certificat de ce
  PC (certificat.py). Safari n'ouvre le menu Partager que là.

Les fichiers voyagent en blocs de 1 Mo, plusieurs à la fois : sur un Wi-Fi qui perd des
paquets, plusieurs connexions vont bien plus vite qu'une seule, et une coupure ne fait
perdre qu'un bloc.
"""
import asyncio
import hashlib
import json
import logging
import mimetypes
import os
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import time
from collections import deque
from pathlib import Path
from urllib.parse import quote, unquote

from aiohttp import BodyPartReader, web

import boite
import certificat
import veille
from boite import BOITE, Boite
from entree import Entree
from exports import Exports, proposer
from medias import lire_fiche, vignette
from outils import (AFFICHABLES, BLOC, HEIC, IMAGES, PAS, VIDEOS, adresse_box, ecrire, journal, nom_propre, poser,
                    qr_svg, verifier_place)

PORT_TEL = int(os.environ.get("SPP_PORT_TEL", 47800))
PORT_PC = int(os.environ.get("SPP_PORT_PC", 47801))
PORT_SUR = int(os.environ.get("SPP_PORT_SUR", 47802))

ICI = Path(__file__).resolve().parent
ECRANS = ICI / "ecrans"
INSTALLE = ICI / "installe.json"  # posé par l'installateur : la conversation est alors rangée à part du programme
DONNEES = Path(os.environ.get("SPP_DONNEES") or (json.loads(INSTALLE.read_text("utf-8"))["donnees"] if INSTALLE.is_file() else ICI / "data"))
ENVOIS = DONNEES / "envois"
FICHIER_ETAT = DONNEES / "etat.json"
RECUS = RECUS_ORIGINE = Path(os.environ.get("SPP_RECUS", Path.home() / "Downloads" / "iPhone"))

MAX_MESSAGES = 300
TIC = 10
TICS_AVANT_ARRET = 18  # 3 minutes sans fenêtre ouverte ni transfert
COULEURS = ("corail", "menthe", "ciel", "rose", "ambre", "violet")
CARACTERES = ("pile", "reveur", "curieux", "timide", "farceur", "grognon", "star", "zen")  # les mêmes que dans ecrans/caractere.js
BALLES = ("basket", "foot", "plage", "super")  # les mêmes que dans ecrans/physique.js
LENT = 1.5e6  # octets/s : en dessous, on propose la liaison directe
SILENCE_SOIR = int(os.environ.get("SPP_SILENCE", 60))  # la copie du soir est finie quand plus rien n'arrive depuis ce délai
RETARD_SOIR = 50 * 3600  # deux soirs sans copie : on le signale
MEMOIRE = 90 * 86400  # une photo déjà copiée est reconnue pendant trois mois
FRAIS = 3 * 86400  # le raccourci « Recevoir du PC » ne remonte pas plus loin

# Un clic ne doit jamais lancer un programme reçu : hors de cette liste, on montre le dossier.
OUVRABLES = IMAGES | VIDEOS | {
    ".mp3", ".m4a", ".wav", ".aac", ".pdf", ".txt", ".csv", ".docx", ".xlsx", ".pptx", ".zip",
}
# Change quand les pages changent : une page ouverte avant une mise à jour se recharge alors d'elle-même.
VERSION = hashlib.sha256(b"".join(p.read_bytes() for p in sorted(ECRANS.glob("*.*")) if p.suffix in (".js", ".css", ".html"))).hexdigest()[:12]


# ---------------------------------------------------------------- état

class Etat:
    def __init__(self):
        ENVOIS.mkdir(parents=True, exist_ok=True)
        RECUS.mkdir(parents=True, exist_ok=True)
        lu = {}
        if FICHIER_ETAT.exists():
            try:
                lu = json.loads(FICHIER_ETAT.read_text("utf-8"))
            except ValueError:
                journal.warning("etat.json illisible, on repart de zéro")
        self.code = lu.get("code") or secrets.token_urlsafe(16)
        self.cle_wifi = lu.get("cle_wifi") or "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(12))
        self.record = lu.get("record", 0)
        self.appareils = lu.get("appareils", {})  # id -> nom, genre, couleur, date de dernière visite
        self.fil = lu.get("fil", [])
        # jpg : convertir les photos HEIC à l'arrivée. rangement : "", "jour" ou "appareil", un sous-dossier pour chacun.
        # fond : rester prêt sans fenêtre, et démarrer avec Windows. exports : le dossier de l'envoi automatique, ou rien.
        # reception : le dossier choisi pour ce qui arrive, ou rien. caractere : celui du PC. balle : laquelle est en jeu.
        self.reglages = {"jpg": False, "rangement": "", "fond": False, "exports": None, "reception": "", "caractere": "grognon", "balle": "basket", **lu.get("reglages", {})}
        self.placer_reception()
        for a in self.appareils.values():
            if a.get("caractere") not in CARACTERES:
                a["caractere"] = self.caractere_libre()
        self.bilan = lu.get("bilan") or self.premier_bilan()
        self.conversions = set()  # fichiers HEIC en train de devenir des JPG
        self.atelier = asyncio.Semaphore(2)  # deux photos à la fois, pour ne pas étouffer le PC
        self.taches = set()  # gardées ici : sinon Python peut les oublier en route
        self.a_mesurer = []  # vidéos dont la fiche reste à lire
        for m in self.fil:
            for f in m.get("fichiers", []):
                if f.get("statut") == "encours":
                    f["statut"] = "echec"

        self.entree = Entree(self, lu, libre="SPP_ENTREE_LIBRE" in os.environ)
        self.deja = {}  # empreinte d'un fichier reçu -> date : la copie du soir ne garde jamais deux fois la même photo
        try:
            self.deja = {e: d for e, d in json.loads((DONNEES / "deja.json").read_text("utf-8")).items() if time.time() - d < MEMOIRE}
        except (OSError, ValueError):
            pass
        self.soirs = {}  # copies du soir en cours : appareil -> {neuves, deja, vu}
        self.depots = {}  # envois de l'iPhone en cours : id -> détails
        self.servis = {}  # envois vers un iPhone : (appareil, id) -> {bloc: octets partis}
        self.lots = {}  # source d'envois en rafale -> (message en cours, instant du dernier)
        self.gestes = deque(maxlen=30)  # petits signes d'un écran à l'autre : (numéro, de, vers, quoi)
        self.n_geste = 0
        self.guides = {}  # appareil -> étape du guide affichée, pour la montrer aussi sur le PC
        self.n_guide = 0
        self.fenetres = 0  # fenêtres ouvertes sur le PC
        self.passages = {}  # (sens, appareil) -> (instant, octets) des 3 dernières secondes
        self.vus = {}  # appareil -> (instant, adresse) du dernier signe de vie
        self.balle = {"chez": "pc", "serie": 0, "depuis": 0.0}
        self.lent_depuis = None
        self.conseil = False
        self.v_fil = self.v_vif = 0
        self.signal = asyncio.Event()
        self.fin = asyncio.Event()
        self.enregistrer()
        for m in self.fil:
            for f in m["fichiers"]:
                if f["statut"] in ("pret", "recu") and "fiche" not in f:
                    self.mesurer(f)

    def premier_bilan(self):
        passes = [f["taille"] for m in self.fil for f in m["fichiers"] if f["statut"] == "recu" or f["chez"]]
        return {"depuis": min([m["date"] for m in self.fil], default=time.time()), "fichiers": len(passes), "octets": sum(passes)}

    def noter_passe(self, taille):
        self.bilan["fichiers"] += 1
        self.bilan["octets"] += taille

    # --- persistance et diffusion

    def enregistrer(self):
        contenu = {"code": self.code, "cle_wifi": self.cle_wifi, "record": self.record,
                   "reglages": self.reglages, "bilan": self.bilan, **self.entree.garder(), "appareils": self.appareils, "fil": self.fil}
        ecrire(FICHIER_ETAT, json.dumps(contenu, ensure_ascii=False, indent=1))

    def _signaler(self):
        self.signal.set()
        self.signal = asyncio.Event()

    def fil_change(self):
        self.enregistrer()
        self.v_fil += 1
        self.v_vif += 1
        self._signaler()

    def faire_signe(self, de, vers, quoi):
        """Un appareil en taquine un autre : rien n'est gardé, l'autre écran le joue s'il est ouvert."""
        if quoi not in ("toc", "coeur"):
            raise web.HTTPBadRequest(text="Geste inconnu.")
        self.n_geste += 1
        self.gestes.append((self.n_geste, de, vers, quoi))
        self._signaler()

    def suivre_guide(self, qui, nom, etape, par):
        if nom not in ("icone", "recevoir", "partager", "raccourci", "soir", "android") or not isinstance(etape, int) or not 0 <= etape < 20:
            self.guides.pop(qui, None)
        else:
            self.n_guide += 1
            self.guides[qui] = {"nom": nom, "etape": etape, "par": par, "n": self.n_guide, "quand": time.time()}
        self.vif_change()

    def guide_de(self, qui):
        g = self.guides.get(qui)
        return g if g and time.time() - g["quand"] < 1800 else None

    def vif_change(self):
        self.v_vif += 1
        self._signaler()

    # --- messages

    def message(self, ident, de, pour=()):
        """Renvoie le message `ident`, créé au besoin. Les fichiers d'un même lot le partagent.

        de : "pc" ou un appareil. pour : les appareils visés, connus au moment de l'envoi. Un
        nouveau venu ne voit donc pas ce qui a été passé aux autres. Vide : personne n'est
        encore venu, et ce sera pour le premier qui arrive.
        """
        m = next((m for m in self.fil if m["id"] == ident), None)
        if m is None:
            m = {"id": ident, "de": de, "pour": list(pour), "date": time.time(), "fichiers": []}
            self.fil.append(m)
            for vieux in self.fil[:-MAX_MESSAGES]:
                self.retirer(vieux)
        elif m["de"] != de or "texte" in m:
            raise web.HTTPConflict(text="Envoi mal formé.")
        return m

    def lot_de(self, source, delai=4):
        """Identifiant de message commun aux envois d'une même source qui se suivent de près."""
        ident, instant = self.lots.get(source, (None, 0.0))
        if time.monotonic() - instant > delai:
            ident = secrets.token_hex(8)
        self.lots[source] = (ident, time.monotonic())
        return ident

    def ajouter_fichier(self, m, nom, chemin, taille, copie, statut="pret"):
        # statut : pret (vient du PC), encours, recu ou echec (vient d'un iPhone).
        # chez : pour un fichier du PC, ce que chaque iPhone en a fait (recu, partage ou enregistre).
        f = {"id": secrets.token_hex(8), "nom": nom, "chemin": str(chemin), "taille": taille,
             "copie": copie, "statut": statut, "chez": {}}
        m["fichiers"].append(f)
        if statut in ("pret", "recu"):
            self.mesurer(f)
        return f

    # --- la fiche des vidéos : définition, images par seconde, format

    def mesurer(self, f):
        if Path(f["nom"]).suffix.lower() in VIDEOS:
            self.a_mesurer.append(f)
            if len(self.a_mesurer) == 1:
                self.lancer(self._mesurer())

    async def _mesurer(self):
        """Une vidéo après l'autre, et une seule annonce pour tout un lot."""
        while self.a_mesurer:
            f = self.a_mesurer[0]
            f["fiche"] = await asyncio.to_thread(lire_fiche, f["chemin"])
            self.a_mesurer.pop(0)
        self.fil_change()

    def trouver(self, fid):
        for m in self.fil:
            for f in m["fichiers"]:
                if f["id"] == fid:
                    return m, f
        raise web.HTTPNotFound(text="Ce fichier n'est plus dans la conversation.")

    def retirer(self, m):
        self.fil.remove(m)
        for f in m["fichiers"]:
            for cle in [c for c in self.servis if c[1] == f["id"]]:
                del self.servis[cle]
            depot = self.depots.pop(f["id"], None)
            if depot:
                depot["partiel"].unlink(missing_ok=True)
            # On n'efface que nos propres copies, jamais l'original ni un fichier reçu.
            dossier = Path(f["chemin"]).parent
            if f["copie"] and dossier.parent == ENVOIS:
                shutil.rmtree(dossier, ignore_errors=True)

    # --- appareils

    def caractere_libre(self, sauf=None):
        """Un caractère au hasard, parmi ceux que personne n'a encore."""
        pris = [self.reglages["caractere"], *(a.get("caractere") for a in self.appareils.values())]
        restent = [c for c in CARACTERES if c != sauf]
        rare = min(pris.count(c) for c in restent)
        return secrets.choice([c for c in restent if pris.count(c) == rare])

    def changer_caractere(self, qui, cle):
        """qui : « pc » ou un appareil. Une clé vide : un autre au hasard."""
        fiche = self.reglages if qui == "pc" else self.appareils.get(qui)
        if fiche is None or cle not in ("", *CARACTERES):
            raise web.HTTPNotFound(text="Ce personnage n'est plus là.")
        fiche["caractere"] = cle or self.caractere_libre(fiche.get("caractere"))
        self.enregistrer()
        self.vif_change()
        return fiche["caractere"]

    def placer_reception(self):
        """Où arrivent les fichiers. Si le dossier choisi a disparu, on revient au dossier habituel sans oublier le choix."""
        global RECUS
        voulu = self.reglages["reception"]
        RECUS = Path(voulu) if voulu and Path(voulu).is_dir() else RECUS_ORIGINE

    def accueillir(self, qui, genre):
        a = self.appareils.get(qui)
        if a is None:
            base = {"ipad": "iPad", "android": "Android", "autre": "Appareil"}.get(genre, "iPhone")
            pris = {x["nom"] for x in self.appareils.values()}
            nom = next(n for n in [base, *(f"{base} {i}" for i in range(2, 999))] if n not in pris)
            utilisees = [x["couleur"] for x in self.appareils.values()]
            couleur = min(COULEURS, key=utilisees.count)
            a = self.appareils[qui] = {"nom": nom, "genre": genre if genre in ("ipad", "android") else "iphone", "couleur": couleur, "caractere": self.caractere_libre()}
            for m in self.fil:
                if m["de"] == "pc" and not m["pour"]:
                    m["pour"] = [qui]
        a["vu"] = time.time()
        self.fil_change()

    def oublier_traces(self, qui):
        """Ce que la mémoire vive sait d'un appareil qui s'en va."""
        for registre in (self.vus, self.guides, self.soirs):
            registre.pop(qui, None)
        for registre, rang in ((self.servis, 0), (self.passages, 1)):
            for cle in [c for c in registre if c[rang] == qui]:
                del registre[cle]
        if self.balle["chez"] == qui:
            self.balle = {"chez": "pc", "serie": 0, "depuis": 0.0}

    # --- la copie du soir

    def soir_de(self, qui):
        """Où en est la copie du soir de cet appareil, ou None si elle n'est pas réglée."""
        s = self.appareils[qui].get("soir")
        if not s:
            return None
        repere = max(s.get("derniere", 0), s["depuis"], s.get("rappel", 0))
        cours = self.soirs.get(qui)
        return {"heure": s["heure"], "derniere": s.get("derniere"), "neuves": s.get("neuves", 0), "encours": cours and cours["neuves"],
                "retard": time.time() - repere > RETARD_SOIR}

    def est_du_soir(self, qui):
        """Un envoi du raccourci fait-il partie de la copie du soir ? L'heure le dit, ou le guide pendant l'essai."""
        s, guide = self.appareils[qui].get("soir"), self.guide_de(qui)
        if not s:
            return False
        if qui in self.soirs or guide and guide["nom"] == "soir":
            return True
        h, m = map(int, s["heure"].split(":"))
        t = time.localtime()
        ecart = (t.tm_hour * 60 + t.tm_min - h * 60 - m) % 1440
        return ecart <= 25 or ecart >= 1438

    def retenir(self, empreinte):
        self.deja[empreinte] = time.time()

    def garder_memoire(self):
        (DONNEES / "deja.json").write_text(json.dumps(self.deja), "utf-8")

    async def apprendre(self, chemin):
        """Retient l'empreinte d'un fichier arrivé par la page, pour ne pas le recopier le soir."""
        try:
            self.retenir(await asyncio.to_thread(empreinte_de, chemin))
        except OSError:
            pass

    def lancer(self, travail):
        tache = asyncio.create_task(travail)
        self.taches.add(tache)
        tache.add_done_callback(self.taches.discard)

    def present(self, qui):
        vu = self.vus.get(qui)
        return bool(vu) and (time.monotonic() - vu[0] < 13 or bool(self.debit("tel", qui) or self.debit("pc", qui)))

    def presents(self):
        return [qui for qui in self.appareils if self.present(qui)]

    def liaison_de(self, qui):
        ip = self.vus[qui][1] if self.present(qui) else ""
        if ip.startswith("192.168.137."):
            return "directe"  # réseau créé par ce PC
        if ip == "172.20.10.1":
            return "partage"  # le PC est sur le partage de connexion de cet iPhone
        return "box" if ip else None

    def adresse_a(self, m, qui):
        return m["de"] == qui or (m["de"] == "pc" and qui in m["pour"])

    # --- débit et progression. Le sens « tel » va vers l'iPhone, « pc » vers le PC.

    def compter(self, sens, qui, octets):
        self.passages.setdefault((sens, qui), deque()).append((time.monotonic(), octets))

    def debit(self, sens, qui):
        file, limite = self.passages.get((sens, qui)), time.monotonic() - 3
        while file and file[0][0] < limite:
            file.popleft()
        if not file:
            return 0
        return sum(n for _, n in file) / max(1.0, time.monotonic() - file[0][0])

    def occupe(self):
        return any(self.debit(sens, qui) for sens, qui in list(self.passages))

    def restant(self, sens, qui):
        total = 0
        for m in self.fil:
            for f in m["fichiers"]:
                if sens == "tel" and self.adresse_a(m, qui) and m["de"] == "pc" and (qui, f["id"]) in self.servis:
                    total += f["taille"] - sum(self.servis[qui, f["id"]].values())
                elif sens == "pc" and m["de"] == qui and f["id"] in self.depots:
                    total += f["taille"] - sum(self.depots[f["id"]]["blocs"].values())
        return total

    # --- le jeu : on se renvoie la balle, chaque passe laisse un peu moins de temps que la précédente

    def delai(self):
        return max(1.1, 3.4 - 0.12 * self.balle["serie"])

    def reste_balle(self):
        return max(0.0, self.delai() - (time.monotonic() - self.balle["depuis"])) if self.balle["serie"] else 0.0

    def passer(self, qui):
        if self.balle["chez"] != qui:
            raise web.HTTPConflict(text="La balle n'est pas chez toi.")
        if qui == "pc":
            joueurs = self.presents()
            if not joueurs:
                raise web.HTTPConflict(text="Personne pour recevoir la passe.")
            dernier = self.balle.get("dernier")
            vers = joueurs[(joueurs.index(dernier) + 1) % len(joueurs)] if dernier in joueurs else joueurs[0]
        else:
            vers = "pc"
        serie = self.balle["serie"] + 1 if self.reste_balle() > 0 else 1
        # La figure de la passe se tire ici, pour que les deux écrans jouent la même. Jamais deux fois la même de suite.
        coup = (self.balle.get("coup", 0) + secrets.choice([1, 2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17])) % 36000
        self.balle = {"chez": vers, "serie": serie, "depuis": time.monotonic(), "coup": coup,
                      "dernier": vers if vers != "pc" else qui}
        if serie > self.record:
            self.record = serie
            self.enregistrer()
        self.vif_change()


ETAT = web.AppKey("etat", Etat)


# ---------------------------------------------------------------- liaison directe

class Liaison:
    """Réseau Wi-Fi temporaire créé par ce PC, piloté par liaison.ps1.

    L'assistant tourne tant que la liaison est ouverte ; s'il perd son entrée standard
    (serveur arrêté), il coupe le réseau tout seul.
    """

    def __init__(self, etat):
        self.app = etat
        self.etat = "arret"
        self.ssid = "Sabi Pass Pass"
        self.cle = etat.cle_wifi
        self.clients = 0
        self.erreur = ""
        self.processus = None
        self.verrou = asyncio.Lock()
        self.suivi = None

    def decrire(self):
        actif = self.etat == "active"
        return {"etat": self.etat, "clients": self.clients, "erreur": self.erreur,
                "ssid": self.ssid if actif else None, "cle": self.cle if actif else None}

    async def _commander(self, **ordre):
        async with self.verrou:
            if self.processus is None or self.processus.returncode is not None:
                self.processus = await asyncio.create_subprocess_exec(
                    str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"),
                    "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(ICI / "liaison.ps1"),
                    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                    creationflags=subprocess.CREATE_NO_WINDOW)
            self.processus.stdin.write(json.dumps(ordre).encode("ascii") + b"\n")
            await self.processus.stdin.drain()
            ligne = await asyncio.wait_for(self.processus.stdout.readline(), 45)
            if not ligne:
                raise RuntimeError("l'assistant de liaison s'est arrêté")
            return json.loads(ligne)

    def _noter(self, r):
        if r.get("erreur"):
            raise RuntimeError(r["erreur"])
        self.etat = "active" if r["etat"] == "On" else "arret"
        self.clients = r.get("clients", 0)
        if r.get("ssid"):
            self.ssid, self.cle = r["ssid"], r["cle"]

    async def demarrer(self):
        if self.etat in ("active", "demarrage"):
            return
        self.etat, self.erreur = "demarrage", ""
        self.app.vif_change()
        try:
            self._noter(await self._commander(action="demarrer", ssid="Sabi Pass Pass", cle=self.app.cle_wifi))
            if self.etat != "active":
                raise RuntimeError("Windows n'a pas ouvert le réseau")
            journal.info("liaison directe ouverte")
            self.suivi = asyncio.create_task(self._suivre())
        except Exception as e:
            journal.warning("liaison directe impossible : %s", e)
            self.etat, self.erreur = "erreur", str(e) or type(e).__name__
        self.app.vif_change()

    async def _suivre(self):
        while self.etat == "active":
            await asyncio.sleep(2.5)
            avant = self.decrire()
            try:
                self._noter(await self._commander(action="etat"))
            except Exception as e:
                journal.warning("suivi de la liaison : %s", e)
                self.etat = "arret"
            if self.decrire() != avant:
                self.app.vif_change()

    async def arreter(self):
        if self.suivi:
            self.suivi.cancel()
        if self.processus and self.processus.returncode is None:
            try:
                await self._commander(action="arreter")
            except Exception as e:
                journal.warning("fermeture de la liaison : %s", e)
            self.processus.stdin.close()
            self.processus = None
            journal.info("liaison directe fermée")
        self.etat, self.clients = "arret", 0
        self.app.vif_change()


LIAISON = web.AppKey("liaison", Liaison)
EXPORTS = web.AppKey("exports", Exports)
RACINE = web.AppKey("racine", Path)  # absente si la page sécurisée n'a pas pu s'ouvrir


# ---------------------------------------------------------------- outils

def empreinte_de(chemin):
    with open(chemin, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()[:32]


def adresse_ici(liaison):
    """L'adresse de ce PC, vue des téléphones."""
    ip = "192.168.137.1" if liaison.etat == "active" else adresse_box()
    if not ip:
        raise web.HTTPNotFound(text="Ce PC n'est relié à aucun réseau.")
    return f"http://{ip}:{PORT_TEL}"


def lot_demande(texte):
    if not re.fullmatch(r"[a-z0-9]{6,24}", texte or ""):
        raise web.HTTPBadRequest(text="Envoi mal formé.")
    return texte


def a_trier(m):
    """Plusieurs vidéos d'un coup : l'iPhone les montre d'abord, et la personne ne garde que les bonnes."""
    return m["de"] == "pc" and m.get("a_venir", 0) + sum(Path(f["nom"]).suffix.lower() in VIDEOS & AFFICHABLES for f in m["fichiers"]) > 1


def decrire_fil(etat, qui=None):
    """La conversation vue du PC, ou d'un iPhone qui n'en voit que sa part."""
    messages = etat.fil if qui is None else [m for m in etat.fil if etat.adresse_a(m, qui)][-60:]
    sortie = []
    for m in messages:
        fichiers = []
        for f in m["fichiers"]:
            ext = Path(f["nom"]).suffix.lower()
            d = {
                "id": f["id"], "nom": f["nom"], "taille": f["taille"], "statut": f["statut"], "ext": ext[1:],
                "media": "image" if ext in IMAGES else "video" if ext in VIDEOS else None,
                "affichable": ext in AFFICHABLES, "ouvrable": ext in OUVRABLES, "fiche": f.get("fiche"),
                "la": f["statut"] in ("encours", "echec") or f["id"] in etat.conversions or Path(f["chemin"]).is_file(),
            }
            if qui is None:
                d["chez"] = f["chez"]
                d["heic"] = ext in HEIC and f["statut"] == "recu" and ("conversion" if f["id"] in etat.conversions else "echec" if f.get("jpg_impossible") else True)
            elif m["de"] == "pc":
                d["statut"] = f["chez"].get(qui, "attente")
            fichiers.append(d)
        d = {"id": m["id"], "de": m["de"], "date": m["date"], "texte": m.get("texte"), "fichiers": fichiers,
             "trier": a_trier(m), "soir": bool(m.get("soir")), "auto": bool(m.get("auto"))}
        if qui is None:
            d["pour"] = m["pour"]
        sortie.append(d)
    return sortie


def decrire_appareil(etat, qui):
    a = etat.appareils[qui]
    tel, pc = etat.debit("tel", qui), etat.debit("pc", qui)
    return {
        "id": qui, "nom": a["nom"], "genre": a["genre"], "couleur": a["couleur"], "caractere": a["caractere"], "vu": a["vu"],
        "raccourci": a.get("raccourci", False), "recevoir": a.get("recevoir", False), "guide": etat.guide_de(qui), "soir": etat.soir_de(qui),
        "present": etat.present(qui), "liaison": etat.liaison_de(qui), "versTel": round(tel), "versPc": round(pc),
        "resteTel": etat.restant("tel", qui) / tel if tel else None,
        "restePc": etat.restant("pc", qui) / pc if pc else None,
    }


def decrire_vif(etat, liaison, coffre, exports, qui=None):
    balle = {"chez": etat.balle["chez"], "serie": etat.balle["serie"], "record": etat.record,
             "reste": round(etat.reste_balle(), 2), "delai": etat.delai(), "coup": etat.balle.get("coup", 0),
             "genre": etat.reglages["balle"]}
    recus = {i: sum(d["blocs"].values()) for i, d in etat.depots.items()}
    if qui is not None:
        return {"moi": decrire_appareil(etat, qui), "balle": balle, "fenetre": etat.fenetres > 0, "boite": coffre.decrire(), "fond": etat.reglages["fond"], "caracterePc": etat.reglages["caractere"],
                "progres": {i: n for i, n in recus.items() if etat.trouver(i)[0]["de"] == qui}}
    servis = {}
    for (a, i), blocs in etat.servis.items():
        servis.setdefault(i, {})[a] = sum(blocs.values())
    return {"appareils": [decrire_appareil(etat, a) for a in etat.appareils], "balle": balle,
            "progres": recus, "servis": servis, "conseil": etat.conseil, "liaison": liaison.decrire(), "boite": coffre.decrire(),
            "reglages": etat.reglages, "reception": {"chemin": str(RECUS), "origine": RECUS == RECUS_ORIGINE}, "bilan": etat.bilan, "demandes": etat.entree.decrire(), "exports": exports.decrire()}


def servir_ecran(nom):
    chemin = ECRANS / nom
    if chemin.parent != ECRANS or not chemin.is_file():
        raise web.HTTPNotFound()
    entetes = {"Content-Type": mimetypes.guess_type(nom)[0] or "application/octet-stream",
               "Cache-Control": "public, max-age=31536000" if nom.endswith(".woff2") else "no-cache"}
    if nom.endswith(".html"):
        entetes["Content-Type"] = "text/html; charset=utf-8"
        entetes["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; "
            "media-src 'self' blob:; connect-src 'self' http: https:; frame-ancestors 'none'")
    return web.FileResponse(chemin, headers=entetes)


async def ecran(request):
    return servir_ecran(request.match_info["nom"])


async def diffuser(request, qui=None):
    """Pousse l'état vers un écran dès qu'il change (Server-Sent Events)."""
    etat, liaison, coffre = request.app[ETAT], request.app[LIAISON], request.app[BOITE]
    reponse = web.StreamResponse(headers={"Content-Type": "text/event-stream", "Cache-Control": "no-store"})
    await reponse.prepare(request)

    async def pousser(genre, donnees):
        await reponse.write(f"event: {genre}\ndata: {json.dumps(donnees, ensure_ascii=False)}\n\n".encode())

    if qui is None:
        etat.fenetres += 1
    etat.vif_change()
    vu_fil = vu_vif = -1
    vu_geste = etat.n_geste
    try:
        await pousser("accueil", {"version": VERSION, "toi": qui})
        while not etat.fin.is_set() and (qui is None or qui in etat.appareils):
            signal = etat.signal
            if vu_fil != etat.v_fil:
                vu_fil = etat.v_fil
                await pousser("fil", decrire_fil(etat, qui))
            if vu_vif != etat.v_vif and (qui is None or qui in etat.appareils):
                vu_vif = etat.v_vif
                await pousser("vif", decrire_vif(etat, liaison, coffre, request.app[EXPORTS], qui))
            for n, de, vers, quoi in list(etat.gestes):
                if n > vu_geste and vers == (qui or "pc"):
                    await pousser("geste", {"de": de, "quoi": quoi})
                vu_geste = max(vu_geste, n)
            try:
                await asyncio.wait_for(signal.wait(), 8)
            except TimeoutError:
                await reponse.write(b": la\n\n")
            await asyncio.sleep(0.1 if qui is None else 0.2)  # regroupe les changements rapprochés
    except ConnectionError:
        pass
    finally:
        if qui is None:
            etat.fenetres -= 1
        etat.vif_change()
    return reponse


async def poster_texte(request, de, pour=()):
    texte = str((await request.json()).get("texte", "")).strip()
    if not texte:
        raise web.HTTPBadRequest(text="Message vide.")
    etat = request.app[ETAT]
    etat.fil.append({"id": secrets.token_hex(8), "de": de, "pour": list(pour), "date": time.time(),
                     "texte": texte[:20000], "fichiers": []})
    etat.fil_change()
    return web.json_response({"ok": True})


# ---------------------------------------------------------------- côté iPhone

async def tel_ping(request):
    # Sert à la page iPhone pour savoir si l'adresse par nom (stable) fonctionne.
    return web.json_response({"app": "sabi-pass-pass"}, headers={"Access-Control-Allow-Origin": "*"})


@web.middleware
async def garde_tel(request, handler):
    if request.path.startswith("/b/"):
        boite.garder_invite(request)
    elif request.path != "/ping":
        etat, code, qui = request.app[ETAT], request.match_info.get("code", ""), request.query.get("q", "")
        entree, bon = etat.entree, etat.entree.code_bon(code)
        if not bon and not entree.code_ancien(code):
            raise web.HTTPNotFound(text="Adresse inconnue. Scanne le QR code affiché sur le PC.")
        if qui and not re.fullmatch(r"[a-z0-9]{16}", qui):
            raise web.HTTPBadRequest(text="Appareil inconnu.")
        if qui:
            qui = entree.canon(qui)
            if qui in etat.appareils:
                qui = entree.noter(qui, request.remote or "")
                absent, avant = not etat.present(qui), etat.vus.get(qui)
                etat.vus[qui] = (time.monotonic(), request.remote or "")
                if absent or avant[1] != etat.vus[qui][1]:
                    etat.appareils[qui]["vu"] = time.time()
                    etat.vif_change()
            elif request.match_info.handler is not tel_entree:
                raise web.HTTPForbidden(text="Le PC n'a pas encore accepté cet appareil. Ouvre la page Sabi Pass Pass dessus, puis accepte-le sur le PC.")
            elif not bon:  # l'ancien code ne vaut plus que pour ceux qui étaient déjà là
                raise web.HTTPNotFound(text="Ce code ne marche plus. Scanne le nouveau QR code affiché sur le PC.")
        elif request.match_info.handler not in (tel_page, tel_gardien, tel_adresse, ecran):
            raise web.HTTPBadRequest(text="Appareil inconnu.")
        request["qui"] = qui
    try:
        reponse = await handler(request)
    except ConnectionError:  # page fermée, écran éteint ou Wi-Fi perdu
        journal.info("transfert interrompu côté iPhone")
        return web.Response(status=400)
    if not reponse.prepared:
        reponse.headers["X-Content-Type-Options"] = "nosniff"
        reponse.headers["Referrer-Policy"] = "no-referrer"
    return reponse


async def tel_page(request):
    return servir_ecran("iphone.html")


def fichiers_de_la_page():
    """Tout ce dont la page du téléphone a besoin : ce qu'elle nomme, puis ce que ces fichiers nomment à leur tour."""
    noms, vus, a_lire = {p.name: p for p in ECRANS.iterdir() if p.is_file()}, {"iphone.html"}, ["iphone.html"]
    while a_lire:
        texte = noms[a_lire.pop()].read_text("utf-8")
        for nom, p in noms.items():
            if nom not in vus and re.search(rf"[\"'(/]{re.escape(nom)}[\"')]", texte):
                vus.add(nom)
                if p.suffix in (".js", ".css"):
                    a_lire.append(nom)
    return sorted(vus - {"iphone.html"})


async def tel_gardien(request):
    """Le gardien garde une copie de la page sur le téléphone. Sa version change avec elle, et il se remplace tout seul."""
    entete = f"const VERSION = {json.dumps(VERSION)}, FICHIERS = {json.dumps(fichiers_de_la_page())};\n"
    return web.Response(text=entete + (ECRANS / "gardien.js").read_text("utf-8"), content_type="text/javascript", headers={"Cache-Control": "no-cache"})


async def tel_entree(request):
    """Ce que la page demande avant tout : suis-je accepté, et sous quelle identité ?"""
    etat, qui = request.app[ETAT], request["qui"]
    if qui in etat.appareils:
        return web.json_response({"etat": "la", "toi": qui}, headers={"Cache-Control": "no-store"})
    reponse = etat.entree.frapper(qui, request.query.get("g", ""), request.remote or "", insiste=request.method == "POST")
    return web.json_response(reponse, headers={"Cache-Control": "no-store"})


async def tel_adresse(request):
    return web.json_response({"pc": socket.gethostname(), "port": PORT_TEL,
                              "sur": PORT_SUR if RACINE in request.app else None})


async def tel_certificat(request):
    if RACINE not in request.app:
        raise web.HTTPNotFound(text="La page sécurisée n'est pas disponible sur ce PC.")
    return web.Response(body=certificat.profil(request.app[RACINE]), content_type="application/x-apple-aspen-config",
                        headers={"Content-Disposition": 'attachment; filename="Sabi Pass Pass.mobileconfig"', "Cache-Control": "no-store"})


async def tel_flux(request):
    return await diffuser(request, request["qui"])


async def tel_ici(request):
    return web.Response(status=204)


async def tel_texte(request):
    return await poster_texte(request, request["qui"])


async def tel_caractere(request):
    return web.json_response({"caractere": request.app[ETAT].changer_caractere(request["qui"], (await request.json()).get("cle"))})


async def tel_nom(request):
    nom = " ".join(str((await request.json()).get("nom", "")).split())[:24]
    if not nom:
        raise web.HTTPBadRequest(text="Écris un nom.")
    etat = request.app[ETAT]
    etat.appareils[request["qui"]]["nom"] = nom
    etat.fil_change()
    return web.json_response({"nom": nom})


async def tel_geste(request):
    request.app[ETAT].faire_signe(request["qui"], "pc", (await request.json()).get("quoi"))
    return web.json_response({"ok": True})


async def tel_guide(request):
    d = await request.json()
    request.app[ETAT].suivre_guide(request["qui"], d.get("nom"), d.get("etape"), "tel")
    return web.json_response({"ok": True})


async def tel_passe(request):
    request.app[ETAT].passer(request["qui"])
    return web.json_response({"ok": True})


def fichier_a_servir(request):
    etat = request.app[ETAT]
    m, f = etat.trouver(request.match_info["id"])
    chemin = Path(f["chemin"])
    if "qui" in request and not etat.adresse_a(m, request["qui"]):
        raise web.HTTPNotFound(text="Ce fichier n'est pas pour cet appareil.")
    if f["statut"] in ("encours", "echec") or not chemin.is_file():
        raise web.HTTPNotFound(text="Ce fichier n'est plus sur le PC.")
    return m, f, chemin


async def tel_vignette(request):
    return await vignette(fichier_a_servir(request)[2], 420)


def lire(chemin, debut, longueur):
    with open(chemin, "rb") as source:
        source.seek(debut)
        return source.read(longueur)


async def tel_bloc(request):
    etat = request.app[ETAT]
    _, f, chemin = fichier_a_servir(request)
    n = int(request.match_info["n"])
    debut = n * BLOC
    longueur = min(BLOC, f["taille"] - debut)
    if longueur <= 0:
        raise web.HTTPNotFound(text="Morceau inconnu.")
    donnees = await asyncio.to_thread(lire, chemin, debut, longueur)
    if len(donnees) != longueur:
        raise web.HTTPGone(text="Le fichier a changé sur le PC. Dépose-le à nouveau.")
    reponse = web.StreamResponse(headers={
        "Content-Type": "application/octet-stream", "Content-Length": str(longueur), "Cache-Control": "no-store"})
    await reponse.prepare(request)
    qui = request["qui"]
    blocs = etat.servis.setdefault((qui, f["id"]), {})
    blocs[n] = 0
    vue = memoryview(donnees)
    for i in range(0, longueur, PAS):
        morceau = vue[i:i + PAS]
        await reponse.write(morceau)
        blocs[n] += len(morceau)
        etat.compter("tel", qui, len(morceau))
    await reponse.write_eof()
    return reponse


async def tel_fichier(request):
    """Fichier entier, pour l'aperçu et pour les gros fichiers confiés à Safari."""
    etat, qui = request.app[ETAT], request["qui"]
    _, f, chemin = fichier_a_servir(request)
    voir = "voir" in request.query and chemin.suffix.lower() in AFFICHABLES
    taille = chemin.stat().st_size
    debut, fin, partiel = 0, taille - 1, False
    plage = re.fullmatch(r"bytes=(\d*)-(\d*)", request.headers.get("Range", ""))
    if plage and (plage[1] or plage[2]):
        partiel = True
        if plage[1]:
            debut, fin = int(plage[1]), min(int(plage[2] or fin), fin)
        else:
            debut = max(0, taille - int(plage[2]))
        if debut > fin:
            raise web.HTTPRequestRangeNotSatisfiable(headers={"Content-Range": f"bytes */{taille}"})
    entetes = {
        "Content-Type": mimetypes.guess_type(chemin.name)[0] or "application/octet-stream",
        "Content-Disposition": f"{'inline' if voir else 'attachment'}; filename*=UTF-8''{quote(f['nom'])}",
        "Content-Length": str(fin - debut + 1), "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
    }
    if partiel:
        entetes["Content-Range"] = f"bytes {debut}-{fin}/{taille}"
    reponse = web.StreamResponse(status=206 if partiel else 200, headers=entetes)
    await reponse.prepare(request)
    if request.method == "HEAD":
        return reponse
    blocs = None if voir or f["chez"].get(qui) else etat.servis.setdefault((qui, f["id"]), {})
    if blocs is not None:
        blocs.clear()
    with open(chemin, "rb") as source:
        source.seek(debut)
        position = debut
        while position <= fin and (morceau := await asyncio.to_thread(source.read, min(4 * PAS, fin - position + 1))):
            await reponse.write(morceau)
            position += len(morceau)
            etat.compter("tel", qui, len(morceau))
            if blocs is not None:
                blocs[0] = position
    await reponse.write_eof()
    if not voir and position == taille:
        changer_statut(etat, f, qui, "enregistre")
    return reponse


def changer_statut(etat, f, qui, statut):
    ordre, qui = (None, "recu", "partage", "enregistre"), etat.entree.canon(qui)
    if qui not in etat.appareils:
        return  # retiré pendant la copie
    if ordre.index(statut) > ordre.index(f["chez"].get(qui)):
        if not f["chez"].get(qui):
            etat.noter_passe(f["taille"])
        f["chez"][qui] = statut
        etat.servis.pop((qui, f["id"]), None)
        etat.fil_change()


async def tel_statut(request):
    """L'iPhone confirme qu'il a tous les morceaux, ou que la personne a partagé ou enregistré le fichier."""
    etat, demande = request.app[ETAT], await request.json()
    if demande.get("statut") not in ("recu", "partage", "enregistre"):
        raise web.HTTPBadRequest(text="Statut inconnu.")
    for fid in demande.get("ids", []):
        m, f = etat.trouver(fid)
        if m["de"] == "pc" and etat.adresse_a(m, request["qui"]):
            changer_statut(etat, f, request["qui"], demande["statut"])
    return web.json_response({"ok": True})


async def tel_debut(request):
    """Annonce un fichier que l'iPhone va envoyer par morceaux."""
    etat, d = request.app[ETAT], await request.json()
    lot, nom, taille = lot_demande(d.get("lot")), nom_propre(str(d.get("nom", ""))), int(d.get("taille", -1))
    if taille < 0:
        raise web.HTTPBadRequest(text="Taille inconnue.")
    verifier_place(RECUS, taille)
    m = etat.message(lot, request["qui"])  # avant de créer le fichier : un lot refusé ne laisse rien derrière lui
    partiel = RECUS / f".{secrets.token_hex(6)}.partiel"
    with open(partiel, "wb") as f:
        f.truncate(taille)
    f = etat.ajouter_fichier(m, nom, partiel, taille, False, "encours")
    etat.depots[f["id"]] = {"partiel": partiel, "blocs": {}, "finis": set(), "total": -(-taille // BLOC)}
    if taille == 0:
        terminer_depot(etat, f)
    etat.fil_change()
    return web.json_response({"id": f["id"]})


def dossier_reception(etat, qui):
    sorte = etat.reglages["rangement"]
    nom = time.strftime("%Y-%m-%d") if sorte == "jour" else nom_propre(etat.appareils[qui]["nom"] if qui in etat.appareils else "iPhone") if sorte == "appareil" else ""
    dossier = RECUS / nom
    try:
        dossier.mkdir(exist_ok=True)
    except OSError:  # un fichier porte déjà ce nom : mieux vaut mal rangé que perdu
        return RECUS
    return dossier


def terminer_depot(etat, f):
    m, _ = etat.trouver(f["id"])
    final = poser(etat.depots[f["id"]]["partiel"], dossier_reception(etat, m["de"]), f["nom"])
    del etat.depots[f["id"]]
    f.update(nom=final.name, chemin=str(final), statut="recu")
    etat.mesurer(f)
    etat.noter_passe(f["taille"])
    accueillir_fichier(etat, f, final)


def accueillir_fichier(etat, f, final):
    if etat.reglages["jpg"] and final.suffix.lower() in HEIC:
        lancer_conversion(etat, [f])
    else:
        etat.lancer(etat.apprendre(final))


def heic_en_jpg(source):
    """Écrit la photo en JPG à côté de l'original, avec sa date, son lieu et ses couleurs. Renvoie le nouveau fichier."""
    import pillow_heif
    from PIL import Image, ImageOps
    pillow_heif.register_heif_opener()
    partiel = RECUS / f".{secrets.token_hex(6)}.partiel"
    try:
        with Image.open(source) as im:
            droite = ImageOps.exif_transpose(im)
            droite.convert("RGB").save(partiel, "JPEG", quality=93, exif=droite.getexif().tobytes(), icc_profile=im.info.get("icc_profile"))
        os.utime(partiel, ns=(source.stat().st_atime_ns, source.stat().st_mtime_ns))
        return poser(partiel, source.parent, source.stem + ".jpg")
    finally:
        partiel.unlink(missing_ok=True)


async def convertir(etat, f):
    async with etat.atelier:
        source = Path(f["chemin"])
        await etat.apprendre(source)
        try:
            final = await asyncio.to_thread(heic_en_jpg, source)
            # L'original n'est jamais effacé : il est mis de côté, et tout ce qui pointait dessus le suit.
            reserve = source.parent / "Originaux HEIC"
            reserve.mkdir(exist_ok=True)
            garde = await asyncio.to_thread(poser, source, reserve, source.name)
            for m in etat.fil:
                for autre in m["fichiers"]:
                    if autre["chemin"] == str(source):
                        autre["chemin"] = str(garde)
            f.update(nom=final.name, chemin=str(final), taille=final.stat().st_size)
        except Exception as e:  # la photo d'origine reste à sa place
            journal.warning("conversion en JPG impossible (%s)", type(e).__name__)
            f["jpg_impossible"] = True
        finally:
            etat.conversions.discard(f["id"])
            etat.fil_change()


def lancer_conversion(etat, fichiers):
    etat.conversions.update(f["id"] for f in fichiers)
    for f in fichiers:
        etat.lancer(convertir(etat, f))


async def tel_depot(request):
    etat, qui = request.app[ETAT], request["qui"]
    m, f = etat.trouver(request.match_info["id"])
    if m["de"] != qui:
        raise web.HTTPNotFound(text="Envoi inconnu.")
    depot, n = etat.depots.get(f["id"]), int(request.match_info["n"])
    if depot is None:
        if f["statut"] == "recu":  # réponse perdue puis renvoi : le travail est déjà fait
            return web.json_response({"fini": True})
        raise web.HTTPGone(text="Envoi abandonné sur le PC.")
    attendu = min(BLOC, f["taille"] - n * BLOC)
    if attendu <= 0 or request.content_length != attendu:
        raise web.HTTPBadRequest(text="Morceau incomplet.")
    recu = 0
    with open(depot["partiel"], "r+b") as sortie:
        sortie.seek(n * BLOC)
        async for morceau in request.content.iter_chunked(PAS):
            sortie.write(morceau)
            recu += len(morceau)
            depot["blocs"][n] = recu
            etat.compter("pc", qui, len(morceau))
    if recu != attendu:
        raise web.HTTPBadRequest(text="Morceau incomplet.")
    depot["finis"].add(n)
    if len(depot["finis"]) == depot["total"] and f["id"] in etat.depots:
        terminer_depot(etat, f)
        etat.fil_change()
    return web.json_response({"fini": f["statut"] == "recu"})


def nom_recu(nom, genre):
    if not nom:
        nom = time.strftime("Reçu le %d-%m à %Hh%M")
    if re.search("%[89A-Fa-f][0-9A-Fa-f]", nom):  # certains envoient « É » sous la forme « %C3%89 »
        try:
            nom = unquote(nom, errors="strict")
        except UnicodeDecodeError:
            pass
    if not Path(nom).suffix:
        nom += mimetypes.guess_extension((genre or "").split(";")[0].strip()) or ""
    return nom_propre(nom)


async def ranger_soir(etat, qui, nom, morceaux):
    """Une photo de la copie du soir. Celle qu'on a déjà est oubliée sans bruit, les autres vont dans le dossier du jour."""
    cours = etat.soirs.setdefault(qui, {"neuves": 0, "deja": 0, "vu": 0.0})
    cours["vu"], empreinte, taille = time.monotonic(), hashlib.sha256(), 0
    partiel = RECUS / f".{secrets.token_hex(6)}.partiel"
    try:
        with open(partiel, "wb") as sortie:
            async for morceau in morceaux:
                sortie.write(morceau)
                empreinte.update(morceau)
                taille += len(morceau)
                cours["vu"] = time.monotonic()
                etat.compter("pc", qui, len(morceau))
                if taille % (32 * BLOC) < len(morceau):
                    verifier_place(RECUS, 0)
        cle = empreinte.hexdigest()[:32]
        if not taille:
            return
        if cle in etat.deja:
            cours["deja"] += 1
            return
        dossier = RECUS / "Copie du soir" / time.strftime("%Y-%m-%d")
        dossier.mkdir(parents=True, exist_ok=True)
        final = poser(partiel, dossier, nom)
    finally:
        partiel.unlink(missing_ok=True)
    m = etat.message(etat.lot_de("soir " + qui, 180), qui)
    m["soir"] = True
    f = etat.ajouter_fichier(m, final.name, final, taille, False, "recu")
    etat.retenir(cle)
    etat.noter_passe(taille)
    cours["neuves"] += 1
    if etat.reglages["jpg"] and final.suffix.lower() in HEIC:
        lancer_conversion(etat, [f])
    etat.fil_change()


async def ranger_flux(etat, qui, nom, genre, morceaux, prevu):
    """Écrit dans le dossier de réception un fichier dont on ne connaît la taille qu'à la fin."""
    nom = nom_recu(nom, genre)
    verifier_place(RECUS, prevu)
    if etat.est_du_soir(qui):
        await ranger_soir(etat, qui, nom, morceaux)
        if qui in etat.appareils:
            etat.appareils[qui]["raccourci"] = True
        return nom
    m = etat.message(etat.lot_de("raccourci " + qui, 60), qui)
    partiel = RECUS / f".{secrets.token_hex(6)}.partiel"
    partiel.touch()
    f = etat.ajouter_fichier(m, nom, partiel, prevu, False, "encours")
    depot = etat.depots[f["id"]] = {"partiel": partiel, "blocs": {0: 0}, "finis": set(), "total": None}
    etat.fil_change()
    tampon = bytearray()

    def vider():
        if f["id"] not in etat.depots:
            raise web.HTTPGone(text="Envoi annulé sur le PC.")
        with open(partiel, "ab") as sortie:  # refermé à chaque fois, pour que « Retirer » puisse l'effacer
            sortie.write(tampon)
        tampon.clear()

    try:
        async for morceau in morceaux:
            tampon += morceau
            depot["blocs"][0] += len(morceau)
            f["taille"] = max(f["taille"], depot["blocs"][0])
            etat.compter("pc", qui, len(morceau))
            if len(tampon) >= BLOC:
                vider()
                verifier_place(RECUS, 0)
        vider()
    except BaseException:
        if etat.depots.pop(f["id"], None):
            partiel.unlink(missing_ok=True)
            m["fichiers"].remove(f)
            if not m["fichiers"] and m in etat.fil:
                etat.fil.remove(m)
        etat.fil_change()
        raise
    f["taille"] = depot["blocs"][0]
    terminer_depot(etat, f)
    if qui in etat.appareils:
        etat.appareils[qui]["raccourci"] = True
    etat.lot_de("raccourci " + qui, 60)
    etat.fil_change()
    return f["nom"]


async def tel_raccourci(request):
    """Envoi depuis le menu Partager de l'iPhone, par un raccourci Apple. La réponse s'affiche telle quelle."""
    etat, qui, noms = request.app[ETAT], request["qui"], []
    if request.content_type.startswith("multipart/"):
        async for partie in await request.multipart():
            if not isinstance(partie, BodyPartReader):
                continue  # formulaire imbriqué

            async def morceaux(partie=partie):
                while morceau := await partie.read_chunk(PAS):
                    yield morceau

            noms.append(await ranger_flux(etat, qui, partie.filename, partie.headers.get("Content-Type"), morceaux(), 0))
    elif request.body_exists:
        noms.append(await ranger_flux(etat, qui, None, request.content_type, request.content.iter_chunked(PAS), request.content_length or 0))
    if not noms:
        raise web.HTTPBadRequest(text="Rien reçu. Dans le raccourci, choisis « Entrée du raccourci » comme fichier à envoyer.")
    return web.Response(text=f"{noms[0]} est bien arrivé sur le PC." if len(noms) == 1 else f"{len(noms)} fichiers sont bien arrivés sur le PC.")


def a_recevoir(etat, qui):
    """Les photos et vidéos du PC que cet appareil n'a pas encore enregistrées, les plus anciennes d'abord."""
    for m in etat.fil:
        if m["de"] != "pc" or qui not in m["pour"] or time.time() - m["date"] > FRAIS:
            continue
        choisies = a_trier(m) and any(f["chez"].get(qui) for f in m["fichiers"])  # tri déjà fait dans la page : on le respecte
        for f in m["fichiers"]:
            statut, ext = f["chez"].get(qui), Path(f["nom"]).suffix.lower()
            if ext in IMAGES | VIDEOS and statut in (None, "recu") and (statut or not choisies) and Path(f["chemin"]).is_file():
                yield f, ext


async def tel_recevoir(request):
    """Pour le raccourci « Recevoir du PC » : une adresse par ligne, que l'iPhone télécharge et range dans Photos."""
    etat, qui = request.app[ETAT], request["qui"]
    a = etat.appareils[qui]
    if not a.get("recevoir"):
        a["recevoir"] = True
        etat.fil_change()
    base = f"{request.scheme}://{request.host}{request.path.removesuffix('recevoir')}"
    lignes = [f"{base}f/{f['id']}/{f['id']}{ext}?q={qui}" for f, ext in a_recevoir(etat, qui)][:80]
    return web.Response(text="\n".join(lignes), headers={"Cache-Control": "no-store"})


async def tel_soir(request):
    """Règle l'heure de la copie du soir, l'arrête, ou fait taire le rappel."""
    etat, qui, d = request.app[ETAT], request["qui"], await request.json()
    a = etat.appareils[qui]
    if d.get("vu"):
        if a.get("soir"):
            a["soir"]["rappel"] = time.time()
    elif d.get("heure") is None:
        a.pop("soir", None)
    elif re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(d["heure"])):
        a["soir"] = {**a.get("soir", {}), "heure": d["heure"], "depuis": time.time()}
        if not etat.reglages["fond"]:  # sans cela, le PC ne serait pas prêt à l'heure dite
            etat.reglages["fond"] = True
            veille.demarrer_avec_windows(True)
    else:
        raise web.HTTPBadRequest(text="Heure mal écrite.")
    etat.enregistrer()
    etat.vif_change()
    return web.json_response({"ok": True})


async def tel_retirer(request):
    etat, demande = request.app[ETAT], await request.json()
    for m in [m for m in etat.fil if m["id"] == demande.get("id") and m["de"] == request["qui"]]:
        etat.retirer(m)
        etat.fil_change()
    return web.json_response({"ok": True})


# ---------------------------------------------------------------- la boîte à médias, côté propriétaire (PC et iPhone)

async def regler_boite(request):
    etat, coffre, d = request.app[ETAT], request.app[BOITE], await request.json()
    quoi, duree = d.get("quoi"), d.get("duree") if d.get("duree") in ("soir", "jour", "libre") else "soir"
    if quoi == "ouvrir":
        adresse_ici(request.app[LIAISON])  # sans réseau, personne ne pourrait venir
        coffre.ouvrir(d.get("titre"), duree, d.get("album"))
    elif quoi == "fermer":
        coffre.fermer()
    elif quoi == "rouvrir":
        coffre.rouvrir(duree)
    elif quoi == "oublier":
        coffre.oublier()
    elif quoi == "album" and coffre.d:
        coffre.d["album"] = bool(d.get("album"))
        coffre.garder()
    elif quoi == "passer" and coffre.d:
        la = [p for p in coffre.d["photos"] if Path(p["chemin"]).is_file()]
        pour = [request["qui"]] if "qui" in request else destinataires(etat, d.get("pour"))
        if not la or not pour:
            raise web.HTTPNotFound(text="Il n'y a rien à passer pour l'instant.")
        m = etat.message(secrets.token_hex(8), "pc", pour)
        for p in la:
            etat.ajouter_fichier(m, p["nom"], p["chemin"], p["taille"], False)
        etat.fil_change()
    else:
        raise web.HTTPBadRequest(text="Demande inconnue.")
    return web.json_response({"ok": True})


async def qr_boite(request):
    coffre = request.app[BOITE]
    if not coffre.ouverte:
        raise web.HTTPNotFound(text="La boîte est fermée.")
    return web.Response(text=qr_svg(f"{adresse_ici(request.app[LIAISON])}/b/{coffre.d['code']}/"), content_type="image/svg+xml", headers={"Cache-Control": "no-store"})


async def vignette_boite(request):
    return await vignette(Path(request.app[BOITE].trouver(request.match_info["id"])["chemin"]), 1200 if "grande" in request.query else 420)


# ---------------------------------------------------------------- côté PC

@web.middleware
async def garde_pc(request, handler):
    # Empêche un site web ouvert dans le navigateur de piloter l'application.
    if request.host not in (f"127.0.0.1:{PORT_PC}", f"localhost:{PORT_PC}"):
        raise web.HTTPForbidden()
    if request.method == "POST" and request.headers.get("X-Sabi") != "1":
        raise web.HTTPForbidden()
    try:
        return await handler(request)
    except ConnectionError:  # fenêtre fermée ou rechargée pendant une copie
        journal.info("copie interrompue côté PC")
        return web.Response(status=400)


def destinataires(etat, ids):
    """Les appareils demandés, ou tous ceux qu'on connaît."""
    return [i for i in ids or [] if i in etat.appareils] or list(etat.appareils)


async def pc_page(request):
    return servir_ecran("pc.html")


async def pc_icone(request):
    return web.FileResponse(ICI / "sabi-pass-pass.ico")


async def pc_flux(request):
    return await diffuser(request)


async def pc_ping(request):
    return web.json_response({"app": "sabi-pass-pass", "fenetre": request.app[ETAT].fenetres > 0})


async def pc_quitter(request):
    """L'installateur le demande avant de remplacer les fichiers de l'appli."""
    asyncio.get_running_loop().call_later(.3, request.app[ETAT].fin.set)
    return web.json_response({"ok": True})


def qr_wifi(nom, cle):
    proteger = lambda t: re.sub(r'([\\;,:"])', r"\\\1", t)
    return f"WIFI:T:WPA;S:{proteger(nom)};P:{proteger(cle)};;" if cle else f"WIFI:T:nopass;S:{proteger(nom)};;"


async def pc_qr(request):
    etat, liaison = request.app[ETAT], request.app[LIAISON]
    quoi = request.match_info["quoi"]
    if quoi == "wifi" and liaison.etat == "active":
        texte = qr_wifi(liaison.ssid, liaison.cle)
    elif quoi == "maison":
        # Le code du Wi-Fi n'est lu qu'à ce moment, quand la personne demande à le montrer à ses invités.
        reseau = (liaison.ssid, liaison.cle) if liaison.etat == "active" else await asyncio.to_thread(veille.wifi_actuel)
        if not reseau or reseau[1] is None:
            raise web.HTTPNotFound(text="Windows ne donne pas le code de ce réseau. Dicte-le à tes invités.")
        texte = qr_wifi(*reseau)
    elif quoi in ("box", "directe"):
        ip = "192.168.137.1" if quoi == "directe" else adresse_box()
        if not ip:
            raise web.HTTPNotFound(text="Ce PC n'est relié à aucun réseau.")
        texte = f"http://{ip}:{PORT_TEL}/t/{etat.code}/"
    else:
        raise web.HTTPNotFound()
    return web.Response(text=qr_svg(texte), content_type="image/svg+xml", headers={"Cache-Control": "no-store"})


async def pc_texte(request):
    return await poster_texte(request, "pc", destinataires(request.app[ETAT], (await request.json()).get("pour")))


async def pc_ajouter(request):
    """Fichier déposé, choisi ou collé dans la fenêtre : on en garde une copie à servir."""
    etat = request.app[ETAT]
    lot, nom = lot_demande(request.headers.get("X-Lot")), nom_propre(unquote(request.headers.get("X-Nom", "")))
    total = request.content_length
    if total is None:
        raise web.HTTPLengthRequired()
    verifier_place(ENVOIS, total)
    dossier = ENVOIS / secrets.token_hex(8)
    dossier.mkdir()
    try:
        recu = 0
        with open(dossier / nom, "wb") as f:
            async for bloc in request.content.iter_chunked(BLOC):
                f.write(bloc)
                recu += len(bloc)
        if recu != total:
            raise web.HTTPBadRequest(text="Copie interrompue.")
        pour = destinataires(etat, request.headers.get("X-Pour", "").split(","))
        m = etat.message(lot, "pc", pour)
        # Les vidéos suivantes du lot, annoncées : sinon l'iPhone copierait la première avant de savoir qu'il y a un choix à faire.
        m["a_venir"] = int(suite) if (suite := request.headers.get("X-Suite", "")).isdecimal() and len(suite) < 5 else 0
        etat.ajouter_fichier(m, nom, dossier / nom, total, True)
    except BaseException:
        shutil.rmtree(dossier, ignore_errors=True)
        raise
    etat.fil_change()
    return web.json_response({"ok": True})


async def pc_chemins(request):
    """Fichiers passés par le clic droit ou déposés sur l'icône du Bureau : on les sert sur place, sans copie."""
    etat, trouves, demande = request.app[ETAT], [], await request.json()
    for texte in demande["chemins"]:
        racine = Path(texte)
        trouves += [racine] if racine.is_file() else [p for p in racine.rglob("*") if p.is_file()]
    trouves = [p for p in trouves if p.name.lower() not in ("desktop.ini", "thumbs.db")]
    if trouves:
        m = etat.message(etat.lot_de("clic") if demande.get("clic") else secrets.token_hex(8), "pc", destinataires(etat, None))
        for p in trouves:
            etat.ajouter_fichier(m, p.name, p, p.stat().st_size, False)
        if demande.get("clic"):  # un appel par fichier, dans un ordre quelconque
            m["fichiers"].sort(key=lambda f: f["nom"].lower())
        etat.fil_change()
    return web.json_response({"ajoutes": len(trouves)})


async def pc_convertir(request):
    etat, demande = request.app[ETAT], await request.json()
    m = next((m for m in etat.fil if m["id"] == demande.get("id")), None)
    choisis = [f for f in (m or {"fichiers": []})["fichiers"] if f["statut"] == "recu" and f["id"] not in etat.conversions
               and Path(f["nom"]).suffix.lower() in HEIC and Path(f["chemin"]).is_file()]
    if not choisis:
        raise web.HTTPNotFound(text="Il n'y a plus de photo HEIC à convertir ici.")
    lancer_conversion(etat, choisis)
    etat.fil_change()
    return web.json_response({"ok": True})


async def pc_reglages(request):
    etat, demande = request.app[ETAT], await request.json()
    if "jpg" in demande:
        etat.reglages["jpg"] = bool(demande["jpg"])
    if demande.get("rangement") in ("", "jour", "appareil"):
        etat.reglages["rangement"] = demande["rangement"]
    if demande.get("balle") in BALLES:
        etat.reglages["balle"] = demande["balle"]
    if "fond" in demande:
        etat.reglages["fond"] = bool(demande["fond"])
        veille.demarrer_avec_windows(etat.reglages["fond"])
    etat.enregistrer()
    etat.vif_change()
    return web.json_response(etat.reglages)


async def pc_caractere(request):
    demande = await request.json()
    return web.json_response({"caractere": request.app[ETAT].changer_caractere(demande.get("id"), demande.get("cle"))})


async def pc_reception(request):
    """Choisir où arrivent les fichiers. Ceux qui sont déjà là restent où ils sont."""
    etat, coffre, demande = request.app[ETAT], request.app[BOITE], await request.json()
    dossier = ""
    if demande.get("quoi") == "parcourir":
        dossier = await asyncio.to_thread(veille.choisir_dossier, "Le dossier où arrivent les fichiers", str(RECUS))
        if not dossier:
            return web.json_response({"ok": False})
        dossier, suivi = Path(dossier), (etat.reglages["exports"] or {}).get("dossier")
        if dossier == DONNEES or DONNEES in dossier.parents:
            raise web.HTTPConflict(text="C'est le dossier où l'appli range ses propres données. Choisis-en un autre.")
        if suivi and (dossier == Path(suivi) or dossier in Path(suivi).parents):
            raise web.HTTPConflict(text="Ce dossier part déjà tout seul vers tes téléphones. Choisis-en un autre, sinon ce qui arrive repartirait aussitôt.")
        essai = dossier / f".{secrets.token_hex(6)}.partiel"
        try:
            essai.touch()
            essai.unlink()
        except OSError:
            raise web.HTTPConflict(text="Windows ne laisse pas écrire dans ce dossier. Choisis-en un autre.") from None
    if etat.depots or etat.occupe():  # demandé après le choix : la fenêtre de Windows a pu rester ouverte longtemps
        raise web.HTTPConflict(text="Un fichier est en train de passer. Change de dossier quand il est arrivé.")
    if coffre.ouverte:
        raise web.HTTPConflict(text="La boîte à médias est ouverte. Ferme-la d'abord, puis change de dossier.")
    etat.reglages["reception"] = str(dossier) if dossier and dossier != RECUS_ORIGINE else ""
    etat.placer_reception()
    coffre.recus = RECUS
    etat.enregistrer()
    etat.vif_change()
    return web.json_response({"ok": True})


# --- l'envoi automatique d'un dossier

def envoyer_exports(etat, chemins):
    """Fait partir des fichiers terminés. Faux si les téléphones choisis ne sont plus là : ils attendront."""
    voulus = (etat.reglages["exports"] or {}).get("pour", [])
    pour = [q for q in voulus if q in etat.appareils] if voulus else list(etat.appareils)
    if voulus and not pour:
        return False
    textes = {str(c) for c in chemins}
    for m in [m for m in etat.fil if m.get("auto")]:  # réexporté sous le même nom : l'ancienne version n'existe plus
        for f in [f for f in m["fichiers"] if f["chemin"] in textes]:
            if len(m["fichiers"]) == 1:
                etat.retirer(m)
            else:
                m["fichiers"].remove(f)
    m = etat.message(secrets.token_hex(8), "pc", pour)
    m["auto"] = True
    for c in chemins:
        etat.ajouter_fichier(m, c.name, c, c.stat().st_size, False)
    etat.fil_change()
    return True


async def surveiller_exports(etat, exports):
    avant = None
    while True:
        try:
            await exports.tour()
        except Exception:  # un regard raté ne doit pas arrêter les suivants
            journal.exception("envoi automatique")
        if (d := exports.decrire()) != avant:
            avant = d
            etat.vif_change()
        await asyncio.sleep(2)


def interdits():
    return [RECUS, DONNEES]


async def pc_propositions(request):
    """Des dossiers à proposer : ceux où des vidéos sont apparues, et ceux d'où viennent les derniers envois."""
    etat = request.app[ETAT]
    connus = {Path(f["chemin"]).parent for m in etat.fil if m["de"] == "pc" for f in m["fichiers"] if not f["copie"]}
    return web.json_response(await asyncio.to_thread(proposer, connus, interdits()))


async def pc_exports(request):
    etat, exports, d = request.app[ETAT], request.app[EXPORTS], await request.json()
    quoi, dossier = d.get("quoi"), d.get("dossier")
    if quoi == "parcourir":
        dossier = await asyncio.to_thread(veille.choisir_dossier, "Le dossier à envoyer automatiquement", (etat.reglages["exports"] or {}).get("dossier"))
        if not dossier:
            return web.json_response({"ok": False})
    if quoi in ("choisir", "parcourir"):
        dossier = Path(str(dossier))
        if not dossier.is_absolute() or not dossier.is_dir():
            raise web.HTTPNotFound(text="Ce dossier est introuvable.")
        if any(dossier == x or x in dossier.parents for x in interdits()):
            raise web.HTTPConflict(text="C'est là qu'arrivent les fichiers de tes téléphones. Choisis-en un autre, sinon ils repartiraient aussitôt.")
        try:
            await exports.choisir(dossier)
        except OSError:
            raise web.HTTPForbidden(text="Windows ne laisse pas lire ce dossier.")
        if not etat.reglages["fond"]:  # sans cela, rien ne partirait une fois la fenêtre fermée
            etat.reglages["fond"] = True
            veille.demarrer_avec_windows(True)
    elif quoi == "pour" and etat.reglages["exports"]:
        etat.reglages["exports"]["pour"] = [q for q in d.get("pour", []) if q in etat.appareils]
    elif quoi == "arreter":
        exports.arreter()
    else:
        raise web.HTTPBadRequest(text="Demande inconnue.")
    etat.enregistrer()
    etat.vif_change()
    return web.json_response({"ok": True})


async def pc_fichier(request):
    """Le fichier lui-même, quand on le fait glisser hors de la fenêtre."""
    _, f, chemin = fichier_a_servir(request)
    return web.FileResponse(chemin, headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(f['nom'])}",
                                             "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})


async def pc_relayer(request):
    """Fait suivre un message aux appareils qui ne l'ont pas."""
    etat, demande = request.app[ETAT], await request.json()
    m = next((m for m in etat.fil if m["id"] == demande.get("id")), None)
    if m is None:
        raise web.HTTPNotFound(text="Ce message n'est plus dans la conversation.")
    autres = [q for q in etat.appareils if q != m["de"] and q not in m["pour"]]
    if m["de"] == "pc":
        m["pour"] += autres
    elif autres and "texte" in m:
        etat.fil.append({**m, "id": secrets.token_hex(8), "de": "pc", "pour": autres, "date": time.time()})
    elif autres:
        la = [f for f in m["fichiers"] if f["statut"] == "recu" and Path(f["chemin"]).is_file()]
        if not la:
            raise web.HTTPNotFound(text="Ces fichiers ont été déplacés ou supprimés.")
        suite = etat.message(secrets.token_hex(8), "pc", autres)
        for f in la:
            etat.ajouter_fichier(suite, f["nom"], f["chemin"], f["taille"], False)
    etat.fil_change()
    return web.json_response({"ok": True})


async def pc_retirer(request):
    etat, demande = request.app[ETAT], await request.json()
    for m in [m for m in etat.fil if demande.get("tout") or m["id"] == demande.get("id")]:
        etat.retirer(m)
    etat.fil_change()
    return web.json_response({"ok": True})


async def pc_ouvrir(request):
    demande = await request.json()
    if demande.get("boite"):
        d = request.app[BOITE].d
        if not d or not Path(d["dossier"]).is_dir():
            raise web.HTTPNotFound(text="Le dossier de la boîte a été déplacé ou supprimé.")
        os.startfile(d["dossier"])
        return web.json_response({"ok": True})
    if demande.get("id") is None:
        os.startfile(RECUS)
        return web.json_response({"ok": True})
    _, f = request.app[ETAT].trouver(demande["id"])
    chemin = Path(f["chemin"])
    if not chemin.is_file():
        raise web.HTTPNotFound(text="Ce fichier a été déplacé ou supprimé.")
    if chemin.suffix.lower() in OUVRABLES and not demande.get("dossier"):
        os.startfile(chemin)
    else:
        subprocess.Popen(f'explorer.exe /select,"{chemin}"')
    return web.json_response({"ok": True})


async def pc_vignette(request):
    return await vignette(fichier_a_servir(request)[2], 640)


async def pc_video(request):
    chemin = fichier_a_servir(request)[2]
    if chemin.suffix.lower() not in VIDEOS:
        raise web.HTTPNotFound()
    return web.FileResponse(chemin)


async def pc_passe(request):
    request.app[ETAT].passer("pc")
    return web.json_response({"ok": True})


async def pc_geste(request):
    demande = await request.json()
    request.app[ETAT].faire_signe("pc", demande.get("id"), demande.get("quoi"))
    return web.json_response({"ok": True})


async def pc_guide(request):
    """Fait avancer le guide de l'iPhone depuis le PC, ou le range (étape absente)."""
    etat, d = request.app[ETAT], await request.json()
    g = etat.guide_de(d.get("id"))
    if g:
        etat.suivre_guide(d["id"], g["nom"], d.get("etape"), "pc")
    return web.json_response({"ok": True})


async def pc_oublier(request):
    """Coupe l'accès d'un appareil. Pour revenir, il devra demander, et on l'acceptera ou non ici."""
    request.app[ETAT].entree.retirer((await request.json()).get("id"))
    return web.json_response({"ok": True})


async def pc_entree(request):
    """La réponse à un téléphone qui demande à entrer."""
    entree, d = request.app[ETAT].entree, await request.json()
    if not d.get("oui"):
        entree.refuser(d.get("id"))
    elif not entree.accepter(d.get("id")):
        raise web.HTTPGone(text="Ce téléphone n'attend plus. Rouvre la page dessus.")
    return web.json_response({"ok": True})


async def pc_code(request):
    request.app[ETAT].entree.changer_code()
    return web.json_response({"ok": True})


async def pc_fusionner(request):
    """Deux noms pour un seul téléphone : on n'en garde qu'un."""
    etat, d = request.app[ETAT], await request.json()
    deux = [d.get("id"), d.get("avec")]
    if len(set(deux)) != 2 or any(q not in etat.appareils for q in deux):
        raise web.HTTPNotFound(text="Un de ces appareils n'est plus là.")
    if any(etat.entree.en_copie(q) for q in deux):
        raise web.HTTPConflict(text="Attends la fin de la copie, puis recommence.")
    etat.entree.fusionner(*sorted(deux, key=etat.entree.merite, reverse=True))
    return web.json_response({"ok": True})


async def pc_liaison(request):
    liaison = request.app[LIAISON]
    if (await request.json()).get("ouvrir"):
        await liaison.demarrer()
    else:
        await liaison.arreter()
    return web.json_response(liaison.decrire())


async def pc_conseil_vu(request):
    etat = request.app[ETAT]
    etat.conseil, etat.lent_depuis = False, time.monotonic() + 1800  # on n'insiste pas avant une demi-heure
    etat.vif_change()
    return web.json_response({"ok": True})


# ---------------------------------------------------------------- démarrage

def finir_les_soirs(etat, dire):
    """Une copie du soir est finie quand l'iPhone se tait. On note le compte, et on le dit si personne ne regarde."""
    for qui, s in list(etat.soirs.items()):
        if time.monotonic() - s["vu"] < SILENCE_SOIR:
            continue
        del etat.soirs[qui]
        a = etat.appareils.get(qui)
        if a and a.get("soir"):
            a["soir"].update(derniere=time.time(), neuves=s["neuves"])
        journal.info("copie du soir finie : %d nouvelles, %d déjà là", s["neuves"], s["deja"])
        etat.garder_memoire()
        etat.fil_change()
        if a and s["neuves"]:
            dire("Copie du soir", f"{s['neuves']} {'photo' if s['neuves'] == 1 else 'photos'} de {a['nom']} {'est' if s['neuves'] == 1 else 'sont'} sur le PC.")


async def rester_pret(etat, coffre, icone):
    """Tient l'icône près de l'heure et l'éveil du PC en accord avec ce qui se passe, et prévient quand la fenêtre est fermée."""
    eveille, ouverte, dits = False, coffre.ouverte, {m["id"]: len(m["fichiers"]) for m in etat.fil}
    frappes = set()  # demandes d'entrée déjà signalées

    def dire(titre, texte):
        if icone and not etat.fenetres:
            icone.dire(titre, texte)

    while True:
        coffre.veiller()
        if icone:
            icone.montrer(etat.reglages["fond"] or coffre.ouverte)
        if coffre.ouverte != eveille:
            eveille = coffre.ouverte
            veille.garder_eveille(eveille)
        if ouverte and not coffre.ouverte and coffre.d and coffre.d["photos"]:
            n = len(coffre.d["photos"])
            dire("La boîte à médias est fermée", f"{n} {'fichier' if n == 1 else 'fichiers'} dans {Path(coffre.d['dossier']).name}.")
        ouverte = coffre.ouverte
        finir_les_soirs(etat, dire)
        etat.entree.balayer()
        for q in set(etat.entree.demandes) - frappes:
            dire("Un téléphone veut entrer", f"Son signe : {etat.entree.signe(q)}. Ouvre Sabi Pass Pass pour répondre.")
        frappes = set(etat.entree.demandes)
        for m in etat.fil:
            n = len(m["fichiers"])
            if m.get("auto") and m["id"] not in dits:
                dits[m["id"]] = n
                quoi = m["fichiers"][0]["nom"] if n == 1 else f"{n} fichiers"
                dire("Prêt pour le téléphone", f"{quoi} t'attend{'' if n == 1 else 'ent'}. Lance « Recevoir du PC » ou ouvre la page.")
            if m["de"] == "pc" or m.get("soir") or dits.get(m["id"]) == n or any(f["statut"] == "encours" for f in m["fichiers"]):
                continue
            if time.time() - m["date"] > 6:  # le temps qu'un lot arrive en entier
                if m["id"] not in dits:
                    dire(etat.appareils.get(m["de"], {}).get("nom", "iPhone"), m.get("texte") or (m["fichiers"][0]["nom"] if n == 1 else f"{n} fichiers sont arrivés."))
                dits[m["id"]] = n
        await asyncio.sleep(1)


async def battre(etat):
    """Diffuse la progression pendant un transfert, et repère un départ ou une liaison lente."""
    avant = None
    while True:
        await asyncio.sleep(0.25)
        maintenant, lents, rapides = time.monotonic(), False, False
        for qui in etat.appareils:
            debit = etat.debit("tel", qui) + etat.debit("pc", qui)
            if debit and etat.liaison_de(qui) == "box" and debit < LENT:
                lents = lents or etat.restant("tel", qui) + etat.restant("pc", qui) > 3e6
            elif debit:
                rapides = True
        if lents:
            etat.lent_depuis = etat.lent_depuis or maintenant
            if maintenant - etat.lent_depuis > 6:
                etat.conseil = True
        elif rapides or (etat.lent_depuis or 0) <= maintenant:
            etat.lent_depuis = None
        if rapides and not lents:
            etat.conseil = False
        presents, occupe = etat.presents(), etat.occupe()
        oubliee = etat.balle["chez"] != "pc" and maintenant - etat.balle["depuis"] > 15
        if oubliee or etat.balle["chez"] not in ("pc", *presents):
            etat.balle = {"chez": "pc", "serie": 0, "depuis": 0.0}
        resume = (presents, occupe, etat.conseil, etat.balle["chez"])
        if occupe or resume != avant:
            etat.vif_change()
        avant = resume


async def surveiller_inactivite(etat, coffre):
    """Coupe le serveur quand la fenêtre est fermée depuis un moment, sauf s'il doit rester prêt.

    On compte des tics et non des secondes, pour ne pas s'arrêter au réveil du PC.
    """
    tics = 0
    while tics < TICS_AVANT_ARRET:
        await asyncio.sleep(TIC)
        tics = 0 if etat.fenetres or etat.occupe() or etat.reglages["fond"] or coffre.ouverte else tics + 1
    etat.fin.set()


def fabriquer_apps(etat, liaison, coffre, exports):
    tel = web.Application(middlewares=[garde_tel])
    tel.add_routes([
        web.get("/ping", tel_ping),
        web.get("/t/{code}/", tel_page),
        web.get("/t/{code}/gardien.js", tel_gardien),
        web.get("/t/{code}/s/{nom}", ecran),
        web.get("/t/{code}/adresse", tel_adresse),
        web.get("/t/{code}/entree", tel_entree),
        web.post("/t/{code}/entree", tel_entree),
        web.get("/t/{code}/certificat", tel_certificat),
        web.get("/t/{code}/flux", tel_flux),
        web.post("/t/{code}/ici", tel_ici),
        web.post("/t/{code}/texte", tel_texte),
        web.post("/t/{code}/nom", tel_nom),
        web.post("/t/{code}/caractere", tel_caractere),
        web.post("/t/{code}/passe", tel_passe),
        web.post("/t/{code}/geste", tel_geste),
        web.post("/t/{code}/guide", tel_guide),
        web.get("/t/{code}/v/{id}", tel_vignette),
        web.get(r"/t/{code}/bloc/{id}/{n:\d+}", tel_bloc),
        web.get("/t/{code}/f/{id}/{nom}", tel_fichier),
        web.post("/t/{code}/statut", tel_statut),
        web.post("/t/{code}/debut", tel_debut),
        web.post(r"/t/{code}/depot/{id}/{n:\d+}", tel_depot),
        web.post("/t/{code}/raccourci", tel_raccourci),
        web.get("/t/{code}/recevoir", tel_recevoir),
        web.post("/t/{code}/retirer", tel_retirer),
        web.post("/t/{code}/soir", tel_soir),
        web.post("/t/{code}/boite", regler_boite),
        web.get("/t/{code}/boite/qr", qr_boite),
        web.get("/t/{code}/boite/v/{id}", vignette_boite),
        *boite.ROUTES,
    ])
    pc = web.Application(middlewares=[garde_pc])
    pc.add_routes([
        web.get("/", pc_page),
        web.get("/s/{nom}", ecran),
        web.get("/favicon.ico", pc_icone),
        web.get("/api/ping", pc_ping),
        web.post("/api/quitter", pc_quitter),
        web.get("/api/flux", pc_flux),
        web.get("/api/qr/boite", qr_boite),
        web.get("/api/qr/{quoi}", pc_qr),
        web.post("/api/boite", regler_boite),
        web.get("/api/boite/v/{id}", vignette_boite),
        *boite.ROUTES_PC,
        web.get("/api/v/{id}", pc_vignette),
        web.get("/api/video/{id}", pc_video),
        web.get("/api/fichier/{id}", pc_fichier),
        web.post("/api/convertir", pc_convertir),
        web.post("/api/reglages", pc_reglages),
        web.post("/api/caractere", pc_caractere),
        web.post("/api/reception", pc_reception),
        web.get("/api/exports", pc_propositions),
        web.post("/api/exports", pc_exports),
        web.post("/api/texte", pc_texte),
        web.post("/api/ajouter", pc_ajouter),
        web.post("/api/chemins", pc_chemins),
        web.post("/api/retirer", pc_retirer),
        web.post("/api/ouvrir", pc_ouvrir),
        web.post("/api/liaison", pc_liaison),
        web.post("/api/passe", pc_passe),
        web.post("/api/geste", pc_geste),
        web.post("/api/guide", pc_guide),
        web.post("/api/oublier", pc_oublier),
        web.post("/api/entree", pc_entree),
        web.post("/api/code", pc_code),
        web.post("/api/fusionner", pc_fusionner),
        web.post("/api/relayer", pc_relayer),
        web.post("/api/conseil-vu", pc_conseil_vu),
    ])
    for app in (tel, pc):
        app[ETAT], app[LIAISON], app[BOITE], app[EXPORTS], app[boite.ECRAN] = etat, liaison, coffre, exports, servir_ecran
    return tel, pc


def page_sure(app):
    """Prépare le https. En cas d'échec tout marche encore, sauf le menu Partager."""
    try:
        chaine, cle, racine = certificat.preparer(DONNEES / "certificat", socket.gethostname().lower() + ".local")
        contexte = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        contexte.load_cert_chain(chaine, cle)
    except Exception:
        journal.exception("pas de page sécurisée")
        return None
    app[RACINE] = racine
    return contexte


def ignorer_coupures(boucle, contexte):
    # Sous Windows, asyncio signale comme une erreur chaque connexion que l'iPhone ferme sans prévenir.
    if not isinstance(contexte.get("exception"), ConnectionError):
        boucle.default_exception_handler(contexte)


async def principal():
    asyncio.get_running_loop().set_exception_handler(ignorer_coupures)
    etat = Etat()
    liaison = Liaison(etat)
    coffre = Boite(DONNEES, RECUS, etat.vif_change)
    exports = Exports(etat, DONNEES, lambda chemins: envoyer_exports(etat, chemins))
    boucle = asyncio.get_running_loop()
    ouvrir = lambda: subprocess.Popen(veille.commande_lanceur())
    icone = None if veille.SANS_WINDOWS else veille.Icone([("Ouvrir Sabi Pass Pass", ouvrir), ("Quitter", lambda: boucle.call_soon_threadsafe(etat.fin.set))])
    for reste in RECUS.glob(".*.partiel"):
        reste.unlink(missing_ok=True)
    lanceurs = []
    tel, pc = fabriquer_apps(etat, liaison, coffre, exports)
    contexte = page_sure(tel)
    for app, portes in ((tel, [("0.0.0.0", PORT_TEL, None), ("0.0.0.0", PORT_SUR, contexte)]), (pc, [("127.0.0.1", PORT_PC, None)])):
        # Pas de journal des accès : les adresses contiennent le code secret.
        lanceur = web.AppRunner(app, access_log=None, handler_cancellation=True, shutdown_timeout=3)
        await lanceur.setup()
        for hote, port, chiffre in portes:
            if port != PORT_SUR or chiffre:
                await web.TCPSite(lanceur, hote, port, ssl_context=chiffre).start()
        lanceurs.append(lanceur)
    journal.info("démarré")
    taches = [asyncio.create_task(battre(etat)), asyncio.create_task(surveiller_inactivite(etat, coffre)),
              asyncio.create_task(rester_pret(etat, coffre, icone)), asyncio.create_task(surveiller_exports(etat, exports))]
    try:
        await etat.fin.wait()
    finally:
        coffre.jeu.eteindre()
        await liaison.arreter()
        for t in taches:
            t.cancel()
        if icone:
            icone.finir()
        for lanceur in lanceurs:
            await lanceur.cleanup()
    journal.info("arrêté")


if __name__ == "__main__":
    DONNEES.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=DONNEES / "journal.log", encoding="utf-8", level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s")
    try:
        asyncio.run(principal())
    except KeyboardInterrupt:
        pass
    except Exception:
        journal.exception("arrêt sur erreur")
        raise
