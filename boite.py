"""La boîte à médias : une adresse à part, valable un soir, un jour ou une semaine, où des invités déposent photos, vidéos et sons.

Un invité n'est pas un appareil de la conversation : il n'en voit rien, il ne peut que déposer, et
retirer ce qu'il a lui-même déposé. S'il est ouvert, l'album lui montre aussi ce que les autres ont mis.
L'adresse meurt avec la boîte. Les fichiers, eux, restent dans leur dossier, un par personne.
"""
import asyncio
import hmac
import json
import re
import secrets
import time
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from aiohttp import web

import jeu
from medias import sorte_de, vignette
from outils import BLOC, PAS, ecrire, journal, nom_libre, nom_propre, poser, verifier_place

MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")
MAX_INVITES = 150
MAX_PHOTOS = 800  # par invité
MAX_TAILLE = 4 * 1024 ** 3
MARGE = 3000  # Mo à laisser libres sur le disque : des inconnus écrivent dessus toute la soirée
SILENCE = 1800  # un envoi muet aussi longtemps est abandonné


def fin_de(duree, maintenant=None):
    """L'instant où la boîte se ferme : au petit matin, dans un jour, ou quand on le décide (une semaine au plus)."""
    d = maintenant or datetime.now()
    if duree == "jour":
        return (d + timedelta(days=1)).timestamp()
    if duree == "libre":
        return (d + timedelta(days=7)).timestamp()
    matin = d.replace(hour=6, minute=0, second=0, microsecond=0)
    # Ouverte à 3 h du matin, elle doit encore servir : il faut au moins trois heures devant soi.
    return (matin if matin - d > timedelta(hours=3) else matin + timedelta(days=1)).timestamp()


def reconnaitre(tete):
    """Vrai si ces premiers octets sont ceux d'une photo, d'une vidéo ou d'un son, quel que soit le nom du fichier."""
    return (tete[:3] == b"\xff\xd8\xff" or tete[:8] == b"\x89PNG\r\n\x1a\n" or tete[:4] in (b"GIF8", b"II*\0", b"MM\0*", b"\x1aE\xdf\xa3", b"FUJI")
            or tete[:4] == b"RIFF" and tete[8:12] in (b"WEBP", b"WAVE") or tete[:2] == b"BM" or tete[4:8] in (b"ftyp", b"moov", b"wide", b"mdat")
            or tete[:3] == b"ID3" or tete[:4] in (b"fLaC", b"OggS", b"caff") or tete[:4] == b"FORM" and tete[8:11] == b"AIF" or tete[:5] == b"#!AMR"
            or tete[:1] == b"\xff" and tete[1:2] in (b"\xfb", b"\xf3", b"\xf2", b"\xf1", b"\xf9"))  # mp3 et aac sans étiquette


