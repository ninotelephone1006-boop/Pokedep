// Ces valeurs sont visibles dans le navigateur : c'est normal.
// La clé "anon" Supabase est publique par conception (la sécurité vient du RLS dans schema.sql).
// Protège la clé Gemini avec une restriction par référent HTTP (voir README).
const CONFIG = {
  SUPABASE_URL: "https://VOTRE-PROJET.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_aCa9ELUb0pSUwqtLxovOhw_eQAO3184",
  GEMINI_API_KEY: "VOTRE_CLE_GEMINI",     // laisse "" pour désactiver l'IA (mode de secours : nom + empreinte)
  GEMINI_MODEL: "gemini-2.5-flash-lite"   // vérifie le modèle gratuit actuel sur ai.google.dev
};
