// Verejné nastavenia appky. Publishable kľúč Supabase je verejný (je aj v
// balíku webu eticketo.eu); práva aj tak stráži server a RLS.
export const SERVER = process.env.EXPO_PUBLIC_SERVER ?? "https://eticketo.eu";
export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://aasraovckzekicoobadx.supabase.co";
export const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "sb_publishable_gJ3iAecrIqVqR7gSg91HzA_m8zlQq5o";
