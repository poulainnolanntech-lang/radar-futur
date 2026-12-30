# Radar Futur

Site d'actualité high-tech en HTML, CSS et JavaScript simples, sans compilation, publié par GitHub Pages. **Ce dépôt est public : aucune donnée privée, aucune clé, aucun nom de personne.**

- `site/` : le site. `js/app.js` (pages, lecture, réglages), `js/extras.js` (météo, brief, notifications), `js/ouverture.js` (animation d'ouverture, WebGL dans un worker), `js/liquide.js` (goutte d'eau de l'assistant), `js/orbe.js`, `js/produits.js`, `js/explorer.js`, `sw.js` (hors ligne).
- `robot/` : lit les flux, écrit les articles avec l'IA, prépare `site/data/`. `une.mjs` fabrique le petit fichier de l'accueil.
- `.github/workflows/publier.yml` : la seule mise en ligne. Robot, voix, décisions et installations la demandent (`gh workflow run publier.yml`) ; ne jamais publier ailleurs. `robot/enregistrer.sh` envoie le travail du robot (sa version gagne sur les fichiers fabriqués : ne pas corriger `site/data/` à la main).
- `config/prix-lancement.json` : prix de lancement français vérifiés, chacun avec l'adresse de sa source ; ils passent devant ceux du robot (`robot/lib/prix-lancement.mjs`). Sans source, un prix reste vide.
- `config/fiches-verifiees.json` : caractéristiques vérifiées (site de la marque ou presse, avec adresses) qui passent devant celles du robot ; même outil que les prix.
- `.github/workflows/controle-site.yml` : ouvre toutes les pages du vrai site (téléphone et ordinateur) chaque jour ou à la demande ; `robot/essais/controle-site.mjs` fait pareil en local.
- `assistant/`, `alertes/` : programmes Cloudflare (assistant, notifications).

## Mettre en ligne
1. Changer de version partout : `grep -rl "ANCIENNE" site --include=*.html --include=*.js | grep -v "site/a/" | xargs sed -i 's/ANCIENNE/NOUVELLE/g'` (format `AAAA-MM-JJ-rNN`, la même dans `sw.js` et `index.html`).
2. `node --check` sur les fichiers modifiés.
3. `git add -A && git commit && git pull --rebase && git push`. Le robot pousse souvent : toujours reprendre ses commits avant.
4. En ligne environ une minute après. Vérifier sur le vrai site (`controle-site.yml`).

## Règles
- La page est servie depuis la mémoire de l'appareil (`sw.js`) : une version oubliée dans un fichier = ancien fichier affiché.
- Rien ne doit dépasser de l'écran : contrôler à 360, 384 et 412 points de large, toutes les pages.
- Animer seulement `transform` et `opacity` (ou WebGL) ; viser 60 images par seconde au moins.
- L'appli Android reconnaît la page par `RadarFuturApp` (classes `mode-app` et `natif`) ; marges d'écran dans `--marge-haut` et `--marge-bas`.
- Un bouton de lecture change d'icône dès l'appui : le triangle devient deux barres.
- Météo : `site/images-site/meteo/carte.json` relie chaque ciel à ses images et vidéos (arrivée puis boucle ; la dernière image de l'arrivée est la première de la boucle).
