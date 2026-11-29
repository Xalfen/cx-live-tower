# CX Live Tower

Extension Chrome (et Arc) qui affiche, par-dessus HBO Max ou n'importe quel site de streaming, le **classement live (top 20)** des manches de Coupe du monde UCI de cyclo-cross, avec une tour façon F1 : tour en cours, écart au leader ou intervalle, flèches de dépassement, meilleur tour (FL), séparation des groupes.

Données : le live timing officiel **Chronorace**, celui intégré sur la page UCI (`prod.chronorace.be`), interrogé toutes les 3 s.

## Installation

1. Ouvrir `chrome://extensions`
2. Activer **Mode développeur** (en haut à droite)
3. **Charger l'extension non empaquetée** → choisir ce dossier (`cx-live-tower`)
4. Épingler l'icône dans la barre d'outils (pièce de puzzle → épingle)
5. Les onglets HBO Max déjà ouverts sont pris en charge automatiquement (sinon : recharger la page)

Après une mise à jour des fichiers : bouton ⟳ sur la carte de l'extension (`chrome://extensions` ou `arc://extensions`).

## Sur d'autres sites que HBO Max

HBO Max est intégré. Pour un autre site (Sporza, VRT MAX, Eurosport, YouTube, NPO Start, france.tv…) :
ouvrir le site → icône de l'extension → **Activer sur ce site** → accepter l'autorisation.
La tour y apparaît tout de suite, puis automatiquement aux visites suivantes.
« Désactiver sur ce site » (ou ✕ sur la pastille) retire l'autorisation.

## Utilisation

- La tour suit le lecteur en plein écran. Option : ne l'afficher que quand une vidéo est détectée.
- Le bandeau en haut du popup indique si la tour tourne bien sur l'onglet courant.
- **Auto** : épreuve du jour + course en cours (réévaluée toutes les 45 s, donc elle devrait passer d'une course à la suivante, mais ce passage n'a pas encore été observé en conditions réelles).
- Popup : forcer une épreuve du calendrier ou une course (Élite, U23, Juniors), choisir écart au leader ou intervalle, nombre de lignes, côté, hauteur et taille.
- **Délai de synchro** : le flux HBO est en retard sur le chrono. Augmenter le délai (par exemple 30–45 s) jusqu'à ce que les passages de la tour collent à l'image : la tour rejoue alors les données avec ce retard, sans rien dévoiler à l'avance.

### Raccourcis

| Raccourci | Action |
|---|---|
| ⌥⇧T | Afficher / masquer la tour |
| ⌥⇧G | Écart au leader ↔ intervalle |
| ⌥⇧↑ / ⌥⇧↓ | Délai +5 s / −5 s |

Pour les modifier : `chrome://extensions/shortcuts`.

## Fichiers

- `manifest.json` : extension MV3
- `background.js` : appels au live timing et au calendrier, raccourcis clavier
- `content.js` : interrogation toutes les 3 s, tampon pour le délai, montage en plein écran
- `tower.js` : rendu de la tour (Shadow DOM, sans ressource distante)
- `popup.html` / `popup.js` : réglages