class Boite:
    def __init__(self, donnees, recus, prevenir):
        self.fichier, self.recus, self.prevenir = donnees / "boite.json", recus, prevenir
        self.d = None
        if self.fichier.exists():
            try:
                self.d = json.loads(self.fichier.read_text("utf-8"))
            except ValueError:
                journal.warning("boite.json illisible, la boîte est oubliée")
        self.depots = {}  # envois en cours : id -> détails
        self.vus = {}  # invité -> dernier signe de vie
        self.jeu = jeu.Jeu(self.nom_de)

    # --- la vie de la boîte

    @property
    def ouverte(self):
        return bool(self.d) and not self.d["fermee"] and time.time() < self.d["fin"]

    def garder(self):
        if self.d is None:
            self.fichier.unlink(missing_ok=True)
        else:
            ecrire(self.fichier, json.dumps(self.d, ensure_ascii=False))
        self.prevenir()

    def ouvrir(self, titre, duree, album):
        jour = datetime.now()
        titre, date = " ".join(str(titre or "").split())[:40], f"{jour.day} {MOIS[jour.month - 1]}"
        dossier = self.recus / nom_libre(self.recus, nom_propre(f"Boîte à médias, {titre or date}"))
        titre = titre or f"Boîte du {date}"
        dossier.mkdir(parents=True)
        self.abandonner()
        self.jeu.arreter()
        self.d = {"code": secrets.token_urlsafe(9), "titre": titre, "debut": time.time(), "fin": fin_de(duree), "fermee": False,
                  "album": bool(album), "dossier": str(dossier), "invites": {}, "photos": []}
        journal.info("boîte à médias ouverte")
        self.garder()

    def fermer(self):
        if self.d and not self.d["fermee"]:
            self.d["fermee"] = True
            self.d["fin"] = min(self.d["fin"], time.time())
            self.abandonner()
            self.jeu.arreter()
            if not self.d["photos"]:  # rien dedans : le dossier vide ne servirait à rien
                try:
                    Path(self.d["dossier"]).rmdir()
                except OSError:
                    pass
            journal.info("boîte à médias fermée, %d fichiers", len(self.d["photos"]))
            self.garder()

    def rouvrir(self, duree):
        if self.d:
            Path(self.d["dossier"]).mkdir(parents=True, exist_ok=True)
            self.d.update(fermee=False, fin=fin_de(duree))
            self.garder()

    def oublier(self):
        """Range la carte de l'écran. Les fichiers restent dans leur dossier."""
        self.fermer()
        self.d = None
        self.garder()

    def veiller(self):
        """Appelé régulièrement : ferme la boîte à l'heure dite et jette les envois abandonnés en route."""
        if self.d and not self.d["fermee"] and time.time() >= self.d["fin"]:
            self.fermer()
        for ident in [i for i, e in self.depots.items() if time.monotonic() - e["vu"] > SILENCE]:
            self.jeter(ident)

    def jeter(self, ident):
        envoi = self.depots.pop(ident, None)
        if envoi:
            envoi["partiel"].unlink(missing_ok=True)
            self.jeu.selfie_perdu(ident)

    def abandonner(self):
        for ident in list(self.depots):
            self.jeter(ident)

    # --- ce qu'on en montre

    def decrire(self):
        """La boîte vue de son propriétaire."""
        if not self.d:
            return None
        parts, sortes = {}, {}
        for p in self.d["photos"]:
            parts[p["de"]] = parts.get(p["de"], 0) + 1
            sortes[sorte_de(p["nom"])] = sortes.get(sorte_de(p["nom"]), 0) + 1
        occupes = {e["de"] for e in self.depots.values()}
        return {
            "titre": self.d["titre"], "ouverte": self.ouverte, "debut": self.d["debut"], "fin": self.d["fin"], "album": self.d["album"], "code": self.d["code"],
            "photos": len(self.d["photos"]), "sortes": sortes, "octets": sum(p["taille"] for p in self.d["photos"]),
            "invites": [{"nom": i["nom"], "photos": parts.get(q, 0)} for q, i in self.d["invites"].items() if parts.get(q)],
            # Venus, mais qui n'ont encore rien mis ni rien commencé. Ceux qui ont donné leur prénom d'abord.
            "attendus": [self.nom_de(q) for q in sorted(self.d["invites"], key=lambda q: not self.d["invites"][q]["nom"]) if not parts.get(q) and q not in occupes],
            "la": sum(time.monotonic() - vu < 30 for vu in self.vus.values()), "encours": len(self.depots),
            "dernieres": [{"id": p["id"], "de": self.nom_de(p["de"]), "sorte": sorte_de(p["nom"]), "gage": p.get("gage", False)} for p in self.d["photos"][-40:]],
        }

    def nom_de(self, qui):
        """Un prénom, ou « Invité 3 » : dans le jeu, il faut pouvoir se distinguer."""
        invite = (self.d or {"invites": {}})["invites"].get(qui, {})
        return invite.get("nom") or f"Invité {invite.get('numero', '')}".strip()

    def dossier_de(self, qui):
        """Un dossier par personne. Il prend son prénom, même si elle le donne après son premier dépôt."""
        racine, invite, voulu = Path(self.d["dossier"]), self.d["invites"][qui], nom_propre(self.nom_de(qui))
        ancien = invite.get("dossier")
        if ancien and re.fullmatch(re.escape(voulu) + r"( \(\d+\))?", ancien):
            return racine / ancien
        nom = nom_libre(racine, voulu)
        if ancien and (racine / ancien).is_dir():
            try:
                (racine / ancien).rename(racine / nom)
            except OSError:  # un de ses fichiers est ouvert : ce sera pour la prochaine fois
                return racine / ancien
            for p in self.d["photos"]:
                if Path(p["chemin"]).parent == racine / ancien:
                    p["chemin"] = str(racine / nom / p["nom"])
        invite["dossier"] = nom
        return racine / nom

    def trouver(self, ident):
        p = next((p for p in (self.d or {"photos": []})["photos"] if p["id"] == ident), None)
        if p is None or not Path(p["chemin"]).is_file():
            raise web.HTTPNotFound(text="Ce fichier n'est plus dans la boîte.")
        return p

    # --- les invités

    def entrer(self, qui):
        invites = self.d["invites"]
        if qui not in invites:
            if len(invites) >= MAX_INVITES:
                raise web.HTTPForbidden(text="La boîte a déjà trop d'invités.")
            invites[qui] = {"nom": "", "numero": len(invites) + 1}
        self.vus[qui] = time.monotonic()
        return invites[qui]

    def commencer(self, qui, nom, taille, gage=False):
        nom = nom_propre(nom)
        if gage:
            nom = "balle brûlante" + Path(nom).suffix
        if not sorte_de(nom):
            raise web.HTTPUnsupportedMediaType(text="La boîte ne prend que des photos, des vidéos et des sons.")
        if not 0 < taille <= MAX_TAILLE:
            raise web.HTTPRequestEntityTooLarge(max_size=MAX_TAILLE, actual_size=taille, text="Ce fichier est trop gros pour la boîte.")
        if sum(p["de"] == qui for p in self.d["photos"]) + sum(e["de"] == qui for e in self.depots.values()) >= MAX_PHOTOS:
            raise web.HTTPForbidden(text="Tu as déjà mis beaucoup de fichiers. Demande à la personne qui reçoit d'ouvrir une autre boîte.")
        verifier_place(self.recus, taille + sum(e["taille"] for e in self.depots.values()), MARGE)
        ident = secrets.token_hex(8)
        partiel = self.recus / f".{secrets.token_hex(6)}.partiel"
        with open(partiel, "wb") as f:
            f.truncate(taille)
        self.depots[ident] = {"de": qui, "nom": nom, "taille": taille, "partiel": partiel, "finis": set(),
                              "total": -(-taille // BLOC), "vu": time.monotonic(), "gage": gage}
        if gage:
            self.jeu.selfie_part(qui, ident)
        self.prevenir()
        return ident

    def ranger(self, ident):
        envoi = self.depots[ident]
        with open(envoi["partiel"], "rb") as f:
            vraie = reconnaitre(f.read(16))
        if not vraie:
            del self.depots[ident]
            envoi["partiel"].unlink(missing_ok=True)
            self.jeu.selfie_perdu(ident)
            raise web.HTTPUnsupportedMediaType(text="Ce fichier n'est ni une photo, ni une vidéo, ni un son.")
        dossier = self.dossier_de(envoi["de"])
        dossier.mkdir(parents=True, exist_ok=True)
        final = poser(envoi["partiel"], dossier, envoi["nom"])
        del self.depots[ident]
        self.d["photos"].append({"id": ident, "de": envoi["de"], "nom": final.name, "chemin": str(final), "taille": envoi["taille"], "quand": time.time(), "gage": envoi["gage"]})
        self.garder()
        self.jeu.selfie_arrive(ident)


BOITE = web.AppKey("boite", Boite)


# ---------------------------------------------------------------- côté invité

def garder_invite(request):
    """Laisse passer un invité si son adresse est celle de la boîte ouverte. Sinon, la page explique."""
    boite, code, qui = request.app[BOITE], request.match_info.get("code", ""), request.query.get("q", "")
    if request.match_info.handler in (invite_page, invite_ecran):
        return  # la page elle-même ne contient rien de privé, et sait dire « cette boîte est fermée »
    if not boite.ouverte or not hmac.compare_digest(code.encode(), boite.d["code"].encode()):
        raise web.HTTPGone(text="Cette boîte est fermée.")
    if not re.fullmatch(r"[a-z0-9]{16}", qui):
        raise web.HTTPBadRequest(text="Invité inconnu.")
    boite.entrer(qui)
    request["invite"] = qui


async def invite_page(request):
    return request.app[ECRAN]("boite.html")


async def invite_ecran(request):
    return request.app[ECRAN](request.match_info["nom"])


async def invite_etat(request):
    boite, qui = request.app[BOITE], request["invite"]
    d = boite.d
    miennes = {p["id"]: p["nom"] for p in d["photos"] if p["de"] == qui}
    reponse = {"titre": d["titre"], "fin": d["fin"], "nom": d["invites"][qui]["nom"], "miennes": list(miennes), "noms": miennes, "album": d["album"],
               "jeu": {"joueurs": len(boite.jeu.presents()), "encours": boite.jeu.encours}}
    if d["album"]:
        reponse["photos"] = [{"id": p["id"], "de": boite.nom_de(p["de"]), "nom": p["nom"], "taille": p["taille"], "moi": p["de"] == qui,
                              "sorte": sorte_de(p["nom"])} for p in d["photos"]]
    return web.json_response(reponse, headers={"Cache-Control": "no-store"})


async def invite_nom(request):
    boite = request.app[BOITE]
    boite.d["invites"][request["invite"]]["nom"] = nom_propre(" ".join(str((await request.json()).get("nom", "")).split())[:24]).replace("fichier", "")
    if boite.d["invites"][request["invite"]].get("dossier"):
        boite.dossier_de(request["invite"])
    boite.garder()
    boite.jeu.change()
    return web.json_response({"ok": True})


async def invite_debut(request):
    d = await request.json()
    try:
        taille = int(d.get("taille", -1))
    except (TypeError, ValueError):
        taille = -1
    return web.json_response({"id": request.app[BOITE].commencer(request["invite"], str(d.get("nom", "")), taille, bool(d.get("gage")))})


async def invite_depot(request):
    boite, ident, n = request.app[BOITE], request.match_info["id"], int(request.match_info["n"])
    envoi = boite.depots.get(ident)
    if envoi is None or envoi["de"] != request["invite"]:
        if any(p["id"] == ident and p["de"] == request["invite"] for p in boite.d["photos"]):
            return web.json_response({"fini": True})  # réponse perdue puis renvoi : le travail est déjà fait
        raise web.HTTPGone(text="Cet envoi a été abandonné.")
    attendu = min(BLOC, envoi["taille"] - n * BLOC)
    if attendu <= 0 or request.content_length != attendu:
        raise web.HTTPBadRequest(text="Morceau incomplet.")
    recu = 0
    with open(envoi["partiel"], "r+b") as sortie:
        sortie.seek(n * BLOC)
        async for morceau in request.content.iter_chunked(PAS):
            recu += len(morceau)
            sortie.write(morceau)
            envoi["vu"] = time.monotonic()
    if recu != attendu:
        raise web.HTTPBadRequest(text="Morceau incomplet.")
    envoi["finis"].add(n)
    if len(envoi["finis"]) == envoi["total"] and ident in boite.depots:
        boite.ranger(ident)
        return web.json_response({"fini": True})
    return web.json_response({"fini": False})


async def invite_retirer(request):
    """Un invité change d'avis : son fichier quitte la boîte et le PC."""
    boite, ident = request.app[BOITE], (await request.json()).get("id")
    if ident in boite.depots and boite.depots[ident]["de"] == request["invite"]:
        boite.jeter(ident)
        boite.prevenir()
    for p in [p for p in boite.d["photos"] if p["id"] == ident and p["de"] == request["invite"]]:
        boite.d["photos"].remove(p)
        await asyncio.to_thread(Path(p["chemin"]).unlink, True)
        if Path(p["chemin"]).parent != Path(boite.d["dossier"]):
            try:
                Path(p["chemin"]).parent.rmdir()  # seulement s'il est vide
            except OSError:
                pass
        boite.garder()
        boite.jeu.selfie_perdu(ident)
    return web.json_response({"ok": True})


def photo_visible(request):
    boite = request.app[BOITE]
    p = boite.trouver(request.match_info["id"])
    if not boite.d["album"] and p["de"] != request["invite"]:
        raise web.HTTPNotFound(text="Ce fichier n'est pas à toi.")
    return p


async def invite_vignette(request):
    grande = "grande" in request.query
    return await vignette(Path(photo_visible(request)["chemin"]), 1400 if grande else 360)


async def invite_fichier(request):
    p = photo_visible(request)
    return web.FileResponse(p["chemin"], headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(p['nom'])}", "Cache-Control": "no-store"})


# ---------------------------------------------------------------- la balle brûlante

async def invite_jeu(request):
    boite = request.app[BOITE]
    debut = boite.d["debut"]
    encore = lambda: boite.ouverte and boite.d["debut"] == debut
    return await jeu.diffuser(request, boite.jeu, encore, request["invite"], lambda: boite.d["album"])


async def invite_jouer(request):
    partie, qui, d = request.app[BOITE].jeu, request["invite"], await request.json()
    quoi = d.get("quoi")
    if quoi == "entrer":
        partie.entrer(qui, d.get("genre"))
    elif quoi == "sortir":
        partie.sortir(qui)
    elif qui not in partie.joueurs:
        raise web.HTTPConflict(text="Tu n'es plus dans la partie.")
    elif quoi == "partir":
        partie.partir()
    elif quoi == "lancer":
        partie.lancer(qui, d.get("vers"), d.get("n"))
    elif quoi == "passer":
        partie.passer(qui)
    elif quoi == "arroser" and isinstance(d.get("coups"), int):
        partie.arroser(qui, d["coups"])
    elif quoi == "suite":
        partie.suite()
    else:
        raise web.HTTPBadRequest(text="Demande inconnue.")
    return web.json_response({"ok": True})


async def pc_jeu(request):
    """Le grand écran regarde la partie, sans y jouer."""
    boite = request.app[BOITE]
    return await jeu.diffuser(request, boite.jeu, lambda: boite.ouverte)


async def pc_jouer(request):
    partie, quoi = request.app[BOITE].jeu, (await request.json()).get("quoi")
    if quoi == "partir":
        partie.partir()
    elif quoi == "suite":
        partie.suite(chef=True)
    elif quoi == "arreter":
        partie.retour()
    else:
        raise web.HTTPBadRequest(text="Demande inconnue.")
    return web.json_response({"ok": True})


ECRAN = web.AppKey("ecran", object)  # la fonction qui sert les pages, fournie par le serveur

ROUTES = [
    web.get("/b/{code}/", invite_page),
    web.get("/b/{code}/s/{nom}", invite_ecran),
    web.get("/b/{code}/etat", invite_etat),
    web.post("/b/{code}/nom", invite_nom),
    web.post("/b/{code}/debut", invite_debut),
    web.post(r"/b/{code}/depot/{id}/{n:\d+}", invite_depot),
    web.post("/b/{code}/retirer", invite_retirer),
    web.get("/b/{code}/v/{id}", invite_vignette),
    web.get("/b/{code}/f/{id}", invite_fichier),
    web.get("/b/{code}/jeu", invite_jeu),
    web.post("/b/{code}/jeu", invite_jouer),
]
ROUTES_PC = [web.get("/api/boite/jeu", pc_jeu), web.post("/api/boite/jeu", pc_jouer)]
