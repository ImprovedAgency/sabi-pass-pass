"""Installe, met à jour ou retire Sabi Pass Pass, dans une fenêtre animée.

    pythonw installer.py              installe, ou met à jour si l'appli est déjà là
    pythonw installer.py --retirer    la retire (c'est ce que lance « Applications installées »)

Tout se range dans le compte de la personne. Une seule chose demande l'accord de Windows : laisser les téléphones
du Wi-Fi joindre ce PC. Les fichiers reçus ne sont jamais touchés, ni à l'installation ni au retrait.
"""
import ctypes
import http.server
import json
import mimetypes
import os
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
import winreg
from ctypes import wintypes
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

NOM, VERSION, CLE = "Sabi Pass Pass", "1.1", "SabiPassPass"
ICI = Path(__file__).resolve().parent
LOCAL = Path(os.environ["LOCALAPPDATA"])
CIBLE = Path(os.environ.get("SPP_CIBLE") or LOCAL / "Programs" / NOM)
DONNEES = Path(os.environ.get("SPP_DONNEES") or LOCAL / NOM)
MARQUE = Path("appli") / "installe.json"  # sa présence dit que ce dossier est bien le nôtre
PORT_PC, PORT_TEL = int(os.environ.get("SPP_PORT_PC", 47801)), int(os.environ.get("SPP_PORT_TEL", 47800))
# Pour les essais : un autre coin du registre, un faux Bureau, et une réponse toute faite à la demande de Windows.
REGISTRE = os.environ.get("SPP_REGISTRE", "Software")
BUREAU, PORTE = os.environ.get("SPP_BUREAU", ""), os.environ.get("SPP_PORTE")
CLIC = rf"{REGISTRE}\Classes\AllFilesystemObjects\shell\{CLE}"
FICHE = rf"{REGISTRE}\Microsoft\Windows\CurrentVersion\Uninstall\{CLE}"
DEMARRAGE = rf"{REGISTRE}\Microsoft\Windows\CurrentVersion\Run"
EDGE = [Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"), Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe")]


class Souci(Exception):
    """Un problème expliqué à la personne avec ses mots."""


# ---------------------------------------------------------------- Windows

def powershell(script, **variables):
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8;$ErrorActionPreference='Stop';" + script],
                       env={**os.environ, **{k: str(v) for k, v in variables.items()}}, capture_output=True, timeout=40, creationflags=subprocess.CREATE_NO_WINDOW)
    if r.returncode:
        raise Souci("Windows n'a pas voulu créer les icônes. " + r.stderr.decode("utf-8", "replace").strip()[:200])
    return r.stdout.decode("utf-8", "replace").strip()


DOSSIERS = "$b=if($env:SPP_BUREAU){$env:SPP_BUREAU}else{[Environment]::GetFolderPath('Desktop')};$m=if($env:SPP_BUREAU){$env:SPP_BUREAU+'\\Menu'}else{[Environment]::GetFolderPath('Programs')};$e=if($env:SPP_BUREAU){$env:SPP_BUREAU+'\\Envoi'}else{[Environment]::GetFolderPath('SendTo')};$s=New-Object -ComObject WScript.Shell;"


def ancien_lanceur():
    """Où mène l'icône « Sabi Pass Pass » déjà sur le Bureau, s'il y en a une."""
    lu = powershell(DOSSIERS + f"$l=\"$b\\{NOM}.lnk\";if(Test-Path $l){{$s.CreateShortcut($l).Arguments}}")
    chemin = Path(lu.strip('"')) if lu else None
    return chemin.parent if chemin and chemin.name == "lanceur.pyw" else None


def poser_icones(bureau, clic):
    # « Envoyer vers » suit le même choix que le clic droit. Sans lui, une entrée vers une ancienne copie est retirée.
    ou = "@($m" + (",$b" if bureau else "") + (",$e" if clic else "") + ")"
    if not clic:
        powershell(DOSSIERS + f"$l=\"$e\\{NOM}.lnk\";if((Test-Path $l) -and $s.CreateShortcut($l).Arguments -like '*lanceur.pyw*'){{Remove-Item $l}}")
    powershell(DOSSIERS + f"foreach($d in {ou}){{[void](New-Item $d -ItemType Directory -Force);$l=$s.CreateShortcut(\"$d\\{NOM}.lnk\");$l.TargetPath=$env:QUI;$l.Arguments='\"'+$env:QUOI+'\"';"
               "$l.WorkingDirectory=$env:OU;$l.IconLocation=$env:IMAGE+',0';$l.Description='Passer des fichiers entre ce PC et tes téléphones';$l.Save()}",
               QUI=CIBLE / "moteur" / "pythonw.exe", QUOI=CIBLE / "appli" / "lanceur.pyw", OU=CIBLE / "appli", IMAGE=CIBLE / "appli" / "sabi-pass-pass.ico")


