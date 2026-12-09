# La Réserve — boutique du lycée

Petit site statique en HTML, CSS et JavaScript pour présenter les produits de la réserve du lycée. Les élèves se connectent avec Google pour consulter le catalogue ; les comptes connectés peuvent ajouter, modifier ou supprimer un produit et mettre son stock à jour.

Chaque fiche produit contient un nom, une description facultative, une catégorie, un prix en euros, une quantité en stock et une URL d’image facultative. La recherche, les catégories et les filtres de stock sont disponibles sur ordinateur et mobile.

> **À noter :** ce site affiche un catalogue et gère un stock partagé. Il ne prend pas de paiements et ne crée pas de commandes. Pour le moment, tous les comptes Google connectés ont les droits de gestion de la boutique. Pour réserver la gestion aux adultes ou à une équipe, il faudra ajouter une règle de rôles (par exemple une liste d’adresses autorisées) dans Supabase.

## Installation

### 1. Base Supabase

Le site utilise Supabase Auth et une table `products` protégée par RLS.

- **Nouveau projet :** ouvre `schema.sql` dans le SQL Editor du projet Supabase et exécute-le.
- **Projet existant :** exécute `migrations/20261209_school_shop.sql` une fois dans le SQL Editor.

La table `products` contient `name`, `description`, `category`, `price`, `stock`, `image_url`, `created_by`, `created_at` et `updated_at`. Seuls les comptes authentifiés peuvent la lire ou la modifier.

### 2. Connexion Google

1. Dans Google Cloud Console, crée un client OAuth de type **Web application**.
2. Dans **Authorized redirect URIs**, ajoute l’URL de callback Supabase : `https://<référence-du-projet>.supabase.co/auth/v1/callback`.
3. Dans Supabase → **Authentication → Providers → Google**, active Google et renseigne le Client ID et le Client secret.
4. Dans Supabase → **Authentication → URL Configuration**, règle **Site URL** sur l’URL publiée de la boutique et ajoute son URL (avec et sans `index.html` si nécessaire) à **Redirect URLs**.

### 3. Configuration du site

Dans `config.js`, renseigne l’URL de ton projet et sa clé publique (anon ou publishable) :

```js
const CONFIG = {
  SUPABASE_URL: "https://<référence-du-projet>.supabase.co",
  SUPABASE_ANON_KEY: "<clé-publique>",
  AUTH_REDIRECT: "",
};
```

`AUTH_REDIRECT` peut rester vide : le site utilise alors automatiquement son adresse courante. La clé publique est destinée au navigateur ; la sécurité dépend des règles RLS du projet. Ne mets jamais de clé `service_role` dans `config.js`.

### 4. Lancer et publier

Pour tester localement :

```bash
python3 -m http.server 8000
```

Ouvre ensuite `http://localhost:8000/` et ajoute cette adresse à la liste des URLs de redirection Supabase. La connexion Google exige HTTPS ou localhost.

Le site peut être publié sur GitHub Pages ou un autre hébergeur de fichiers statiques. Après chaque changement de domaine, vérifie les URLs de redirection dans Supabase et Google Cloud Console.

## Utilisation

1. Connecte-toi avec Google.
2. Appuie sur **Ajouter un produit** pour remplir les informations et le stock.
3. Utilise **Gérer le produit** sur une fiche pour modifier le stock, le prix ou les autres détails, ou supprimer l’article.
4. Colle une URL d’image accessible publiquement pour illustrer le produit ; sans image, une illustration emoji adaptée à la catégorie s’affiche.
