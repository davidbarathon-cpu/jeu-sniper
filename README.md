# Dernier Souffle

Jeu de sniper narratif pour Android, en français. Sans publicité, sans achat intégré, sans connexion Internet.

- 12 missions en 6 lieux : toits de Paris, port sous la pluie, col enneigé, canyon, île tropicale, ville de nuit. Deux fins possibles.
- Contrats générés à l'infini, 4 fusils à améliorer, 3 difficultés.
- Vent, chute de balle, souffle retenu, vision thermique, caméra de balle.
- Visée tactile, gyroscope en option.

## Installer sur le téléphone

Il faut Android 7 ou plus récent. Ouvrez `dernier-souffle.apk` sur le téléphone, puis acceptez l'installation depuis une source inconnue.

## Construire

```
npm install
npm run build          # build/index.html, le jeu entier dans un fichier
npm test               # un tireur automatique joue toutes les missions
npm run apk            # dist/dernier-souffle.apk
```

`android/build-apk.sh` utilise `aapt`, `javac`, `dalvik-exchange`, `zipalign` et `apksigner` (paquets Debian/Ubuntu), sans Android Studio.

La clé de signature `android/cle-signature.jks` est créée au premier passage et n'est pas versionnée. Conservez-la : Android refuse une mise à jour signée avec une autre clé.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `src/core` | rendu, textures, son, sauvegarde |
| `src/world` | décors, personnages, effets |
| `src/levels` | les 6 lieux |
| `src/game` | missions, balistique, ennemis |
| `src/ui` | menus et affichage |
| `src/assets` | personnages et surfaces, prêts à l'emploi |
| `tools` | construction, tests, captures d'écran |
| `tools/assets` | scripts qui fabriquent `src/assets` depuis les données d'origine |

## Crédits

- Corps, visages, cheveux et vêtements : MakeHuman, CC0 (paquet npm `ara3d-data`).
- Surfaces : Poly Haven et ambientCG, CC0 (paquets npm `fitout-assets` et `aframe-enviropacks`).
- Polices Cinzel et Barlow Condensed : SIL Open Font License.
- Moteur 3D : three.js, licence MIT.

L'histoire, les lieux et les personnages sont fictifs.