def ranger_l_invitation():
    """L'icône « Installer » du Bureau a fini son travail, si c'est bien elle qui a lancé cet installateur."""
    powershell(DOSSIERS + f"$l=\"$b\\Installer {NOM}.lnk\";if((Test-Path $l) -and $s.CreateShortcut($l).TargetPath.StartsWith($env:OU)){{Remove-Item $l}}", OU=ICI)


def retirer_icones():
    # Une icône du même nom qui mène ailleurs n'est pas la nôtre : on la laisse.
    powershell(DOSSIERS + f"foreach($d in @($b,$m,$e)){{$l=\"$d\\{NOM}.lnk\";if((Test-Path $l) -and $s.CreateShortcut($l).TargetPath.StartsWith($env:OU)){{Remove-Item $l}}}}", OU=CIBLE)


def commande(*arguments):
    return " ".join(f'"{x}"' for x in (CIBLE / "moteur" / "pythonw.exe", *arguments))


def ecrire(cle, valeurs):
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, cle) as k:
        for nom, v in valeurs.items():
            winreg.SetValueEx(k, nom, 0, winreg.REG_DWORD if isinstance(v, int) else winreg.REG_SZ, v)


def effacer(cle):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, cle, 0, winreg.KEY_ALL_ACCESS) as k:
            while True:
                try:
                    effacer(cle + "\\" + winreg.EnumKey(k, 0))
                except OSError:
                    break
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, cle)
    except FileNotFoundError:
        pass


def demarrage(oui):
    if oui:
        ecrire(DEMARRAGE, {NOM: commande(CIBLE / "appli" / "lanceur.pyw", "--discret")})
        return
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, DEMARRAGE, 0, winreg.KEY_SET_VALUE) as k:
            winreg.DeleteValue(k, NOM)
    except FileNotFoundError:
        pass


def prevenir_explorateur():
    ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None)


# ---------------------------------------------------------------- la porte : le pare-feu de Windows

def porte_ouverte():
    if PORTE:
        return False
    r = subprocess.run(["netsh", "advfirewall", "firewall", "show", "rule", f"name={NOM}", "verbose"], capture_output=True, timeout=20, creationflags=subprocess.CREATE_NO_WINDOW)
    return str(CIBLE / "moteur" / "python.exe").lower().encode() in r.stdout.lower()


class _Execution(ctypes.Structure):
    _fields_ = [("taille", wintypes.DWORD), ("masque", wintypes.ULONG), ("fenetre", wintypes.HWND), ("verbe", wintypes.LPCWSTR), ("fichier", wintypes.LPCWSTR),
                ("parametres", wintypes.LPCWSTR), ("dossier", wintypes.LPCWSTR), ("montrer", ctypes.c_int), ("instance", wintypes.HINSTANCE), ("liste", ctypes.c_void_p),
                ("classe", wintypes.LPCWSTR), ("cle", wintypes.HKEY), ("touche", wintypes.DWORD), ("icone", wintypes.HANDLE), ("processus", wintypes.HANDLE)]


def demander_a_windows(parametres):
    """Lance netsh avec l'accord de la personne. Faux si elle refuse, ou si Windows refuse."""
    if PORTE:
        time.sleep(1.2)
        return PORTE == "oui"
    e = _Execution(taille=ctypes.sizeof(_Execution), masque=0x40, verbe="runas", fichier="netsh.exe", parametres=parametres, montrer=0)
    if not ctypes.windll.shell32.ShellExecuteExW(ctypes.byref(e)) or not e.processus:
        return False
    code, k = wintypes.DWORD(1), ctypes.windll.kernel32
    k.WaitForSingleObject(wintypes.HANDLE(e.processus), 60000)
    k.GetExitCodeProcess(wintypes.HANDLE(e.processus), ctypes.byref(code))
    k.CloseHandle(wintypes.HANDLE(e.processus))
    return code.value == 0


