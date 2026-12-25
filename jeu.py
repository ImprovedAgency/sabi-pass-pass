"""La balle brûlante, le jeu de la boîte à médias : on garde la balle pour marquer, on la lance avant qu'elle explose.

Le PC tient seul la montre. Les téléphones ne savent jamais quand elle va éclater, et rien dans ce
qu'ils reçoivent ne permet de le deviner. Un joueur est connu des autres par un numéro : l'identifiant
de son téléphone, qui permet d'agir à sa place, ne sort jamais d'ici.
"""
import asyncio
import json
import os
import random
import time

from aiohttp import web

MECHE = tuple(float(x) for x in os.environ.get("SPP_MECHE", "5,26").split(","))  # la manche dure au hasard entre ces deux temps
MANCHES = 5
MAX_JOUEURS = 24
MAX_CIBLES = 6  # au-delà, on ne saurait plus où lancer
VOL = .5  # le trajet de la balle d'un téléphone à l'autre
SURSIS = 1.1  # elle n'explose pas à peine arrivée : il faut avoir eu le temps de réagir
ABUS = 4  # sauf si tout le monde s'en débarrasse ainsi depuis trop longtemps
PRET, PREMIERE = 3.2, 5.2  # le compte à rebours, plus long la première fois pour lire la règle
GAGE, ENVOI, REGARD, SANS = 45, 40, 6.5, 3.4  # attendre le selfie, son envoi, le regarder, ou s'en passer
SUITE = 15  # après ce temps, n'importe qui peut relancer sans attendre le gage
ABSENCE, OUBLI = 3, 30  # un téléphone muet ne reçoit plus la balle, puis il quitte la partie
POINTS = 10  # par seconde
COULEURS = ("corail", "menthe", "ciel", "rose", "ambre", "violet", "indigo")


class Refus(web.HTTPConflict):
    def __init__(self, texte):
        super().__init__(text=texte)


