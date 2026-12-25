# Composants et licences

Sabi Pass Pass est un logiciel libre sous licence GNU GPL, version 3 (texte complet : `LICENSE` dans le dépôt, `Licence.txt` dans le téléchargement). Son code source est ici : https://github.com/ImprovedAgency/sabi-pass-pass

Le téléchargement pour Windows contient, à côté de Sabi Pass Pass, ces composants. Chacun garde sa licence, dont le texte est livré avec lui dans `contenu\moteur` (`LICENSE.txt` pour Python, dossiers `*.dist-info` pour les autres).

| Composant | Rôle | Licence |
| --- | --- | --- |
| [Python 3.12](https://www.python.org) | le moteur | PSF |
| [aiohttp](https://github.com/aio-libs/aiohttp) et ses dépendances (multidict, yarl, propcache, frozenlist, aiosignal, attrs, idna, aiohappyeyeballs, typing_extensions) | le serveur local | Apache 2.0, MIT, BSD, PSF |
| [Pillow](https://github.com/python-pillow/Pillow) | les images | MIT-CMU |
| [pillow-heif](https://github.com/bigcat88/pillow_heif) | les photos HEIC | BSD 3 clauses |
| [PyAV](https://github.com/PyAV-Org/PyAV) | les vidéos | BSD 3 clauses |
| [cryptography](https://github.com/pyca/cryptography), cffi, pycparser | le certificat du PC | Apache 2.0 ou BSD, MIT, BSD |
| [python-qrcode](https://github.com/lincolnloop/python-qrcode) | le code à scanner | BSD |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) et [Inter](https://github.com/rsms/inter) | les lettres | SIL Open Font 1.1 |

PyAV et pillow-heif sont livrés par leurs auteurs avec des bibliothèques déjà compilées, que nous n'avons pas modifiées. Deux d'entre elles, x264 et x265, sont sous GPL : c'est pour cela que l'ensemble est distribué sous GPL 3. Voici les versions livrées et leur code source exact.

| Bibliothèque | Livrée avec | Licence | Code source |
| --- | --- | --- | --- |
| x264 (build 165) | PyAV | GPL 2 ou plus | https://code.videolan.org/videolan/x264/-/archive/b35605ace3ddf7c1a5d67a2eb553f034aef41d55/x264-b35605ace3ddf7c1a5d67a2eb553f034aef41d55.tar.bz2 |
| x265 4.3 | PyAV | GPL 2 ou plus | https://github.com/Multicorewareinc/x265/releases/download/4.3/x265_4.3.tar.gz |
| x265 4.2 | pillow-heif | GPL 2 ou plus | https://github.com/Multicorewareinc/x265/tree/e444744c03978c1fb4e037168967020cf2648427 |
| FFmpeg 9.0.2 | PyAV | LGPL 3 ou plus | https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz |
| libheif 1.23.1 | pillow-heif | LGPL 3 | https://github.com/strukturag/libheif/releases/download/v1.23.1/libheif-1.23.1.tar.gz |
| libde265 1.1.1 | pillow-heif | LGPL 3 | https://github.com/strukturag/libde265/releases/tag/v1.1.1 |
| dav1d, SVT-AV1, libvpx, libwebp, Opus, libvpl, VMAF, zlib et les bibliothèques du compilateur | PyAV | licences permissives, ou GPL avec exception pour celles du compilateur | versions et adresses dans la recette de PyAV ci-dessous |

Les recettes de compilation et les correctifs appliqués par leurs auteurs :

- PyAV 19.0.2 : https://github.com/PyAV-Org/PyAV/tree/v19.0.2 et https://github.com/PyAV-Org/pyav-ffmpeg/tree/9.0.2-1
- pillow-heif 1.5.0 : https://github.com/bigcat88/pillow_heif/tree/v1.5.0/libheif/windows

Une de ces adresses ne répond plus ? Dis-le ici, nous fournirons le code source : https://github.com/ImprovedAgency/sabi-pass-pass/issues
