# La Réserve — boutique du lycée

Petit site statique en HTML, CSS et JavaScript pour présenter les produits de la réserve du lycée. Les élèves se connectent avec Google pour consulter le catalogue ; la gestion est réservée aux comptes administrateurs, qui disposent d’un menu **Gestion** complet (ajouter, modifier, supprimer, régler).

Chaque fiche produit contient un nom, une description facultative, une catégorie, un prix en euros, une quantité en stock, une URL d’image facultative, une icône emoji de secours et un indicateur de visibilité. La recherche, les catégories et les filtres de stock sont disponibles sur ordinateur et mobile.

> **À noter :** ce site affiche un catalogue et gère un stock partagé. Il ne prend pas de paiements et ne crée pas de commandes. La gestion est réservée aux adresses de la table `admins` (et à la liste `ADMIN_EMAILS` de `config.js`) : c’est Supabase qui l’applique, pas seulement le site, grâce aux règles RLS.

## Installation

### 1. Base Supabase

Le site utilise Supabase Auth et trois tables protégées par RLS.

- **Nouveau projet :** ouvre `schema.sql` dans le SQL Editor du projet Supabase et exécute-le.
- **Projet existant :** exécute `migrations/20261209_school_shop.sql` puis `migrations/20261209_admin_menu.sql` une fois dans le SQL Editor.

Le script crée :

- `products` — le catalogue : `name`, `description`, `category`, `price`, `stock`, `image_url`, `emoji`, `visible`, `created_by`, `created_at`, `updated_at`. Tous les comptes connectés peuvent le **lire** (sans les produits masqués) ; seuls les administrateurs peuvent y **écrire**.
- `admins` — la liste des comptes autorisés à gérer la boutique (lecture pour tous les connectés, écriture réservée aux administrateurs). Le premier compte, `ninotelephone1006@gmail.com`, y est inscrit par le script.
- `shop_settings` — les réglages partagés de la boutique (nom, texte d’accueil, seuil de stock, catégories…), lisibles par tous les connectés, modifiables par les administrateurs.

La fonction `public.is_admin()` compare l’e-mail du JWT Supabase à la table `admins` : elle pilote toutes les politiques d’écriture.

### 2. Connexion Google

1. Dans Google Cloud Console, crée un client OAuth de type **Web application**.
2. Dans **Authorized redirect URIs**, ajoute l’URL de callback Supabase : `https://<référence-du-projet>.supabase.co/auth/v1/callback`.
3. Dans Supabase → **Authentication → Providers → Google**, active Google et renseigne le Client ID et le Client secret.
4. Dans Supabase → **Authentication → URL Configuration**, règle **Site URL** sur l’URL publiée de la boutique et ajoute son URL (avec et sans `index.html` si nécessaire) à **Redirect URLs**.

### 3. Configuration du site

Dans `config.js`, renseigne l’URL de ton projet, sa clé publique (anon ou publishable), les comptes administrateurs et les réglages par défaut :

```js
const CONFIG = {
  SUPABASE_URL: "https://<référence-du-projet>.supabase.co",
  SUPABASE_ANON_KEY: "<clé-publique>",
  AUTH_REDIRECT: "",

  // Comptes qui voient le menu « Gestion » (comparaison insensible à la casse).
  ADMIN_EMAILS: ["ninotelephone1006@gmail.com"],

  // Réglages initiaux de la boutique (repris si rien n'est enregistré dans Supabase).
  SHOP: {
    name: "la réserve",
    subtitle: "LA BOUTIQUE DU LYCÉE",
    heroText: "Un creux entre deux cours ? …",
    lowStock: 5,
    categories: ["Boissons", "Snacks", "Sandwichs", "Fruits", "Gâteaux", "Autres"],
    showStockBadges: true,
    showDescriptions: true,
  },
};
```

`AUTH_REDIRECT` peut rester vide : le site utilise alors automatiquement son adresse courante. La clé publique est destinée au navigateur ; la sécurité dépend des règles RLS du projet. Ne mets jamais de clé `service_role` dans `config.js`.

Les droits réels viennent de la table `admins` : `ADMIN_EMAILS` sert de liste d’attente côté interface, et retirer une adresse de la table la bloque immédiatement même si elle reste dans `config.js`. Si tu supprimes entièrement la clé `ADMIN_EMAILS`, tous les comptes connectés redeviennent administrateurs (ancien comportement).

### 4. Lancer et publier

Pour tester localement :

```bash
python3 -m http.server 8000
```

Ouvre ensuite `http://localhost:8000/` et ajoute cette adresse à la liste des URLs de redirection Supabase. La connexion Google exige HTTPS ou localhost.

Le site peut être publié sur GitHub Pages ou un autre hébergeur de fichiers statiques. Après chaque changement de domaine, vérifie les URLs de redirection dans Supabase et Google Cloud Console.

## Utilisation

### Tous les élèves

1. Connecte-toi avec Google.
2. Cherche un produit, filtre par catégorie, consulte le prix et le stock en temps réel.

### Comptes administrateurs

Le bouton **⚙ Gestion** apparaît dans l’en-tête (ainsi que **Ajouter un produit** et **Gérer le produit** sur chaque fiche). Le menu comporte quatre onglets :

- **Produits** — liste complète y compris les produits masqués, avec recherche, ajout, édition, suppression, stock ±1 au clic et bouton 👁 pour masquer/afficher un produit sans le supprimer.
- **Catégories** — ajouter, renommer (appliqué partout) ou retirer une catégorie ; les produits d’une catégorie retirée sont réaffectés à « Autres ».
- **Réglages** — nom de la boutique, sous-titre de l’en-tête, texte d’accueil, seuil de stock bas, badges de stock et descriptions. Enregistrés dans `shop_settings`, ils s’appliquent immédiatement pour tout le monde.
- **Équipe** — ajouter ou retirer des adresses e-mail administrateurs (impossible de se retirer soi-même).

Le formulaire d’un produit accepte le nom, le prix, le stock, la catégorie (liste proposée), l’URL d’une image, une icône emoji de secours, la description et la visibilité au catalogue.
