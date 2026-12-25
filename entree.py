"""Qui a le droit d'entrer, et qui est qui.

Le QR code ne suffit pas : le tout premier téléphone entre seul, les suivants attendent un oui sur le PC. Un appareil
retiré doit redemander, et changer le code ferme la porte aux inconnus sans rien refaire sur les appareils acceptés.

Un même iPhone arrive avec plusieurs identités : Safari range la mémoire d'une page par adresse, et une icône de l'écran
d'accueil a la sienne. On le reconnaît à sa carte Wi-Fi et à son adresse sur le réseau, et on ne garde qu'un appareil.
"""
import hmac
import re
import secrets
import time

import veille

ATTENTE = 15  # une demande s'efface quand le téléphone ne donne plus signe de vie
PAUSE = 20  # délai avant de pouvoir redemander après un refus
MAX_DEMANDES = 5
MAX_APPAREILS = 50
STATUTS = (None, "recu", "partage", "enregistre")
NOM_DONNE = re.compile(r"(iPhone|iPad|Android|Appareil)( \d+)?")  # un nom que personne n'a choisi

SANS_VISAGE = {"000000000000", "020000000000", "ffffffffffff"}  # ce que répondent les appareils qui cachent leur carte

# Le même signe s'affiche des deux côtés : on sait que c'est bien ce téléphone-là qui frappe à la porte.
SIGNES = [("🦊", "le renard"), ("🐙", "la pieuvre"), ("🦉", "le hibou"), ("🐢", "la tortue"), ("🦁", "le lion"), ("🐧", "le pingouin"),
          ("🦋", "le papillon"), ("🐳", "la baleine"), ("🍍", "l'ananas"), ("🍉", "la pastèque"), ("🌵", "le cactus"), ("🍄", "le champignon"),
          ("🎈", "le ballon"), ("🚲", "le vélo"), ("⛵", "le voilier"), ("🎸", "la guitare"), ("🔑", "la clé"), ("☂️", "le parapluie"),
          ("🪁", "le cerf-volant"), ("🥁", "le tambour"), ("🌙", "la lune"), ("🍋", "le citron"), ("🦀", "le crabe"), ("🐝", "l'abeille")]


