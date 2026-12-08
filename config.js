// Ces valeurs sont visibles dans le navigateur : c'est normal.
// La clé "anon" Supabase est publique par conception (la sécurité vient du RLS dans schema.sql).
// Protège la clé Gemini avec une restriction par référent HTTP (voir README).
const CONFIG = {
  SUPABASE_URL: "https://gwnpdywowzvybawavkvv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_aCa9ELUb0pSUwqtLxovOhw_eQAO3184",
  GEMINI_API_KEY: "AQ.Ab8RN6KCZlW2TgjK8_Dz3AV-f4dDOntjvJ-vzPY9gU_6bJhsfQ",     // laisse "" pour désactiver l'IA (mode de secours : nom + empreinte)
  GEMINI_MODEL: "gemini-2.5-flash-lite",  // vérifie le modèle gratuit actuel sur ai.google.dev
  // URL exacte de retour après Google. Laisse "" pour utiliser automatiquement
  // l'adresse de la page (sans index.html). Elle DOIT être présente dans
  // Supabase → Authentication → URL Configuration → Redirect URLs.
  AUTH_REDIRECT: ""
};
