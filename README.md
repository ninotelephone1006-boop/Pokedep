# SigmaDex — le Pokédex d'objets réels

Application web mobile 100 % statique (HTML/CSS/JS) : tu photographies un objet ou une personne, l'image est détourée dans ton navigateur, puis le sujet est nommé et ajouté à un Pokédex **partagé** entre tous les joueurs.

## Fonctionnement

| Onglet | Rôle |
|---|---|
| **Public** | Toutes les entrées uniques, avec leur numéro global `#001`, `#002`… |
| **Ma collection** | Les entrées que tu as scannées (avec ta propre image et ton propre nom) |
| **Scanner** | Photo → détourage → nom ou description → analyse IA → ajout |
| **Classement** | Joueurs triés par score (somme des niveaux de rareté), avec découvertes, « premières » et objets rares |

**Nommage.** Pour un objet matériel, Gemini choisit un nom de base générique et court à partir de la photo (par exemple « pot de fleurs »), puis le réutilise pour les objets du même type. Le nom saisi par le joueur reste visible dans sa collection. Pour une personne, l'IA n'invente pas de nom : sans rapprochement, elle conserve celui saisi. Si une seule entrée a un nom identique ou une coquille d'une lettre (par exemple « Henrie » → « Henri »), elle réutilise le nom et le numéro existants. Le rapprochement s'appuie sur le nom, pas sur une comparaison de visages.

**Doublons.** À l'analyse, l'app combine :
1. un filtre local rapide (nom normalisé identique, ou empreinte visuelle dHash proche en mode de secours) ;
2. une vérification Gemini qui reçoit la photo, le nom, la liste des entrées existantes et les candidats visuellement proches.

Pour les objets, deux photos du même type (même nature, pas forcément la même marque) rejoignent la même entrée. Si le sujet existe déjà, tu reçois le **même numéro** et la mention « Découvert à l'origine par @Pseudo ». Sinon, un nouveau numéro est attribué côté serveur (séquence PostgreSQL, donc sans collision).

**Rareté.** Gemini donne une rareté de base de 1 à 5 selon la nature réelle de l'objet (1 pour une personne). La rareté affichée diminue ensuite d'un cran à chaque doublement du nombre de joueurs qui l'ont (1 joueur : 0, 2-3 : −1, 4-7 : −2, etc.), jamais sous 1. Ce calcul est fait par une règle déterministe (vue SQL + JS), donc gratuit et sans appel IA supplémentaire. Niveaux : Commun, Peu commun, Rare, Épique, Légendaire.

