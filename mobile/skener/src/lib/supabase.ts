// Prihlásenie účtom organizátora. Relácia sa ukladá do SQLite (localStorage
// z expo-sqlite), ako odporúča návod Expo pre Supabase.
import "expo-sqlite/localStorage/install";
import { AppState } from "react-native";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./konfig";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

AppState.addEventListener("change", (stav) => {
  if (stav === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
