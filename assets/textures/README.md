# Textures SigmaDex

Six emplacements, tous des **PNG avec transparence** qui se répètent (tuiles).
Pour utiliser tes propres textures : écrase le fichier (même nom) **ou** change l'URL
dans le bloc `EMPLACEMENTS DE TEXTURES` tout en haut de `styles.css`.

| Fichier | Où il apparaît | Conseils |
|---|---|---|
| `texturetest1.png` | Fond de toutes les pages (papier) | Tuile 256 px sans raccord. Teintes **sombres** à faible opacité : en thème sombre elle est inversée automatiquement. |
| `texturetest2.png` | Barre du haut, barre de navigation, écran de connexion, fond autour du boîtier sur PC | Sur fond encre : utilise du **clair** semi-transparent (grain brossé, poussière…). |
| `texturetest3.png` | Surface des cartes, fiches et panneaux du profil | Tuile 256 px, très discrète pour garder le texte lisible. |
| `texturetest4.png` | Fenêtre « planche » derrière chaque objet détouré | Trame, quadrillage, papier millimétré… Taille de tuile réglable (`--tex-plate-size`). |
| `texturetest5.png` | Cartes Épique et Légendaire, fiche détail, 1er du podium | Hachures, foil, paillettes. Sur Légendaire elle se pose sur du jaune. |
| `texturetest6.png` | Boutons principaux, effet « encre usée » | Taches sombres semi-transparentes : elles salissent le jaune du bouton. |

Réglages dans `styles.css` : `--tex-xxx` (l'image), `--tex-xxx-size` (taille de la tuile),
`--tex-paper-o` (opacité du fond de page).

Les six textures livrées sont des motifs originaux en PNG RGBA, transparents et répétables.
Les dimensions des fichiers correspondent aux tailles de tuile CSS actuelles (256, 64 ou 128 px) ;
les motifs restent volontairement discrets pour préserver la lisibilité et s'adapter au thème sombre.