class Jeu:
    def __init__(self, nom_de):
        self.nom_de = nom_de
        self.joueurs = {}  # identifiant secret -> joueur
        self.v, self.signal, self.minuterie, self.eteint = 0, asyncio.Event(), None, False
        self.numero = self.n = 0
        self.poser_salon()

    # --- mécanique

    def poser_salon(self):
        self.dans(None)
        self.phase, self.manche, self.limite = "salon", 0, None
        self.porteur = self.de = self.perdant = None
        self.debut = self.meche = self.depuis = 0.0
        self.cibles, self.podium, self.selfies = [], [], []
        self.fatale = False
        self.perdu = self.coups = 0
        self.gage = {"etat": "attend", "ident": None, "photo": None}

    def change(self):
        self.v += 1
        signal, self.signal = self.signal, asyncio.Event()
        signal.set()

    def dans(self, secondes, faire=None, *avec):
        """Une seule chose est attendue à la fois : la nouvelle remplace l'ancienne."""
        if self.minuterie:
            self.minuterie.cancel()
        self.minuterie = None if secondes is None else asyncio.get_running_loop().call_later(max(0, secondes), faire, *avec)

    def la(self, qui):
        j = self.joueurs.get(qui)
        return j is not None and (j["flux"] > 0 or time.monotonic() - j["vu"] < ABSENCE)

    def presents(self):
        return [q for q in self.joueurs if self.la(q)]

    @property
    def encours(self):
        return self.phase != "salon"

    def eteindre(self):
        """Le PC s'arrête : les écrans qui suivent la partie sont libérés."""
        self.eteint = True
        self.arreter()

    def arreter(self):
        self.joueurs.clear()
        self.poser_salon()
        self.change()

    # --- venir et partir

    def entrer(self, qui, genre):
        if qui in self.joueurs:
            self.joueurs[qui]["vu"] = time.monotonic()
            return self.change()
        if len(self.joueurs) >= MAX_JOUEURS:
            raise Refus("La partie est pleine. Attends la prochaine.")
        self.numero += 1
        prises = [j["couleur"] for j in self.joueurs.values()]
        self.joueurs[qui] = {"id": self.numero, "couleur": min(COULEURS, key=prises.count), "genre": "android" if genre == "android" else "iphone",
                             "points": 0, "gain": 0, "brules": 0, "recues": 0, "flux": 0, "vu": time.monotonic()}
        self.change()

    def sortir(self, qui):
        if self.joueurs.pop(qui, None):
            self.verifier()
            self.change()

    def verifier(self):
        """Quelqu'un est parti ou son écran s'est éteint : la partie continue sans rester bloquée."""
        maintenant = time.monotonic()
        if self.phase in ("salon", "podium"):
            for q in [q for q, j in self.joueurs.items() if not j["flux"] and maintenant - j["vu"] >= OUBLI]:
                del self.joueurs[q]
            if self.phase == "podium" and not self.joueurs:
                self.poser_salon()
        elif self.phase in ("pret", "vive"):
            la = self.presents()
            if len(la) < 2:
                self.poser_salon()
            elif self.phase == "vive" and self.porteur not in la:
                self.attraper(random.choice(la), self.porteur)
        elif self.phase == "boum" and self.perdant not in self.joueurs and self.gage["etat"] == "attend":
            self.regler_gage()
        self.change()

    def ecouter(self, qui, oui):
        j = self.joueurs.get(qui)
        if j is None:
            return
        j["flux"] += 1 if oui else -1
        j["vu"] = time.monotonic()
        if not oui and not self.eteint:
            boucle = asyncio.get_running_loop()
            boucle.call_later(ABSENCE + .1, self.verifier)
            boucle.call_later(OUBLI + .1, self.verifier)
        self.change()

    # --- la partie

    def partir(self):
        if self.phase not in ("salon", "podium"):
            raise Refus("La partie est déjà lancée.")
        if len(self.presents()) < 2:
            raise Refus("Il faut être au moins deux.")
        for q in [q for q in self.joueurs if not self.la(q)]:
            del self.joueurs[q]
        self.poser_salon()
        for j in self.joueurs.values():
            j.update(points=0, gain=0, brules=0)
        self.nouvelle_manche()

    def nouvelle_manche(self):
        la = self.presents()
        if len(la) < 2:
            self.poser_salon()
        elif self.manche >= MANCHES:
            self.finir()
        else:
            self.manche += 1
            for j in self.joueurs.values():
                j.update(gain=0, recues=0)
            # Qui vient de perdre repart avec la balle : c'est de quoi se refaire.
            self.porteur = self.perdant if self.perdant in la else random.choice(la)
            self.phase, self.perdant, self.de = "pret", None, None
            attente = PREMIERE if self.manche == 1 else PRET
            self.limite = time.monotonic() + attente
            self.dans(attente, self.allumer)
        self.change()

    def allumer(self):
        la = self.presents()
        if len(la) < 2:
            self.poser_salon()
            return self.change()
        self.phase, self.limite, self.fatale = "vive", None, False
        self.debut = time.monotonic()
        self.meche = self.debut + random.uniform(*MECHE)
        self.attraper(self.porteur if self.porteur in la else random.choice(la), None)
        self.change()

    def attraper(self, qui, de):
        maintenant = time.monotonic()
        self.porteur, self.de = qui, de
        self.depuis = maintenant + (VOL if de else 0)
        self.n += 1
        self.joueurs[qui]["recues"] += 1
        autres = [q for q in self.presents() if q != qui]
        if len(autres) > 2 and de in autres:
            autres.remove(de)  # à quatre et plus, on ne rend pas la balle à qui vient de la lancer
        random.shuffle(autres)
        self.cibles = sorted(autres, key=lambda q: self.joueurs[q]["recues"])[:MAX_CIBLES]
        quand = max(self.meche, self.depuis + SURSIS)
        if quand > self.meche + ABUS:
            quand = max(self.meche + ABUS, self.depuis + .15)
            self.fatale = self.depuis > self.meche + ABUS  # trop tard : elle éclate en arrivant
        self.dans(quand - maintenant, self.exploser)

    def gagne(self):
        return int(max(0.0, time.monotonic() - self.depuis) * POINTS)

    def lancer(self, qui, vers, n):
        if self.phase != "vive" or self.fatale or self.porteur != qui or n != self.n or time.monotonic() < self.depuis - .15:
            raise Refus("La balle n'est plus chez toi.")
        cible = next((q for q in self.cibles if q in self.joueurs and self.joueurs[q]["id"] == vers), None)
        if cible is None or not self.la(cible):
            raise Refus("Cette personne n'est plus là.")
        self.joueurs[qui]["gain"] += self.gagne()
        self.attraper(cible, qui)
        self.change()

    def exploser(self):
        if self.porteur not in self.joueurs:
            return self.verifier()
        j = self.joueurs[self.porteur]
        self.perdu = j["gain"] + self.gagne()
        j["gain"] = 0
        j["brules"] += 1
        for x in self.joueurs.values():
            x["points"] += x["gain"]
            x["gain"] = 0
        self.phase, self.perdant, self.porteur, self.cibles, self.coups = "boum", self.porteur, None, [], 0
        self.gage = {"etat": "attend", "ident": None, "photo": None}
        self.limite = time.monotonic() + GAGE
        self.dans(GAGE, self.regler_gage)
        self.change()

    def finir(self):
        self.phase, self.perdant, self.porteur, self.limite = "podium", None, None, None
        self.podium = sorted(self.joueurs, key=lambda q: (-self.joueurs[q]["points"], self.joueurs[q]["brules"], self.joueurs[q]["id"]))
        self.dans(180, self.retour)

    def retour(self):
        self.poser_salon()
        self.verifier()

    # --- le gage : un selfie, si on veut bien

    def regler_gage(self):
        """Pas de selfie, et ce n'est pas grave."""
        self.gage["etat"] = "passe"
        self.limite = time.monotonic() + SANS
        self.dans(SANS, self.nouvelle_manche)
        self.change()

    def passer(self, qui):
        if self.phase == "boum" and self.perdant == qui and self.gage["etat"] in ("attend", "envoie"):
            self.regler_gage()

    def selfie_part(self, qui, ident):
        if self.phase != "boum" or self.perdant != qui or self.gage["etat"] != "attend":
            return False
        self.gage.update(etat="envoie", ident=ident)
        self.limite = time.monotonic() + ENVOI
        self.dans(ENVOI, self.regler_gage)
        self.change()
        return True

    def selfie_arrive(self, ident):
        if self.gage["ident"] != ident:
            return
        self.selfies.append({"id": self.joueurs[self.perdant]["id"] if self.perdant in self.joueurs else 0, "photo": ident})
        if self.phase == "boum" and self.gage["etat"] == "envoie":
            self.gage.update(etat="fait", photo=ident)
            self.limite = time.monotonic() + REGARD
            self.dans(REGARD, self.nouvelle_manche)
        self.change()

    def selfie_perdu(self, ident):
        self.selfies = [s for s in self.selfies if s["photo"] != ident]
        if self.gage["ident"] == ident:
            self.gage.update(ident=None, photo=None)
            if self.phase == "boum" and self.gage["etat"] == "envoie":
                self.gage["etat"] = "attend"
                self.limite = time.monotonic() + GAGE
                self.dans(GAGE, self.regler_gage)
        self.change()

    def arroser(self, qui, coups):
        if self.phase == "boum" and qui != self.perdant:
            self.coups += min(8, max(0, int(coups)))
            self.change()

    def suite(self, chef=False):
        """Ne plus attendre le gage. Le PC peut le faire tout de suite, les joueurs après un moment."""
        if self.phase == "boum" and (chef or self.gage["etat"] == "attend" and self.limite - time.monotonic() < GAGE - SUITE):
            self.nouvelle_manche()

    # --- ce qu'on en montre

    def decrire(self, qui=None, photos=True):
        maintenant = time.monotonic()
        numero = lambda q: self.joueurs[q]["id"] if q in self.joueurs else None
        ms = lambda s: round(s * 1000)
        tient = self.gagne() if self.phase == "vive" else 0
        d = {"phase": self.phase, "manche": self.manche, "manches": MANCHES, "n": self.n, "porteur": numero(self.porteur), "de": numero(self.de),
             "joueurs": [{"id": j["id"], "nom": self.nom_de(q), "couleur": j["couleur"], "genre": j["genre"], "la": self.la(q), "brules": j["brules"],
                          "points": j["points"] + j["gain"] + (tient if q == self.porteur else 0), "gain": j["gain"] + (tient if q == self.porteur else 0)} for q, j in self.joueurs.items()]}
        if self.limite:
            d["reste"] = ms(max(0, self.limite - maintenant))
        if self.phase == "vive":
            d.update(ecoule=ms(maintenant - self.debut), tenu=ms(maintenant - self.depuis), pire=ms(MECHE[1]))
            if qui == self.porteur and qui is not None:
                d["cibles"] = [numero(q) for q in self.cibles if q in self.joueurs]
        if self.phase == "boum":
            d.update(perdant=numero(self.perdant), perdu=self.perdu, coups=self.coups, gage=self.gage["etat"], suite=ms(GAGE - SUITE))
            if self.gage["photo"] and (photos or qui == self.perdant):
                d["photo"] = self.gage["photo"]
        if self.phase == "podium":
            d["podium"] = [numero(q) for q in self.podium if q in self.joueurs]
            d["selfies"] = self.selfies if photos else []
        if qui is not None:
            d["moi"] = numero(qui)
        return d


