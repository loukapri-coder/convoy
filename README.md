# Convoy

Suivi de livraison « façon VTC » pour **Euro Truck Simulator 2** et **American Truck Simulator**.
Une page web statique, au format téléphone, où l'on saisit soi-même sa livraison : départ, destination, cargaison, horaires, retard. Convoy affiche ensuite le camion qui avance en temps réel sur un itinéraire fictif, l'heure d'arrivée, la ponctualité et un reçu en fin de mission.

<p>
  <img src="docs/suivi.jpg" width="200" alt="Suivi">
  <img src="docs/details.jpg" width="200" alt="Détails">
  <img src="docs/recu.jpg" width="200" alt="Reçu">
  <img src="docs/clair.jpg" width="200" alt="Thème clair">
</p>

> Projet de fan non officiel, gratuit et à usage personnel. Aucun lien avec SCS Software ni avec une application de VTC.

## Fonctionnalités

- **Saisie manuelle** : villes des deux jeux avec autocomplétion (211 villes ETS2, 173 villes ATS), entreprises, cargaison, masse, rémunération, distance de la mission, heure limite et ETA du GPS **en heure du jeu** (jour + heure).
- **Récapitulatif avant départ** : après saisie, une page résume la course (trajet, distance, heure limite, ETA, cargaison, rémunération). Le bouton `Lancer la livraison` affiche quelques secondes l'écran « Confirmation de la livraison… » (barre qui balaie en fondu, halo sur la ville de départ), puis le suivi démarre.
- **Pastille d'état** clignotante en tête du suivi : *En route*, *Arrivée imminente*, *En pause*, *Livré*.
- **Carte** avec itinéraire stylisé (courbe générée à partir des deux villes), tracé animé, camion orienté dans le sens de la marche et étiquette d'arrivée.
- **Position synchronisée sur les km restants** :
  - `Mettre à jour` : recopier les km restants et l'ETA affichés par le GPS du jeu. Le camion se recale en douceur.
  - Entre deux mises à jour, le camion reste à sa dernière position connue : une animation le fait clignoter en douceur et « sauter » 7 fois vers l'avant le long du trajet, en boucle, pour montrer qu'il roule.
  - `Pause` : le camion s'arrête. `Livré` : saisir l'heure de livraison (jeu) et afficher le reçu.
- **Ponctualité** : *En retard* uniquement si l'ETA dépasse l'heure limite, *En avance* si l'ETA est au moins 15 min (jeu) avant l'heure limite, sinon *À l'heure*.
- **Sélecteur d'heure du jeu maison** (jour de la semaine + roues heures/minutes), adapté au téléphone.
- **Messages au client** : conversation avec le destinataire, suggestions rapides et réponses automatiques selon le message (retard, pause, arrivée, quai…) et l'état réel de la livraison.
- **Reçu** de fin de livraison avec note sur 5 étoiles, puis **historique** et statistiques.
- **Thème sombre ou clair**, unités et devises par jeu (km/€ pour ETS2, mi/$ pour ATS).
- **Partage** : un lien contient toute la livraison et permet de l'ouvrir sur un autre appareil.
- **Trajet test (option cachée)** : toucher 5 fois « Convoy » en bas du menu pour faire apparaître `Trajet test` (même geste pour le masquer). Il crée une course aléatoire qui avance toute seule toutes les 12 s et n'est pas enregistrée dans l'historique.
- **PWA** : installable sur l'écran d'accueil du téléphone.

Toutes les données restent dans le navigateur (localStorage). Aucun serveur, aucun compte.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt (par exemple `convoy`) et envoie-y le contenu de ce dossier.
2. Va dans **Settings → Pages**, choisis **Deploy from a branch**, puis la branche `main` et le dossier `/ (root)`.
3. Après une minute environ, le site est disponible sur `https://<ton-pseudo>.github.io/convoy/`.
4. Sur ton téléphone, ouvre l'adresse puis **Partager → Sur l'écran d'accueil** (iOS) ou **⋮ → Installer l'application** (Android).

En local, n'importe quel petit serveur suffit, par exemple `python3 -m http.server` dans ce dossier.

## Structure

```
index.html            page unique
css/style.css         styles (thèmes sombre et clair)
js/app.js             logique : modèle temporel, carte, éditeur, historique
js/icons.js           icônes SVG
data/cities.js        villes ETS2 / ATS (coordonnées réelles approximatives)
data/basemap.js       fond de carte hors-ligne de secours
assets/               icônes de l'application (écran d'accueil)
vendor/               MapLibre GL JS 4.7.1 (inclus, sans CDN)
```

## Personnaliser

- **Couleur d'accent** : variable `--accent` en haut de `css/style.css`.
- **Ajouter une ville** : une ligne `["Nom","Code",lat,lng]` dans `data/cities.js`.
- **Animation du camion** : `HOPS` (nombre de sauts) et `HOP_MS` (durée d'un saut) dans `js/app.js`.
- **Temps restant estimé** : `speed()` dans `js/app.js` (vitesse observée, sinon ≈ 4 min réelles pour 60 km).

## Crédits

- Carte : [MapLibre GL JS](https://maplibre.org/) (BSD-3), tuiles © [CARTO](https://carto.com/attributions) et © les contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Fond de secours : [Natural Earth](https://www.naturalearthdata.com/) (domaine public) via `world-atlas` / `us-atlas`.
- Police : [Inter](https://rsms.me/inter/) (OFL).
- Euro Truck Simulator 2 et American Truck Simulator sont des marques de SCS Software.
