# Radar Futur

Le radar des technologies qui arrivent : un site d'actualité high-tech mis à jour automatiquement, gratuit pour les visiteurs et gratuit à héberger.

- **Le site** (`site/`) : HTML, CSS et JavaScript simples. Aucune installation, aucune compilation.
- **Le robot** (`robot/`) : un programme Node.js sans dépendance qui lit les flux RSS, élimine les doublons, classe, note, fait rédiger des résumés par l'IA et publie.
- **L'automatisation** (`.github/workflows/`) : GitHub lance le robot toutes les 20 minutes et republie le site seulement s'il y a du nouveau. Une fois par semaine, un second robot (`robot/sources.mjs`) demande à l'IA les meilleurs sites high-tech du monde, vérifie lui-même chacun (flux qui marche, publications récentes, part d'articles high-tech) et garde les bons dans `config/sources-auto.json`.
- **Les réglages** (`config/`) : sources, rubriques, seuils. Tout se modifie dans des fichiers texte.

---

## Mise en ligne (environ 30 minutes, à faire avec un parent)

### 1. Créer un compte GitHub
Sur [github.com](https://github.com), créez un compte (à partir de 13 ans). Le pseudo choisi apparaîtra dans l'adresse du site : `pseudo.github.io/radar-futur`.

### 2. Créer le dépôt
1. En haut à droite : **+** → **New repository**.
2. Nom : `radar-futur`. Cochez **Public** (obligatoire pour que tout reste gratuit).
3. Cochez **Add a README file**, puis **Create repository**.

### 3. Envoyer les fichiers
1. Dans le dépôt : **Add file** → **Upload files**.
2. Glissez **tout le contenu** du dossier `radar-futur` (les dossiers `config`, `data`, `robot`, `site`, `.github` et les fichiers).
3. En bas : **Commit changes**.
4. Vérifiez qu'un dossier `.github` apparaît dans la liste. Sur Mac et Windows, ce dossier est parfois caché et n'est pas envoyé. S'il manque : **Add file** → **Create new file**, tapez le nom `.github/workflows/robot.yml`, collez le contenu du fichier, validez. Recommencez pour `.github/workflows/decisions.yml`.

### 4. Autoriser le robot
1. **Settings** → **Actions** → **General** → en bas, **Workflow permissions** : choisissez **Read and write permissions**, puis **Save**.
2. **Settings** → **Pages** → **Source** : choisissez **GitHub Actions**.

### 5. Premier lancement
1. Onglet **Actions** → **Robot Radar Futur** → bouton **Run workflow** → **Run workflow**.
2. Attendez la coche verte (1 à 3 minutes).
3. Le site est en ligne à l'adresse `https://pseudo.github.io/radar-futur/`.

Ensuite, le robot repasse tout seul toutes les 20 minutes. Chaque article est écrit par l'IA (4 en même temps) ; sans IA, rien n'est publié : les articles attendent qu'elle soit disponible.

### 6. Compléter les mentions légales
Ouvrez `site/mentions-legales.html`, cliquez sur le crayon ✏️, remplacez les textes entre crochets (nom du parent responsable, e-mail de contact), puis **Commit changes**.

---

## Brancher l'IA (Mistral, gratuit)

1. Créez un compte sur **console.mistral.ai** (vérification par téléphone), puis **API Keys** → créer une clé.
2. Sur GitHub, dans le dépôt : **Settings → Secrets and variables → Actions → New repository secret**, nom `MISTRAL_API_KEY`, valeur : la clé.

Le robot demande à Mistral la liste des modèles disponibles sur votre compte et prend toujours le plus puissant (le « Large » le plus récent). S'il atteint une limite de l'offre gratuite, il passe automatiquement au modèle suivant de la liste, puis revient au plus puissant au passage suivant. L'assistant fait de même. Il lit l'article complet sur le site d'origine et écrit un article original en français (accroche, résumé, explication en plusieurs paragraphes, fiche technique, lexique, vidéos YouTube officielles intégrées). Les articles publiés avant l'arrivée de l'IA sont réécrits petit à petit.

## Images (Wikimedia Commons + Cloudflare, gratuit)

Pour chaque article, l'IA cherche une image libre de droits sur Wikimedia Commons et vérifie qu'elle correspond vraiment au sujet. Sinon, elle génère une illustration avec **Cloudflare Workers AI** (modèle FLUX), marquée « Image IA ».

Pour activer la génération : créez un compte gratuit sur **dash.cloudflare.com**, puis ajoutez dans les Secrets GitHub :
- `CF_ACCOUNT_ID` : l'identifiant de compte (visible dans le tableau de bord Cloudflare) ;
- `CF_API_TOKEN` : un jeton créé dans **My Profile → API Tokens → Create Token**, modèle « Workers AI ».

## Assistant IA du site (Cloudflare Workers, gratuit)

Le bouton « Demander à l'IA » fonctionne tout de suite en mode recherche dans les articles. Pour qu'une vraie IA réponde :
1. Dans Cloudflare : **Workers & Pages → Create → Worker**, collez le contenu de `assistant/worker.js`, puis **Deploy**.
2. Dans le Worker : **Settings → Variables and Secrets** : `MISTRAL_API_KEY` (secret), `SITE` = l'adresse du site, `LIMITE_JOUR` = `200`.
3. Copiez l'adresse du Worker (…workers.dev) dans `site/js/config.js`, ligne `assistant`.

---

## Utilisation au quotidien

### Valider les articles douteux
Ouvrez `https://pseudo.github.io/radar-futur/admin.html`.
- **En attente de validation** : annonces que le robot n'a pas osé publier seul (formulation exagérée, une seule source, doute de l'IA). Lisez les sources, puis **Valider et publier** ou **Rejeter**.
- **Articles publiés** : **Mettre à la une** ou **Retirer du site**.

