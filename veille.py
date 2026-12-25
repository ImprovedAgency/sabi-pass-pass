"""Ce que Sabi Pass Pass demande à Windows : rester prêt sans fenêtre, garder le PC éveillé, lire le Wi-Fi.

Tout passe par des appels Windows directs (ctypes), sans rien installer de plus.
"""
import ctypes
import json
import os
import re
import subprocess
import sys
import threading
import uuid
import winreg
import xml.etree.ElementTree as xml
from ctypes import wintypes
from pathlib import Path

from outils import journal

ICI = Path(__file__).resolve().parent
NOM = "Sabi Pass Pass"
DEMARRAGE = r"Software\Microsoft\Windows\CurrentVersion\Run"
SANS_WINDOWS = "SPP_SANS_WINDOWS" in os.environ  # pour les essais : ne touche ni au démarrage ni à la barre des tâches
ESSAI_CARTES = os.environ.get("SPP_CARTES")  # pour les essais : un fichier { adresse: carte }


# ---------------------------------------------------------------- démarrer avec Windows, rester éveillé

def commande_lanceur(*arguments):
    return " ".join(f'"{x}"' for x in (Path(sys.executable).with_name("pythonw.exe"), ICI / "lanceur.pyw", *arguments))


def demarrer_avec_windows(oui):
    if SANS_WINDOWS:
        return
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, DEMARRAGE) as cle:
            if oui:
                winreg.SetValueEx(cle, NOM, 0, winreg.REG_SZ, commande_lanceur("--discret"))
            else:
                try:
                    winreg.DeleteValue(cle, NOM)
                except FileNotFoundError:
                    pass
    except OSError as e:
        journal.warning("démarrage avec Windows : %s", e)


def garder_eveille(oui):
    """Le PC ne s'endort pas tout seul pendant une soirée. L'écran, lui, peut s'éteindre."""
    ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if oui else 0x80000000)


# ---------------------------------------------------------------- le Wi-Fi de la maison, pour que les invités puissent s'y connecter

class _Profil(ctypes.Structure):
    _fields_ = [("nom", ctypes.c_wchar * 256), ("drapeaux", wintypes.DWORD)]


def wifi_actuel():
    """Le réseau où se trouve ce PC : (nom, code). Code vide : réseau ouvert. None : Windows ne le dit pas."""
    # Le nom vient de netsh : le demander directement à Windows fait surgir une question sur la localisation.
    texte = subprocess.run(["netsh", "wlan", "show", "interfaces"], capture_output=True, timeout=8, creationflags=subprocess.CREATE_NO_WINDOW).stdout
    trouve = re.search(rb"^\s*SSID\s*:\s(.+?)\s*$", texte, re.M)
    if not trouve:
        return None
    w, poignee, version, liste = ctypes.WinDLL("wlanapi"), wintypes.HANDLE(), wintypes.DWORD(), ctypes.c_void_p()
    if w.WlanOpenHandle(2, None, ctypes.byref(version), ctypes.byref(poignee)):
        return None
    try:
        if w.WlanEnumInterfaces(poignee, None, ctypes.byref(liste)):
            return None
        nombre = ctypes.cast(liste, ctypes.POINTER(wintypes.DWORD))[0]
        cartes = [(ctypes.c_byte * 16).from_buffer_copy(ctypes.string_at(liste.value + 8 + i * 532, 16)) for i in range(nombre)]
        for carte in cartes:
            connus = ctypes.c_void_p()
            if w.WlanGetProfileList(poignee, carte, None, ctypes.byref(connus)):
                continue
            nombre = ctypes.cast(connus, ctypes.POINTER(wintypes.DWORD))[0]
            for i in range(nombre):
                profil = _Profil.from_buffer_copy(ctypes.string_at(connus.value + 8 + i * ctypes.sizeof(_Profil), ctypes.sizeof(_Profil))).nom
                fiche = _fiche_wifi(w, poignee, carte, profil)
                nom = fiche.findtext("SSIDConfig/SSID/name") if fiche is not None else None
                if not nom or trouve[1] not in (nom.encode("utf-8"), nom.encode("oem", "replace")):  # selon le Windows
                    continue
                if fiche.findtext(".//authentication") == "open":
                    return nom, ""
                return (nom, fiche.findtext(".//sharedKey/keyMaterial")) if fiche.findtext(".//sharedKey/protected") == "false" else None
        return None
    except (OSError, xml.ParseError) as e:
        journal.info("Wi-Fi illisible (%s)", type(e).__name__)
        return None
    finally:
        w.WlanCloseHandle(poignee, None)


