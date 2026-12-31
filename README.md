# tableau-numbers-separation-phases-6-7

Aurora : site de suivi des heures et des repas (convention HCR).

- `index.html`, `style.css` : la page
- `js/logic.js` : calcul des heures, pauses, heures sup, compteurs, repas, semaines et mois
- `js/store.js` : stockage des données
- `js/app.js` : interface
- `js/lenis.min.js` : défilement fluide (Lenis, licence MIT)
- `js/vendor/` : pdf.js (licence Apache 2.0) pour lire les PDF
- `js/sync.js` : synchro entre appareils par un dépôt GitHub privé (version sans Claude)
- `js/ics.js` : services prévus vers le Calendrier, import d'un planning .ics
- `manifest.webmanifest`, `sw.js`, `icons/` : appli installable et utilisable hors ligne

## Deux façons de l'utiliser

**Dans claude.ai** : les données sont dans ton compte, et en plus il y a la lecture des photos et PDF, l'assistant et la synchro avec le Google Sheet.

**Sans Claude** (GitHub Pages ou n'importe quel hébergement de fichiers) : tout le suivi marche, les données restent dans le navigateur de l'appareil.
1. Dans la version Claude : Réglages → « Télécharger une sauvegarde ».
2. Ouvre le site sans Claude, puis « Importer ma sauvegarde ».
3. Sur iPhone : Safari → Partager → « Sur l'écran d'accueil ».
4. Sur Mac : Safari → Fichier → Ajouter au Dock.
5. Pour avoir les mêmes données sur tous tes appareils : Réglages → Synchro iPhone ↔ Mac (dépôt GitHub privé séparé, les données n'arrivent jamais dans ce dépôt-ci).

Aucune donnée personnelle n'est dans ce dépôt : seulement le code.