async def diffuser(request, jeu, encore, qui=None, photos=lambda: True):
    """Pousse la partie vers un écran, dès que quelque chose change. encore() : faux quand la boîte se ferme."""
    reponse = web.StreamResponse(headers={"Content-Type": "text/event-stream", "Cache-Control": "no-store"})
    await reponse.prepare(request)
    jeu.ecouter(qui, True)
    suivi = jeu.joueurs.get(qui)  # le joueur que ce flux tient éveillé
    vu = -1
    try:
        while not jeu.eteint and encore():
            signal = jeu.signal
            if jeu.joueurs.get(qui) is not suivi:  # entré ou sorti pendant que l'écran restait ouvert
                suivi = jeu.joueurs.get(qui)
                jeu.ecouter(qui, True)
                continue
            if vu != jeu.v:
                vu = jeu.v
                await reponse.write(f"data: {json.dumps(jeu.decrire(qui, photos()), ensure_ascii=False)}\n\n".encode())
            try:
                await asyncio.wait_for(signal.wait(), 5)
            except TimeoutError:
                await reponse.write(b": la\n\n")
            await asyncio.sleep(.03)  # regroupe ce qui arrive ensemble
    except ConnectionError:
        pass
    finally:
        if suivi is not None and jeu.joueurs.get(qui) is suivi:
            jeu.ecouter(qui, False)
    return reponse
