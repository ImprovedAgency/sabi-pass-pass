"""Démarre Sabi Pass Pass et ouvre sa fenêtre.

Les fichiers déposés sur l'icône, ou passés par le clic droit, arrivent en arguments.
--discret : prépare l'appli sans montrer de fenêtre (au démarrage de Windows).
"""
import ctypes
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from contextlib import contextmanager
from ctypes import wintypes
from pathlib import Path

ICI = Path(__file__).resolve().parent
INSTALLE = ICI / "installe.json"
DONNEES = Path(json.loads(INSTALLE.read_text("utf-8"))["donnees"]) if INSTALLE.is_file() else ICI / "data"
ADRESSE = f"http://127.0.0.1:{os.environ.get('SPP_PORT_PC', 47801)}"
TITRE = "Sabi Pass Pass"
BEAUCOUP = 100  # au-delà, un dossier a peut-être été choisi par erreur
ERREUR, QUESTION, OUI = 0x10, 0x24, 6
EDGE = [Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe")]


def appeler(chemin, donnees=None):
    corps = None if donnees is None else json.dumps(donnees).encode()
    requete = urllib.request.Request(ADRESSE + chemin, corps, {"X-Sabi": "1", "Content-Type": "application/json"})
    with urllib.request.urlopen(requete, timeout=30 if corps else 2) as r:
        return json.load(r)


def ping():
    try:
        reponse = appeler("/api/ping")
        return reponse if reponse.get("app") == "sabi-pass-pass" else None
    except (OSError, ValueError, urllib.error.URLError):
        return None


def dire(texte, genre=ERREUR):
    return ctypes.windll.user32.MessageBoxW(None, texte, TITRE, genre | 0x10000)  # au premier plan


def trop(chemins):
    """Vrai si la personne renonce à passer un très grand nombre de fichiers."""
    n = sum(1 if os.path.isfile(c) else sum(len(f) for _, _, f in os.walk(c)) for c in chemins)
    return n > BEAUCOUP and dire(f"Tu vas passer {n} fichiers d'un coup. On y va ?", QUESTION) != OUI


def chercher_fenetre():
    """La fenêtre déjà ouverte, ou None (elle peut être ouverte dans un onglet, par exemple)."""
    u, trouvees = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def voir(fenetre, _):
        titre, classe = ctypes.create_unicode_buffer(64), ctypes.create_unicode_buffer(64)
        u.GetWindowTextW(fenetre, titre, 64)
        u.GetClassNameW(fenetre, classe, 64)
        if titre.value.endswith(TITRE) and classe.value == "Chrome_WidgetWin_1" and u.IsWindowVisible(fenetre):
            trouvees.append(fenetre)
        return True

    u.EnumWindows(voir, 0)
    return wintypes.HWND(trouvees[0]) if trouvees else None


def montrer():
    """Met devant la fenêtre déjà ouverte. Faux si elle est introuvable."""
    u, fenetre = ctypes.windll.user32, chercher_fenetre()
    if not fenetre:
        return False
    if u.IsIconic(fenetre):
        u.ShowWindow(fenetre, 9)  # la sort de la barre des tâches
    if not u.SetForegroundWindow(fenetre):
        # Windows réserve le premier plan au programme utilisé en dernier ; une touche Alt lève cette réserve.
        u.keybd_event(0x12, 0, 0, 0)
        u.keybd_event(0x12, 0, 2, 0)
        u.SetForegroundWindow(fenetre)
    return True


def viser(chemin):
    """Le fichier visé par un raccourci : passer le raccourci lui-même ne servirait à rien sur un iPhone."""
    if chemin.lower().endswith(".lnk"):
        try:
            r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8;(New-Object -ComObject WScript.Shell).CreateShortcut($env:LIEN).TargetPath"],
                               env={**os.environ, "LIEN": chemin}, capture_output=True, timeout=10, creationflags=subprocess.CREATE_NO_WINDOW)
            cible = r.stdout.decode("utf-8", "replace").strip()
            if cible and os.path.exists(cible):
                return cible
        except (OSError, subprocess.TimeoutExpired):
            pass
    return chemin


@contextmanager
def chacun_son_tour():
    """Windows lance le clic droit une fois par fichier : un seul lanceur à la fois démarre l'appli."""
    k = ctypes.windll.kernel32
    k.CreateMutexW.restype = wintypes.HANDLE
    verrou = wintypes.HANDLE(k.CreateMutexW(None, False, "SabiPassPass.lanceur"))
    k.WaitForSingleObject(verrou, 60000)
    try:
        yield
    finally:
        k.ReleaseMutex(verrou)
        k.CloseHandle(verrou)


def demarrer():
    # python.exe et non pythonw.exe : c'est lui que le pare-feu autorise déjà.
    subprocess.Popen([str(Path(sys.executable).with_name("python.exe")), str(ICI / "serveur.py")],
                     cwd=ICI, creationflags=subprocess.CREATE_NO_WINDOW)
    return attendre(ping, 15)


def attendre(condition, secondes):
    fin = time.monotonic() + secondes
    while not (resultat := condition()) and time.monotonic() < fin:
        time.sleep(0.25)
    return resultat


def ouvrir_fenetre():
    edge = next((e for e in EDGE if e.exists()), None)
    if edge:
        subprocess.Popen([str(edge), f"--app={ADRESSE}/", "--window-size=1100,820"])
    else:
        webbrowser.open(ADRESSE)
    attendre(lambda: (ping() or {}).get("fenetre"), 8)


def main():
    if sys.argv[1:2] == ["--discret"]:
        with chacun_son_tour():
            return None if ping() else demarrer()
    clic = sys.argv[1:2] == ["--clic"]
    fichiers = [viser(c) for c in sys.argv[2 if clic else 1:]]
    if fichiers and trop(fichiers):
        return
    with chacun_son_tour():
        etat = ping()
        if not etat and (etat := demarrer()) and chercher_fenetre():
            # Une fenêtre restée ouverte se rebranche toute seule : inutile d'en ouvrir une deuxième.
            etat = attendre(lambda: (e := ping()) and e.get("fenetre") and e, 4) or etat
        if not etat:
            return dire(f"Sabi Pass Pass n'a pas pu démarrer.\n\nLe détail est dans :\n{DONNEES / 'journal.log'}")
        if fichiers:
            try:
                ajoutes = appeler("/api/chemins", {"chemins": fichiers, "clic": clic})["ajoutes"]
            except (OSError, ValueError):
                return dire("Ces fichiers n'ont pas pu être passés. Réessaie, ou dépose-les dans la fenêtre.")
            if not ajoutes:
                return dire("Il n'y a aucun fichier à passer là-dedans.")
        if not (etat.get("fenetre") and montrer()):
            ouvrir_fenetre()


if __name__ == "__main__":
    main()