Chaque bouton ouvre une page GitHub déjà remplie : cliquez sur **Submit new issue**. La décision est appliquée en une à deux minutes. Seules les consignes du propriétaire du dépôt sont exécutées.

### Modifier les réglages
Tout se modifie directement sur github.com (crayon ✏️ sur le fichier) :

| Je veux… | Fichier | Quoi changer |
| --- | --- | --- |
| Ajouter ou retirer une source | `config/sources.json` (socle toujours gardé) | Ajouter une ligne, ou mettre `"actif": false`. La liste automatique est dans `config/sources-auto.json` |
| Règles du choix automatique des sources | `config/reglages.json`, partie `sources` | Part minimale d'articles high-tech, publications par semaine, fiabilité |
| Corriger un mauvais classement | `config/rubriques.json` | Ajouter des mots-clés à la bonne rubrique |
| Publier plus ou moins | `config/reglages.json` | `seuils.publication` (plus haut = plus sélectif) |
| Changer la fréquence | `.github/workflows/robot.yml` | La ligne `cron` |
| Changer les couleurs | `site/css/style.css` | Les variables en haut du fichier |
| Couper l'IA | `config/reglages.json` | `"active": false` dans `ia` |

---

## Comment le robot choisit les actualités

Chaque sujet reçoit une note de 0 à 100 :

| Critère | Points |
| --- | --- |
| Fraîcheur (diminue avec les heures) | 0 à 25 |
| Fiabilité de la meilleure source | 0 à 20 |
| Recoupement (2 sources : 12, 3 et plus : 20) | 0 à 20 |
| Signaux d'innovation (prototype, première, découverte…) | 0 à 20 |
| Source officielle (agence, laboratoire, constructeur) | 8 |
| Sujet clairement dans une rubrique | 0 à 9 |

La popularité (partages, clics) ne compte jamais.

- Note ≥ 30 et source fiable : **publié**.
- Note ≥ 70 avec 2 sources ou une source officielle : **à la une** (« Exceptionnel »).
- Une seule source, pas officielle, et des mots comme « révolutionnaire » ou « record » : **mis en attente** pour validation.
- L'IA signale un doute : **mis en attente**.
- Promotions, bons plans, hors sujet : **ignorés**.

L'IA (GitHub Models) reçoit seulement les extraits des sources. Elle a pour consigne de ne rien inventer et d'écrire « non précisé » quand une information manque. Si l'IA est indisponible ou si le quota du jour est atteint, le robot publie les extraits des sources à la place des résumés : le site continue de fonctionner.

---

## Dépannage

- **Le robot ne passe plus** : GitHub met en pause les tâches planifiées après 60 jours sans activité sur le dépôt et prévient par e-mail. Onglet **Actions** → **Robot Radar Futur** → **Enable workflow**.
- **Une source est en erreur** : la page d'administration l'indique. Vérifiez son adresse dans `config/sources.json` ou passez-la en `"actif": false`.
- **Les résumés sont en anglais** : l'IA n'a pas pu tourner (quota atteint ou erreur). Le journal du robot (onglet **Actions**, dernier passage) explique pourquoi.

## Tester le robot sur son ordinateur (facultatif)

Avec [Node.js](https://nodejs.org) 20 ou plus :

```
node robot/lancer.mjs --sources robot/tests/sources-test.json --donnees /tmp/essai --etat /tmp/essai/etat.json --sans-ia --maintenant 2026-12-06T12:00:00Z
```

Cette commande utilise des flux d'exemple fournis dans `robot/tests/` et n'a pas besoin d'Internet.

## Licence
Code libre sous licence MIT : vous pouvez le réutiliser et le modifier.

## Notifications de l'application
Le dossier `alertes/` contient un petit service Cloudflare (gratuit) qui envoie de vraies notifications, même application fermée : le brief du matin et les grosses annonces choisies par le robot (`site/data/alertes.json`). Il est installé par `.github/workflows/alertes.yml`. Il ne garde que l'adresse d'envoi donnée par le navigateur, effacée dès que l'on coupe les notifications.