def _fiche_wifi(w, poignee, carte, profil):
    texte, droits = ctypes.c_wchar_p(), wintypes.DWORD(4)  # 4 : avec le code en clair
    if w.WlanGetProfile(poignee, carte, profil, None, ctypes.byref(texte), ctypes.byref(droits), None):
        return None
    return xml.fromstring(re.sub(r'\sxmlns="[^"]+"', "", texte.value))


# ---------------------------------------------------------------- reconnaître un téléphone à sa carte Wi-Fi

class _Voisin(ctypes.Structure):
    _fields_ = [("reseau", wintypes.DWORD), ("longueur", wintypes.DWORD), ("carte", ctypes.c_ubyte * 8), ("ip", ctypes.c_ubyte * 4), ("sorte", wintypes.DWORD)]


def carte_de(ip):
    """L'adresse de la carte Wi-Fi qui répond à cette adresse IP, lue dans la mémoire de Windows. None si elle n'y est pas."""
    if ESSAI_CARTES:
        return json.loads(Path(ESSAI_CARTES).read_text("utf-8")).get(ip)
    try:
        taille, table = wintypes.ULONG(0), ctypes.windll.iphlpapi.GetIpNetTable
        table(None, ctypes.byref(taille), False)
        memoire = ctypes.create_string_buffer(taille.value + 1024)  # de la marge : la table peut grandir entre les deux appels
        taille.value = len(memoire)
        if not taille.value or table(memoire, ctypes.byref(taille), False):
            return None
        nombre = wintypes.DWORD.from_buffer(memoire).value
        for v in (_Voisin * nombre).from_buffer(memoire, 4):
            if v.sorte in (3, 4) and v.longueur == 6 and ".".join(map(str, v.ip)) == ip:  # 2 : périmée
                return bytes(v.carte[:6]).hex()
    except (OSError, ValueError) as e:
        journal.info("carte Wi-Fi illisible (%s)", type(e).__name__)
    return None


# ---------------------------------------------------------------- choisir un dossier

def choisir_dossier(titre, depart=None):
    """La fenêtre de Windows pour choisir un dossier. Rend son chemin, ou None si la personne annule."""
    ole, u, shell = ctypes.OleDLL("ole32"), ctypes.WinDLL("user32"), ctypes.OleDLL("shell32")
    guid = lambda texte: (ctypes.c_byte * 16).from_buffer_copy(uuid.UUID(texte).bytes_le)

    def appeler(objet, rang, *arguments, types=()):  # les objets de Windows sont des tables de fonctions, dans un ordre fixe
        table = ctypes.cast(ctypes.cast(objet, ctypes.POINTER(ctypes.c_void_p))[0], ctypes.POINTER(ctypes.c_void_p))
        return ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, *types)(table[rang])(objet, *arguments)

    u.CreateWindowExW.restype = wintypes.HWND
    ole.CoInitializeEx(None, 2)
    boite, choix, texte, hote = ctypes.c_void_p(), ctypes.c_void_p(), ctypes.c_wchar_p(), None
    try:
        # Sans cette fenêtre invisible, toujours au-dessus, le choix s'ouvrirait derrière l'appli.
        hote = wintypes.HWND(u.CreateWindowExW(0x8 | 0x80, "STATIC", NOM, 0x80000000, 0, 0, 0, 0, None, None, None, None))
        ole.CoCreateInstance(guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7"), None, 1, guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), ctypes.byref(boite))
        appeler(boite, 9, 0x20 | 0x40 | 0x800, types=[wintypes.DWORD])  # un dossier, réel, qui existe
        appeler(boite, 17, titre, types=[wintypes.LPCWSTR])
        if depart:
            ici = ctypes.c_void_p()
            try:
                shell.SHCreateItemFromParsingName(ctypes.c_wchar_p(depart), None, guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), ctypes.byref(ici))
                appeler(boite, 12, ici, types=[ctypes.c_void_p])
                appeler(ici, 2)
            except OSError:
                pass
        if appeler(boite, 3, hote, types=[wintypes.HWND]) or appeler(boite, 20, ctypes.byref(choix), types=[ctypes.c_void_p]):
            return None
        appeler(choix, 5, 0x80058000, ctypes.byref(texte), types=[wintypes.DWORD, ctypes.c_void_p])
        chemin = texte.value
        ole.CoTaskMemFree(texte)
        return chemin
    except OSError as e:
        journal.warning("choix d'un dossier impossible : %s", e)
        return None
    finally:
        for objet in (choix, boite):
            if objet:
                appeler(objet, 2)
        if hote:
            u.DestroyWindow(hote)
        ole.CoUninitialize()