def ouvrir_porte():
    # Seulement ce programme, seulement ces deux ports, et seulement depuis le même réseau.
    return porte_ouverte() or demander_a_windows(
        f'advfirewall firewall add rule name="{NOM}" dir=in action=allow protocol=TCP localport={PORT_TEL},{PORT_TEL + 2} remoteip=localsubnet profile=any program="{CIBLE / "moteur" / "python.exe"}"')


# ---------------------------------------------------------------- l'appli en marche

def appeler(chemin, corps=None):
    q = urllib.request.Request(f"http://127.0.0.1:{PORT_PC}{chemin}", corps, {"X-Sabi": "1", "Content-Type": "application/json"})
    with urllib.request.urlopen(q, timeout=2) as r:
        return json.load(r)


def en_marche():
    try:
        return appeler("/api/ping").get("app") == "sabi-pass-pass"
    except (OSError, ValueError):
        return False


def arreter_appli():
    if not en_marche():
        return
    try:
        appeler("/api/quitter", b"{}")
    except (OSError, ValueError):
        pass
    fin = time.monotonic() + 15
    while en_marche():
        if time.monotonic() > fin:
            raise Souci("Sabi Pass Pass est encore ouvert. Ferme sa fenêtre, attends une minute, puis réessaie.")
        time.sleep(.3)
    time.sleep(.5)  # le temps que Windows rende les fichiers


# ---------------------------------------------------------------- le travail

def peser(dossier):
    return [(f, f.stat().st_size) for f in dossier.rglob("*") if f.is_file()]


def est_a_nous(dossier):
    return (dossier / MARQUE).is_file()


def jeter(dossier):
    if dossier.exists():
        shutil.rmtree(dossier)


def copier(avancer):
    neuf, ancien = CIBLE.with_name(NOM + ".neuf"), CIBLE.with_name(NOM + ".ancien")
    if CIBLE.exists() and any(CIBLE.iterdir()) and not est_a_nous(CIBLE):
        raise Souci(f"Un autre dossier porte déjà ce nom, et je ne veux pas l'effacer : {CIBLE}")
    fichiers = peser(ICI)
    total = sum(t for _, t in fichiers) or 1
    neuf.parent.mkdir(parents=True, exist_ok=True)
    if shutil.disk_usage(neuf.parent).free < total * 2 + 200e6:
        raise Souci("Il manque de la place sur le disque. Libère environ 500 Mo, puis réessaie.")
    jeter(neuf)
    fait = 0
    for f, t in fichiers:
        cible = neuf / f.relative_to(ICI)
        cible.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(f, cible)
        fait += t
        avancer(fait / total)
    (neuf / MARQUE).write_text(json.dumps({"version": VERSION, "donnees": str(DONNEES)}), "utf-8")
    # La place est échangée d'un coup : si quelque chose rate avant, l'ancienne version est intacte.
    jeter(ancien)
    if CIBLE.exists():
        for essai in range(20):
            try:
                CIBLE.rename(ancien)
                break
            except PermissionError:
                if essai == 19:
                    raise Souci("Un fichier de Sabi Pass Pass est encore utilisé. Ferme sa fenêtre, puis réessaie.") from None
                time.sleep(.4)
    try:
        neuf.rename(CIBLE)
    except OSError:
        if ancien.exists():
            ancien.rename(CIBLE)
        raise
    shutil.rmtree(ancien, ignore_errors=True)


def deplacer(valeur, avant, apres):
    if isinstance(valeur, str):
        return apres + valeur[len(avant):] if valeur.lower().startswith(avant.lower()) else valeur
    if isinstance(valeur, list):
        return [deplacer(v, avant, apres) for v in valeur]
    if isinstance(valeur, dict):
        return {k: deplacer(v, avant, apres) for k, v in valeur.items()}
    return valeur


def reprendre(source):
    """Copie la conversation, le code et le certificat d'une version non installée : les téléphones ne voient aucune différence."""
    if not source or (DONNEES / "etat.json").exists() or not (source / "etat.json").is_file():
        return False
    essai = DONNEES.with_name(DONNEES.name + ".neuf")
    jeter(essai)
    shutil.copytree(source, essai, ignore=shutil.ignore_patterns("journal.log*", "*.partiel"))
    for nom in ("etat.json", "boite.json"):
        f = essai / nom
        if f.is_file():
            f.write_text(json.dumps(deplacer(json.loads(f.read_text("utf-8")), str(source), str(DONNEES)), ensure_ascii=False), "utf-8")
    if DONNEES.exists():  # un dossier sans conversation, un journal par exemple
        shutil.copytree(essai, DONNEES, dirs_exist_ok=True)
        jeter(essai)
    else:
        essai.rename(DONNEES)
    return True