**Optimisation d'image (dans le navigateur, avant envoi).**
photo réduite à 1024 px → détourage (`@imgly/background-removal`, modèle ONNX tournant en local) → rognage des zones transparentes avec 4 % de marge → redimensionnement à 512 px max (proportions conservées, jamais d'agrandissement) → export **WebP avec transparence, qualité 0.82**. Poids typique : 15 à 50 Ko.

## Architecture gratuite

```
Navigateur (GitHub Pages, fichiers statiques)
 ├─ Supabase Auth (Google OAuth)
 ├─ Supabase Postgres (tables, vues, RLS, fonction add_discovery)
 ├─ Supabase Storage (bucket public « cutouts », WebP)
 ├─ Gemini API (palier gratuit) : classification, nom de base, rareté + vérification de doublon
 └─ Détourage local (WASM/ONNX via CDN jsDelivr)
```

Fichiers : `index.html` (structure), `styles.css` (interface), `app.js` (logique), `assets/sigmadex-logo.png` (logo), `config.js` (clés), `schema.sql` (base neuve), `migrations/` (mises à jour de la base), `README.md`.

## Configuration pas à pas

### 1. Supabase
1. Crée un compte sur supabase.com puis un projet gratuit.
2. **SQL Editor** → colle tout `schema.sql` → *Run*.
   - Si ta base SigmaDex existe déjà, ne relance pas le schéma complet : exécute plutôt `migrations/20261208_canonical_names.sql` dans le SQL Editor avant de publier cette version. Cette migration met à jour la fonction d'ajout sans toucher aux données existantes.
3. **Project Settings → API** : copie *Project URL* et la clé publique (*anon* ou `sb_publishable_…`)
   dans `config.js` (les deux champs `SUPABASE_URL` et `SUPABASE_ANON_KEY`).

### 2. Google Auth
1. Console Google Cloud → crée un projet → **APIs & Services → OAuth consent screen** (type *External*, ajoute ton email).
2. **Credentials → Create credentials → OAuth client ID** → *Web application*.
   - *Authorized redirect URIs* : `https://TON-PROJET.supabase.co/auth/v1/callback`
     (remplace `TON-PROJET` par la référence réelle de ton projet, **pas** `votre-projet`)
3. Copie *Client ID* et *Client secret*.
4. Supabase → **Authentication → Providers → Google** : active, colle les deux valeurs, sauvegarde.
5. Supabase → **Authentication → URL Configuration** — c'est ici que se règle la boucle « revient à `votre-projet.supabase.co` » :
   - *Site URL* : `https://TON-PSEUDO.github.io/Pokedep/`
   - *Redirect URLs* : `https://TON-PSEUDO.github.io/Pokedep/`, `https://TON-PSEUDO.github.io/Pokedep/index.html`,
     `http://localhost:8000/` et `http://localhost:8000/index.html` pour tester.
   - L'URL de retour envoyée par l'app doit correspondre **exactement** à une de ces lignes.
     Par défaut l'app renvoie `https://TON-PSEUDO.github.io/Pokedep/` (le `index.html` est retiré),
     ou la valeur de `AUTH_REDIRECT` dans `config.js` si elle est renseignée.

> **Symptôme « ça renvoie à `votre-projet.supabase.co/auth/v1/authorize?provider=google…` »**
> L'app utilisait encore le modèle de `config.js` (URL `https://VOTRE-PROJET.supabase.co`) ou une
> ancienne version en cache. Corrigé : l'app n'accepte plus d'URL de ce type, affiche un écran
> « Configuration Supabase manquante » pour la saisir une fois, et ignore les sessions enregistrées
> sous une autre adresse de projet. Les clés `SUPABASE_URL` / `SUPABASE_ANON_KEY` doivent être
> celles de **ton** projet (Project Settings → API).

### 3. Clé IA (Gemini)
1. Sur Google AI Studio, crée une clé API gratuite et colle-la dans `config.js`. Vérifie que le modèle de `GEMINI_MODEL` est encore proposé dans le palier gratuit.
2. **Restreins la clé** (Google Cloud Console → Credentials → ta clé → *Application restrictions* → *Websites*) à `https://TON-PSEUDO.github.io/*`, et limite-la à l'API *Generative Language*.
3. Sans clé (`""`), l'app fonctionne en mode dégradé : doublons par nom/empreinte, rareté fixée à 2.

> La clé est visible dans le code source du site : la restriction par référent limite l'abus, sans l'empêcher totalement. Pour une protection complète, déplace l'appel dans une **Supabase Edge Function** (la clé reste en secret côté serveur) et remplace `askGemini` par `sb.functions.invoke(...)`.

### 4. Test local
```bash
python3 -m http.server 8000   # puis http://localhost:8000
```
La caméra et OAuth exigent HTTPS ou `localhost`.

### 5. Publication sur GitHub Pages
1. Crée un dépôt (par exemple `Pokedep`) et pousse les 4 fichiers à la racine (`config.js` inclus).
2. **Settings → Pages** → *Deploy from a branch* → `main` / `/ (root)`.
3. Ouvre `https://TON-PSEUDO.github.io/NOM-DU-DEPOT/`, puis « Ajouter à l'écran d'accueil » sur mobile.
4. Après une modification de `config.js`, force le rechargement (ou attends une minute) :
   GitHub Pages met la version en cache : le lien `config.js?v=3` de `index.html` contourne ce cache (incrémente le numéro si besoin).

## Limites et astuces pour rester gratuit

Les quotas évoluent : vérifie les pages de tarifs avant de grossir.
- **Supabase (free)** : environ 500 Mo de base, 1 Go de stockage, quelques Go de bande passante par mois, et **mise en pause du projet après environ une semaine d'inactivité** (réactivation en un clic). À 15-50 Ko par image, 1 Go représente des dizaines de milliers d'images.
- **Gemini (gratuit)** : quotas par minute et par jour limités. En cas d'erreur 429, l'app bascule automatiquement sur le mode de secours.
- **Détourage plus réactif** : dès que tu ouvres la caméra, l'application précharge le modèle léger en arrière-plan pendant le cadrage. La première utilisation nécessite toujours le téléchargement (quelques dizaines de Mo) ; ensuite, les fichiers restent en cache du navigateur. Prévois le Wi-Fi.
- Le bucket refuse les fichiers de plus de 300 Ko, et seules les images WebP/PNG sont acceptées. Safari ancien peut exporter en PNG (plus lourd) à la place de WebP : l'app le gère.
- L'app charge jusqu'à 2000 entrées d'un coup ; au-delà, ajoute une pagination (`.range()`).
- Les images ne sont pas supprimées du Storage si une entrée disparaît : nettoie-les occasionnellement.
- **Triche** : la rareté de base est envoyée par le client. Pour un jeu compétitif, déplace l'appel IA dans une Edge Function qui appelle `add_discovery` elle-même.

## Pistes d'évolution
Pagination et recherche, mode hors ligne (service worker), badges, signalement d'images inappropriées, modération.
