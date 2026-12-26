![Sabi Pass Pass : un téléphone et un PC se font des passes au crépuscule](marque/partage.jpg)

# Sabi Pass Pass

Tes photos, tes vidéos et tes fichiers passent du téléphone au PC, et retour. Pas de câble, pas de compte, juste ton Wi-Fi. Sur le téléphone, rien à installer.

**[Télécharger pour Windows](https://github.com/ImprovedAgency/sabi-pass-pass/releases/latest/download/Sabi-Pass-Pass-Windows.zip)**

## L'installer

1. Ouvre le zip : clic droit, « Extraire tout ».
2. Double-clique sur « Installer Sabi Pass Pass ». Tu choisis l'icône sur le Bureau, le clic droit « Passer à l'iPhone » et le démarrage avec Windows.
3. Réponds « Oui » à Windows : c'est ce qui laisse tes téléphones joindre ce PC, sur ton Wi-Fi seulement.

L'application s'ouvre et affiche un code. Vise-le avec l'appareil photo du téléphone, touche le lien, et envoie.

## Ce qu'elle fait

- Photos, vidéos, documents et messages, dans les deux sens, à plusieurs téléphones en même temps.
- Le premier téléphone entre tout de suite. Les suivants toquent, et c'est toi qui ouvres.
- **La boîte à médias** : un seul code pour un mariage, un anniversaire, un tournage. Chacun y dépose ses photos, rangées par personne.
- **La balle brûlante** : un jeu de 2 à 24 joueurs, chacun sur son téléphone.
- **La copie du soir** : les nouvelles photos de l'iPhone passent sur le PC à l'heure choisie.
- **La troupe** : chaque appareil est un personnage, avec son caractère. Ils vivent sous un ciel qui suit l'heure, et la balle passe de l'un à l'autre.
- « Envoyer au PC » dans le menu Partager de l'iPhone, clic droit sur Windows, glisser-déposer et Ctrl+V.

Les fichiers reçus sont dans `Téléchargements\iPhone`, ou dans le dossier choisi dans les réglages.

## Ce qu'il faut savoir

- Le téléphone et le PC doivent être sur le même Wi-Fi, ou le PC sur le partage de connexion du téléphone.
- Les fichiers vont directement d'un appareil à l'autre. Il n'y a ni serveur en ligne, ni compte, ni mesure d'audience.
- L'application tourne sur Windows, essayée sur Windows 11. Android fonctionne dans le navigateur ; les raccourcis du menu Partager sont faits pour l'iPhone.
- Elle n'est pas signée : Windows peut demander confirmation au premier lancement.

## La lancer depuis le code

Il faut Python 3.12 sur Windows.

```powershell
pip install -r requirements.txt
pythonw lanceur.pyw
```

`python installateur\fabriquer.py --zip` refait le fichier à télécharger, à partir du Python et des paquets installés sur le PC.

| Où | Quoi |
| --- | --- |
| `serveur.py` | le serveur local, les envois et les réceptions |
| `entree.py`, `certificat.py` | qui a le droit d'entrer, et l'adresse sécurisée |
| `boite.py`, `jeu.py`, `veille.py` | la boîte à médias, la balle brûlante, la copie du soir |
| `ecrans/` | les pages du PC et du téléphone, et les personnages |
| `installateur/` | l'installation et la fabrication du zip |
| `marque/` | le logo |

## Licence

Copyright (C) 2026 Improved Agency

Sabi Pass Pass est un logiciel libre, sous [licence GNU GPL, version 3](LICENSE). Tu peux l'utiliser, l'étudier, le modifier et le partager. Si tu distribues une version modifiée, elle doit rester sous la même licence, avec son code source. Il est fourni sans aucune garantie.

Les composants livrés avec l'application, leurs licences et leur code source sont dans [COMPOSANTS.md](COMPOSANTS.md).