def reglages_gardes():
    for d in (DONNEES, (SOURCE or DONNEES)):
        try:
            return json.loads((d / "etat.json").read_text("utf-8")).get("reglages", {})
        except (OSError, ValueError):
            pass
    return {}


def garder_reglage(fond):
    f = DONNEES / "etat.json"
    if f.is_file():
        d = json.loads(f.read_text("utf-8"))
        d.setdefault("reglages", {})["fond"] = fond
        f.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
    else:
        DONNEES.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps({"reglages": {"fond": fond}}), "utf-8")


def installer(e, choix):
    e.dire("Je prépare la place", 0)
    arreter_appli()
    e.dire("Je pose les fichiers", .04)
    copier(lambda p: e.avancer(.04 + .74 * p))
    e.dire("Je reprends ta conversation" if SOURCE else "Je range tes réglages", .79)
    reprendre(SOURCE)
    garder_reglage(bool(choix.get("fond")))
    e.dire("J'accroche l'icône", .84)
    poser_icones(choix.get("bureau", True), choix.get("clic", True))
    if choix.get("clic", True):
        ecrire(CLIC, {"": "Passer à l'iPhone", "Icon": str(CIBLE / "appli" / "sabi-pass-pass.ico"), "Position": "Top"})
        ecrire(CLIC + r"\command", {"": commande(CIBLE / "appli" / "lanceur.pyw", "--clic", "%1")})
    else:
        effacer(CLIC)
    demarrage(bool(choix.get("fond")))
    ecrire(FICHE, {"DisplayName": NOM, "DisplayVersion": VERSION, "DisplayIcon": str(CIBLE / "appli" / "sabi-pass-pass.ico"), "InstallLocation": str(CIBLE),
                   "Publisher": NOM, "UninstallString": commande(CIBLE / "installer.py", "--retirer"), "EstimatedSize": sum(t for _, t in peser(CIBLE)) // 1024, "NoModify": 1, "NoRepair": 1})
    ranger_l_invitation()
    prevenir_explorateur()
    passer_la_porte(e)


def passer_la_porte(e):
    e.dire("Windows te demande ton accord", .93, porte="demande")
    e.dire("", 1, porte="ouverte" if ouvrir_porte() else "fermee", phase="fini")


def retirer(e, choix):
    e.dire("Je range tout", .1)
    arreter_appli()
    e.dire("Je décroche l'icône", .35)
    retirer_icones()
    demarrage(False)
    effacer(CLIC)
    if porte_ouverte() or PORTE:
        e.dire("Windows te demande ton accord", .6, porte="demande")
        demander_a_windows(f'advfirewall firewall delete rule name="{NOM}"')
    if not choix.get("garder", True) and (DONNEES / "etat.json").is_file():
        e.dire("J'efface la conversation", .8)
        jeter(DONNEES)
    effacer(FICHE)
    prevenir_explorateur()
    e.dire("", 1, porte="", phase="fini")


def se_supprimer():
    """Le dossier de l'appli contient le programme qui tourne : Windows l'efface juste après sa fermeture."""
    if est_a_nous(CIBLE):
        subprocess.Popen(f'cmd /c ping -n 4 127.0.0.1 >nul & rmdir /s /q "{CIBLE}"', cwd=CIBLE.parent, creationflags=subprocess.CREATE_NO_WINDOW)


# ---------------------------------------------------------------- la fenêtre

class Etat:
    def __init__(self, mode):
        self.d = {"mode": mode, "phase": "accueil", "texte": "", "part": 0, "porte": "", "erreur": ""}
        self.vu, self.fin, self.apres = time.monotonic(), threading.Event(), None

    def dire(self, texte, part, **plus):
        self.d = {**self.d, "texte": texte, "part": part, **plus}

    def avancer(self, part):
        self.d = {**self.d, "part": part}

    def lancer(self, travail, *arguments):
        if self.d["phase"] == "travail":
            return
        self.d = {**self.d, "phase": "travail", "erreur": "", "porte": ""}

        def faire():
            try:
                travail(self, *arguments)
            except Souci as x:
                self.d = {**self.d, "phase": "rate", "erreur": str(x)}
            except Exception as x:  # la personne doit voir ce qui s'est passé, quoi que ce soit
                self.d = {**self.d, "phase": "rate", "erreur": f"Windows a répondu : {x}"}
        threading.Thread(target=faire, daemon=True).start()


def servir(etat, cle, infos):
    class Page(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_):
            pass

        def rendre(self, code, corps, genre="application/json"):
            self.send_response(code)
            self.send_header("Content-Type", genre)
            self.send_header("Content-Length", str(len(corps)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(corps)

        def do_GET(self):
            u = urlsplit(self.path)
            if u.path == "/":
                if parse_qs(u.query).get("cle") != [cle]:
                    return self.rendre(403, b"")
                return self.rendre(200, (ICI / "ecran" / "installer.html").read_bytes(), "text/html; charset=utf-8")
            if u.path == "/etat" and self.headers.get("X-Cle") == cle:
                etat.vu = time.monotonic()
                return self.rendre(200, json.dumps({**etat.d, **infos}).encode())
            nom = u.path.rpartition("/")[2]
            f = next((d / nom for d in (ICI / "ecran", ICI / "appli" / "ecrans") if nom and (d / nom).is_file()), None)
            return self.rendre(200, f.read_bytes(), {".js": "text/javascript", ".webp": "image/webp", ".woff2": "font/woff2"}.get(f.suffix) or mimetypes.guess_type(f.name)[0] or "application/octet-stream") if f else self.rendre(404, b"")

        def do_POST(self):
            corps = self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0)
            if self.headers.get("X-Cle") != cle:
                return self.rendre(403, b"")
            d = json.loads(corps or b"{}")
            if self.path == "/lancer":
                etat.lancer(retirer if etat.d["mode"] == "retirer" else installer, d)
            elif self.path == "/porte":
                etat.lancer(passer_la_porte)
            elif self.path == "/fermer":
                if d.get("ouvrir"):
                    etat.apres = lambda: subprocess.Popen(commande(CIBLE / "appli" / "lanceur.pyw"), cwd=CIBLE / "appli")
                etat.fin.set()
            self.rendre(200, b"{}")

    class Serveur(http.server.ThreadingHTTPServer):
        def handle_error(self, *_):
            pass  # la fenêtre a coupé une demande en se fermant

    s = Serveur(("127.0.0.1", int(os.environ.get("SPP_PORT_INSTALL", 0))), Page)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def main():
    global SOURCE
    mode = "retirer" if "--retirer" in sys.argv else "installer"
    k = ctypes.windll.kernel32
    k.CreateMutexW(None, False, f"{CLE}.installateur.{PORT_PC}")
    if k.GetLastError() == 183:  # déjà ouvert
        return
    SOURCE = None
    if mode == "installer" and not (DONNEES / "etat.json").exists():
        try:
            avant = ancien_lanceur()
        except (Souci, OSError, subprocess.TimeoutExpired):
            avant = None
        if avant and avant != CIBLE / "appli" and (avant / "data" / "etat.json").is_file():
            SOURCE = avant / "data"
    etat, cle = Etat(mode), os.environ.get("SPP_CLE_INSTALL") or secrets.token_urlsafe(18)
    infos = {"deja": est_a_nous(CIBLE), "reprise": SOURCE is not None, "fond": bool(reglages_gardes().get("fond")), "mo": round(sum(t for _, t in peser(ICI)) / 1e6)}
    s = servir(etat, cle, infos)
    adresse = f"http://127.0.0.1:{s.server_port}/?cle={cle}"
    if "SPP_CLE_INSTALL" not in os.environ:
        edge = next((e for e in EDGE if e.exists()), None)
        if edge:
            subprocess.Popen([str(edge), f"--app={adresse}", "--window-size=940,700", "--no-first-run"])
        else:
            webbrowser.open(adresse)
    etat.vu = time.monotonic() + 20  # le temps que la fenêtre s'ouvre
    while not etat.fin.wait(.5):
        if time.monotonic() - etat.vu > 6 and etat.d["phase"] != "travail":
            break  # la fenêtre a été fermée
    time.sleep(.2)
    s.shutdown()
    if etat.apres:
        etat.apres()
    if mode == "retirer" and etat.d["phase"] == "fini":
        se_supprimer()


SOURCE = None
if __name__ == "__main__":
    main()
