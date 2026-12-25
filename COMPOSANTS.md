# Composants et licences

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

PyAV et pillow-heif sont livrés par leurs auteurs avec des bibliothèques déjà compilées, sans modification de notre part :

| Bibliothèque | Licence | Code source |
| --- | --- | --- |
| FFmpeg | GPL 2 ou plus, dans cette version compilée avec x264 et x265 | https://ffmpeg.org |
| x264 | GPL 2 ou plus | https://www.videolan.org/developers/x264.html |
| x265 | GPL 2 ou plus | https://bitbucket.org/multicoreware/x265_git |
| libheif | LGPL 3 | https://github.com/strukturag/libheif |
| dav1d, SVT-AV1, libvpx, libwebp, Opus, libvpl, VMAF | BSD ou MIT | leurs sites respectifs |

Les fichiers de compilation sont publiés par leurs auteurs : https://github.com/PyAV-Org/pyav-ffmpeg et https://github.com/bigcat88/pillow_heif
