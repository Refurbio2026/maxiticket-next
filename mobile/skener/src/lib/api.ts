// Volania servera eticketo.eu (/api/skener/*). Každé ide s prihlásením
// organizátora; chyba servera príde ako { chyba: "…" } po slovensky.
import { SERVER } from "./konfig";
import { supabase } from "./supabase";
import type {
  OdpovedSkenu,
  OfflineBalik,
  PodujatieSkenera,
  SkenZariadenia,
  StavTerminuSkenera,
} from "./protokol";

export class ChybaApi extends Error {
  constructor(
    message: string,
    public status: number,
    /** Nepodarilo sa spojiť so serverom (bez internetu, timeout). */
    public siet = false,
  ) {
    super(message);
  }
}

async function volaj<T>(cesta: string, init: RequestInit = {}, casMs = 8000): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ChybaApi("Nie ste prihlásený.", 401);

  const ctrl = new AbortController();
  const casovac = setTimeout(() => ctrl.abort(), casMs);
  let res: Response;
  try {
    res = await fetch(`${SERVER}${cesta}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ChybaApi("Bez spojenia so serverom.", 0, true);
  } finally {
    clearTimeout(casovac);
  }
  const telo = (await res.json().catch(() => null)) as (T & { chyba?: string }) | null;
  if (!res.ok || !telo) {
    throw new ChybaApi(telo?.chyba ?? `Server odpovedal chybou ${res.status}.`, res.status);
  }
  return telo;
}

export const nacitajPodujatia = () =>
  volaj<{ verzia: number; admin: boolean; podujatia: PodujatieSkenera[] }>("/api/skener/podujatia");

export const stiahniBalik = (termin: string) =>
  volaj<OfflineBalik>(`/api/skener/balik?termin=${encodeURIComponent(termin)}`, {}, 60_000);

export const posliSken = (sken: SkenZariadenia) =>
  volaj<OdpovedSkenu>("/api/skener/sken", { method: "POST", body: JSON.stringify(sken) }, 4000);

export const posliSkeny = (skeny: SkenZariadenia[]) =>
  volaj<{ vysledky: OdpovedSkenu[] }>(
    "/api/skener/sync",
    { method: "POST", body: JSON.stringify({ skeny }) },
    60_000,
  );

export const nacitajStav = (termin: string) =>
  volaj<StavTerminuSkenera>(`/api/skener/stav?termin=${encodeURIComponent(termin)}`);
