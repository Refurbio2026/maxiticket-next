// Spoločný katalóg pre všetky karty: hneď z pamäte, potom zo servera.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import * as Location from "expo-location";
import { katalogZPamate, nacitajKatalog, type Katalog } from "./data";
import type { Bod } from "./geo";

let stav: Katalog = katalogZPamate();
let nacitava = false;
const odberatelia = new Set<() => void>();
const ohlas = () => odberatelia.forEach((f) => f());

export async function obnovKatalog() {
  if (nacitava) return;
  nacitava = true;
  ohlas();
  try {
    stav = await nacitajKatalog();
  } finally {
    nacitava = false;
    ohlas();
  }
}

export function useKatalog() {
  const k = useSyncExternalStore(
    (f) => {
      odberatelia.add(f);
      return () => odberatelia.delete(f);
    },
    () => stav,
  );
  const n = useSyncExternalStore(
    (f) => {
      odberatelia.add(f);
      return () => odberatelia.delete(f);
    },
    () => nacitava,
  );
  return { ...k, nacitava: n, obnov: obnovKatalog };
}

export type StavPolohy = { bod: Bod | null; stav: "caka" | "ok" | "zamietnute" | "chyba" };

/** Poloha len na popredí a len keď je appka otvorená; nikam sa neposiela. */
export function usePoloha() {
  const [p, setP] = useState<StavPolohy>({ bod: null, stav: "caka" });
  const zisti = useCallback(async () => {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setP({ bod: null, stav: "zamietnute" });
      const posledna = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 });
      if (posledna) setP({ bod: { lat: posledna.coords.latitude, lng: posledna.coords.longitude }, stav: "ok" });
      const presna = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setP({ bod: { lat: presna.coords.latitude, lng: presna.coords.longitude }, stav: "ok" });
    } catch {
      setP((x) => (x.bod ? x : { bod: null, stav: "chyba" }));
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(zisti, 0);
    return () => clearTimeout(t);
  }, [zisti]);
  return { ...p, zisti };
}
