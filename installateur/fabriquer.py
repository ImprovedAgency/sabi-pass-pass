"""Prépare l'installation de Sabi Pass Pass : un moteur Python autonome, l'appli, et l'installateur.

    python fabriquer.py            remplit installateur/paquet
    python fabriquer.py --zip      en fait aussi un fichier zip à donner à quelqu'un

Rien n'est téléchargé : le moteur est le Python de ce PC, réduit à ce que l'appli utilise. Ses programmes gardent
la signature de la Python Software Foundation, ce qui compte pour les Windows qui refusent les programmes inconnus.
"""
import importlib.metadata as meta
import py_compile
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

ICI = Path(__file__).resolve().parent
APPLI, PAQUET = ICI.parent, ICI / "paquet"
BASE = Path(sys.base_prefix)
VERSION = f"{sys.version_info.major}{sys.version_info.minor}"
# Ce que l'appli demande. Leurs dépendances suivent, sauf celles des options qu'on n'utilise pas.
DEMANDES = ["aiohttp", "pillow", "pillow-heif", "av", "cryptography", "qrcode"]
SANS = {"colorama", "numpy"}
INUTILES = {"test", "tests", "tkinter", "idlelib", "ensurepip", "lib2to3", "turtledemo", "venv", "pydoc_data", "site-packages", "__pycache__"}


def distributions():
    faites, reste = {}, list(DEMANDES)
    while reste:
        nom = meta.distribution(reste.pop()).metadata["Name"].lower().replace("_", "-")
        if nom in faites or nom in SANS:
            continue
        d = faites[nom] = meta.distribution(nom)
        for besoin in d.requires or []:
            condition = besoin.partition(";")[2]
            autre = besoin.partition(";")[0]
            for c in " <>=!~[(":
                autre = autre.partition(c)[0]
            if "extra ==" in condition or autre.lower() in SANS:
                continue
            try:
                meta.distribution(autre)
            except meta.PackageNotFoundError:
                continue  # demandé seulement par d'autres versions de Python
            reste.append(autre)
    return faites


def moteur(vers):
    vers.mkdir(parents=True)
    for nom in ("python.exe", "pythonw.exe", f"python{VERSION}.dll", "python3.dll", "vcruntime140.dll", "vcruntime140_1.dll", "LICENSE.txt"):
        shutil.copyfile(BASE / nom, vers / nom)
    (vers / "DLLs").mkdir()
    for f in (BASE / "DLLs").iterdir():
        if f.suffix in (".pyd", ".dll") and not f.name.startswith(("_test", "_ctypes_test", "_tkinter", "tcl", "tk", "_xxtest")):
            shutil.copyfile(f, vers / "DLLs" / f.name)
    with zipfile.ZipFile(vers / f"python{VERSION}.zip", "w", zipfile.ZIP_DEFLATED) as z, tempfile.TemporaryDirectory() as t:
        for f in sorted((BASE / "Lib").rglob("*.py")):
            chemin = f.relative_to(BASE / "Lib")
            if not INUTILES & set(chemin.parts):
                z.write(py_compile.compile(str(f), str(Path(t) / "x.pyc"), dfile=str(chemin), doraise=True, optimize=0,
                                           invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH), str(chemin.with_suffix(".pyc")))
    # Ce fichier ferme le moteur sur lui-même : il ignore tout autre Python installé sur le PC.
    (vers / f"python{VERSION}._pth").write_text(f"python{VERSION}.zip\nDLLs\npaquets\n..\\appli\n", "utf-8")
    for d in distributions().values():
        for f in d.files:
            if ".." in f.parts or INUTILES & set(f.parts) or f.suffix in (".pyx", ".pxd", ".c", ".h", ".pyi"):
                continue
            cible = vers / "paquets" / f
            cible.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(d.locate_file(f), cible)


def appli(vers):
    vers.mkdir(parents=True)
    for nom in ("boite.py", "certificat.py", "entree.py", "exports.py", "jeu.py", "medias.py", "outils.py", "serveur.py", "veille.py", "lanceur.pyw", "liaison.ps1", "sabi-pass-pass.ico"):
        shutil.copyfile(APPLI / nom, vers / nom)
    shutil.copytree(APPLI / "ecrans", vers / "ecrans", ignore=shutil.ignore_patterns("__pycache__"))


def main():
    if PAQUET.exists():
        shutil.rmtree(PAQUET)
    contenu = PAQUET / "Sabi Pass Pass" / "contenu"
    moteur(contenu / "moteur")
    appli(contenu / "appli")
    shutil.copyfile(ICI / "installer.py", contenu / "installer.py")
    shutil.copytree(ICI / "ecran", contenu / "ecran")
    # Une fenêtre noire passe une fraction de seconde : c'est le prix d'un fichier que tout Windows accepte de lancer.
    (contenu.parent / "Installer Sabi Pass Pass.cmd").write_text(
        '@start "" "%~dp0contenu\\moteur\\pythonw.exe" "%~dp0contenu\\installer.py"\r\n', "ascii", newline="")
    shutil.copyfile(APPLI / "LICENSE", contenu.parent / "Licence.txt")
    shutil.copyfile(APPLI / "COMPOSANTS.md", contenu.parent / "Composants et licences.txt")
    fichiers = [f for f in PAQUET.rglob("*") if f.is_file()]
    print(f"{len(fichiers)} fichiers, {sum(f.stat().st_size for f in fichiers) / 1e6:.0f} Mo")
    if "--zip" in sys.argv:
        zip_ = ICI / "Sabi Pass Pass pour Windows.zip"
        with zipfile.ZipFile(zip_, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for f in fichiers:
                z.write(f, f.relative_to(PAQUET))
        print(f"{zip_.name} : {zip_.stat().st_size / 1e6:.0f} Mo")


if __name__ == "__main__":
    main()