# ---------------------------------------------------------------- l'icône près de l'heure

_RAPPEL = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)


class _Classe(ctypes.Structure):
    _fields_ = [("style", wintypes.UINT), ("rappel", _RAPPEL), ("a", ctypes.c_int), ("b", ctypes.c_int), ("module", wintypes.HINSTANCE),
                ("icone", wintypes.HICON), ("curseur", wintypes.HANDLE), ("fond", wintypes.HBRUSH), ("menu", wintypes.LPCWSTR), ("nom", wintypes.LPCWSTR)]


class _Avis(ctypes.Structure):
    _fields_ = [("taille", wintypes.DWORD), ("fenetre", wintypes.HWND), ("id", wintypes.UINT), ("drapeaux", wintypes.UINT), ("message", wintypes.UINT),
                ("icone", wintypes.HICON), ("bulle", ctypes.c_wchar * 128), ("etat", wintypes.DWORD), ("masque", wintypes.DWORD),
                ("texte", ctypes.c_wchar * 256), ("version", wintypes.UINT), ("titre", ctypes.c_wchar * 64), ("sorte", wintypes.DWORD),
                ("guid", ctypes.c_byte * 16), ("grande", wintypes.HICON)]


class Icone:
    """L'icône de Sabi Pass Pass près de l'heure, visible quand l'appli reste prête sans fenêtre.

    menu : [(libellé, fonction)], appelées depuis le fil de l'icône. Le premier choix répond aussi au clic simple.
    """
    CLIC, OUVRIR, CACHER, DIRE, FINIR = 0x8001, 0x8002, 0x8003, 0x8004, 0x8005

    def __init__(self, menu):
        self.menu, self.fenetre, self.visible, self.attente = menu, None, False, []
        self.prete = threading.Event()
        self.u, self.s = ctypes.WinDLL("user32"), ctypes.WinDLL("shell32")
        self.u.DefWindowProcW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        self.u.DefWindowProcW.restype = ctypes.c_ssize_t
        self.u.CreateWindowExW.restype = self.u.LoadImageW.restype = self.u.CreatePopupMenu.restype = wintypes.HANDLE
        self.u.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        self.u.AppendMenuW.argtypes = [wintypes.HANDLE, wintypes.UINT, ctypes.c_size_t, wintypes.LPCWSTR]
        self.u.TrackPopupMenu.argtypes = [wintypes.HANDLE, wintypes.UINT, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.HWND, ctypes.c_void_p]
        self.u.DestroyMenu.argtypes = [wintypes.HANDLE]
        self.u.SetForegroundWindow.argtypes = [wintypes.HWND]
        self.fil = threading.Thread(target=self._tourner, daemon=True)
        self.fil.start()
        self.prete.wait(5)

    # --- appelable de partout

    def montrer(self, oui):
        if self.fenetre and oui != self.visible:
            self.visible = oui
            self.u.PostMessageW(self.fenetre, self.OUVRIR if oui else self.CACHER, 0, 0)

    def dire(self, titre, texte):
        """Une notification Windows. Sans effet si l'icône n'est pas là."""
        if self.fenetre and self.visible:
            self.attente.append((titre[:63], texte[:255]))
            self.u.PostMessageW(self.fenetre, self.DIRE, 0, 0)

    def finir(self):
        if self.fenetre:
            self.u.PostMessageW(self.fenetre, self.FINIR, 0, 0)
            self.fil.join(3)

    # --- dans le fil de l'icône

    def _avis(self, drapeaux=0, **champs):
        a = _Avis(taille=ctypes.sizeof(_Avis), fenetre=self.fenetre, id=1, drapeaux=drapeaux, message=self.CLIC, icone=self.image, bulle=NOM)
        for cle, valeur in champs.items():
            setattr(a, cle, valeur)
        return ctypes.byref(a)

    def _tourner(self):
        try:
            self.rappel = _RAPPEL(self._repondre)  # gardé ici : Windows l'appelle tant que la fenêtre vit
            module = ctypes.windll.kernel32.GetModuleHandleW(None)
            classe = _Classe(rappel=self.rappel, nom="SabiPassPass.icone")
            self.u.RegisterClassW(ctypes.byref(classe))
            self.image = self.u.LoadImageW(None, str(ICI / "sabi-pass-pass.ico"), 1, 0, 0, 0x10 | 0x40)
            self.renaissance = self.u.RegisterWindowMessageW("TaskbarCreated")  # l'Explorateur a redémarré
            self.fenetre = self.u.CreateWindowExW(0, "SabiPassPass.icone", NOM, 0, 0, 0, 0, 0, None, None, module and None, None)
        finally:
            self.prete.set()
        if not self.fenetre:
            return journal.warning("pas d'icône près de l'heure")
        m = wintypes.MSG()
        while self.u.GetMessageW(ctypes.byref(m), None, 0, 0) > 0:
            self.u.DispatchMessageW(ctypes.byref(m))

    def _repondre(self, fenetre, message, w, l):
        if message == self.OUVRIR or (message == self.renaissance and self.visible):
            self.s.Shell_NotifyIconW(0, self._avis(1 | 2 | 4))
        elif message == self.CACHER:
            self.s.Shell_NotifyIconW(2, self._avis())
        elif message == self.DIRE and self.attente:
            titre, texte = self.attente.pop(0)
            self.s.Shell_NotifyIconW(1, self._avis(0x10, titre=titre, texte=texte, sorte=4, grande=self.image))
        elif message == self.FINIR:
            self.s.Shell_NotifyIconW(2, self._avis())
            self.u.PostQuitMessage(0)
        elif message == self.CLIC and l in (0x0202, 0x0405):  # clic gauche, ou clic sur la notification
            self.menu[0][1]()
        elif message == self.CLIC and l == 0x0205:
            self._derouler()
        else:
            return self.u.DefWindowProcW(fenetre, message, w, l)
        return 0

    def _derouler(self):
        menu, ou = self.u.CreatePopupMenu(), wintypes.POINT()
        for n, (libelle, _) in enumerate(self.menu, 1):
            self.u.AppendMenuW(menu, 0, n, libelle)
        self.u.SetMenuDefaultItem(wintypes.HANDLE(menu), 1, 0)
        self.u.GetCursorPos(ctypes.byref(ou))
        self.u.SetForegroundWindow(self.fenetre)  # sans quoi le menu resterait ouvert en cliquant ailleurs
        n = self.u.TrackPopupMenu(menu, 0x100 | 0x2, ou.x, ou.y, 0, self.fenetre, None)
        self.u.DestroyMenu(menu)
        if n:
            self.menu[n - 1][1]()