class Entree:
    def __init__(self, etat, lu, libre=False):
        self.etat, self.libre = etat, libre
        self.alias = lu.get("alias", {})  # ancienne identité -> celle qu'on a gardée
        self.anciens = lu.get("anciens_codes", [])  # valables pour les seuls appareils déjà acceptés
        self.dehors = lu.get("dehors", {})  # retirés ou refusés : ils doivent demander avant de revenir
        self.commencee = lu.get("commencee", bool(lu.get("appareils")))  # le premier téléphone est déjà venu
        self.demandes = {}  # identité -> genre, signe, quand, vu
        self.regards = {}  # identité -> (adresse, instant) de la dernière lecture de la carte Wi-Fi

    def garder(self):
        return {"alias": self.alias, "anciens_codes": self.anciens, "dehors": self.dehors, "commencee": self.commencee}

    def canon(self, qui):
        return self.alias.get(qui, qui)

    # --- les codes

    def code_bon(self, code):
        return hmac.compare_digest(code.encode(), self.etat.code.encode())

    def code_ancien(self, code):
        return any([hmac.compare_digest(code.encode(), c.encode()) for c in self.anciens])

    def changer_code(self):
        self.anciens = [*self.anciens, self.etat.code][-12:]
        self.etat.code = secrets.token_urlsafe(16)
        self.demandes.clear()
        self.etat.enregistrer()
        self.etat.vif_change()

    # --- entrer

    def frapper(self, qui, genre, ip, insiste=False):
        """Un appareil inconnu ouvre la page. Rend ce que la page doit montrer."""
        etat, t = self.etat, time.time()
        jumeau = self.reconnaitre(ip, genre)
        if jumeau:
            self.alias[qui] = jumeau
            self.dehors.pop(qui, None)
            etat.fil_change()
            return {"etat": "la", "toi": jumeau}
        if self.libre or not self.commencee:
            self.accepter(qui, genre)
            return {"etat": "la", "toi": qui}
        if qui in self.dehors:
            if not insiste:
                return {"etat": "dehors", "refuse": self.dehors[qui]["refuse"]}
            reste = PAUSE - (t - self.dehors[qui]["quand"])
            if reste > 0:
                return {"etat": "dehors", "refuse": self.dehors[qui]["refuse"], "patience": round(reste)}
        self.balayer()
        d = self.demandes.get(qui)
        if d is None:
            if len(self.demandes) >= MAX_DEMANDES:
                return {"etat": "complet"}
            pris = {x["signe"] for x in self.demandes.values()}
            self.dehors.pop(qui, None)
            d = self.demandes[qui] = {"genre": genre, "signe": secrets.choice([i for i in range(len(SIGNES)) if i not in pris]), "quand": t}
            etat.vif_change()
        d["vu"] = t
        return {"etat": "attente", "signe": SIGNES[d["signe"]]}

    def balayer(self):
        partis = [q for q, d in self.demandes.items() if time.time() - d["vu"] > ATTENTE]
        for q in partis:
            del self.demandes[q]
        if partis:
            self.etat.vif_change()

    def signe(self, qui):
        return SIGNES[self.demandes[qui]["signe"]][1]

    def decrire(self):
        return [{"id": q, "genre": d["genre"], "signe": SIGNES[d["signe"]]} for q, d in self.demandes.items() if time.time() - d["vu"] <= ATTENTE]

    def accepter(self, qui, genre=None):
        d = self.demandes.pop(qui, None)
        if len(self.etat.appareils) >= MAX_APPAREILS:
            return False
        if d is None and genre is None:
            return False  # la demande est partie entre-temps
        self.commencee = True
        self.dehors.pop(qui, None)
        self.etat.accueillir(qui, genre if d is None else d["genre"])
        return True

    def refuser(self, qui):
        if self.demandes.pop(qui, None):
            self.mettre_dehors(qui, True)
            self.etat.enregistrer()
            self.etat.vif_change()

    def mettre_dehors(self, qui, refuse):
        self.dehors[qui] = {"quand": time.time(), "refuse": refuse}
        for vieux in sorted(self.dehors, key=lambda q: self.dehors[q]["quand"])[:-200]:
            del self.dehors[vieux]

    def retirer(self, qui):
        """Coupe l'accès, à lui et à toutes les identités qu'il a portées."""
        etat = self.etat
        if not etat.appareils.pop(qui, None):
            return
        for f in (f for m in etat.fil if m["de"] == qui for f in m["fichiers"]):
            depot = etat.depots.pop(f["id"], None)  # ce qu'il était en train d'envoyer s'arrête là
            if depot:
                depot["partiel"].unlink(missing_ok=True)
                f["statut"] = "echec"
        for q in [qui, *[a for a, c in self.alias.items() if c == qui]]:
            self.alias.pop(q, None)
            self.regards.pop(q, None)
            self.mettre_dehors(q, False)
        etat.oublier_traces(qui)
        etat.fil_change()

    # --- reconnaître

    def noter(self, qui, ip):
        """Retient par quelle carte Wi-Fi passe cet appareil. S'il en est déjà venu un de là, c'est le même."""
        regard = self.regards.get(qui)
        if regard and regard[0] == ip and time.monotonic() - regard[1] < 60:
            return qui
        self.regards[qui] = (ip, time.monotonic())
        carte = veille.carte_de(ip)
        if not carte:
            return qui
        a = self.etat.appareils[qui]
        jumeau = self.reconnaitre(ip, a["genre"], sauf=qui, carte=carte)
        traces = a.setdefault("traces", {})
        if traces.get(carte) != ip:
            traces.pop(carte, None)
            traces[carte] = ip
            for vieille in list(traces)[:-6]:
                del traces[vieille]
            self.etat.enregistrer()
        if not jumeau:
            return qui
        if self.en_copie(qui) or self.en_copie(jumeau):
            del self.regards[qui]  # on réessaiera quand plus rien ne passe
            return qui
        garde, autre = sorted((qui, jumeau), key=self.merite, reverse=True)
        self.fusionner(garde, autre)
        return garde

    def reconnaitre(self, ip, genre, sauf=None, carte=None):
        # Derrière un répéteur, tous les téléphones montrent la même carte : il faut aussi la même adresse.
        carte, genre = carte or veille.carte_de(ip), genre if genre in ("ipad", "android") else "iphone"
        if not carte or carte in SANS_VISAGE:
            return None
        return next((q for q, a in self.etat.appareils.items() if q != sauf and a["genre"] == genre and a.get("traces", {}).get(carte) == ip), None)

    def en_copie(self, qui):
        return bool(self.etat.debit("tel", qui) or self.etat.debit("pc", qui))

    def merite(self, qui):
        a = self.etat.appareils[qui]
        return bool(a.get("raccourci")) + bool(a.get("recevoir")), bool(a.get("soir")), not NOM_DONNE.fullmatch(a["nom"]), a.get("vu", 0)

    def fusionner(self, garde, autre):
        """Deux fiches pour un même appareil : on garde la première, avec tout ce que savait la seconde."""
        etat = self.etat
        a, b = etat.appareils[garde], etat.appareils.pop(autre)
        noms = [x["nom"] for x in (a, b)]
        choisis = [n for n in noms if not NOM_DONNE.fullmatch(n)]
        a["nom"] = choisis[0] if choisis else min(noms, key=lambda n: (len(n), n))
        a["vu"] = max(a.get("vu", 0), b.get("vu", 0))
        a["traces"] = {**b.get("traces", {}), **a.get("traces", {})}
        for cle in ("raccourci", "recevoir", "soir"):
            if b.get(cle) and not a.get(cle):
                a[cle] = b[cle]
        for m in etat.fil:
            if m["de"] == autre:
                m["de"] = garde
            if autre in m["pour"]:
                m["pour"] = list(dict.fromkeys(garde if q == autre else q for q in m["pour"]))
            for f in m["fichiers"]:
                if autre in f["chez"]:
                    f["chez"][garde] = max(f["chez"].pop(autre), f["chez"].get(garde), key=STATUTS.index)
        exports = etat.reglages.get("exports")
        if exports and autre in exports["pour"]:
            exports["pour"] = list(dict.fromkeys(garde if q == autre else q for q in exports["pour"]))
        for q, c in list(self.alias.items()):
            if c == autre:
                self.alias[q] = garde
        self.alias[autre] = garde
        if autre in etat.soirs:
            etat.soirs.setdefault(garde, etat.soirs.pop(autre))
        for cle in ("chez", "dernier"):
            if etat.balle.get(cle) == autre:
                etat.balle[cle] = garde
        etat.oublier_traces(autre)
        etat.fil_change()
