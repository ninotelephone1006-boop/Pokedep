// La clé publique Supabase est prévue pour être utilisée dans le navigateur.
// Les droits de gestion sont appliqués par les règles RLS (voir schema.sql) :
// seuls les e-mails de ADMIN_EMAILS (et de la table `admins`) peuvent modifier la boutique.
const CONFIG = {
  SUPABASE_URL: "https://gwnpdywowzvybawavkvv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_aCa9ELUb0pSUwqtLxovOhw_eQAO3184",
  // Laisse vide pour renvoyer vers l'adresse actuelle du site.
  AUTH_REDIRECT: "",

  // Comptes autorisés à voir le menu « Gestion » (ajouter / supprimer / régler).
  // Comparaison insensible à la casse. Si la clé est retirée, tous les comptes
  // connectés reçoivent le menu (ancien comportement).
  ADMIN_EMAILS: ["ninotelephone1006@gmail.com"],

  // Réglages par défaut de la boutique. Ils peuvent être changés à tout moment
  // depuis le menu Gestion > Réglages (les valeurs enregistrées ici sont prises
  // seulement si aucun réglage n'a encore été enregistré dans Supabase).
  SHOP: {
    name: "la réserve",
    subtitle: "LA BOUTIQUE DU LYCÉE",
    heroText:
      "Un creux entre deux cours ? Retrouve ici ce qui est dispo dans la réserve, son prix et le stock du moment.",
    lowStock: 5,
    categories: [
      "Boissons",
      "Snacks",
      "Sandwichs",
      "Fruits",
      "Gâteaux",
      "Autres",
    ],
    showStockBadges: true,
    showDescriptions: true,
  },
};
